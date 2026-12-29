// Datas, fórmulas e código: partes do texto que aparecem de um jeito e se escrevem de outro.
import { regiao, t } from "./idiomas";
import type { Node } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type {
  EditorView,
  NodeView,
  ViewMutationRecord,
} from "prosemirror-view";
import { avisarUsuario } from "./acoes";
import {
  desenharDiagrama,
  desenharFormula,
  linguagemDe,
  LINGUAGENS,
} from "./codigo";
import { dataDe, distanciaDe, rotuloDoDia } from "./datas";
import type { EditorVivo } from "./editor";
import { aparencia } from "./preferencias";
import { menus } from "./menus";
import { ligado } from "./recursos";
import { iniciarPasso } from "./documentos";

type Onde = () => number | undefined;
const manterFoco = (e: Event) => {
  if ((e as MouseEvent).button === 0) e.preventDefault();
};

/** O rótulo depende do dia de hoje. À meia-noite, todos se atualizam. */
const datasNaTela = new Set<() => void>();
let diaMostrado = new Date().getDate();
setInterval(() => {
  const agora = new Date().getDate();
  if (agora !== diaMostrado) {
    diaMostrado = agora;
    datasNaTela.forEach((f) => f());
  }
}, 30000);
export class VistaDeData implements NodeView {
  dom = document.createElement("span");
  constructor(
    private no: Node,
    private onde: Onde,
    private ed: EditorVivo,
  ) {
    this.dom.className = "dia clicavel";
    this.dom.addEventListener("mousedown", manterFoco);
    this.dom.addEventListener("click", () => {
      const pos = this.onde();
      if (pos !== undefined) menus.mudar({ dia: { editor: this.ed, pos } });
    });
    this.atualizar();
    datasNaTela.add(this.atualizar);
  }
  private atualizar = () => {
    const { dia } = this.no.attrs,
      longe = distanciaDe(dia);
    this.dom.textContent = rotuloDoDia(dia);
    this.dom.dataset.quando = longe < 0 ? "passou" : longe ? "depois" : "hoje";
    this.dom.title = dataDe(dia).toLocaleDateString(regiao, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    this.no = no;
    this.atualizar();
    return true;
  }
  stopEvent(e: Event) {
    return e.type === "mousedown" || e.type === "click";
  }
  ignoreMutation() {
    return true;
  }
  destroy() {
    datasNaTela.delete(this.atualizar);
  }
}

export class VistaDeFormula implements NodeView {
  dom: HTMLElement;
  private dentro: HTMLElement;
  constructor(
    private no: Node,
    private onde: Onde,
    private ed: EditorVivo,
  ) {
    const bloco = no.isBlock;
    this.dom = document.createElement(bloco ? "div" : "span");
    this.dentro = document.createElement("span");
    this.dom.className = bloco ? "equacao" : "formula";
    this.dentro.className = "clicavel";
    this.dom.append(this.dentro);
    this.dentro.addEventListener("mousedown", manterFoco);
    this.dentro.addEventListener("click", () => {
      const pos = this.onde();
      if (pos !== undefined) menus.mudar({ formula: { editor: this.ed, pos } });
    });
    this.atualizar();
  }
  private atualizar() {
    desenharFormula(this.dentro, this.no.attrs.tex, this.no.isBlock);
    this.dom.classList.toggle("vazia", !this.no.attrs.tex.trim());
  }
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    const antes = this.no.attrs.tex;
    this.no = no;
    if (antes !== no.attrs.tex) this.atualizar();
    return true;
  }
  stopEvent(e: Event) {
    return (
      (e.type === "mousedown" || e.type === "click") &&
      this.dentro.contains(e.target as globalThis.Node)
    );
  }
  ignoreMutation() {
    return true;
  }
}

