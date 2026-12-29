// Movimentos curtos que mostram o que mudou de lugar. Quem desligou as animações no sistema não vê nenhum.
import { Component, type ReactNode, type RefObject } from "react";
import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

const preferenciaDeMovimento = matchMedia("(prefers-reduced-motion: reduce)");
export const movimentoReduzido = () => preferenciaDeMovimento.matches;
export const CURVA = "cubic-bezier(.2, 0, 0, 1)";
const animacoesAtivas = new WeakMap<Element, Animation>();
export function animar(
  el: Element,
  quadros: Keyframe[],
  duracao = 170,
): Animation | undefined {
  if (movimentoReduzido()) return;
  animacoesAtivas.get(el)?.cancel();
  const a = el.animate(quadros, { duration: duracao, easing: CURVA });
  animacoesAtivas.set(el, a);
  return a;
}
/** Leva o elemento já para o lugar final. */
export const terminarAnimacao = (el: Element) => {
  animacoesAtivas.get(el)?.cancel();
  animacoesAtivas.delete(el);
};

const visivelNaTela = (r: DOMRect) =>
  r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
/** Quanto a página está ampliada em volta deste elemento. */
const escalaDe = (el: Element, r: DOMRect) =>
  el instanceof HTMLElement && el.offsetWidth ? r.width / el.offsetWidth : 1;

interface PropsDaLista {
  dentro: RefObject<HTMLElement | null>;
  /** Seletor do que se move. */ itens: string;
  /** Se isto muda, a lista é outra e aparece pronta. */ lista?: string;
  /** Também acompanha a mudança de tamanho. */ tamanho?: boolean;
  children: ReactNode;
}
type Posicoes = Map<string, DOMRect>;
const nomeDe = (el: HTMLElement) =>
  el.dataset.chave ?? el.dataset.linha ?? el.dataset.item ?? "";
/** Quando a ordem muda, cada item desliza de onde estava para onde ficou, e o que é novo aparece. */
export class Deslizar extends Component<PropsDaLista> {
  private achar = () => [
    ...(this.props.dentro.current?.querySelectorAll<HTMLElement>(
      this.props.itens,
    ) ?? []),
  ];
  getSnapshotBeforeUpdate(): Posicoes | null {
    return movimentoReduzido()
      ? null
      : new Map(
          this.achar().map((el) => [nomeDe(el), el.getBoundingClientRect()]),
        );
  }
  componentDidUpdate(
    antigas: PropsDaLista,
    _: unknown,
    antes: Posicoes | null,
  ) {
    const agora = this.achar(),
      nomes = agora.map(nomeDe);
    if (
      !antes?.size ||
      antigas.lista !== this.props.lista ||
      (nomes.length === antes.size &&
        [...antes.keys()].every((n, i) => n === nomes[i]))
    )
      return;
    agora.forEach(terminarAnimacao);
    const depois = agora.map((el) => el.getBoundingClientRect());
    agora.forEach((el, i) => {
      const de = antes.get(nomes[i]),
        para = depois[i];
      if (!visivelNaTela(para) && !(de && visivelNaTela(de))) return;
      if (!de) {
        animar(el, [{ opacity: 0 }, { opacity: 1 }]);
        return;
      }
      const dx = de.left - para.left,
        dy = de.top - para.top,
        z = escalaDe(el, para),
        cresceu = this.props.tamanho && Math.abs(de.width - para.width) > 2;
      if (Math.abs(dx) + Math.abs(dy) < 1 && !cresceu) return;
      animar(el, [
        {
          transformOrigin: "0 0",
          transform: `translate(${dx / z}px, ${dy / z}px)${cresceu ? ` scale(${de.width / para.width}, ${de.height / para.height})` : ""}`,
        },
        { transformOrigin: "0 0", transform: "none" },
      ]);
    });
  }
  render() {
    return this.props.children;
  }
}

interface BlocoNaTela {
  no: Node;
  el: HTMLElement;
  r: DOMRect;
  pai: number;
}
/** Cada bloco e item de lista da página, com o que está em volta dele. */
function blocosNaTela(vista: EditorView): BlocoNaTela[] {
  const saida: BlocoNaTela[] = [];
  const percorrer = (no: Node, pos: number, pai: number) => {
    const { name } = no.type,
      grupo = /^(colunas|coluna|bullet_list|ordered_list)$/.test(name);
    let eu = pai;
    if (!grupo) {
      const el = vista.nodeDOM(pos);
      if (!(el instanceof HTMLElement)) return;
      eu = saida.push({ no, el, r: el.getBoundingClientRect(), pai }) - 1;
    }
    if (grupo || name === "dobra" || name === "list_item")
      no.forEach((f, d) => {
        if (name !== "list_item" || /_list$/.test(f.type.name))
          percorrer(f, pos + 1 + d, eu);
      });
  };
  vista.state.doc.forEach((no, pos) => percorrer(no, pos, -1));
  return saida;
}
/** Tira o retrato da página e devolve como animar dela até o que estiver lá depois. Um bloco que só mudou de lugar continua sendo o mesmo nó. */
export function deslizarBlocos(vista: EditorView): () => void {
  if (movimentoReduzido()) return () => {};
  const antes = new Map<Node, DOMRect[]>();
  for (const { no, r } of blocosNaTela(vista))
    antes.set(no, [...(antes.get(no) ?? []), r]);
  return () => {
    let depois = blocosNaTela(vista);
    if (depois.some((p) => animacoesAtivas.has(p.el))) {
      depois.forEach((p) => terminarAnimacao(p.el));
      depois = blocosNaTela(vista);
    }
    const andou: [number, number][] = [];
    depois.forEach(({ no, el, r, pai }, i) => {
      const de = antes.get(no)?.shift(),
        [px, py] = andou[pai] ?? [0, 0],
        z = escalaDe(el, r);
      andou[i] = [px, py];
      if (!de || !(visivelNaTela(r) || visivelNaTela(de))) return;
      // O que estava num trecho fechado só aparece.
      if (!de.height) {
        if (r.height) animar(el, [{ opacity: 0 }, { opacity: 1 }]);
        return;
      }
      if (!r.height) return;
      const dx = de.left - r.left,
        dy = de.top - r.top;
      andou[i] = [dx, dy];
      if (Math.abs(dx - px) + Math.abs(dy - py) >= 1)
        animar(el, [
          { transform: `translate(${(dx - px) / z}px, ${(dy - py) / z}px)` },
          { transform: "none" },
        ]);
    });
  };
}
