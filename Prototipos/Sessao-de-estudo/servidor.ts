// Guarda o acervo do protótipo em arquivos dentro de dados/. Só atende este computador.
import type { Plugin } from "vite";
import type { Estudo, Item } from "./src/acervo";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createReadStream, existsSync, type Stats } from "node:fs";
import {
  appendFile,
  copyFile,
  link,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { copiarTodoDia } from "./copia.ts";
import { criarExemplo } from "./exemplo/criar.mjs";
import {
  caminhoCom,
  escolherVideos,
  EXT_MATERIAL,
  EXT_VIDEO,
  falasDe,
  MIME_DO_VIDEO,
} from "./videos.ts";
import {
  desenharPagina,
  ErroDoPdf,
  paginasDoPdf,
  textoDaPagina,
  textoDoPdf,
} from "./pdfs.ts";

const RAIZ = process.env.NOTAS_DADOS ?? path.join(import.meta.dirname, "dados");
const ITENS = path.join(RAIZ, "itens");
const MIDIA = path.join(RAIZ, "midia");
const LIXEIRA = path.join(RAIZ, "lixeira");
const RESGATE = path.join(RAIZ, "resgate");
const VERSOES = path.join(RAIZ, "versoes");
/** O arquivo que uma gravação substituiu, por alguns segundos. Outro programa pode ainda estar escrevendo nele. */
const TROCADOS = path.join(RAIZ, "trocados");
const FONTES = path.join(
  import.meta.dirname,
  "node_modules/@excalidraw/excalidraw/dist/prod/fonts",
);
const ESTUDOS = path.join(RAIZ, "estudos.json");
/** O que está sendo gravado em mais de um arquivo. Se o Notas parar no meio, o resto é gravado na próxima abertura. */
const LOTE = path.join(RAIZ, "gravando.json");
/** O que se escolhe nas configurações. O navegador também guarda, mas só no perfil dele, que não vai para as cópias. */
const PREFERENCIAS = path.join(RAIZ, "preferencias.json");
const ID = /^[\w-]{1,64}$/;
const TIPOS = ["nota", "audio", "imagem", "video", "quadro", "pdf"];
/** O que se escreve aqui, e por isso tem versões. */
const temVersoes = (i: { tipo: string }) =>
  i.tipo === "nota" || i.tipo === "quadro";
/** O que se abre numa aba e fica nas pastas. */
const ehPagina = (i: { tipo: string }) => temVersoes(i) || i.tipo === "pdf";
const ARQUIVO =
  /^[\w-]{1,64}\.(wav|mp3|flac|ogg|opus|m4a|webm|png|jpg|jpeg|webp|gif|avif|pdf)$/;
const MIME: Record<string, string> = {
  wav: "audio/wav",
  mp3: "audio/mpeg",
  flac: "audio/flac",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  m4a: "audio/mp4",
  webm: "audio/webm",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  pdf: "application/pdf",
};

/** Só a última janela aberta grava. As outras são avisadas, em vez de sobrescrever o que é mais novo.
 * O número cresce com o tempo: depois de um reinício, a janela que já estava aberta é reconhecida pelo dela. */
let sessao = 0;

/** Pedidos para o mesmo arquivo são atendidos na ordem em que chegaram. */
const filas = new Map<string, Promise<unknown>>();
function enfileirar<T>(chave: string, tarefa: () => Promise<T>): Promise<T> {
  const vez = (filas.get(chave) ?? Promise.resolve()).then(tarefa, tarefa);
  const fim = vez
    .catch(() => {})
    .then(() => {
      if (filas.get(chave) === fim) filas.delete(chave);
    });
  filas.set(chave, fim);
  return vez;
}

const caminhoProvisorio = (destino: string) =>
  `${destino}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
/** Espera chegar ao disco. Sem isso, uma queda de energia perde o que a tela já mostrou como salvo. */
async function firmar(caminho: string) {
  const arquivo = await open(caminho);
  try {
    await arquivo.sync();
  } finally {
    await arquivo.close();
  }
}
/** "antesDeTrocar" roda com o arquivo novo já pronto, para nada demorado ficar entre ele e a troca. */
async function gravar(
  destino: string,
  dados: string | Buffer,
  antesDeTrocar?: () => Promise<void>,
) {
  const temporario = caminhoProvisorio(destino);
  let estado: Estado;
  try {
    await writeFile(temporario, dados, { flush: true });
    await antesDeTrocar?.();
    const arquivo = await open(temporario);
    try {
      const antes = await arquivo.stat();
      await rename(temporario, destino); // quem lê vê o arquivo antigo ou o novo, nunca metade
      // A troca muda a hora do registro. Se mudou mais que isso, outro programa já escreveu nele, e vale o de antes.
      const depois = await arquivo.stat();
      estado = estadoDe(resumir(antes) === resumir(depois) ? depois : antes);
    } finally {
      await arquivo.close();
    }
  } catch (erro) {
    await rm(temporario, { force: true });
    throw erro;
  }
  await firmar(path.dirname(destino));
  return estado;
}
const noResgate = (nome: string) =>
  path.join(
    RESGATE,
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${nome}.json`,
  );

/** Áudio e imagem vão direto para o disco, sem passar inteiros pela memória. Por isso não têm limite de tamanho. */
async function receber(destino: string, req: IncomingMessage) {
  const temporario = caminhoProvisorio(destino),
    arquivo = await open(temporario, "w");
  try {
    let falha: unknown;
    // Se o disco encher, lê o resto mesmo assim. Quando o envio é cortado no meio, o Firefox não recebe a resposta.
    for await (const parte of req)
      if (!falha)
        try {
          await arquivo.appendFile(parte);
        } catch (erro) {
          falha = erro;
        }
    if (falha) throw falha;
    await arquivo.sync();
    await arquivo.close();
    await rename(temporario, destino);
    await firmar(path.dirname(destino));
  } catch (erro) {
    await arquivo.close().catch(() => {});
    await rm(temporario, { force: true });
    throw erro;
  }
}

