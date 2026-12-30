// Arquivos que chegam pelo caminho, e não pelo conteúdo: escolhidos na janela do sistema, soltos na janela do Notas ou colados como texto.
import { t } from "./idiomas";
import {
  alterar,
  cabecalho,
  criar,
  EXT_AUDIO,
  itens,
  type Item,
} from "./acervo";
import { avisarUsuario } from "./acoes";
import { soltarReprodutor } from "./reprodutor";
import { som, pausar } from "./som";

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
      : t("“{0}” não é compatível. Use áudio, imagem ou vídeo.", nome),
  );

/** Um caminho escrito inteiro, como o que o gerenciador de arquivos copia. */
export const pareceCaminho = (texto: string) =>
  /^(file:\/\/)?\/[^\n]+\.(mp4|m4v|mov|mkv|webm|ogv|avi)$/i.test(texto);

/** O mesmo vídeo em várias notas é um item só, e as marcas de tempo de todas valem para ele. */
export async function trazerArquivos(caminhos: string[]): Promise<Item[]> {
  let trazidos: Trazido[];
  try {
    trazidos = await pedirJson("/api/arquivos/trazer", { caminhos });
  } catch {
    avisarUsuario(t("Não foi possível ler os arquivos."));
    return [];
  }
  return trazidos.flatMap((x) => {
    if ("recusado" in x) {
      avisarUsuario(
        t("“{0}” não é compatível. Use áudio, imagem ou vídeo.", x.recusado),
      );
      return [];
    }
    if ("arquivo" in x)
      return [
        criar(
          EXT_AUDIO.test(x.arquivo) ? "audio" : "imagem",
          semExtensao(x.nome),
          { arquivo: x.arquivo },
        ),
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
  aonde.forEach(({ i }, k) => {
    const x = achados[k];
    if (!x || !("caminho" in x) || (k && "caminho" in antigos[k])) return;
    if (som.ler().audio === i.id) pausar();
    soltarReprodutor(i.id);
    alterar(i.id, {
      conteudo: {
        ...i.conteudo,
        caminho: x.caminho,
        ...(x.falas.length ? { falas: x.falas } : {}),
      },
    });
  });
}
export const abrirForaDoNotas = (id: string) =>
  enviar(`/api/video/${id}/fora`).then(
    (r) => {
      if (!r.ok) avisarUsuario(t("O vídeo não está mais no lugar."));
    },
    () => {},
  );

export interface ArquivosSoltos {
  caminhos: string[];
  x: number;
  y: number;
}
export const SOLTOU = "notas:soltou";
export const soltarNaJanela = (caminhos: string[], x: number, y: number) =>
  dispatchEvent(
    new CustomEvent<ArquivosSoltos>(SOLTOU, { detail: { caminhos, x, y } }),
  );
