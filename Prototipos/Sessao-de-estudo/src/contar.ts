// Quantas palavras e quantos caracteres há em alguns textos.
const palavrasEm = (x: string) =>
  x.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
export const contar = (
  textos: string[],
): [palavras: number, caracteres: number] =>
  textos.reduce<[number, number]>(
    ([p, c], x) => [p + palavrasEm(x), c + [...x].length],
    [0, 0],
  );