/** Entre uma versão guardada e a seguinte. */
const INTERVALO_ENTRE_VERSOES = 10 * 60_000,
  VERSOES_RECENTES = 20,
  MAXIMO_DE_VERSOES = 80;
const versoesDe = async (id: string) => {
  try {
    return (await readdir(path.join(VERSOES, id)))
      .filter((a) => /^\d+\.json$/.test(a))
      .sort((a, b) => parseInt(b) - parseInt(a));
  } catch {
    return [];
  }
};
/** Guarda a nota como está no disco, antes de outra tomar o lugar dela. */
async function guardarVersao(id: string, nova?: Item) {
  const atual = path.join(ITENS, `${id}.json`),
    agora = Date.now(),
    feitas = await versoesDe(id);
  if (
    !existsSync(atual) ||
    (nova &&
      feitas.length &&
      agora - parseInt(feitas[0]) < INTERVALO_ENTRE_VERSOES)
  )
    return;
  const texto = await readFile(atual, "utf8"),
    item = JSON.parse(texto) as Item;
  if (
    !temVersoes(item) ||
    (nova && JSON.stringify(item.conteudo) === JSON.stringify(nova.conteudo))
  )
    return;
  await mkdir(path.join(VERSOES, id), { recursive: true });
  await gravar(path.join(VERSOES, id, `${agora}.json`), texto);
  // Das mais antigas fica a última de cada dia.
  const dias = new Set<string>();
  for (const [k, a] of feitas.entries()) {
    if (k < VERSOES_RECENTES) continue;
    const dia = new Date(parseInt(a)).toDateString();
    if (dias.has(dia) || k >= MAXIMO_DE_VERSOES)
      await rm(path.join(VERSOES, id, a), { force: true });
    dias.add(dia);
  }
}

interface Estado {
  estado: string;
  /** A hora do registro muda até quando outro programa devolve a data antiga ao arquivo. Também muda sem o texto mudar, como numa cópia. */
  registro: number;
}
/** Como cada arquivo ficou da última vez que o Notas o leu ou gravou. Se estiver diferente, outro programa mexeu nele. */
const conhecidos = new Map<string, Estado & { resumo: string }>();
const resumir = (s: Stats) => `${s.ino}:${s.size}:${s.mtimeMs}`,
  estadoDe = (s: Stats): Estado => ({
    estado: resumir(s),
    registro: s.ctimeMs,
  }),
  resumirTexto = (texto: string) =>
    createHash("sha1").update(texto).digest("hex");
/** Lê o arquivo e lembra como ele estava. O estado é visto antes, para uma mudança no meio da leitura não passar por conhecida. */
async function lerConhecendo(caminho: string, conhecer: boolean) {
  const estado = estadoDe(await stat(caminho)),
    texto = await readFile(caminho, "utf8");
  if (conhecer)
    conhecidos.set(caminho, { ...estado, resumo: resumirTexto(texto) });
  return texto;
}
/** O que outro programa escreveu e já está guardado, para não ser guardado de novo na mesma gravação. */
const jaGuardados = new Map<string, { chave: string; resumo: string }>();
/** Antes de gravar por cima, guarda o que outro programa escreveu. Se não conseguir, a gravação não acontece. O resumo é do texto que já não se perde. */
async function guardarMudancaDeFora(caminho: string, novo: string) {
  const s = await stat(caminho).catch(() => null),
    antes = conhecidos.get(caminho);
  if (!s) return { mudou: false, resumo: "" };
  const agora = estadoDe(s),
    chave = `${agora.estado}:${agora.registro}`;
  if (antes?.estado === agora.estado && antes.registro === agora.registro)
    return { mudou: false, resumo: antes.resumo };
  // Depois de reiniciar, ainda não se sabe quem escreveu. Guarda, mas não avisa.
  const mudou = antes !== undefined,
    ja = jaGuardados.get(caminho);
  if (ja?.chave === chave) return { mudou, resumo: ja.resumo };
  const texto = await readFile(caminho, "utf8"),
    resumo = resumirTexto(texto);
  if (antes?.resumo === resumo) {
    conhecidos.set(caminho, { ...antes, ...agora });
    return { mudou: false, resumo };
  }
  if (!(await guardarTextoDeFora(caminho, texto, novo, s.mtime)))
    return { mudou: false, resumo };
  jaGuardados.set(caminho, { chave, resumo });
  return { mudou, resumo };
}
/** Uma nota vai para o histórico dela. O resto vai para o resgate. */
async function guardarTextoDeFora(
  caminho: string,
  texto: string,
  novo: string,
  alterado: Date,
) {
  if (texto === novo) return false;
  const nome = path.basename(caminho, ".json");
  let item: Item | undefined;
  try {
    item = JSON.parse(texto);
  } catch {
    /* vai para o resgate como está */
  }
  if (caminho !== ESTUDOS && item && temVersoes(item) && ehItem(item, nome)) {
    const pasta = path.join(VERSOES, nome);
    await mkdir(pasta, { recursive: true });
    let quando = Date.now();
    while (existsSync(path.join(pasta, `${quando}.json`))) quando++;
    await gravar(
      path.join(pasta, `${quando}.json`),
      JSON.stringify({ ...item, alterado: alterado.toISOString() }),
    );
  } else await gravar(noResgate(nome), texto);
  return true;
}

interface Antigo {
  antigo: string;
  caminho: string;
  novo: string;
  estado: string;
  mudouEm: number;
  /** Ainda não foi lido desde a última mudança. */
  falta: boolean;
  /** Os textos que já estão guardados ou são conhecidos. */
  resumos: Set<string>;
}
const antigos = new Set<Antigo>(),
  /** Notas em que outro programa terminou de escrever depois da gravação. O aviso vai na próxima. */
  mudadasDepois = new Set<string>(),
  /** Quanto um arquivo substituído espera por quem ainda escreve nele, e quanto fica parado antes de ser lido. */
  ESPERA_DO_ANTIGO = 10_000,
  PAUSA_DO_ANTIGO = 1000;
