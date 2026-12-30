import { useState, type RefObject } from "react";
import type { EditorVivo } from "./editor";

/** Arrasta uma beirada e devolve o valor final, sem mexer no documento a cada pixel. */
export function acompanharArraste(
  e: PointerEvent,
  aoMover: (dx: number, dy: number) => void,
  aoSoltar: () => void,
) {
  e.preventDefault();
  e.stopPropagation();
  const x = e.clientX,
    y = e.clientY;
  const mover = (m: PointerEvent) => aoMover(m.clientX - x, m.clientY - y);
  const soltar = () => {
    removeEventListener("pointermove", mover);
    removeEventListener("pointerup", soltar);
    removeEventListener("pointercancel", soltar);
    aoSoltar();
  };
  addEventListener("pointermove", mover);
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);
}

/** A alça da direita de uma imagem ou de um vídeo. Na largura toda, a medida deixa de ser guardada. */
export function useLargura(
  figura: RefObject<HTMLElement | null>,
  editor: EditorVivo,
  aoLargura: (l: number | null) => void,
  minima = 60,
) {
  const [viva, mudar] = useState<number | null>(null);
  const comecar = (e: React.PointerEvent) => {
    const { escala } = editor.pagina,
      inicial = figura.current!.getBoundingClientRect().width / escala,
      maxima =
        figura.current!.parentElement!.getBoundingClientRect().width / escala;
    let atual = inicial;
    acompanharArraste(
      e.nativeEvent,
      (dx) => {
        atual = Math.round(
          Math.max(minima, Math.min(maxima, inicial + dx / escala)),
        );
        mudar(atual);
      },
      () => {
        mudar(null);
        if (Math.abs(atual - inicial) > 1)
          aoLargura(atual >= maxima - 2 ? null : atual);
      },
    );
  };
  return { viva, comecar };
}
