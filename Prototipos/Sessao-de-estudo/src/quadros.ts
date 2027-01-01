// O quadro livre: uma página sem linhas, com desenho, texto e cartões das notas, áudios, vídeos e imagens.
import { t } from "./idiomas";
import {
  criar,
  enderecoDoCartao,
  enderecoDe,
  estudo,
  itens,
  novoId,
  type Item,
} from "./acervo";

export const criarQuadro = (pasta?: string): Item =>
  pasta === undefined
    ? criar("quadro", t("Quadro sem título"), { elementos: [] })
    : criar(
        "quadro",
        t("Quadro sem título"),
        { elementos: [] },
        {
          [estudo().id]: pasta,
        },
      );

const MEDIDAS = {
  nota: [300, 210],
  quadro: [300, 210],
  pdf: [260, 370],
  audio: [300, 92],
  video: [400, 262],
} as const;
const MAIOR_IMAGEM = 420,
  VAO = 24;
const medirImagem = (i: Item) =>
  new Promise<[number, number]>((pronto) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(
        1,
        MAIOR_IMAGEM / Math.max(img.naturalWidth, img.naturalHeight),
      );
      pronto([img.naturalWidth * k, img.naturalHeight * k]);
    };
    img.onerror = () => pronto([MAIOR_IMAGEM, MAIOR_IMAGEM * 0.7]);
    img.src = enderecoDe(i.conteudo.arquivo);
  });
/** Os elementos que mostram estes itens, em fila a partir do ponto. Faltam os valores comuns, que o Excalidraw completa. */
export async function elementosPara(ids: string[], x: number, y: number) {
  const saida: any[] = [];
  for (const id of ids) {
    const i = itens.get(id);
    if (!i) continue;
    const imagem = i.tipo === "imagem",
      [width, height] =
        i.tipo === "imagem" ? await medirImagem(i) : MEDIDAS[i.tipo];
    saida.push({
      id: novoId(),
      type: imagem ? "image" : "embeddable",
      x,
      y,
      width,
      height,
      strokeColor: "transparent",
      backgroundColor: "transparent",
      strokeWidth: 1,
      roughness: 0,
      ...(imagem
        ? { fileId: id, status: "saved", scale: [1, 1] }
        : { link: enderecoDoCartao(id) }),
    });
    x += width + VAO;
  }
  return saida;
}
const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};
/** As imagens continuam no acervo. O Excalidraw recebe só o endereço delas. */
export const arquivoDaImagem = (id: string) => {
  const arquivo: string | undefined = itens.get(id)?.conteudo.arquivo;
  return (
    arquivo && {
      id,
      mimeType: MIME[arquivo.split(".").at(-1)!] ?? "image/png",
      dataURL: enderecoDe(arquivo),
      created: 0,
    }
  );
};

/** Troca os elementos de "de" pelos de "para". O que se desenhou, mudou ou apagou desde "de" continua como está. */
export function voltarElementos(agora: any[], de: any[], para: any[]): any[] {
  const porId = (l: any[]) => new Map(l.map((e) => [e.id, e])),
    [a, d, p] = [agora, de, para].map(porId),
    // O Excalidraw mexe nestes campos por conta própria ao receber a cena.
    marca = ({ version, versionNonce, updated, index, ...e }: any) =>
      JSON.stringify(e, Object.keys(e).sort()),
    mudou = (e: any) => {
      const antes = d.get(e.id);
      return (
        !antes || (antes.version !== e.version && marca(antes) !== marca(e))
      );
    };
  return [
    ...para.flatMap((e) => {
      const x = a.get(e.id);
      if (x) return [mudou(x) ? x : e];
      return d.has(e.id) ? [] : [e];
    }),
    ...agora.filter((e) => !p.has(e.id) && mudou(e)),
  ];
}