let ronda: NodeJS.Timeout | undefined;
/** Mantém à mão o arquivo que vai ser substituído. O nome diz qual texto dele já é conhecido, para conferir se o Notas parar antes. */
async function segurarAntigo(caminho: string, resumo: string) {
  const nome = [
      path.basename(caminho, ".json"),
      resumo,
      Math.random().toString(36).slice(2, 8),
    ].join("~"),
    antigo = path.join(TROCADOS, `${nome}.json`);
  // Onde o disco não aceita dois nomes para um arquivo, só esta proteção falta.
  return link(caminho, antigo).then(
    () => antigo,
    () => "",
  );
}
/** O arquivo sempre é lido uma vez antes de sair, porque a data e o tamanho não dizem se o texto mudou. */
function vigiarAntigo(
  a: Pick<Antigo, "antigo" | "caminho" | "novo" | "resumos">,
) {
  antigos.add({ ...a, estado: "", mudouEm: Date.now(), falta: true });
  ronda ??= setInterval(
    () => void enfileirar("acervo", conferirAntigos),
    500,
  ).unref();
}
async function conferirAntigos() {
  for (const a of antigos)
    try {
      const s = await stat(a.antigo),
        // A hora do registro muda a cada escrita, até quando a data antiga é devolvida.
        estado = `${resumir(s)}:${s.ctimeMs}`,
        parado = Date.now() - a.mudouEm;
      if (estado !== a.estado)
        Object.assign(a, { estado, mudouEm: Date.now(), falta: true });
      else if (a.falta && parado >= PAUSA_DO_ANTIGO) {
        const texto = await readFile(a.antigo, "utf8"),
          resumo = resumirTexto(texto);
        if (
          !a.resumos.has(resumo) &&
          (await guardarTextoDeFora(a.caminho, texto, a.novo, s.mtime))
        )
          mudadasDepois.add(path.basename(a.caminho, ".json"));
        a.resumos.add(resumo);
        a.falta = false;
      } else if (!a.falta && parado >= ESPERA_DO_ANTIGO) {
        await rm(a.antigo, { force: true });
        antigos.delete(a);
      }
    } catch (erro) {
      console.error("arquivo substituído não conferido", erro);
      antigos.delete(a);
    }
  if (antigos.size) return;
  clearInterval(ronda);
  ronda = undefined;
}
/** Os que sobraram de quando o Notas parou. Outro programa ainda pode estar escrevendo neles, então a espera recomeça. */
async function recolherAntigos() {
  for (const nome of await readdir(TROCADOS)) {
    const [id, resumo] = nome.split("~");
    vigiarAntigo({
      antigo: path.join(TROCADOS, nome),
      caminho: id === "estudos" ? ESTUDOS : arquivoDe(id),
      novo: "",
      resumos: new Set([resumo]),
    });
  }
}

/** Tudo o que mudou na tela de uma vez. O que é excluído também vem em "itens", com o último texto. */
interface Lote {
  itens?: Item[];
  apagar?: string[];
  estudos?: Estudo[];
}
const arquivoDe = (id: string) => path.join(ITENS, `${id}.json`);
/** Pode ser repetido do começo sem mudar o resultado. Devolve o que outro programa mudou enquanto isso. */
async function escreverLote({ itens = [], apagar = [], estudos }: Lote) {
  const deFora: string[] = [];
  /** Um lote grande demora, e outro programa pode ter gravado desde a primeira conferência. */
  const trocar = async (caminho: string, texto: string) => {
    const resumos = new Set<string>();
    let mudou = false,
      visto: Stats | undefined,
      antigo = "";
    const estado = await gravar(caminho, texto, async () => {
      visto = await stat(caminho).catch(() => undefined);
      const deFora = await guardarMudancaDeFora(caminho, texto);
      mudou = deFora.mudou;
      resumos.add(deFora.resumo);
      if (visto) antigo = await segurarAntigo(caminho, deFora.resumo);
    });
    jaGuardados.delete(caminho);
    conhecidos.set(caminho, { ...estado, resumo: resumirTexto(texto) });
    if (!visto || !antigo) return mudou;
    // Quem escreve por cima do arquivo pode ter terminado entre a conferência e a troca. Um arquivo vazio é de quem ainda está escrevendo.
    const fim = await stat(antigo);
    if (resumir(fim) !== resumir(visto) || !fim.size) {
      await new Promise((r) => setTimeout(r, 20));
      const deles = await readFile(antigo, "utf8");
      mudou =
        (await guardarTextoDeFora(caminho, deles, texto, fim.mtime)) || mudou;
      resumos.add(resumirTexto(deles));
    }
    vigiarAntigo({ antigo, caminho, novo: texto, resumos });
    return mudou;
  };
  for (const i of itens)
    if (await trocar(arquivoDe(i.id), JSON.stringify(i))) deFora.push(i.id);
  for (const id of apagar)
    if (existsSync(arquivoDe(id))) {
      await rename(
        arquivoDe(id),
        path.join(LIXEIRA, `${Date.now()}-${id}.json`),
      );
      await firmar(LIXEIRA);
      await firmar(ITENS);
      conhecidos.delete(arquivoDe(id));
    }
  if (estudos) await trocar(ESTUDOS, JSON.stringify(estudos));
  return deFora;
}
/** Termina uma gravação que parou no meio. */
async function terminarLote(): Promise<string[]> {
  if (!existsSync(LOTE)) return [];
  let c: Lote | undefined;
  try {
    c = JSON.parse(await readFile(LOTE, "utf8"));
  } catch (erro) {
    if (!(erro instanceof SyntaxError)) throw erro;
  }
  // Um registro estragado não pode impedir de abrir. O que ele tem fica no resgate.
  if (!loteServe(c)) {
    await rename(LOTE, noResgate("gravando"));
    return [];
  }
  // Entre a parada e agora, outro programa pode ter mudado o que já estava gravado.
  const { mtimeMs } = await stat(LOTE),
    deFora: string[] = [];
  for (const i of c.itens ?? []) {
    const texto = JSON.stringify(i),
      depois = await stat(arquivoDe(i.id)).then(
        (s) => s.mtimeMs > mtimeMs,
        () => false,
      ),
      igual = !depois || (await readFile(arquivoDe(i.id), "utf8")) === texto;
    await guardarMudancaDeFora(arquivoDe(i.id), texto);
    if (!igual) deFora.push(i.id);
  }
  if (c.estudos) await guardarMudancaDeFora(ESTUDOS, JSON.stringify(c.estudos));
  const depois = await escreverLote(c);
  await rm(LOTE);
  return [...new Set([...deFora, ...depois])];
}
/** Grava tudo ou nada, e devolve as notas que outro programa tinha mudado. */
async function gravarLote(c: Lote): Promise<string[]> {
  const { itens = [], apagar = [], estudos } = c,
    deFora: string[] = [];
  await terminarLote();
  for (const i of itens)
    if ((await guardarMudancaDeFora(arquivoDe(i.id), JSON.stringify(i))).mudou)
      deFora.push(i.id);
    else
      await guardarVersao(i.id, i).catch((erro) =>
        console.error("versão não guardada", erro),
      );
  if (estudos) await guardarMudancaDeFora(ESTUDOS, JSON.stringify(estudos));
  const varios = itens.length + apagar.length + (estudos ? 1 : 0) > 1;
  if (varios) await gravar(LOTE, JSON.stringify(c));
  const depois = await escreverLote(c);
  if (varios) await rm(LOTE);
  const tarde = [...mudadasDepois];
  mudadasDepois.clear();
  return [...new Set([...deFora, ...depois, ...tarde])];
}
const ehLote = (c: any): c is Lote =>
  !!c &&
  typeof c === "object" &&
  (c.itens === undefined ||
    (Array.isArray(c.itens) && c.itens.every((i: any) => ID.test(i?.id)))) &&
  (c.apagar === undefined ||
    (Array.isArray(c.apagar) &&
      c.apagar.every((id: any) => typeof id === "string" && ID.test(id)))) &&
  (c.estudos === undefined || Array.isArray(c.estudos));

