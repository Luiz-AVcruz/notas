// Arquivos que chegam pelo caminho, e não pelo conteúdo: escolhidos na janela do sistema, soltos na janela do Notas ou colados como texto.
import { t } from "./idiomas";
import {
  alterar,
  cabecalho,
  criar,
  tipoDoArquivo,
  itens,
  type Item,
} from "./acervo";
import { acoes, avisarUsuario } from "./acoes";
import { soltarReprodutor } from "./reprodutor";
import { som, pausar, posicao, tocar } from "./som";

export type Fala = [inicio: number, fim: number, texto: string];
type Trazido =
  | { caminho: string; falas: Fala[] }
  | { arquivo: string; nome: string }
  | { recusado: string };

const enviar = (caminho: string, corpo: unknown = {}) =>
  fetch(caminho, {
    method: "POST",
    headers: cabecalho(),
    body: JSON.stringify(corpo),
  });
const pedirJson = async <T>(caminho: string, corpo: unknown): Promise<T> => {
  const r = await enviar(caminho, corpo);
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};
export const nomeDoArquivo = (caminho: string) =>
  caminho.slice(caminho.lastIndexOf("/") + 1);
export const pastaDoArquivo = (caminho: string) =>
  caminho.slice(0, caminho.lastIndexOf("/"));
const semExtensao = (nome: string) => nome.replace(/\.[^.]+$/, "");

/** O navegador entrega um vídeo solto na página sem dizer de onde veio, e copiá-lo encheria o acervo. */
export const recusarArquivo = (nome: string) =>
  avisarUsuario(
    /\.(mp4|m4v|mov|mkv|ogv|avi)$/i.test(nome)
      ? t("Para adicionar “{0}”, use Inserir › Vídeo.", nome)
      : t("“{0}” não é compatível. Use áudio, imagem, vídeo ou PDF.", nome),
  );

/** Um caminho escrito inteiro, como o que o gerenciador de arquivos copia. */
export const pareceCaminho = (texto: string) =>
  /^(file:\/\/)?\/[^\n]+\.(mp4|m4v|mov|mkv|webm|ogv|avi)$/i.test(texto);

/** O mesmo vídeo em várias notas é um item só, e as marcas de tempo de todas valem para ele. */
export async function trazerArquivos(soltos: string[]): Promise<Item[]> {
  // Um link arrastado do navegador chega pelo mesmo caminho.
  const codigos = soltos.map(codigoDoYouTube),
    caminhos = soltos.filter((_, i) => !codigos[i]),
    doYouTube = codigos.flatMap((c) => (c ? [itemDoYouTube(c)] : []));
  if (!caminhos.length) return doYouTube;
  let trazidos: Trazido[];
  try {
    trazidos = await pedirJson("/api/arquivos/trazer", { caminhos });
  } catch {
    avisarUsuario(t("Não foi possível ler os arquivos."));
    return [];
  }
  const doDisco = trazidos.flatMap((x) => {
    if ("recusado" in x) {
      avisarUsuario(
        t(
          "“{0}” não é compatível. Use áudio, imagem, vídeo ou PDF.",
          x.recusado,
        ),
      );
      return [];
    }
    if ("arquivo" in x)
      return [
        criar(tipoDoArquivo(x.arquivo), semExtensao(x.nome), {
          arquivo: x.arquivo,
        }),
      ];
    const igual = [...itens.values()].find(
      (i) => i.tipo === "video" && i.conteudo.caminho === x.caminho,
    );
    return [
      igual ??
        criar("video", semExtensao(nomeDoArquivo(x.caminho)), {
          caminho: x.caminho,
          ...(x.falas.length ? { falas: x.falas } : {}),
        }),
    ];
  });
  return [...doYouTube, ...doDisco];
}
const escolher = (titulo: string, varios: boolean) =>
  pedirJson<string[]>("/api/arquivos/escolher", { titulo, varios }).catch(
    () => {
      avisarUsuario(t("Não foi possível abrir a janela de arquivos."));
      return [];
    },
  );
export const escolherVideos = async () => {
  const caminhos = await escolher(t("Escolher vídeos"), true);
  return caminhos.length ? trazerArquivos(caminhos) : [];
};

