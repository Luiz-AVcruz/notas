// No WebKitGTK sob Wayland, o arrastar nativo nunca entrega o "drop", e o clique seguinte se perde.
// Lá, o gesto é acompanhado pelo mouse e chega aos mesmos ouvintes, com os mesmos eventos.
const MARGEM_DE_ROLAGEM = 36;
const arrasteNativoFalha =
  /AppleWebKit/.test(navigator.userAgent) && !/Chrom/.test(navigator.userAgent);

class Dados {
  effectAllowed = "all";
  dropEffect = "none";
  files: File[] = [];
  items: unknown[] = [];
  private textos = new Map<string, string>();
  get types() {
    return [...this.textos.keys()];
  }
  setData(t: string, v: string) {
    this.textos.set(t === "Text" ? "text/plain" : t, v);
  }
  getData(t: string) {
    return this.textos.get(t === "Text" ? "text/plain" : t) ?? "";
  }
  clearData() {
    this.textos.clear();
  }
  setDragImage() {
    /* quem desenha o que está na mão é a figura */
  }
}

/** Quem rola em volta deste ponto, para a lista andar quando o mouse chega à beirada. */
function rolavel(e: Element | null): Element | null {
  for (; e; e = e.parentElement)
    if (
      e.scrollHeight > e.clientHeight + 1 &&
      /auto|scroll/.test(getComputedStyle(e).overflowY)
    )
      return e;
  return null;
}

export function ativarArrasteProprio() {
  if (!arrasteNativoFalha) return;
  addEventListener(
    "dragstart",
    (nativo) => {
      const origem =
        nativo.target instanceof Element
          ? nativo.target
          : (nativo.target as Node | null)?.parentElement;
      if (
        !nativo.isTrusted ||
        !origem?.closest("[draggable=true], .ProseMirror")
      )
        return;
      nativo.preventDefault();
      nativo.stopImmediatePropagation();
      const dados = new Dados();
      let onde: Element | null = null,
        aceito = false,
        ultimo: MouseEvent = nativo,
        quadro = 0;
      const mandar = (
        tipo: string,
        a: Element,
        relatedTarget: Element | null = null,
      ) => {
        const ev = new DragEvent(tipo, {
          bubbles: true,
          cancelable: true,
          composed: true,
          clientX: ultimo.clientX,
          clientY: ultimo.clientY,
          ctrlKey: ultimo.ctrlKey,
          shiftKey: ultimo.shiftKey,
          altKey: ultimo.altKey,
          relatedTarget,
        });
        Object.defineProperty(ev, "dataTransfer", { value: dados });
        return !a.dispatchEvent(ev);
      };
      if (mandar("dragstart", origem)) return;
      document.body.classList.add("levando");

      const passar = () => {
        const agora = document.elementFromPoint(ultimo.clientX, ultimo.clientY);
        if (agora !== onde) {
          const antes = onde;
          onde = agora;
          if (agora) mandar("dragenter", agora, antes);
          if (antes?.isConnected) mandar("dragleave", antes, agora);
        }
        aceito = !!onde && mandar("dragover", onde);
      };
      const rolar = () => {
        quadro = requestAnimationFrame(rolar);
        const c = rolavel(onde),
          r = c?.getBoundingClientRect();
        if (!c || !r) return;
        const y = ultimo.clientY,
          passo =
            y < r.top + MARGEM_DE_ROLAGEM
              ? y - r.top - MARGEM_DE_ROLAGEM
              : y > r.bottom - MARGEM_DE_ROLAGEM
                ? y - r.bottom + MARGEM_DE_ROLAGEM
                : 0,
          antes = c.scrollTop;
        if (passo) {
          c.scrollTop += Math.max(-14, Math.min(14, passo / 2.5));
          if (c.scrollTop !== antes) passar();
        }
      };
      const mover = (e: PointerEvent) => {
        ultimo = e;
        if (e.buttons & 1) passar();
        else acabar(false);
      };
      const largar = (e: PointerEvent) => {
        if (e.button !== 0) return;
        ultimo = e;
        passar();
        acabar(aceito);
      };
      const cancelar = () => acabar(false);
      const tecla = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          acabar(false);
        }
      };
      // Soltar não é clicar, mesmo que o mouse volte para onde começou.
      const clique = (e: MouseEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      const acabar = (soltou: boolean) => {
        cancelAnimationFrame(quadro);
        removeEventListener("pointermove", mover, true);
        removeEventListener("pointerup", largar, true);
        removeEventListener("pointercancel", cancelar, true);
        removeEventListener("blur", cancelar);
        removeEventListener("keydown", tecla, true);
        setTimeout(() => removeEventListener("click", clique, true), 60);
        document.body.classList.remove("levando");
        if (onde?.isConnected) mandar(soltou ? "drop" : "dragleave", onde);
        mandar("dragend", origem.isConnected ? origem : document.body);
      };
      addEventListener("pointermove", mover, true);
      addEventListener("pointerup", largar, true);
      addEventListener("pointercancel", cancelar, true);
      addEventListener("blur", cancelar);
      addEventListener("keydown", tecla, true);
      addEventListener("click", clique, true);
      passar();
      rolar();
    },
    true,
  );
}