const ehObjeto = (x: any) => !!x && typeof x === "object" && !Array.isArray(x);
const saoPreferencias = (x: any): x is Record<string, string> =>
  ehObjeto(x) &&
  Object.entries(x).every(
    ([k, v]) => /^notas:[\w-]+$/.test(k) && typeof v === "string",
  );
const listaDe = (x: any, serve: (y: any) => boolean) =>
  x === undefined || x === null || (Array.isArray(x) && x.every(serve));
const texto = (x: any) =>
    x === undefined || x === null || typeof x === "string",
  objeto = (x: any) => x === undefined || x === null || ehObjeto(x);
/** Um traço ou um elemento de quadro. Só confere o que o Notas lê sem perguntar. */
const ehElemento = (e: any) =>
  ehObjeto(e) &&
  [e.id, e.type, e.text, e.originalText, e.link, e.fileId].every(texto) &&
  (e.type !== "text" || typeof e.text === "string") &&
  objeto(e.customData) &&
  objeto(e.customData?.momento) &&
  listaDe(e.points, Array.isArray);
/** O bastante para a biblioteca, a busca e as listas percorrerem a nota sem tropeçar. */
function ehNo(no: any): boolean {
  if (!ehObjeto(no) || typeof no.type !== "string") return false;
  if (no.type === "text" && typeof no.text !== "string") return false;
  const a = no.attrs;
  if (a !== undefined && a !== null && !ehObjeto(a)) return false;
  if (["material", "vinculo"].includes(no.type) && typeof a?.id !== "string")
    return false;
  if (no.type === "kanban" && !ehObjeto(a)) return false;
  if (no.type === "data" && typeof a?.dia !== "string") return false;
  if (["formula", "equacao"].includes(no.type) && typeof a?.tex !== "string")
    return false;
  return (
    listaDe(no.content, ehNo) &&
    listaDe(
      no.marks,
      (m) =>
        ehObjeto(m) &&
        (!["risco", "momento"].includes(m.type) || ehObjeto(m.attrs)) &&
        (m.type !== "ancora" || typeof m.attrs?.id === "string") &&
        listaDe(m.attrs?.tracos, ehElemento),
    ) &&
    listaDe(a?.tracos, ehElemento) &&
    listaDe(a?.momentos, ehObjeto) &&
    listaDe(
      a?.colunas,
      (c) =>
        ehObjeto(c) &&
        texto(c.nome) &&
        listaDe(
          c.cartoes,
          (x) => ehObjeto(x) && [x.id, x.texto, x.nota].every(texto),
        ),
    )
  );
}
const ehItem = (item: any, id: string): item is Item =>
  item?.id === id &&
  TIPOS.includes(item.tipo) &&
  (item.conteudo == null ||
    (ehObjeto(item.conteudo) &&
      listaDe(item.conteudo.content, ehNo) &&
      listaDe(item.conteudo.elementos, ehElemento) &&
      listaDe(
        item.conteudo.falas,
        (f) => Array.isArray(f) && typeof f[2] === "string",
      ))) &&
  (item.em == null ||
    (ehObjeto(item.em) &&
      Object.values(item.em).every((x) => typeof x === "string"))) &&
  (item.propriedades == null ||
    (ehObjeto(item.propriedades) &&
      Object.values(item.propriedades).every(
        (x) =>
          ["string", "number", "boolean"].includes(typeof x) ||
          (Array.isArray(x) && x.every((y) => typeof y === "string")),
      )));

/** Se o lote inteiro pode ir para o disco sem estragar o que está lá. */
const loteServe = (c: any): c is Lote =>
  ehObjeto(c) &&
  ["itens", "apagar", "estudos"].some((k) => k in c) &&
  ehLote(c) &&
  (c.itens ?? []).every((i) => ehItem(i, i.id)) &&
  (!c.estudos || saoEstudos(c.estudos));
const saoEstudos = (x: any): x is Estudo[] =>
  Array.isArray(x) &&
  !!x.length &&
  x.every(
    (e) => typeof e?.id === "string" && !!e.id && typeof e.nome === "string",
  );

const ehTexto = (x: unknown) => typeof x === "string",
  ehNumero = (x: unknown) => typeof x === "number" && Number.isFinite(x),
  ehIndice = (x: unknown) => Number.isInteger(x) && (x as number) >= 0,
  ehLigado = (x: unknown) => typeof x === "boolean";
