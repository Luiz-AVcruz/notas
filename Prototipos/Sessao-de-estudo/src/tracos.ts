// Mudar, tirar e recolher traços, onde quer que estejam presos.
import type { Transaction } from "prosemirror-state";
import { esquema, type Traco } from "./esquema";
import { alterarTraco, ancorasDe } from "./desenho";

const { espaco, paragraph } = esquema.nodes,
  { risco } = esquema.marks;

/** Troca, ou tira, os traços escolhidos. */
export function alterarTracos(
  tr: Transaction,
  ids: ReadonlySet<string>,
  mudar: ((e: Traco) => Partial<Traco>) | null,
) {
  const pertenceASelecao = (e: Traco) =>
    ids.has(e.id) || (e.containerId && ids.has(e.containerId));
  for (const { ancora, tracos } of ancorasDe(tr.doc)) {
    if (!tracos.some(pertenceASelecao)) continue;
    const novos = mudar
      ? tracos.map((e) => (pertenceASelecao(e) ? alterarTraco(e, mudar(e)) : e))
      : tracos.filter((e) => !pertenceASelecao(e));
    if (ancora.tipo === "bloco")
      tr.setNodeAttribute(ancora.pos, "tracos", novos.length ? novos : null);
    else alterarMarca(tr, ancora.marca, ancora.de, ancora.ate, novos);
  }
  return tr;
}
/** Uma marca de risco é substituída inteira, no mesmo lugar e com o mesmo nome. */
export function alterarMarca(
  tr: Transaction,
  id: string,
  de: number,
  ate: number,
  tracos: Traco[],
) {
  const antiga = tr.doc
    .nodeAt(de)
    ?.marks.find((m) => m.type === risco && m.attrs.id === id);
  if (!antiga) return;
  tr.removeMark(0, tr.doc.content.size, antiga);
  if (tracos.length)
    tr.addMark(de, ate, risco.create({ ...antiga.attrs, tracos }));
}
/** Espaço que perdeu o último traço nesta mudança volta a ser uma linha de texto. */
export function removerEspacosVazios(tr: Transaction) {
  const vazios: number[] = [];
  tr.before.descendants((no, pos) => {
    if (no.type === espaco && no.attrs.tracos?.length) {
      const depois = tr.mapping.map(pos),
        igual = tr.doc.nodeAt(depois);
      if (igual?.type === espaco && !igual.attrs.tracos?.length)
        vazios.push(depois);
    }
    return !no.isTextblock;
  });
  for (const pos of vazios.sort((a, b) => b - a))
    tr.replaceWith(pos, pos + 1, paragraph.create());
  return tr;
}