export class VistaDeCodigo implements NodeView {
  dom = document.createElement("div");
  contentDOM = document.createElement("code");
  private topo = document.createElement("div");
  private seletorDeLinguagem = document.createElement("select");
  private desenho: HTMLElement | null = null;
  private temporizador = 0;
  private desenhado = "";
  private pararDeObservar: () => void;
  constructor(
    private no: Node,
    private vista: EditorView,
    private onde: Onde,
  ) {
    this.dom.className = "codigo";
    const pre = document.createElement("pre"),
      copiar = document.createElement("button");
    pre.append(this.contentDOM);
    this.topo.className = "topo-do-codigo";
    this.topo.contentEditable = "false";
    this.seletorDeLinguagem.setAttribute("aria-label", t("Linguagem"));
    this.seletorDeLinguagem.tabIndex = -1;
    this.seletorDeLinguagem.addEventListener("change", () => {
      const pos = this.onde();
      if (pos !== undefined) {
        this.vista.dispatch(
          iniciarPasso(
            this.vista.state.tr.setNodeAttribute(
              pos,
              "linguagem",
              this.seletorDeLinguagem.value || null,
            ),
          ),
        );
        this.vista.focus();
      }
    });
    copiar.type = "button";
    copiar.tabIndex = -1;
    copiar.textContent = t("Copiar");
    copiar.addEventListener("mousedown", (e) => e.preventDefault());
    copiar.addEventListener("click", () => {
      void navigator.clipboard.writeText(this.no.textContent).then(
        () => avisarUsuario(t("Código copiado.")),
        () => avisarUsuario(t("Não foi possível copiar.")),
      );
    });
    this.topo.append(this.seletorDeLinguagem, copiar);
    this.dom.append(this.topo, pre);
    this.atualizar();
    let tema = aparencia.ler().tema;
    this.pararDeObservar = aparencia.ouvir(() => {
      const agora = aparencia.ler().tema;
      if (agora !== tema) {
        tema = agora;
        this.desenhado = "";
        this.desenhar();
      }
    });
  }
  private atualizar() {
    const linguagem =
        linguagemDe(this.no.attrs.linguagem) ?? this.no.attrs.linguagem,
      conhecida = LINGUAGENS.some(([id]) => id === linguagem);
    this.seletorDeLinguagem.replaceChildren(
      ...[
        ["", t("Texto")],
        ...LINGUAGENS,
        ...(linguagem && !conhecida ? [[linguagem, linguagem]] : []),
      ].map(([id, nome]) => {
        const o = document.createElement("option");
        o.value = id;
        o.textContent = nome;
        return o;
      }),
    );
    this.seletorDeLinguagem.value = linguagem ?? "";
    this.dom.dataset.linguagem = linguagem ?? "";
    clearTimeout(this.temporizador);
    this.temporizador = window.setTimeout(
      () => this.desenhar(),
      this.desenho ? 350 : 0,
    );
  }
  /** Com o desenho pronto, o código só aparece quando o cursor está nele. */
  private desenhar() {
    const codigo = this.no.textContent,
      escuro =
        document.documentElement.dataset.tema === "escuro" ||
        aparencia.ler().tema === "escuro";
    if (
      this.no.attrs.linguagem !== "mermaid" ||
      !ligado("diagramas") ||
      !codigo.trim()
    ) {
      this.desenho?.remove();
      this.desenho = null;
      this.desenhado = "";
      this.dom.classList.remove("desenhado");
      return;
    }
    if (codigo === this.desenhado) return;
    if (!this.desenho) {
      this.desenho = document.createElement("div");
      this.desenho.className = "diagrama";
      this.desenho.contentEditable = "false";
      this.desenho.addEventListener("mousedown", (e) => {
        if (e.button) return;
        e.preventDefault();
        const pos = this.onde();
        if (pos === undefined) return;
        this.vista.dispatch(
          this.vista.state.tr.setSelection(
            TextSelection.create(
              this.vista.state.doc,
              pos + this.no.nodeSize - 1,
            ),
          ),
        );
        this.vista.focus();
      });
      this.dom.append(this.desenho);
    }
    const alvo = this.desenho;
    this.desenhado = codigo;
    desenharDiagrama(codigo, escuro).then(
      (svg) => {
        if (this.desenhado !== codigo) return;
        alvo.innerHTML = svg;
        alvo.classList.remove("com-erro");
        this.dom.classList.add("desenhado");
      },
      (e) => {
        if (this.desenhado !== codigo) return;
        alvo.textContent = String(e?.message ?? e)
          .split("\n")
          .slice(0, 4)
          .join("\n");
        alvo.classList.add("com-erro");
        this.dom.classList.remove("desenhado");
      },
    );
  }
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    const mudou =
      no.attrs.linguagem !== this.no.attrs.linguagem ||
      (no.attrs.linguagem === "mermaid" &&
        no.textContent !== this.no.textContent);
    this.no = no;
    if (mudou) this.atualizar();
    return true;
  }
  stopEvent(e: Event) {
    const a = e.target as globalThis.Node;
    return this.topo.contains(a) || !!this.desenho?.contains(a);
  }
  ignoreMutation(m: ViewMutationRecord) {
    return m.type !== "selection" && !this.contentDOM.contains(m.target);
  }
  destroy() {
    clearTimeout(this.temporizador);
    this.pararDeObservar();
  }
}