type Conserto = (x: any) => unknown;
/** Fica o que serve. "undefined" é um campo sem conserto. */
const so =
    (serve: (x: any) => boolean): Conserto =>
    (x) =>
      serve(x) ? x : undefined,
  lista =
    (cada: Conserto): Conserto =>
    (x) =>
      Array.isArray(x) ? x.map(cada).filter((y) => y !== undefined) : undefined,
  mapa =
    (cada: Conserto): Conserto =>
    (x) =>
      ehObjeto(x)
        ? Object.fromEntries(
            Object.entries(x)
              .map(([k, v]) => [k, cada(v)])
              .filter(([, v]) => v !== undefined),
          )
        : undefined,
  textos = lista(so(ehTexto)),
  umaAba: Conserto = (a) =>
    ehObjeto(a) && ehTexto(a.id) && Array.isArray(a.abertas)
      ? {
          ...a,
          abertas: textos(a.abertas),
          ativa: ehIndice(a.ativa) ? a.ativa : 0,
        }
      : undefined,
  CAMPOS_DO_ESTUDO: Record<string, Conserto> = {
    proximo: so(ehTexto),
    alterado: so(ehTexto),
    abertas: textos,
    ativa: so(ehIndice),
    abas: lista(umaAba),
    aba: so(ehIndice),
    rolagem: mapa(so(ehNumero)),
    parada: so(
      (p) =>
        ehObjeto(p) &&
        ehTexto(p.item) &&
        ehTexto(p.trecho) &&
        ehTexto(p.quando) &&
        (p.som === undefined || (ehObjeto(p.som) && ehTexto(p.som.audio))),
    ),
    desdobradas: mapa(so(ehLigado)),
    cores: mapa(so(ehNumero)),
    icones: mapa(so(ehTexto)),
    pastas: textos,
    favoritos: textos,
    manual: so(ehLigado),
    ordens: mapa(textos),
    ordemDe: mapa(so(ehTexto)),
    icone: so(ehTexto),
    cor: so(ehNumero),
    tema: so(ehTexto),
    lugar: so(ehNumero),
    modeloDe: mapa(so(ehTexto)),
    layouts: lista((l) =>
      ehObjeto(l) && ehTexto(l.nome) && Array.isArray(l.abas)
        ? {
            ...l,
            abas: lista(umaAba)(l.abas),
            aba: ehIndice(l.aba) ? l.aba : 0,
            painel: ehObjeto(l.painel) ? l.painel : {},
          }
        : undefined,
    ),
    recentes: textos,
    inicio: so(ehTexto),
  };
/** Um campo estragado de um espaço não pode deixar todas as notas sem abrir. */
const consertarEstudo = (e: any): Estudo => ({
  proximo: "",
  alterado: "",
  abertas: [],
  ativa: 0,
  rolagem: {},
  ...Object.fromEntries(
    Object.entries(e)
      .map(([k, v]) => [
        k,
        v !== undefined && Object.hasOwn(CAMPOS_DO_ESTUDO, k)
          ? CAMPOS_DO_ESTUDO[k](v)
          : v,
      ])
      .filter(([, v]) => v !== undefined),
  ),
});

async function lerCorpo(req: IncomingMessage) {
  const partes: Buffer[] = [];
  for await (const parte of req) partes.push(parte as Buffer);
  return Buffer.concat(partes);
}

function responderJson(res: ServerResponse, valor: unknown, codigo = 200) {
  res.statusCode = codigo;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(JSON.stringify(valor));
}

/** Um arquivo antigo ou mexido por fora pode não ter todos os campos. */
const completarItem = (item: Item): Item => ({
  ...item,
  criado: String(item.criado ?? ""),
  alterado: String(item.alterado ?? ""),
  titulo: String(item.titulo ?? ""),
  conteudo: item.conteudo ?? {},
});

/** Sobras de uma gravação interrompida. Só saem as de um processo que já terminou. */
async function limparProvisorios() {
  const aberto = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch (erro) {
      return (erro as NodeJS.ErrnoException).code !== "ESRCH";
    }
  };
  const versoes = (await readdir(VERSOES).catch(() => [])).map((p) =>
    path.join(VERSOES, p),
  );
  for (const pasta of [RAIZ, ITENS, MIDIA, RESGATE, ...versoes])
    for (const a of await readdir(pasta).catch(() => [])) {
      const pid = /\.(\d+)\.[a-z0-9]+\.tmp$/.exec(a)?.[1];
      if (pid && !aberto(Number(pid)))
        await rm(path.join(pasta, a), { force: true });
    }
}

async function prepararPastas() {
  const pastas = [ITENS, MIDIA, LIXEIRA, RESGATE, TROCADOS];
  for (const pasta of pastas) await mkdir(pasta, { recursive: true });
  await limparProvisorios();
  await recolherAntigos().catch((erro) =>
    console.error("arquivos substituídos não recolhidos", erro),
  );
  if (existsSync(ESTUDOS)) return;
  for (const pasta of pastas) if ((await readdir(pasta)).length) return;
  await criarExemplo({ itens: ITENS, midia: MIDIA, estudos: ESTUDOS });
}

/** Guarda o arquivo estragado como está. Sem conseguir copiar, as notas abrem do mesmo jeito, e a cópia é tentada de novo antes de gravar por cima. */
async function copiarEstudos() {
  conhecidos.delete(ESTUDOS);
  if (!existsSync(ESTUDOS)) return;
  await copyFile(ESTUDOS, noResgate("estudos-ilegivel"))
    .then(() => lerConhecendo(ESTUDOS, true))
    .catch((erro) => console.error("espaços não copiados", erro));
}

