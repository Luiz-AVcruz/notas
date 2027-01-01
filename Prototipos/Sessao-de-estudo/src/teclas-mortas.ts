import type { EditorView } from "prosemirror-view";

/**
 * Mantém no lugar o parágrafo em que se começa a escrever por um acento.
 *
 * O WebKit troca o acento provisório pelo definitivo apagando um e inserindo o outro. Se ele é o único texto do parágrafo,
 * o WebKit apaga o parágrafo junto, e o editor lê isso como uma quebra de linha a mais ou junta a letra ao parágrafo de cima.
 * Uma imagem vazia ao lado impede isso. O editor a ignora ao ler e a tira ao redesenhar.
 */
export function manterParagrafoDoAcento(vista: EditorView) {
  // Sem esta pausa, o editor tiraria a imagem antes de o WebKit apagar o acento.
  const { domObserver } = vista as unknown as {
    domObserver: { stop: () => void; start: () => void };
  };
  vista.dom.addEventListener("beforeinput", (e) => {
    if (e.inputType !== "deleteCompositionText") return;
    const bloco = getSelection()?.anchorNode?.parentElement?.closest(
        "p, h1, h2, h3, h4, pre",
      ),
      dono = bloco?.matches("pre")
        ? (bloco.querySelector("code") ?? bloco)
        : bloco;
    // Um acento sozinho pode ter dois caracteres.
    if (!dono || dono.textContent.length > 2 || dono.querySelector("img"))
      return;
    const apoio = document.createElement("img");
    apoio.setAttribute("mark-placeholder", "true");
    apoio.alt = "";
    apoio.style.cssText = "width: 1px; height: 1px; border: 0; margin: 0";
    domObserver.stop();
    dono.append(apoio);
    domObserver.start();
  });
}
