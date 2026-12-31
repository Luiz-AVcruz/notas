// As páginas de um PDF, desenhadas pelo poppler do sistema a cada pedido. O arquivo fica no acervo e nunca é mudado.
import { execFile } from "node:child_process";
import type { ServerResponse } from "node:http";

/** O que não deu certo, para a página dizer. */
type Falha = "sem-poppler" | "senha" | "ilegivel";
export class ErroDoPdf extends Error {
  constructor(readonly motivo: Falha) {
    super(motivo);
  }
}
const DE_UMA_VEZ = 3;
let correndo = 0;
const espera: (() => void)[] = [];
/** Rolar depressa pede muitas páginas. Poucas são desenhadas por vez, e as que já saíram da tela nem começam. */
async function rodar(
  programa: string,
  args: string[],
  res?: ServerResponse,
): Promise<Buffer> {
  if (correndo >= DE_UMA_VEZ) await new Promise<void>((r) => espera.push(r));
  else correndo++;
  try {
    if (res?.destroyed) throw new ErroDoPdf("ilegivel");
    return await new Promise<Buffer>((pronto, falha) => {
      execFile(
        programa,
        args,
        { encoding: "buffer", maxBuffer: 1 << 28, timeout: 60_000 },
        (erro, saida, avisos) => {
          if (!erro) return pronto(saida);
          falha(
            new ErroDoPdf(
              (erro as { code?: unknown }).code === "ENOENT"
                ? "sem-poppler"
                : /password/i.test(avisos.toString())
                  ? "senha"
                  : "ilegivel",
            ),
          );
        },
      );
    });
  } finally {
    // A vez passa direto para o próximo, sem abrir uma vaga no meio.
    const proximo = espera.shift();
    if (proximo) proximo();
    else correndo--;
  }
}

/** Largura e altura de cada página, em pontos e já giradas. */
export async function paginasDoPdf(
  caminho: string,
): Promise<[number, number][]> {
  const dito = (
      await rodar("pdfinfo", ["-f", "1", "-l", "100000", caminho])
    ).toString("latin1"),
    paginas: [number, number][] = [];
  for (const [, n, l, a] of dito.matchAll(
    /^Page\s+(\d+) size:\s+([\d.]+) x ([\d.]+)/gm,
  ))
    paginas[Number(n) - 1] = [Number(l), Number(a)];
  for (const [, n, giro] of dito.matchAll(/^Page\s+(\d+) rot:\s+(\d+)/gm))
    if (Number(giro) % 180) paginas[Number(n) - 1]?.reverse();
  if (!paginas.length) throw new ErroDoPdf("ilegivel");
  return paginas;
}
export const desenharPagina = (
  caminho: string,
  pagina: number,
  largura: number,
  res: ServerResponse,
) =>
  rodar(
    "pdftoppm",
    [
      ...["-f", `${pagina}`, "-l", `${pagina}`, "-cropbox"],
      ...["-scale-to-x", `${largura}`, "-scale-to-y", "-1"],
      ...["-png", "-pngcompression", "1", caminho],
    ],
    res,
  );
/** O texto inteiro, uma página em cada posição, para a busca. */
export const textoDoPdf = async (caminho: string) =>
  (await rodar("pdftotext", ["-cropbox", "-enc", "UTF-8", caminho, "-"]))
    .toString("utf8")
    .split("\f")
    .slice(0, -1);

/** Esquerda, topo, largura e altura, em pontos, e o que está escrito. */
export type LinhaDoPdf = [number, number, number, number, string];
export interface CamadaDeTexto {
  largura: number;
  altura: number;
  /** Cada parágrafo e as linhas dele. */
  blocos: LinhaDoPdf[][];
}
const ENTIDADES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
};
const numeros = (s: string) => {
  const de = (nome: string) =>
    Number(new RegExp(`${nome}="([-\\d.]+)"`).exec(s)?.[1] ?? 0);
  return [de("xMin"), de("yMin"), de("xMax"), de("yMax")];
};
/** Onde está cada linha da página, para escolher e copiar por cima do desenho. */
export async function textoDaPagina(
  caminho: string,
  pagina: number,
  res: ServerResponse,
): Promise<CamadaDeTexto> {
  const xml = (
      await rodar(
        "pdftotext",
        [
          ...["-f", `${pagina}`, "-l", `${pagina}`, "-cropbox"],
          ...["-bbox-layout", "-enc", "UTF-8", caminho, "-"],
        ],
        res,
      )
    ).toString("utf8"),
    tamanho = /<page width="([\d.]+)" height="([\d.]+)"/.exec(xml);
  return {
    largura: Number(tamanho?.[1] ?? 1),
    altura: Number(tamanho?.[2] ?? 1),
    blocos: xml
      .split("<block ")
      .slice(1)
      .map((bloco) =>
        bloco
          .split("<line ")
          .slice(1)
          .map((linha): LinhaDoPdf => {
            const [x, y, x2, y2] = numeros(linha),
              escrito = [...linha.matchAll(/<word [^>]*>([^<]*)<\/word>/g)]
                .map((m) => m[1])
                .join(" ")
                .replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ENTIDADES[e]);
            return [x, y, x2 - x, y2 - y, escrito];
          }),
      ),
  };
}