async function atenderPedido(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
) {
  const [, , recurso, nome, parte] = url.pathname.split("/");
  const escrita = req.method !== "GET" && req.method !== "HEAD";
  // Outra página aberta no navegador diz de onde veio, mesmo quando é deste computador.
  const { origin } = req.headers;
  if (origin && URL.parse(origin)?.host !== req.headers.host)
    return responderJson(res, { erro: "recusado" }, 403);
  // Um cabeçalho próprio impede que outra página aberta no navegador grave aqui.
  if (escrita && !req.headers["x-notas"])
    return responderJson(res, { erro: "recusado" }, 403);
  // Ler o acervo também tira a vez da janela aberta, então outra página nem isso pode.
  if (
    ["cross-site", "same-site"].includes(String(req.headers["sec-fetch-site"]))
  )
    return responderJson(res, { erro: "recusado" }, 403);
  if (recurso === "fontes" && !escrita)
    return responderJson(res, {
      todas: await familias(":lang=pt"),
      codigo: await familias(":lang=pt:spacing=100"),
    });
  if (recurso === "resgate" && req.method === "PUT") {
    await gravar(
      noResgate(ID.test(nome ?? "") ? nome : "estudos"),
      await lerCorpo(req),
    );
    return responderJson(res, { ok: true });
  }
  /** Faz uma mudança por vez, depois de o pedido chegar inteiro, e só se a janela ainda for a mais recente. */
  const naVez = (
    fazer: () => Promise<void>,
    recusar = () => Promise.resolve({}),
  ) =>
    enfileirar("acervo", async () => {
      const janela = Number(req.headers["x-notas"]);
      if (
        !Number.isSafeInteger(janela) ||
        janela < sessao ||
        janela > Math.max(sessao, Date.now() + 60_000)
      )
        return responderJson(
          res,
          // Se não der para guardar o que veio, a página ainda tem tudo e tenta pelo resgate.
          { erro: "outra janela", ...(await recusar().catch(() => ({}))) },
          409,
        );
      sessao = janela;
      await fazer();
    });

  // "espiar" só olha: a janela aberta continua sendo a que grava, e o que outro programa mudou continua por reconhecer.
  const espiar = url.searchParams.has("espiar");
  if (recurso === "acervo" && !escrita)
    // Espera o que a janela anterior já tinha mandado. O que ela mandar depois é recusado e vai para o resgate.
    return enfileirar("acervo", async () => {
      const deFora = espiar ? [] : await terminarLote();
      const itens: Item[] = [];
      const ilegiveis = [];
      for (const arquivo of await readdir(ITENS)) {
        if (!arquivo.endsWith(".json")) continue;
        try {
          const caminho = path.join(ITENS, arquivo),
            item = JSON.parse(await lerConhecendo(caminho, !espiar));
          if (!ehItem(item, arquivo.slice(0, -5)))
            throw new Error("não é um item");
          itens.push(completarItem(item));
        } catch {
          if (!espiar) conhecidos.delete(path.join(ITENS, arquivo));
          ilegiveis.push(arquivo);
        }
      }
      if (!espiar) sessao = Math.max(sessao + 1, Date.now());
      let estudos: Estudo[];
      try {
        estudos = JSON.parse(await lerConhecendo(ESTUDOS, !espiar));
        if (!saoEstudos(estudos)) throw new Error("não é uma lista de estudos");
        const inteiros = estudos.map(consertarEstudo);
        if (!isDeepStrictEqual(inteiros, estudos)) {
          estudos = inteiros;
          ilegiveis.push("estudos.json");
          if (!espiar) await copiarEstudos();
        }
      } catch {
        if (!espiar) await copiarEstudos();
        ilegiveis.push("estudos.json");
        // Cada nota ainda identifica os espaços e as pastas em que estava.
        const ids = new Set(itens.flatMap((i) => Object.keys(i.em ?? {})));
        if (!ids.size) ids.add("recuperado");
        estudos = [...ids].map((id, indice) => {
          const nota = itens.find(
            (i) =>
              i.tipo === "nota" &&
              (Object.hasOwn(i.em ?? {}, id) ||
                (indice === 0 && !Object.keys(i.em ?? {}).length)),
          );
          return {
            id,
            nome: `Espaço recuperado ${indice + 1}`,
            proximo: "",
            alterado: new Date().toISOString(),
            abertas: nota ? [nota.id] : [],
            ativa: 0,
            rolagem: {},
          };
        });
      }
      // Sem o vínculo com um espaço, um antigo Início ficaria invisível até na biblioteca recuperada.
      for (const i of itens)
        if (
          ehPagina(i) &&
          i.em &&
          !Object.keys(i.em).length &&
          !estudos.some((e) => e.inicio === i.id)
        )
          i.em = { [estudos[0].id]: "" };
      const lidas = await readFile(PREFERENCIAS, "utf8")
        .then(JSON.parse)
        .catch(() => null);
      responderJson(res, {
        sessao,
        itens,
        ilegiveis,
        deFora,
        estudos,
        preferencias: saoPreferencias(lidas) ? lidas : null,
      });
    });
  if (recurso === "preferencias" && req.method === "PUT") {
    const novas = JSON.parse((await lerCorpo(req)).toString("utf8"));
    if (!saoPreferencias(novas))
      return responderJson(res, { erro: "formato" }, 400);
    return naVez(async () => {
      await gravar(PREFERENCIAS, JSON.stringify(novas));
      responderJson(res, { ok: true });
    });
  }
  if (recurso === "lixeira" && !escrita) {
    // O nome do arquivo começa com a hora em que foi excluído. Do mesmo item, vale a vez mais recente.
    const vistos = new Set<string>(),
      saida = [];
    for (const arquivo of (await readdir(LIXEIRA))
      .filter((a) => /^\d+-[\w-]+\.json$/.test(a))
      .sort((a, b) => parseInt(b) - parseInt(a))) {
      try {
        const item = JSON.parse(
          await readFile(path.join(LIXEIRA, arquivo), "utf8"),
        );
        if (
          !ID.test(item?.id) ||
          !TIPOS.includes(item.tipo) ||
          vistos.has(item.id)
        )
          continue;
        vistos.add(item.id);
        saida.push({
          quando: new Date(parseInt(arquivo)).toISOString(),
          item: completarItem(item),
        });
      } catch {
        /* um arquivo estragado não impede de ver os outros */
      }
    }
    return responderJson(res, saida);
  }
  if (recurso === "versoes" && ID.test(nome ?? "")) {
    if (req.method === "POST")
      return naVez(async () => {
        await guardarVersao(nome);
        responderJson(res, { ok: true });
      });
    if (!escrita) {
      const saida = [];
      for (const a of await versoesDe(nome))
        try {
          const item = JSON.parse(
            await readFile(path.join(VERSOES, nome, a), "utf8"),
          ) as Item;
          saida.push({
            id: a.replace(".json", ""),
            quando: item.alterado || new Date(parseInt(a)).toISOString(),
            titulo: item.titulo,
            conteudo: item.conteudo,
          });
        } catch {
          /* uma versão estragada não esconde as outras */
        }
      return responderJson(res, saida);
    }
  }
  if (
    escrita &&
    (recurso === "lote" ||
      recurso === "estudos" ||
      (recurso === "itens" && ID.test(nome ?? "")))
  ) {
    const texto = (await lerCorpo(req)).toString("utf8"),
      lido = texto ? JSON.parse(texto) : undefined;
    if (recurso === "itens" && (lido?.id ?? nome) !== nome)
      return responderJson(res, { erro: "identidade" }, 400);
    const lote =
      recurso === "lote"
        ? lido
        : recurso === "estudos"
          ? { estudos: lido ?? null }
          : {
              itens: lido ? [lido] : [],
              apagar: req.method === "DELETE" ? [nome] : [],
            };
    if (!ehLote(lote) || (req.method === "PUT" && !lido))
      return responderJson(res, { erro: "formato" }, 400);
    return naVez(
      async () => {
        responderJson(res, { ok: true, deFora: await gravarLote(lote) });
      },
      async () => {
        // De uma importação recusada, a origem continua inteira.
        if (url.searchParams.has("importar")) return {};
        for (const i of lote.itens ?? [])
          await gravar(noResgate(i.id), JSON.stringify(i));
        if (lote.estudos)
          await gravar(noResgate("estudos"), JSON.stringify(lote.estudos));
        return { resgatado: true };
      },
    );
  }
  if (recurso === "midia" && ARQUIVO.test(nome ?? "")) {
    const caminho = path.join(MIDIA, nome);
    if (req.method === "PUT")
      return enfileirar(caminho, async () => {
        const desde = Number(url.searchParams.get("desde") ?? 0);
        // Uma gravação em andamento é da janela mais recente. O arquivo inteiro, que vem no fim, é aceito de qualquer uma.
        if (
          url.searchParams.has("desde") &&
          Number(req.headers["x-notas"]) < sessao
        ) {
          await lerCorpo(req);
          return responderJson(res, { erro: "outra janela" }, 409);
        }
        // Pedaço de uma gravação em andamento: entra no fim, se for mesmo a continuação do que já está aqui.
        if (desde) {
          const dados = await lerCorpo(req),
            tamanho = existsSync(caminho) ? (await stat(caminho)).size : 0;
          if (tamanho !== desde)
            return responderJson(res, { erro: "fora de ordem", tamanho }, 412);
          await appendFile(caminho, dados);
        } else await receber(caminho, req);
        responderJson(res, { ok: true });
      });
    if (!escrita) return servirArquivo(caminho, MIME, req, res);
  }
  if (recurso === "arquivos" && req.method === "POST")
    return atenderArquivos(req, res, nome);
  if (recurso === "video") return atenderVideo(req, res, nome, parte);
  if (recurso === "pdf")
    return atenderPdf(req, res, nome, parte, url.searchParams);
  return responderJson(res, { erro: "não encontrado" }, 404);
}

