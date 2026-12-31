// O que se pede de um PDF ao servidor, e o visor que está na frente, para os atalhos.
import {
  cabecalho,
  criar,
  estudo,
  gravarTudo,
  importarArquivo,
  itens,
  midiaLocal,
  podeAbrir,
  normalizar,
  type Item,
} from "./acervo";
import { avisarUsuario } from "./acoes";
import { t } from "./idiomas";
import { mudarZoom } from "./preferencias";
import type { CamadaDeTexto } from "../pdfs";

export type { CamadaDeTexto, LinhaDoPdf } from "../pdfs";
export type Tamanho = [largura: number, altura: number];

const PASSOS_DE_LARGURA = [400, 700, 1000, 1400, 1900, 2600, 3600];
/** Em degraus, para mudar um pouco o tamanho não pedir outro desenho. */
export const enderecoDaPagina = (
  arquivo: string,
  pagina: number,
  largura: number,
) => {
  const pontos = largura * devicePixelRatio,
    degrau = PASSOS_DE_LARGURA.find((x) => x >= pontos) ?? 3600;
  return `/api/pdf/${arquivo}/${pagina}?largura=${degrau}`;
};
const pedir = async <T>(resto: string): Promise<T> => {
  const r = await fetch(`/api/pdf/${resto}`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro);
  return r.json();
};
export async function lerPdf(arquivo: string): Promise<Tamanho[]> {
  // Recém-adicionado, ele ainda está a caminho do disco.
  if (midiaLocal(arquivo)) await gravarTudo();
  return pedir(arquivo);
}
const quantasPaginas = new Map<string, number | null>();
/** Quantas páginas o PDF tem, se já se sabe. Se não, pergunta e avisa quando souber. Nulo é um PDF que não dá para ler. */
export function contarPaginas(arquivo: string, aoSaber: () => void) {
  if (!quantasPaginas.has(arquivo))
    void lerPdf(arquivo)
      .then(
        (p) => quantasPaginas.set(arquivo, p.length),
        () => quantasPaginas.set(arquivo, null),
      )
      .then(aoSaber);
  return quantasPaginas.get(arquivo);
}
export const lerLinhas = (arquivo: string, pagina: number) =>
  pedir<CamadaDeTexto>(`${arquivo}/${pagina}?linhas=2`);
export const lerTexto = (arquivo: string) =>
  pedir<string[]>(`${arquivo}/texto`);

const PALAVRA = /\p{L}+(?:-\p{L}+)*/gu;
/** As palavras do PDF como estão escritas, sem juntar as que uma quebra de linha partiu. */
export const lerPalavras = async (arquivo: string) =>
  new Set(
    (await pedir<string[]>(`${arquivo}/texto?cru`)).flatMap(
      (p) => p.toLowerCase().match(PALAVRA) ?? [],
    ),
  );
/** Junta duas linhas do mesmo parágrafo. O hífen no fim da linha pode ser da palavra, como em guarda-chuva, e só sai se o resto do PDF mostrar que não é. */
export function juntarLinhas(a: string, b: string, palavras: Set<string>) {
  if (!a) return b;
  const comeco = /(\p{L}+(?:-\p{L}+)*)([-\u00ad\u2010])$/u.exec(a),
    resto = /^\p{Ll}+/u.exec(b)?.[0];
  if (!comeco || !resto) return `${a} ${b}`;
  const [, antes, sinal] = comeco,
    p = antes.toLowerCase(),
    inteira = p + resto;
  if (sinal === "\u00ad") return a.slice(0, -1) + b;
  const partida =
    !palavras.has(`${p}-${resto}`) &&
    // Vale outra forma da mesma palavra, como "acorde" para "acordes".
    [...palavras].some(
      (w) =>
        w.length > p.length + 1 &&
        (inteira.startsWith(w) || w.startsWith(inteira)),
    );
  return (partida ? a.slice(0, -1) : a) + b;
}
export const abrirPdfFora = (id: string) =>
  fetch(`/api/pdf/${itens.get(id)!.conteudo.arquivo}/fora`, {
    method: "POST",
    headers: cabecalho(),
  }).then(
    (r) => {
      if (!r.ok) avisarUsuario(t("Não foi possível ler os arquivos."));
    },
    () => avisarUsuario(t("Não foi possível ler os arquivos.")),
  );
export const importarPdfs = (arquivos: File[], pasta?: string): Item[] =>
  arquivos.flatMap(
    (f) =>
      importarArquivo(
        f,
        pasta === undefined ? undefined : { [estudo().id]: pasta },
      ) ?? [],
  );
export const pdfDoArquivo = (arquivo: string, nome: string) =>
  criar("pdf", nome, { arquivo });

/** Sem acento, sem maiúscula e com um espaço só. "de" diz de que letra veio cada uma. */
export function planificar(texto: string): { plano: string; de: number[] } {
  let plano = "";
  const de: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    const c = /\s/.test(texto[i])
      ? " "
      : normalizar(texto[i].normalize("NFKC"));
    if (c === " " && (!plano || plano.endsWith(" "))) continue;
    plano += c;
    for (let k = 0; k < c.length; k++) de.push(i);
  }
  return { plano, de };
}
/** Onde começa cada vez que "q" aparece. */
export function ocorrencias(plano: string, q: string): number[] {
  const saida: number[] = [];
  if (q)
    for (let i = plano.indexOf(q); i >= 0; i = plano.indexOf(q, i + q.length))
      saida.push(i);
  return saida;
}

export interface Visor {
  localizar: () => void;
  zoom: (sentido: -1 | 0 | 1) => void;
  /** O leitor do sistema também é quem imprime. */ abrirFora: () => void;
}
export const visores = new Map<string, Visor>();
/** O PDF em que se está, se for um PDF. */
export const visorAtivo = (): Visor | undefined => {
  const { abertas, ativa } = estudo();
  return visores.get(abertas.filter(podeAbrir)[ativa]);
};
/** Vale para o PDF em que se está ou, fora dele, para as notas. */
export const zoomDaPagina = (sentido: -1 | 0 | 1) => {
  const visor = visorAtivo();
  if (visor) visor.zoom(sentido);
  else mudarZoom(sentido);
};
