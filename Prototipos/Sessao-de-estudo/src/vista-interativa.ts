// Como um bloco interativo aparece dentro da página.
import { t } from "./idiomas";
import type { Node } from "prosemirror-model";
import type { EditorView, NodeView } from "prosemirror-view";
import type { EditorVivo } from "./editor";
import {
  ALTURA_MAXIMA,
  ALTURA_MINIMA,
  Moldura,
  liberarCodigo,
  jaTravou,
} from "./interativo";
import { menus } from "./menus";
import { acompanharArraste } from "./redimensionar";
import { iniciarPasso } from "./documentos";

export class VistaDeInterativo implements NodeView {
  dom = document.createElement("div");
  private moldura: Moldura | null = null;
  private aviso = document.createElement("p");
  private observadorDeProximidade: IntersectionObserver;
  constructor(
    private no: Node,
    private vista: EditorView,
    private onde: () => number | undefined,
    private ed: EditorVivo,
  ) {
    this.dom.className = "interativo";
    this.aviso.className = "aviso-do-bloco";
    const abrir = document.createElement("button");
    abrir.type = "button";
    abrir.tabIndex = -1;
    abrir.className = "abrir-quadro clicavel";
    abrir.title = t("Editar bloco interativo");
    abrir.setAttribute("aria-label", abrir.title);
    abrir.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7.500L4.500 12 9 16.500M15 7.500l4.500 4.500-4.500 4.500"/></svg>';
    abrir.addEventListener("mousedown", (e) => e.preventDefault());
    abrir.addEventListener("click", this.editar);
    const alca = document.createElement("div");
    alca.className = "alca-altura clicavel";
    alca.addEventListener("pointerdown", (e) => {
      const inicial = this.dom.offsetHeight;
      let altura = inicial;
      acompanharArraste(
        e,
        (_x, dy) => {
          altura = Math.max(
            ALTURA_MINIMA,
            Math.min(
              ALTURA_MAXIMA,
              Math.round(inicial + dy / this.ed.pagina.escala),
            ),
          );
          this.dom.style.height = `${altura}px`;
        },
        () => {
          const pos = this.onde();
          if (altura !== inicial && pos !== undefined)
            this.vista.dispatch(
              iniciarPasso(
                this.vista.state.tr
                  .setNodeAttribute(pos, "altura", altura)
                  .setNodeAttribute(pos, "fixa", true),
              ),
            );
        },
      );
    });
    this.dom.append(abrir, alca, this.aviso);
    this.dom.addEventListener("reiniciar", () => {
      liberarCodigo(this.no.attrs.codigo);
      this.montar();
    });
    this.dom.style.height = `${no.attrs.altura}px`;
    // Só roda quando chega perto da tela, e continua rodando depois.
    this.observadorDeProximidade = new IntersectionObserver(
      (vistos) => {
        if (vistos.some((v) => v.isIntersecting)) this.montar();
      },
      { rootMargin: "300px" },
    );
    this.observadorDeProximidade.observe(this.dom);
  }
  private editar = () => {
    const pos = this.onde();
    if (pos !== undefined) menus.mudar({ quadro: { editor: this.ed, pos } });
  };
  private mostrarAviso(texto: string, botao?: string, fazer?: () => void) {
    this.aviso.textContent = texto;
    if (!botao || !fazer) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "clicavel";
    b.textContent = botao;
    b.addEventListener("click", fazer);
    this.aviso.append(" ", b);
  }
  private montar() {
    this.observadorDeProximidade.disconnect();
    this.moldura?.fechar();
    this.moldura = null;
    const { codigo, altura, fixa } = this.no.attrs;
    this.mostrarAviso("");
    if (!codigo.trim())
      return this.mostrarAviso(
        t("Bloco interativo vazio."),
        t("Editar"),
        this.editar,
      );
    if (jaTravou(codigo))
      return this.mostrarAviso(
        t("O Notas fechou enquanto este bloco abria. Ele pode travar de novo."),
        t("Abrir mesmo assim"),
        () => {
          liberarCodigo(codigo);
          this.montar();
        },
      );
    this.dom.style.height = `${altura}px`;
    this.moldura = new Moldura({
      altura: (h) => {
        if (!this.no.attrs.fixa) this.dom.style.height = `${h}px`;
      },
      aviso: (a) => this.mostrarAviso(a?.texto ?? ""),
      sair: () => this.vista.focus(),
    });
    this.moldura.rolar = fixa;
    this.dom.prepend(this.moldura.el);
    this.moldura.abrir(codigo);
  }
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    const antes = this.no.attrs;
    this.no = no;
    if (no.attrs.codigo !== antes.codigo) this.montar();
    else if (no.attrs.altura !== antes.altura || no.attrs.fixa !== antes.fixa) {
      this.dom.style.height = `${no.attrs.altura}px`;
      if (this.moldura) {
        this.moldura.rolar = no.attrs.fixa;
        this.moldura.aplicarTema();
      }
    }
    return true;
  }
  stopEvent(e: Event) {
    return !!(e.target as HTMLElement).closest?.(".clicavel");
  }
  ignoreMutation() {
    return true;
  }
  destroy() {
    this.observadorDeProximidade.disconnect();
    this.moldura?.fechar();
  }
}