/** Responde também a pedidos de uma faixa, que é como o navegador avança e volta. */
async function servirArquivo(
  caminho: string,
  tipos: Record<string, string>,
  req: IncomingMessage,
  res: ServerResponse,
) {
  if (!existsSync(caminho)) return responderJson(res, { erro: "ausente" }, 404);
  const { size } = await stat(caminho);
  res.setHeader("content-type", tipos[caminho.split(".").pop()!.toLowerCase()]);
  res.setHeader("accept-ranges", "bytes");
  if (req.method === "HEAD") {
    res.setHeader("content-length", size);
    return res.end();
  }
  const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (faixa && (faixa[1] || faixa[2])) {
    const inicio = faixa[1]
      ? Number(faixa[1])
      : Math.max(0, size - Number(faixa[2]));
    const fim =
      faixa[1] && faixa[2] ? Math.min(Number(faixa[2]), size - 1) : size - 1;
    if (inicio > fim) {
      res.statusCode = 416;
      res.setHeader("content-range", `bytes */${size}`);
      return res.end();
    }
    res.statusCode = 206;
    res.setHeader("content-range", `bytes ${inicio}-${fim}/${size}`);
    res.setHeader("content-length", fim - inicio + 1);
    return mandar(caminho, res, { start: inicio, end: fim });
  }
  res.setHeader("content-length", size);
  return mandar(caminho, res);
}

