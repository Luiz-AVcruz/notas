// O que se vê na mão enquanto se arrasta: uma cópia da própria nota, pasta, aba ou bloco, segurada pelo ponto em que foi pega.
import type { Node } from "prosemirror-model";
import { Decoration, DecorationSet } from "prosemirror-view";
import { lerArrastado, definirArrastado, idsArrastados } from "./acoes";
import { animar, terminarAnimacao, movimentoReduzido } from "./animacoes";

const FIGURAS =
  ".cartoes li > button, .linhas li > button, .gravacoes li, .da-nota, .aba, .espacos [data-espaco], .biblioteca li, .biblioteca h2";
const LARGURA = 340,
  LARGURA_DO_BLOCO = 480,
  ALTURA = 230;

interface Figura {
  caixa: HTMLElement;
  dentro: HTMLElement;
  origem: HTMLElement | null;
  w: number;
  gx: number;
  gy: number;
  x: number;
  y: number;
  soltou: boolean;
  largar: () => void;
}
let figuraAtual: Figura | null = null;
/** Para onde a figura vai ao ser solta. Quem recebe diz, depois de pôr a coisa no lugar. */
let destino: (() => Element | null | undefined) | null = null;
export const definirDestino = (onde: () => Element | null | undefined) => {
  destino = onde;
};

