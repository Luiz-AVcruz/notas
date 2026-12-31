// Traz notas de uma pasta do Obsidian para um espaço novo do protótipo. O cofre só é lido.
//   node trazer/trazer.mjs "<pasta>" "<nome do espaço>"            mostra o que viria, sem trazer nada
//   node trazer/trazer.mjs "<pasta>" "<nome do espaço>" --valer    traz para o protótipo, que precisa estar aberto
//   --abrir="<nota>" diz que nota o espaço mostra primeiro
// As pastas de dentro dela vêm com as notas. As notas da própria pasta ficam fora de qualquer uma.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  acharPorCaminho,
  converter,
  converterDesenho,
  nomeDe,
  NIVEL,
  novoId,
} from "./markdown.mjs";

const AUDIO = /\.(wav|mp3|flac|ogg|opus|m4a|webm)$/i,
  IMAGEM = /\.(png|jpe?g|webp|gif|avif)$/i;
/** O nome sai do próprio conteúdo. Repetir uma importação que parou grava por cima, em vez de deixar outra cópia. */
const nomeDoConteudo = (f, dados) =>
  createHash("sha256").update(dados).digest("hex").slice(0, 32) +
  path.extname(f).toLowerCase();
/** O Obsidian tira alguns sinais do título ao escrever o link. */
const semSinais = (s) =>
  s
    .replace(/[#|^[\]:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFC")
    .toLowerCase();
/** Marca, na nota convertida, cada título ou bloco que um link espera achar, e tira da lista os que achou. */
function ancorar(nota, faltam) {
  if (!faltam.size) return;
  const titulos = [],
    marcar = (no, chave) => {
      const id = faltam.get(chave);
      if (!id) return;
      faltam.delete(chave);
      no.content = no.content.map((f) => ({
        ...f,
        marks: [{ type: "ancora", attrs: { id } }, ...(f.marks ?? [])],
      }));
    };
  const percorrer = (no) => {
    const partes = no.content ?? [];
    if (!partes.some((f) => f.type === "text"))
      return partes.forEach(percorrer);
    const letras = partes
      .map((f) => f.text ?? f.attrs?.texto ?? "")
      .join("")
      .trim();
    if (no.type === "heading")
      titulos.push({
        no,
        nivel: no[NIVEL] ?? no.attrs.level,
        texto: semSinais(letras),
      });
    else marcar(no, /(?:^|\s)(\^[\w-]+)$/.exec(letras)?.[1] ?? "");
  };
  percorrer(nota);
  for (const chave of [...faltam.keys()]) {
    if (chave.startsWith("^")) continue;
    const i = acharPorCaminho(titulos, chave.split("#"));
    if (i >= 0) marcar(titulos[i].no, chave);
  }
}
/** Lê a pasta e devolve tudo convertido, sem gravar nada. */
export function preparar(pasta, estudo, abrir) {
  const nomes = new Map(),
    nomeDaMidia = (f) => {
      if (!nomes.has(f)) nomes.set(f, nomeDoConteudo(f, fs.readFileSync(f)));
      return nomes.get(f);
    };
  let cofre = path.resolve(pasta);
  while (!fs.existsSync(path.join(cofre, ".obsidian"))) {
    const acima = path.dirname(cofre);
    if (acima === cofre)
      throw Error("esta pasta não fica dentro de um cofre do Obsidian");
    cofre = acima;
  }
  const andar = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((f) =>
        f.name.startsWith(".")
          ? []
          : f.isDirectory()
            ? andar(path.join(d, f.name))
            : [path.join(d, f.name)],
      );
  const todos = andar(cofre),
    minhas = todos.filter(
      (f) => f.startsWith(path.resolve(pasta) + path.sep) && f.endsWith(".md"),
    ),
    avisos = [],
    notas = [],
    materiais = new Map(),
    pdfs = new Map(),
    idEstudo = novoId();
  const fichas = minhas.map((f) => {
    const r = path.relative(path.resolve(pasta), f).split(path.sep),
      s = fs.statSync(f);
    return {
      f,
      id: novoId(),
      titulo: nomeDe(path.basename(f)),
      desenho: f.endsWith(".excalidraw.md"),
      pasta: r.slice(0, -1).join("/"),
      criado: new Date(
        Math.min(s.birthtimeMs || s.mtimeMs, s.mtimeMs),
      ).toISOString(),
      alterado: s.mtime.toISOString(),
      origem: `${path.basename(cofre)}/${path.relative(cofre, f)}`,
    };
  });
  const partesDe = (f) => path.relative(cofre, path.dirname(f)).split(path.sep);
  /** Quantas pastas separam os dois. */
  const distancia = (a, b) => {
    const x = partesDe(a).filter(Boolean),
      y = partesDe(b).filter(Boolean);
    let iguais = 0;
    while (iguais < x.length && x[iguais] === y[iguais]) iguais++;
    return x.length + y.length - 2 * iguais;
  };
  /** Vale o caminho inteiro ou só o nome. Entre os que têm o mesmo nome, ganha o mais perto da nota, e "outros" conta os que sobraram. */
  const procurar = (lista, escrito, de) => {
    const plano = (x) => x.normalize("NFC").toLowerCase(),
      // "./" e "../" partem da pasta da nota.
      relativo = /^\.\.?\//.test(escrito),
      a = plano(
        relativo
          ? path.relative(cofre, path.resolve(path.dirname(de), escrito))
          : escrito.replace(/\\/g, "").replace(/^\//, ""),
      ),
      c = lista
        .map((f) => [f, plano(path.relative(cofre, f))])
        .filter(
          ([, r]) =>
            r === a ||
            r === a + ".md" ||
            (!relativo && (r.endsWith("/" + a) || r.endsWith("/" + a + ".md"))),
        ),
      exato = a.includes("/") && c.find(([, r]) => r === a || r === a + ".md");
    if (exato || c.length < 2) return { f: (exato || c[0])?.[0], outros: 0 };
    const perto = c
      .map(([f]) => [f, distancia(f, de)])
      .sort(
        ([f, x], [g, y]) => x - y || f.length - g.length || (f < g ? -1 : 1),
      );
    return { f: perto[0][0], outros: c.length - 1 };
  };
  const guardar = (mapa, f) => {
    if (!mapa.has(f)) mapa.set(f, novoId());
    return mapa.get(f);
  };
  /** Os títulos e blocos a que algum link leva, de cada nota. A âncora é posta depois, com todas já convertidas. */
  const pontos = new Map();
  const pontoDe = (x, ponto) => {
    const partes = ponto.split("#"),
      alvo = partes.at(-1).trim(),
      chave = alvo.startsWith("^")
        ? alvo
        : partes.map(semSinais).filter(Boolean).join("#");
    if (!pontos.has(x.id)) pontos.set(x.id, new Map());
    return guardar(pontos.get(x.id), chave);
  };
  /** Cada arquivo lido, para conferir na entrega que ainda é o mesmo. */
  const origens = [];
  for (const n of fichas) {
    const avisar = (o, onde) =>
      avisos.push({
        nota: n.titulo,
        o,
        onde: String(onde).replace(/\s+/g, " ").slice(0, 90),
      });
    const achar = (alvo, ponto) => {
      if (!alvo && ponto)
        return { nota: n.id, titulo: n.titulo, trecho: pontoDe(n, ponto) };
      const nota = procurar(minhas, alvo, n.f),
        x = nota.f && fichas.find((y) => y.f === nota.f),
        { f, outros } = x ? nota : procurar(todos, alvo, n.f);
      if (outros)
        avisar(
          "link para um nome que se repete, e que foi para o mais perto",
          `${alvo} → ${path.relative(cofre, f)}`,
        );
      if (x)
        return {
          nota: x.id,
          titulo: x.titulo,
          ...(ponto ? { trecho: pontoDe(x, ponto) } : {}),
        };
      if (!f || f.endsWith(".md")) return null;
      if (AUDIO.test(f) || IMAGEM.test(f))
        return { material: guardar(materiais, f) };
      if (!/\.pdf$/i.test(f)) return null;
      const pagina = /(?:^|&)page=(\d+)/.exec(ponto ?? "")?.[1];
      return {
        nota: guardar(pdfs, f),
        titulo: path.basename(f),
        soLink: true,
        ...(pagina ? { trecho: pagina } : {}),
      };
    };
    let propriedades;
    const dados = fs.readFileSync(n.f),
      fonte = dados.toString("utf8"),
      ajuda = {
        titulo: n.titulo,
        achar,
        avisar,
        propriedades: (p) => {
          propriedades = p;
        },
      };
    origens.push({ f: n.f, nome: nomeDoConteudo(n.f, dados) });
    let conteudo;
    if (n.desenho)
      try {
        conteudo = converterDesenho(fonte, ajuda);
      } catch (erro) {
        // Um desenho estragado não segura as outras notas. Fica o que está escrito em volta dele.
        avisar(
          "desenho que não deu para ler, e do qual ficou só o texto",
          erro.message,
        );
      }
    conteudo ??= converter(
      n.desenho
        ? fonte.replace(/```(compressed-json|json)\r?\n[\s\S]*?(\n```|$)/, "")
        : fonte,
      ajuda,
    );
    notas.push({
      id: n.id,
      tipo: "nota",
      titulo: n.titulo,
      criado: n.criado,
      alterado: n.alterado,
      conteudo,
      ...(propriedades && Object.keys(propriedades).length
        ? { propriedades }
        : {}),
      em: { [idEstudo]: n.pasta },
      origem: n.origem,
    });
  }
  for (const n of notas) {
    const faltam = new Map(pontos.get(n.id));
    ancorar(n.conteudo, faltam);
    for (const chave of faltam.keys())
      avisos.push({
        nota: n.titulo,
        o: "link para um título que não existe, e que leva só à nota",
        onde: chave,
      });
  }
  /** Fica na mesma pasta em que estava, se ela veio junto. */
  const pastaDoPdf = (f) => {
    const r = path.relative(path.resolve(pasta), path.dirname(f));
    return r.startsWith("..") ? "" : r.split(path.sep).join("/");
  };
  const agora = new Date().toISOString(),
    midia = [
      ...new Map(
        [...materiais.keys(), ...pdfs.keys()].map((f) => [nomeDaMidia(f), f]),
      ),
    ].map(([nome, f]) => ({ f, nome }));
  const itens = [
    ...notas,
    ...[...materiais, ...pdfs].map(([f, id]) => ({
      id,
      tipo: pdfs.has(f) ? "pdf" : AUDIO.test(f) ? "audio" : "imagem",
      titulo: path.basename(f).replace(/\.[^.]+$/, ""),
      criado: agora,
      alterado: agora,
      conteudo: { arquivo: nomeDaMidia(f) },
      em: { [idEstudo]: pdfs.has(f) ? pastaDoPdf(f) : "" },
      origem: `${path.basename(cofre)}/${path.relative(cofre, f)}`,
    })),
  ];
  return {
    itens,
    midia,
    origens: [...origens, ...[...nomes].map(([f, nome]) => ({ f, nome }))],
    avisos,
    estudo: {
      id: idEstudo,
      nome: estudo,
      proximo: "",
      alterado: agora,
      abertas: [notas.find((n) => n.titulo === abrir) ?? notas[0]]
        .filter(Boolean)
        .map((n) => n.id),
      ativa: 0,
      rolagem: {},
    },
  };
}
/** Entrega ao protótipo aberto, pelo mesmo caminho das janelas dele. Os arquivos vão antes. As notas e o espaço vão juntos, então ou chega tudo ou nada. */
export async function entregar(tudo, endereco) {
  const pedir = async (metodo, caminho, corpo, sessao) => {
    const r = await fetch(endereco + caminho, {
      method: metodo,
      headers: sessao ? { "x-notas": sessao } : {},
      body: corpo,
    });
    if (!r.ok)
      throw Error(`${metodo} ${caminho}: ${r.status} ${await r.text()}`);
    return r.json();
  };
  /** O que já está aqui e tem a ver com o que vem. Recusa o que não pode entrar. */
  const conferir = (antes) => {
    const espacos = new Set(antes.estudos.map((e) => e.id)),
      // Uma importação antiga que parou no meio deixou notas de um espaço que nunca chegou a existir.
      perdidas = antes.itens.filter((i) => {
        const em = Object.keys(i.em ?? {});
        return i.origem && em.length && !em.some((e) => espacos.has(e));
      }),
      daqui = new Map(
        antes.itens
          .filter((i) => i.origem && !perdidas.includes(i))
          .map((i) => [i.origem, i]),
      );
    if (antes.estudos.some((e) => e.nome === tudo.estudo.nome))
      throw Error(`já existe um espaço chamado “${tudo.estudo.nome}”`);
    const repetida = tudo.itens.find(
      (i) => i.tipo === "nota" && daqui.has(i.origem),
    );
    if (repetida) throw Error(`“${repetida.titulo}” já foi trazida antes`);
    return { perdidas, daqui };
  };
  // Ler o acervo para gravar tira a vez da janela aberta. Uma importação que vai ser recusada para antes disso.
  conferir(await pedir("GET", "/api/acervo?espiar"));
  const antes = await pedir("GET", "/api/acervo"),
    s = String(antes.sessao),
    { perdidas, daqui } = conferir(antes),
    vem = new Set(tudo.itens.map((i) => i.origem)),
    /** Os arquivos que outra pasta do cofre já trouxe: ficam sendo os mesmos, agora também neste espaço. */
    mesmos = new Map(),
    novos = [];
  for (const i of tudo.itens) {
    const ja = daqui.get(i.origem);
    if (
      i.tipo !== "nota" &&
      ja?.tipo === i.tipo &&
      ja.conteudo.arquivo === i.conteudo.arquivo
    )
      mesmos.set(i.id, {
        ...ja,
        // Sem lugar anotado, um item é do primeiro espaço, que fica no fim da lista.
        em: { ...(ja.em ?? { [antes.estudos.at(-1).id]: "" }), ...i.em },
      });
    else novos.push(i);
  }
  const trocar = (x) =>
      typeof x === "string"
        ? (mesmos.get(x)?.id ?? x)
        : Array.isArray(x)
          ? x.map(trocar)
          : x && typeof x === "object"
            ? Object.fromEntries(
                Object.entries(x).map(([k, v]) => [k, trocar(v)]),
              )
            : x,
    itens = [
      ...novos.map((i) =>
        mesmos.size && i.tipo === "nota"
          ? { ...i, conteudo: trocar(i.conteudo) }
          : i,
      ),
      ...mesmos.values(),
    ],
    usados = new Set(novos.map((i) => i.conteudo.arquivo));
  /** Se o arquivo que já devia estar no acervo está mesmo, e inteiro. */
  const chegou = async ({ f, nome }) => {
    const r = await fetch(`${endereco}/api/midia/${nome}`, { method: "HEAD" });
    return (
      r.ok && Number(r.headers.get("content-length")) === fs.statSync(f).size
    );
  };
  const lerDeNovo = ({ f, nome }) => {
    const dados = fs.existsSync(f) ? fs.readFileSync(f) : "";
    if (nomeDoConteudo(f, dados) !== nome)
      throw Error(
        `“${path.basename(f)}” mudou durante a importação. Rode de novo`,
      );
    return dados;
  };
  for (const m of tudo.midia) {
    // Com outro conteúdo, tomaria o lugar de um arquivo que outra nota já usa, ou a nota ficaria com o antigo.
    const dados = lerDeNovo(m);
    if (usados.has(m.nome) || !(await chegou(m)))
      await pedir("PUT", `/api/midia/${m.nome}`, dados, s);
  }
  for (const o of tudo.origens) lerDeNovo(o);
  await pedir(
    "PUT",
    "/api/lote?importar",
    JSON.stringify({
      itens,
      apagar: perdidas.filter((i) => vem.has(i.origem)).map((i) => i.id),
      estudos: [tudo.estudo, ...antes.estudos],
    }),
    s,
  );
}
if (process.argv[1] === import.meta.filename) {
  const [pasta, nome] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"));
  if (!pasta || !nome) {
    console.error(
      'uso: node trazer/trazer.mjs "<pasta>" "<nome do espaço>" [--valer]',
    );
    process.exit(1);
  }
  const tudo = preparar(
      pasta,
      nome,
      process.argv.find((a) => a.startsWith("--abrir="))?.slice(8),
    ),
    partes = Object.groupBy(
      tudo.itens.filter((i) => i.tipo === "nota"),
      (i) => Object.values(i.em)[0],
    ),
    conta = (t) => tudo.itens.filter((i) => i.tipo === t).length;
  const tem = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
  console.log(
    `${[tem(conta("nota"), "nota", "notas"), tem(conta("audio"), "áudio", "áudios"), tem(conta("imagem"), "imagem", "imagens"), tem(conta("pdf"), "PDF", "PDFs")].join(", ")} para o espaço “${nome}”`,
  );
  for (const [p, l] of Object.entries(partes))
    console.log(
      `  ${p || "fora das pastas"}: ${l.map((i) => i.titulo).join(", ")}`,
    );
  if (tudo.avisos.length) {
    console.log("O que muda na passagem:");
    for (const [o, l] of Object.entries(
      Object.groupBy(tudo.avisos, (a) => a.o),
    ))
      console.log(
        `  ${o}: ${l.length} (${[...new Set(l.map((a) => a.nota))].join(", ")})`,
      );
  }
  if (process.argv.includes("--valer")) {
    await entregar(
      tudo,
      `http://127.0.0.1:${Number(process.env.NOTAS_PORTA) || 5190}`,
    );
    console.log("Trazido. Recarregue a página do Notas (F5) para ver.");
  } else console.log("Nada foi trazido. Para trazer, repita com --valer.");
}