/** Aponta o item para onde o vídeo está agora. Os outros da mesma pasta que também sumiram vão junto, se estiverem na nova. */
export async function localizarVideo(id: string) {
  const [novo] = await escolher(
    t("Localizar “{0}”", itens.get(id)!.titulo),
    false,
  );
  const item = itens.get(id);
  if (!novo || !item) return;
  const de = pastaDoArquivo(item.conteudo.caminho),
    para = pastaDoArquivo(novo);
  const vizinhos = [...itens.values()].filter(
    (i) =>
      i.id !== id &&
      i.tipo === "video" &&
      de !== para &&
      i.conteudo.caminho?.startsWith(`${de}/`),
  );
  const aonde = [
    { i: item, caminho: novo },
    ...vizinhos.map((i) => ({
      i,
      caminho: para + i.conteudo.caminho.slice(de.length),
    })),
  ];
  const [achados, antigos] = await Promise.all([
    pedirJson<Trazido[]>("/api/arquivos/trazer", {
      caminhos: aonde.map((x) => x.caminho),
    }),
    pedirJson<Trazido[]>("/api/arquivos/trazer", {
      caminhos: aonde.map((x) => x.i.conteudo.caminho),
    }),
  ]).catch(() => [[], []] as Trazido[][]);
  const juntos: Item[] = [];
  aonde.forEach(({ i }, k) => {
    const x = achados[k];
    if (!x || !("caminho" in x) || (k && "caminho" in antigos[k])) return;
    // Outro vídeo pode ter o mesmo nome. A legenda que se tinha é o que dá para comparar.
    if (k && i.conteudo.falas && !iguais(i.conteudo.falas, x.falas)) return;
    if (som.ler().audio === i.id) pausar();
    soltarReprodutor(i.id);
    alterar(i.id, {
      conteudo: {
        ...i.conteudo,
        caminho: x.caminho,
        ...(x.falas.length ? { falas: x.falas } : {}),
      },
    });
    if (k) juntos.push(i);
  });
  if (juntos.length)
    avisarUsuario(
      t(
        "Também localizados na mesma pasta: {0}.",
        juntos.map((i) => i.titulo).join(", "),
      ),
      () => {
        for (const i of juntos) {
          soltarReprodutor(i.id);
          alterar(i.id, { conteudo: i.conteudo });
        }
      },
    );
}
const iguais = (a: Fala[], b: Fala[]) =>
  JSON.stringify(a) === JSON.stringify(b);
export const abrirForaDoNotas = (id: string) =>
  enviar(`/api/video/${id}/fora`).then(
    (r) => {
      if (!r.ok) avisarUsuario(t("O vídeo não está mais no lugar."));
    },
    () => {},
  );

/** O código de um vídeo, em qualquer das formas de endereço que o YouTube usa. */
export function codigoDoYouTube(endereco: string): string | null {
  let u: URL;
  try {
    u = new URL(endereco);
  } catch {
    return null;
  }
  const casa = u.hostname.replace(/^(www|m|music)\./, "");
  const codigo =
    casa === "youtu.be"
      ? u.pathname.slice(1)
      : casa === "youtube.com" || casa === "youtube-nocookie.com"
        ? (u.searchParams.get("v") ??
          /^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[1])
        : null;
  return codigo && /^[\w-]{11}$/.test(codigo) ? codigo : null;
}
export const itemDoYouTube = (youtube: string): Item =>
  [...itens.values()].find(
    (i) => i.tipo === "video" && i.conteudo.youtube === youtube,
  ) ?? criar("video", t("Vídeo do YouTube"), { youtube });
/** Sem lugar na nota, o vídeo toca na janela pequena, no canto. */
export const verNoCanto = (codigo: string) =>
  void tocar(itemDoYouTube(codigo).id);
export const abrirNoYouTube = (id: string) =>
  open(
    `https://www.youtube.com/watch?v=${itens.get(id)!.conteudo.youtube}&t=${Math.floor(posicao(id))}s`,
    "_blank",
    "noopener",
  );

export interface ArquivosSoltos {
  caminhos: string[];
  x: number;
  y: number;
}
export const SOLTOU = "notas:soltou";
/** A nota ou o quadro que fica com os arquivos cancela o aviso. */
export function soltarNaJanela(caminhos: string[], x: number, y: number) {
  const ninguem = dispatchEvent(
    new CustomEvent<ArquivosSoltos>(SOLTOU, {
      detail: { caminhos, x, y },
      cancelable: true,
    }),
  );
  if (!ninguem) return;
  // Um PDF tem página própria, então não precisa de uma nota que o receba.
  if (caminhos.every((c) => /\.pdf$/i.test(c)))
    void trazerArquivos(caminhos).then(([novo]) => {
      if (novo) acoes.abrir(novo.id, { como: "aba" });
    });
  else avisarUsuario(t("Solte o arquivo dentro de uma nota ou de um quadro."));
}
