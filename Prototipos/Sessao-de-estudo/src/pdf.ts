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
const quantasPaginas = new Map<string, number | undefined>();
/** Quantas páginas o PDF tem, se já se sabe. Se não, pergunta e avisa quando souber. Se a leitura falhar, quem ainda precisar pergunta de novo. */
export function contarPaginas(arquivo: string, aoSaber: () => void) {
  if (!quantasPaginas.has(arquivo)) {
    quantasPaginas.set(arquivo, undefined);
    void lerPdf(arquivo).then(
      (p) => {
        quantasPaginas.set(arquivo, p.length);
        aoSaber();
      },
      () => {
        quantasPaginas.delete(arquivo);
        setTimeout(aoSaber, 2000);
      },
    );
  }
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
/** Começos que quase sempre levam hífen. */
const COM_HIFEN =
    /^(além|aquém|bem|ex|gr[aã]o?|guarda|não|pós|pré|pró|recém|vice|self)$/,
  /** Estes só o levam antes de vogal ou h, em que a sílaba nunca se partiria. Antes de consoante há maldade e subsolo. */
  COM_HIFEN_ANTES_DE_VOGAL = /^(mal|sub|super|hiper|inter|circum|pan)$/;
const PRONOME = /^(me|te|se|lhes?|l[oa]s?|n[oa]s?|vos|[oa]s?)$/;
/** O hífen do fim da linha é da palavra, como em guarda-chuva e tornar-se, ou só da quebra, como em acor-des? Na dúvida é da quebra, que é muito mais comum. */
function hifenDaPalavra(p: string, resto: string, palavras: Set<string>) {
  if (palavras.has(`${p}-${resto}`)) return true;
  const inteira = p + resto,
    ultima = p.split("-").at(-1)!;
  if (
    // Vale outra forma da mesma palavra, como "acorde" para "acordes".
    [...palavras].some(
      (w) =>
        w.length > p.length + 1 &&
        (inteira.startsWith(w) || w.startsWith(inteira)),
    )
  )
    return false;
  if (COM_HIFEN.test(ultima) || resto === "feira" || resto === "feiras")
    return true;
  if (
    COM_HIFEN_ANTES_DE_VOGAL.test(ultima) &&
    /^[aeiouáéíóúâêôãõh]/.test(resto)
  )
    return true;
  if (PRONOME.test(resto))
    return palavras.has(ultima) || /..([aei]r|[aeo]m|[áêéôí])$/.test(ultima);
  return (
    Math.min(ultima.length, resto.length) > 3 &&
    palavras.has(ultima) &&
    palavras.has(resto)
  );
}
/** Junta duas linhas do mesmo parágrafo. */
export function juntarLinhas(a: string, b: string, palavras: Set<string>) {
  if (!a) return b;
  const comeco = /(\p{L}+(?:-\p{L}+)*)([-\u00ad\u2010])$/u.exec(a),
    resto = /^\p{Ll}+/u.exec(b)?.[0];
  if (!comeco || !resto) return `${a} ${b}`;
  const [, antes, sinal] = comeco,
    fica =
      sinal !== "\u00ad" &&
      hifenDaPalavra(antes.toLowerCase(), resto, palavras);
  return (fica ? a : a.slice(0, -1)) + b;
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

/** Sem acento, sem maiúscula, com um espaço só e sem os hífens de dentro das palavras, que a quebra de linha confunde. "de" diz de que letra veio cada uma. */
export function planificar(texto: string): { plano: string; de: number[] } {
  let plano = "";
  const de: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    if (
      /[-\u00ad\u2010]/.test(texto[i]) &&
      /\p{L}/u.test(texto[i - 1] ?? "") &&
      /\p{L}/u.test(texto[i + 1] ?? "a")
    )
      continue;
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