const ATRIBUTOS_DESCARTADOS = [
  "id",
  "role",
  "title",
  "aria-label",
  "contenteditable",
  "data-painel",
  "tabindex",
];
/** Os elementos em volta vêm vazios e sem caixa própria, só para a cópia ter o mesmo estilo do original. */
function copiar(el: HTMLElement): { copia: HTMLElement; tudo: HTMLElement } {
  const copia = el.cloneNode(true) as HTMLElement,
    desenhos = copia.querySelectorAll("canvas");
  el.querySelectorAll("canvas").forEach((c, i) => {
    if (c.width && c.height) desenhos[i].getContext("2d")?.drawImage(c, 0, 0);
  });
  copia.classList.remove(
    "levada",
    "antes",
    "depois",
    "chegou",
    "recebe-antes",
    "recebe-depois",
    "ProseMirror-selectednode",
  );
  let tudo = copia;
  for (
    let p = el.parentElement;
    p && p !== document.body;
    p = p.parentElement
  ) {
    const vazio = p.cloneNode(false) as HTMLElement;
    vazio.removeAttribute("style");
    vazio.style.setProperty("display", "contents", "important");
    vazio.append(tudo);
    tudo = vazio;
    for (const a of ATRIBUTOS_DESCARTADOS) vazio.removeAttribute(a);
  }
  for (const a of ATRIBUTOS_DESCARTADOS) copia.removeAttribute(a);
  return { copia, tudo };
}
const imagemVazia = new Image();
imagemVazia.src =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function iniciar(ev: DragEvent) {
  if (ev.defaultPrevented) return;
  terminar();
  destino = null;
  const alvo =
      ev.target instanceof Element
        ? ev.target
        : (ev.target as globalThis.Node | null)?.parentElement,
    a = lerArrastado(),
    bloco = a?.tipo === "bloco" ? a : null;
  const juntos: { no: Node; pos: number }[] = [];
  if (bloco) {
    const { doc } = bloco.ed.vista.state;
    let pos = bloco.pos;
    doc.slice(bloco.pos, bloco.ate).content.forEach((no) => {
      juntos.push({ no, pos });
      pos += no.nodeSize;
    });
  }
  const el = bloco ? bloco.ed.vista.nodeDOM(bloco.pos) : alvo?.closest(FIGURAS),
    texto = ev.dataTransfer?.getData("text/plain").trim().slice(0, 120);
  const caixa = document.createElement("div"),
    dentro = document.createElement("div"),
    origem = el instanceof HTMLElement ? el : null;
  if (!origem && !texto) return;
  caixa.className = `na-mao${bloco ? " de-bloco" : ""}${origem ? "" : " de-texto"}`;
  caixa.setAttribute("aria-hidden", "true");
  caixa.inert = true;
  let w = 0,
    gx = -14,
    gy = -10,
    antes = 1,
    depois = 1;
  if (origem) {
    const r = origem.getBoundingClientRect(),
      { copia, tudo } = copiar(origem),
      h = origem.offsetHeight;
    w = origem.offsetWidth;
    antes = r.width / w || 1;
    // Um cartão encolhe um pouco, para se ver o lugar embaixo dele.
    depois = bloco
      ? Math.min(antes, LARGURA_DO_BLOCO / w)
      : Math.min(antes * (h > 60 ? 0.92 : 1), LARGURA / w, ALTURA / h);
    Object.assign(copia.style, {
      width: `${w}px`,
      height: bloco ? "" : `${h}px`,
      margin: "0",
      boxSizing: "border-box",
    });
    const recorte = document.createElement("div");
    if (bloco)
      Object.assign(recorte.style, {
        maxHeight: `${ALTURA / depois}px`,
        overflow: "hidden",
      });
    recorte.append(tudo);
    // Num grupo, os blocos vêm um embaixo do outro, até onde cabe.
    for (const { pos } of juntos.slice(1, 12)) {
      const outro = bloco!.ed.vista.nodeDOM(pos);
      if (outro instanceof HTMLElement && outro.offsetHeight) {
        const c = copiar(outro);
        Object.assign(c.copia.style, {
          width: `${outro.offsetWidth}px`,
          margin: "6px 0 0",
          boxSizing: "border-box",
        });
        recorte.append(c.tudo);
      }
    }
    // O cartão grande tem letra maior, que vem do tamanho da lista em volta.
    const folha = origem.querySelector(".mi-folha"),
      nova = copia.querySelector<HTMLElement>(".mi-folha");
    if (folha && nova) nova.style.fontSize = getComputedStyle(folha).fontSize;
    gx = (ev.clientX - r.left) / antes;
    gy = (ev.clientY - r.top) / antes;
    dentro.style.width = `${w}px`;
    dentro.append(recorte);
  } else dentro.textContent = texto!;
  const quantos = bloco ? juntos.length : idsArrastados(a).length;
  if (quantos > 1) {
    caixa.classList.add("varios");
    dentro.append(
      Object.assign(document.createElement("b"), {
        textContent: String(quantos),
      }),
    );
  }
  dentro.style.transformOrigin = `${gx}px ${gy}px`;
  dentro.style.transform = `scale(${depois})`;
  caixa.append(dentro);
  document.body.append(caixa);
  ev.dataTransfer?.setDragImage(imagemVazia, 0, 0);
  // O lugar de onde saiu fica marcado até soltar. Mudar a página antes disso cancelaria o arraste em alguns navegadores.
  const relogio = setTimeout(() => {
    if (!bloco) {
      if (origem) origem.dataset.levado = "";
      return;
    }
    const { vista } = bloco.ed,
      no = vista.isDestroyed ? null : vista.state.doc.nodeAt(bloco.pos),
      doc = vista.state.doc;
    if (no)
      vista.setProps({
        decorations: (s) =>
          s.doc === doc
            ? DecorationSet.create(
                doc,
                juntos.map((j) =>
                  Decoration.node(j.pos, j.pos + j.no.nodeSize, {
                    class: "levado",
                  }),
                ),
              )
            : null,
      });
  });
  const largar = () => {
    clearTimeout(relogio);
    if (origem) delete origem.dataset.levado;
    if (bloco && !bloco.ed.vista.isDestroyed)
      bloco.ed.vista.setProps({ decorations: undefined });
  };
  figuraAtual = {
    caixa,
    dentro,
    origem,
    w,
    gx,
    gy,
    x: ev.clientX,
    y: ev.clientY,
    soltou: false,
    largar,
  };
  posicionar(figuraAtual);
  animar(
    dentro,
    [
      { transform: `scale(${antes})`, boxShadow: "0 0 0 0 transparent" },
      { transform: `scale(${depois})` },
    ],
    150,
  );
}
const posicionar = (f: Figura) => {
  f.caixa.style.transform = `translate(${f.x - f.gx}px, ${f.y - f.gy}px)`;
};
function mover(ev: DragEvent) {
  if (!figuraAtual) return;
  figuraAtual.x = ev.clientX;
  figuraAtual.y = ev.clientY;
  posicionar(figuraAtual);
  const a = lerArrastado();
  figuraAtual.caixa.classList.toggle(
    "copia",
    ev.ctrlKey &&
      (a?.tipo === "bloco" || (a?.tipo === "item" && a.de !== undefined)),
  );
}
/** Solta, assenta no lugar novo. Sem lugar, volta para de onde saiu. */
function terminar() {
  const f = figuraAtual;
  if (!f) return;
  figuraAtual = null;
  // A origem pode ter saído da tela com a troca de aba, e então ninguém mais avisa que terminou.
  definirArrastado(null);
  requestAnimationFrame(() => {
    f.largar();
    const el = f.soltou ? destino?.() : f.origem?.isConnected ? f.origem : null;
    if (el) terminarAnimacao(el);
    const r = el?.getBoundingClientRect(),
      fora = !r?.width || r.bottom < 0 || r.top > innerHeight;
    const some = () => f.caixa.remove();
    if (movimentoReduzido()) return some();
    const de = f.caixa.style.transform;
    let fim: Animation | undefined;
    if (fora || !f.w)
      fim = animar(f.caixa, [{ opacity: 1 }, { opacity: 0 }], 110);
    else {
      const s = r.width / f.w,
        para = `translate(${r.left - f.gx * (1 - s)}px, ${r.top - f.gy * (1 - s)}px)`;
      animar(
        f.dentro,
        [{}, { transform: `scale(${s})`, boxShadow: "0 0 0 0 transparent" }],
        190,
      );
      fim = animar(
        f.caixa,
        [
          { transform: de, opacity: 1 },
          { opacity: 1, offset: 0.65 },
          { transform: para, opacity: 0 },
        ],
        190,
      );
      if (f.soltou) animar(el!, [{ opacity: 0.3 }, { opacity: 1 }], 190);
    }
    if (fim) fim.onfinish = fim.oncancel = some;
    else some();
  });
}
export function ativarPreviaDoArraste() {
  addEventListener("dragstart", iniciar);
  addEventListener("dragover", mover, true);
  // Se a origem sumiu, o fim do arraste nunca chega.
  addEventListener(
    "drop",
    () => {
      if (!figuraAtual) return;
      figuraAtual.soltou = true;
      const f = figuraAtual;
      setTimeout(() => {
        if (figuraAtual === f) terminar();
      });
    },
    true,
  );
  addEventListener("dragend", terminar);
  addEventListener("pointermove", (ev) => {
    if (figuraAtual && ev.isTrusted && !ev.buttons) terminar();
  });
}
