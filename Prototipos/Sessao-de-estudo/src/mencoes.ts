// Notas que citam o título de outra sem link, e como transformar a citação em link.
import {
  itens,
  normalizar,
  referencias,
  trechos,
  type Item,
  type Trecho,
} from "./acervo";
import { esquema } from "./esquema";
import { agruparNumPasso, mudarPorFora, registrarAcao } from "./documentos";

/** Onde "q", já sem acentos, aparece como palavra inteira. Os números são do texto original. */
export function encontrarMencao(
  texto: string,
  q: string,
): [number, number] | null {
  const inicio: number[] = [],
    plano = [...texto].reduce<{ s: string; i: number }>(
      (a, l) => {
        const n = normalizar(l) || l;
        for (let k = 0; k < n.length; k++) inicio.push(a.i);
        return { s: a.s + n, i: a.i + l.length };
      },
      { s: "", i: 0 },
    ).s;
  const letra = (c?: string) => !!c && /[\p{L}\p{N}]/u.test(c);
  for (let k = plano.indexOf(q); k >= 0; k = plano.indexOf(q, k + 1))
    if (!letra(plano[k - 1]) && !letra(plano[k + q.length]))
      return [inicio[k], inicio[k + q.length] ?? texto.length];
  return null;
}
export interface Mencao {
  item: Item;
  trecho: Trecho;
}
/** Títulos de uma ou duas letras apareceriam em quase tudo. */
export function mencoesDe(id: string): Mencao[] {
  const alvo = itens.get(id),
    q = normalizar(alvo?.titulo.trim() ?? "");
  if (q.length < 3) return [];
  return [...itens.values()].flatMap((item) => {
    if (
      item.id === id ||
      item.tipo !== "nota" ||
      referencias(item).includes(id)
    )
      return [];
    const trecho = trechos(item).find((x) => encontrarMencao(x.texto, q));
    return trecho ? [{ item, trecho }] : [];
  });
}
export function ligarMencao(nota: string, id: string) {
  const q = normalizar(itens.get(id)!.titulo.trim());
  let dito = "";
  const aplicarLink = () =>
    mudarPorFora(nota, (tr) => {
      let feito = false;
      tr.doc.descendants((no, pos, pai) => {
        if (
          feito ||
          !no.isText ||
          pai!.type.spec.code ||
          !pai!.type.contentMatch.matchType(esquema.nodes.vinculo) ||
          no.marks.some((m) => m.type.name === "code" || m.type.name === "link")
        )
          return !feito;
        const onde = encontrarMencao(no.text!, q);
        if (!onde) return false;
        feito = true;
        dito = no.text!.slice(...onde);
        tr.replaceWith(
          pos + onde[0],
          pos + onde[1],
          esquema.nodes.vinculo.create(
            { id, texto: dito === itens.get(id)!.titulo ? null : dito },
            null,
            no.marks,
          ),
        );
        return false;
      });
    });
  const tirar = () =>
    mudarPorFora(nota, (tr) => {
      let feito = false;
      tr.doc.descendants((no, pos) => {
        if (!feito && no.type === esquema.nodes.vinculo && no.attrs.id === id) {
          feito = true;
          tr.replaceWith(pos, pos + 1, esquema.text(dito, no.marks));
        }
        return !feito;
      });
    });
  agruparNumPasso(() => {
    if (aplicarLink()) registrarAcao(tirar, aplicarLink);
  });
  return !!dito;
}
