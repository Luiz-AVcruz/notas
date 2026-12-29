// Traços escolhidos são uma seleção do editor como qualquer outra. Por isso copiar, recortar, apagar e desfazer valem para eles.
import {
  Fragment,
  Slice,
  type Node,
  type ResolvedPos,
} from "prosemirror-model";
import {
  Selection,
  TextSelection,
  type SelectionBookmark,
  type Transaction,
} from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";
import { esquema, type Traco } from "./esquema";
import { removerEspacosVazios, alterarTracos } from "./tracos";
import { ancorasDe, deslocar, limitesDe } from "./desenho";

const { espaco } = esquema.nodes;
/** Onde cada traço aparece na página, para copiar vários com a mesma disposição. */
export type PosicoesDosTracos = ReadonlyMap<string, readonly [number, number]>;
export const posicoesDosTracos = (tracos: Traco[]): PosicoesDosTracos =>
  new Map(tracos.map((e) => [e.id, [e.x, e.y] as const]));
const tracosSelecionados = (doc: Node, ids: ReadonlySet<string>): Traco[] =>
  ancorasDe(doc).flatMap((a) =>
    a.tracos.filter(
      (e) => ids.has(e.id) || (e.containerId && ids.has(e.containerId)),
    ),
  );

export class SelecaoDeTracos extends Selection {
  constructor(
    $pos: ResolvedPos,
    readonly ids: ReadonlySet<string>,
    readonly lugares: PosicoesDosTracos,
  ) {
    super($pos, $pos);
  }
  /** Devolve nada se nenhum dos traços existe mais. */
  static criar(
    doc: Node,
    ids: ReadonlySet<string>,
    lugares: PosicoesDosTracos,
  ): SelecaoDeTracos | null {
    const vivos = new Set(
        tracosSelecionados(doc, ids)
          .map((e) => e.id)
          .filter((id) => ids.has(id)),
      ),
      dono = ancorasDe(doc).find((a) => a.tracos.some((e) => vivos.has(e.id)));
    return dono
      ? new SelecaoDeTracos(
          doc.resolve(
            dono.ancora.tipo === "texto" ? dono.ancora.de : dono.ancora.pos,
          ),
          vivos,
          lugares,
        )
      : null;
  }
  /** Os traços como estão agora, em coordenadas da página. */
  tracos(): Traco[] {
    return tracosSelecionados(this.$head.doc, this.ids).map((e) => {
      const l = this.lugares.get(e.id);
      return l ? { ...e, x: l[0], y: l[1] } : e;
    });
  }
  override get empty() {
    return false;
  }
  override map(doc: Node, mapa: Mappable): Selection {
    return (
      SelecaoDeTracos.criar(doc, this.ids, this.lugares) ??
      Selection.near(doc.resolve(mapa.map(this.head)), -1)
    );
  }
  override eq(outra: Selection) {
    return (
      outra instanceof SelecaoDeTracos &&
      outra.head === this.head &&
      outra.ids.size === this.ids.size &&
      [...this.ids].every((id) => outra.ids.has(id))
    );
  }
  override content() {
    const tracos = this.tracos();
    if (!tracos.length) return Slice.empty;
    const [x, y, , y2] = limitesDe(tracos);
    return new Slice(
      Fragment.from(
        espaco.create({
          altura: Math.max(40, Math.ceil(y2 - y + 28)),
          tracos: deslocar(tracos, -x + 8, -y + 14),
        }),
      ),
      0,
      0,
    );
  }
  override replace(tr: Transaction, conteudo = Slice.empty) {
    const $dono = this.$head,
      noTexto = $dono.parent.inlineContent;
    alterarTracos(tr, this.ids, null);
    removerEspacosVazios(tr);
    // O cursor fica no texto que tinha o traço, ou logo depois do desenho.
    const pos = tr.mapping.map(noTexto ? $dono.end() : $dono.pos);
    tr.setSelection(
      noTexto
        ? TextSelection.create(tr.doc, pos)
        : Selection.near(tr.doc.resolve(pos), 1),
    );
    if (conteudo.size) tr.replaceSelection(conteudo);
  }
  override replaceWith(tr: Transaction, no: Node) {
    this.replace(tr, new Slice(Fragment.from(no), 0, 0));
  }
  override toJSON() {
    return {
      type: "tracos",
      ids: [...this.ids],
      lugares: [...this.lugares],
      head: this.head,
    };
  }
  static override fromJSON(doc: Node, json: any): Selection {
    return (
      SelecaoDeTracos.criar(doc, new Set(json.ids), new Map(json.lugares)) ??
      Selection.near(doc.resolve(Math.min(json.head, doc.content.size)))
    );
  }
  override getBookmark() {
    return new MarcaDeTracos(this.head, this.ids, this.lugares);
  }
}
class MarcaDeTracos implements SelectionBookmark {
  constructor(
    private pos: number,
    private ids: ReadonlySet<string>,
    private lugares: PosicoesDosTracos,
  ) {}
  map(mapa: Mappable) {
    return new MarcaDeTracos(mapa.map(this.pos), this.ids, this.lugares);
  }
  resolve(doc: Node): Selection {
    return (
      SelecaoDeTracos.criar(doc, this.ids, this.lugares) ??
      Selection.near(doc.resolve(Math.min(this.pos, doc.content.size)))
    );
  }
}
SelecaoDeTracos.prototype.visible = false;
Selection.jsonID("tracos", SelecaoDeTracos);