/** Traz o que a página só conhece pelo caminho. Um vídeo continua onde está, e um áudio ou uma imagem é copiado para o acervo. */
async function atenderArquivos(
  req: IncomingMessage,
  res: ServerResponse,
  nome: string,
) {
  const pedido = JSON.parse((await lerCorpo(req)).toString("utf8") || "{}");
  if (nome === "escolher")
    return responderJson(
      res,
      await escolherVideos(String(pedido.titulo ?? ""), !!pedido.varios),
    );
  if (nome !== "trazer" || !Array.isArray(pedido.caminhos))
    return responderJson(res, { erro: "formato" }, 400);
  const saida = [];
  for (const escrito of pedido.caminhos.map(String)) {
    const video = await caminhoCom(EXT_VIDEO, escrito),
      outro = video ? null : await caminhoCom(EXT_MATERIAL, escrito);
    if (video) saida.push({ caminho: video, falas: await falasDe(video) });
    else if (outro) {
      const arquivo = `${randomUUID()}${path.extname(outro).toLowerCase()}`;
      await copyFile(outro, path.join(MIDIA, arquivo));
      saida.push({ arquivo, nome: path.basename(outro) });
    } else saida.push({ recusado: path.basename(escrito) });
  }
  return responderJson(res, saida);
}
const LARGURA_MAXIMA = 4000;
/** "/api/pdf/arquivo.pdf" diz o tamanho das páginas; com "/texto", o que está escrito; com "/3", o desenho da página ou, com "?linhas", o lugar de cada linha dela. */
async function atenderPdf(
  req: IncomingMessage,
  res: ServerResponse,
  nome: string,
  parte: string | undefined,
  pedido: URLSearchParams,
) {
  const caminho = path.join(MIDIA, nome ?? "");
  if (
    !ARQUIVO.test(nome ?? "") ||
    !nome.endsWith(".pdf") ||
    !existsSync(caminho)
  )
    return responderJson(res, { erro: "ausente" }, 404);
  if (req.method === "POST" && parte === "fora") {
    execFile("xdg-open", [caminho], () => {});
    return responderJson(res, { ok: true });
  }
  if (req.method !== "GET")
    return responderJson(res, { erro: "não encontrado" }, 404);
  const pagina = Number(parte),
    // O arquivo nunca muda depois de entrar no acervo.
    guardar = () =>
      res.setHeader("cache-control", "private, max-age=31536000, immutable");
  try {
    if (parte === undefined)
      return responderJson(res, await paginasDoPdf(caminho));
    if (parte === "texto")
      return responderJson(res, await textoDoPdf(caminho, pedido.has("cru")));
    if (!Number.isInteger(pagina) || pagina < 1)
      return responderJson(res, { erro: "não encontrado" }, 404);
    if (pedido.has("linhas")) {
      const linhas = await textoDaPagina(caminho, pagina, res);
      guardar();
      return responderJson(res, linhas);
    }
    const largura = Math.round(Number(pedido.get("largura")) || 1200),
      desenho = await desenharPagina(
        caminho,
        pagina,
        Math.min(LARGURA_MAXIMA, Math.max(100, largura)),
        res,
      );
    guardar();
    res.setHeader("content-type", "image/png");
    res.end(desenho);
  } catch (erro) {
    if (!(erro instanceof ErroDoPdf)) throw erro;
    return responderJson(res, { erro: erro.motivo }, 422);
  }
}
/** O arquivo que um item de vídeo aponta. O endereço leva o id, e nunca o caminho. */
async function atenderVideo(
  req: IncomingMessage,
  res: ServerResponse,
  nome: string,
  parte: string | undefined,
) {
  if (!ID.test(nome ?? ""))
    return responderJson(res, { erro: "não encontrado" }, 404);
  const item = await readFile(arquivoDe(nome), "utf8").then(
      (texto) => JSON.parse(texto) as Item,
      () => null,
    ),
    caminho =
      item?.tipo === "video" &&
      (await caminhoCom(EXT_VIDEO, String(item.conteudo?.caminho ?? "")));
  if (!caminho) return responderJson(res, { erro: "ausente" }, 404);
  if (req.method === "POST" && parte === "fora") {
    execFile("xdg-open", [caminho], () => {});
    return responderJson(res, { ok: true });
  }
  if (req.method !== "GET" && req.method !== "HEAD")
    return responderJson(res, { erro: "não encontrado" }, 404);
  if (parte === "falas") return responderJson(res, await falasDe(caminho));
  return servirArquivo(caminho, MIME_DO_VIDEO, req, res);
}

/** Um arquivo que não pode ser lido interrompe só este pedido. */
function mandar(
  caminho: string,
  res: ServerResponse,
  faixa?: { start: number; end: number },
) {
  const leitura = createReadStream(caminho, faixa);
  // Avançar um vídeo larga o pedido anterior no meio.
  res.on("close", () => leitura.destroy());
  leitura
    .on("error", (erro) => {
      console.error(erro);
      if (res.headersSent) res.destroy();
      else {
        res.removeHeader("content-length");
        responderJson(res, { erro: "ilegível" }, 500);
      }
    })
    .pipe(res);
}

/** As fontes do Excalidraw saem da própria biblioteca, sem depender da internet. */
function fontes(url: URL, res: ServerResponse) {
  const arquivo = path.normalize(
    path.join(FONTES, decodeURIComponent(url.pathname.slice("/fonts/".length))),
  );
  if (
    !arquivo.startsWith(FONTES + path.sep) ||
    !arquivo.endsWith(".woff2") ||
    !existsSync(arquivo)
  ) {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader("content-type", "font/woff2");
  res.setHeader("cache-control", "max-age=86400");
  mandar(arquivo, res);
}

/** As fontes instaladas que têm as letras do português. Sem o fontconfig, a lista vem vazia. */
const familias = (filtro: string) =>
  new Promise<string[]>((pronto) => {
    execFile(
      "fc-list",
      ["--format", "%{family[0]}\n", filtro],
      { timeout: 5000, maxBuffer: 4 << 20 },
      (erro, saida) =>
        pronto(
          erro
            ? []
            : [
                ...new Set(
                  saida
                    .split("\n")
                    .map((x) => x.trim())
                    .filter(
                      (x) => x && !/^(D050000L|Standard Symbols)/.test(x),
                    ),
                ),
              ].sort((a, b) => a.localeCompare(b, "pt")),
        ),
    );
  });

export function servidorDeDados(): Plugin {
  const instalar = async (rotas: {
    use: (
      f: (
        req: IncomingMessage,
        res: ServerResponse,
        seguir: () => void,
      ) => void,
    ) => void;
  }) => {
    await prepararPastas();
    copiarTodoDia(RAIZ, (tarefa) => enfileirar("acervo", tarefa));
    rotas.use((req, res, seguir) => {
      const url = new URL(req.url ?? "/", "http://local");
      if (url.pathname.startsWith("/fonts/")) return void fontes(url, res);
      if (!url.pathname.startsWith("/api/")) return seguir();
      atenderPedido(req, res, url).catch((erro) => {
        console.error(erro);
        if (!res.headersSent)
          responderJson(res, { erro: String(erro.message ?? erro) }, 500);
      });
    });
  };
  return {
    name: "notas-dados",
    configureServer: (servidor) => instalar(servidor.middlewares),
    configurePreviewServer: (servidor) => instalar(servidor.middlewares),
  };
}
