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
