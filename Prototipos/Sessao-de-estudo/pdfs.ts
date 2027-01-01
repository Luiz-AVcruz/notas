// As páginas de um PDF, desenhadas pelo poppler do sistema a cada pedido. O arquivo fica no acervo e nunca é mudado.
import { execFile } from "node:child_process";
import type { ServerResponse } from "node:http";

/** O que não deu certo, para a página dizer. */
type Falha = "sem-poppler" | "senha" | "ilegivel";
export class ErroDoPdf extends Error {
  constructor(
    readonly motivo: Falha,
    readonly semOpcao = false,
  ) {
    super(motivo);
  }
}
const DE_UMA_VEZ = 3;
/** Com que código o poppler sai quando não conhece uma opção. */
const OPCAO_DESCONHECIDA = 99;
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
          const { code } = erro as { code?: unknown };
          falha(
            new ErroDoPdf(
              code === "ENOENT"
                ? "sem-poppler"
                : /password/i.test(avisos.toString())
                  ? "senha"
                  : "ilegivel",
              code === OPCAO_DESCONHECIDA,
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

type Pagina = [largura: number, altura: number, giro: number];
async function medirPaginas(
  caminho: string,
  de: number,
  ate: number,
  res?: ServerResponse,
) {
  const dito = (
      await rodar("pdfinfo", ["-f", `${de}`, "-l", `${ate}`, caminho], res)
    ).toString("latin1"),
    paginas: Pagina[] = [];
  for (const [, n, l, a] of dito.matchAll(
    /^Page\s+(\d+) size:\s+([\d.]+) x ([\d.]+)/gm,
  ))
    paginas[Number(n) - de] = [Number(l), Number(a), 0];
  for (const [, n, giro] of dito.matchAll(/^Page\s+(\d+) rot:\s+(\d+)/gm)) {
    const p = paginas[Number(n) - de];
    if (!p) continue;
    p[2] = Number(giro) % 360;
    if (p[2] % 180) [p[0], p[1]] = [p[1], p[0]];
  }
  if (!paginas.length) throw new ErroDoPdf("ilegivel");
  return paginas;
}
/** Largura e altura de cada página, em pontos e já giradas. */
export const paginasDoPdf = async (caminho: string) =>
  (await medirPaginas(caminho, 1, 100_000)).map(([l, a]) => [l, a]);
// Desenha em menos da metade do tempo, mas o poppler 26.01 ainda não tem.
let compressao = ["-pngcompression", "1"];
export async function desenharPagina(
  caminho: string,
  pagina: number,
  largura: number,
  res: ServerResponse,
) {
  const desenhar = () =>
    rodar(
      "pdftoppm",
      [
        ...["-f", `${pagina}`, "-l", `${pagina}`, "-cropbox"],
        ...["-scale-to-x", `${largura}`, "-scale-to-y", "-1"],
        ...["-png", ...compressao, caminho],
      ],
      res,
    );
  try {
    return await desenhar();
  } catch (e) {
    if (!(e instanceof ErroDoPdf && e.semOpcao)) throw e;
    compressao = [];
    return desenhar();
  }
}
/** O texto inteiro, uma página em cada posição. Para a busca, com as palavras partidas já juntas. "cru" deixa cada linha como está. */
export const textoDoPdf = async (caminho: string, cru = false) =>
  (
    await rodar("pdftotext", [
      ...(cru ? ["-raw"] : []),
      ...["-cropbox", "-enc", "UTF-8", caminho, "-"],
    ])
  )
    .toString("utf8")
    .split("\f")
    .slice(0, -1);

/** Esquerda, topo, largura e altura, em pontos, o que está escrito e quanto a linha está girada. */
export type LinhaDoPdf = [number, number, number, number, string, number];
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
/** O lado para o qual se lê a linha. A ordem das palavras diz. Com uma só, vale o giro da página. */
function giroDaLinha(caixa: number[], palavras: number[][], pagina: number) {
  const [x, y, x2, y2] = caixa,
    [a, b] = [palavras[0], palavras.at(-1)!],
    andou = (i: number) => (a === b ? 0 : b[i] - a[i]);
  if (y2 - y > (x2 - x) * 1.2)
    return (andou(1) || (pagina === 270 ? -1 : 1)) > 0 ? 90 : 270;
  return pagina === 180 && andou(0) <= 0 ? 180 : 0;
}
/** Onde está cada linha da página, para escolher e copiar por cima do desenho. */
export async function textoDaPagina(
  caminho: string,
  pagina: number,
  res: ServerResponse,
): Promise<CamadaDeTexto> {
  // O pdftotext dá as linhas já giradas, mas o tamanho da página sem girar.
  const [[largura, altura, giro]] = await medirPaginas(
      caminho,
      pagina,
      pagina,
      res,
    ),
    xml = (
      await rodar(
        "pdftotext",
        [
          ...["-f", `${pagina}`, "-l", `${pagina}`, "-cropbox"],
          ...["-bbox-layout", "-enc", "UTF-8", caminho, "-"],
        ],
        res,
      )
    ).toString("utf8");
  return {
    largura,
    altura,
    blocos: xml
      .split("<block ")
      .slice(1)
      .map((bloco) =>
        bloco
          .split("<line ")
          .slice(1)
          .map((linha): LinhaDoPdf => {
            const caixa = numeros(linha.slice(0, linha.indexOf(">"))),
              [x, y, x2, y2] = caixa,
              palavras = [...linha.matchAll(/<word ([^>]*)>([^<]*)<\/word>/g)],
              escrito = palavras
                .map((m) => m[2])
                .join(" ")
                .replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ENTIDADES[e]);
            return [
              x,
              y,
              x2 - x,
              y2 - y,
              escrito,
              palavras.length
                ? giroDaLinha(
                    caixa,
                    palavras.map((m) => numeros(m[1])),
                    giro,
                  )
                : 0,
            ];
          }),
      ),
  };
}
