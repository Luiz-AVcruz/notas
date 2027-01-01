// Traços sobre a página, no formato de elementos do Excalidraw.
import { t } from "./idiomas";
import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { novoId } from "./acervo";
import { escondidoEm } from "./recolher";
import { esquema, type Traco } from "./esquema";
import type { Ferramenta } from "./preferencias";
import { SelecaoDeTracos } from "./selecao-de-tracos";
import type { Momento } from "./som";

let carregada: typeof import("@excalidraw/excalidraw") | null = null;
export const excalidraw = async () =>
  (carregada ??= await import("@excalidraw/excalidraw"));

export const CORES = [
  { nome: t("Grafite"), hex: "#1e1e1e", variavel: "--tinta" },
  { nome: t("Vermelho"), hex: "#c92a2a", variavel: "--vermelho" },
  { nome: t("Azul"), hex: "#1864ab", variavel: "--azul" },
  { nome: t("Verde"), hex: "#2b8a3e", variavel: "--verde" },
  { nome: t("Amarelo"), hex: "#f2b705", variavel: "--amarelo" },
];
const variavelDe = new Map(CORES.map((c) => [c.hex, `var(${c.variavel})`]));
export const corNaTela = (hex: string = CORES[0].hex) =>
  variavelDe.get(hex.toLowerCase()) ?? hex;

export type Ponto = [x: number, y: number, pressao: number];
export type Caixa = [x1: number, y1: number, x2: number, y2: number];
const arredondar = (n: number) => Math.round(n * 100) / 100;
const numeroAleatorio = () => Math.floor(Math.random() * 2 ** 31);
export const ehMarcaTexto = (e: Traco) =>
  e.type === "freedraw" && e.opacity < 60;

export function novoTraco(
  ferramenta: Ferramenta,
  pontos: Ponto[],
  cor: string,
  pressaoReal = false,
): Traco {
  // Um toque só vira um ponto: a biblioteca descarta traços com menos de dois pontos.
  if (pontos.length === 1) pontos = [pontos[0], pontos[0]];
  const [x0, y0] = pontos[0],
    [x1, y1] = pontos.at(-1)!;
  const comum = {
    id: novoId() + novoId(),
    x: arredondar(x0),
    y: arredondar(y0),
    width: 0,
    height: 0,
    angle: 0,
    strokeColor: cor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: null,
    roundness: null,
    seed: numeroAleatorio(),
    version: 1,
    versionNonce: numeroAleatorio(),
    isDeleted: false,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
  };
  if (ferramenta === "caneta" || ferramenta === "marca") {
    const rel = pontos.map(([x, y]) => [
        arredondar(x - x0),
        arredondar(y - y0),
      ]),
      xs = rel.map((p) => p[0]),
      ys = rel.map((p) => p[1]);
    return {
      ...comum,
      type: "freedraw",
      points: rel,
      pressures: pressaoReal ? pontos.map((p) => arredondar(p[2])) : [],
      simulatePressure: !pressaoReal,
      lastCommittedPoint: rel.at(-1),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
      strokeWidth: ferramenta === "marca" ? 4 : 0.8,
      opacity: ferramenta === "marca" ? 35 : 100,
    };
  }
  if (ferramenta === "linha" || ferramenta === "seta")
    return {
      ...comum,
      type: ferramenta === "seta" ? "arrow" : "line",
      points: [
        [0, 0],
        [arredondar(x1 - x0), arredondar(y1 - y0)],
      ],
      width: Math.abs(x1 - x0),
      height: Math.abs(y1 - y0),
      lastCommittedPoint: null,
      startBinding: null,
      endBinding: null,
      startArrowhead: null,
      endArrowhead: ferramenta === "seta" ? "arrow" : null,
      ...(ferramenta === "seta" ? { elbowed: false } : {}),
    };
  return {
    ...comum,
    type: ferramenta === "elipse" ? "ellipse" : "rectangle",
    x: arredondar(Math.min(x0, x1)),
    y: arredondar(Math.min(y0, y1)),
    width: arredondar(Math.abs(x1 - x0)),
    height: arredondar(Math.abs(y1 - y0)),
    roundness: ferramenta === "retangulo" ? { type: 3 } : null,
  };
}
const medidorDeTexto = document.createElement("canvas").getContext("2d")!;
export const TAMANHO_SOLTO = 17;
export function tracoDeTexto(
  texto: string,
  x: number,
  y: number,
  cor: string,
): Traco {
  medidorDeTexto.font = `${TAMANHO_SOLTO}px ${getComputedStyle(document.body).fontFamily}`;
  const linhas = texto.split("\n"),
    largura =
      Math.max(...linhas.map((l) => medidorDeTexto.measureText(l).width)) + 2;
  return {
    ...novoTraco(
      "retangulo",
      [
        [x, y, 0],
        [x + largura, y + linhas.length * TAMANHO_SOLTO * 1.25, 0],
      ],
      cor,
    ),
    type: "text",
    roundness: null,
    text: texto,
    originalText: texto,
    fontSize: TAMANHO_SOLTO,
    fontFamily: 2,
    textAlign: "left",
    verticalAlign: "top",
    containerId: null,
    autoResize: true,
    lineHeight: 1.25,
  };
}
export const alterarTraco = (e: Traco, mudanca: Partial<Traco>): Traco => ({
  ...e,
  ...mudanca,
  version: (e.version ?? 1) + 1,
  versionNonce: numeroAleatorio(),
  updated: Date.now(),
});
export const deslocar = (es: Traco[], dx: number, dy: number) =>
  es.map((e) => ({ ...e, x: arredondar(e.x + dx), y: arredondar(e.y + dy) }));

const girar = (
  x: number,
  y: number,
  cx: number,
  cy: number,
  angulo: number,
): [number, number] => {
  const s = Math.sin(angulo),
    c = Math.cos(angulo);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
};
export function limites(e: Traco): Caixa {
  const reta = limitesSemGiro(e);
  if (!e.angle) return reta;
  const [a, b, c, d] = reta,
    cantos = [
      [a, b],
      [c, b],
      [c, d],
      [a, d],
    ].map(([x, y]) => girar(x, y, (a + c) / 2, (b + d) / 2, e.angle));
  return [
    Math.min(...cantos.map((p) => p[0])),
    Math.min(...cantos.map((p) => p[1])),
    Math.max(...cantos.map((p) => p[0])),
    Math.max(...cantos.map((p) => p[1])),
  ];
}
function limitesSemGiro(e: Traco): Caixa {
  if (!e.points?.length) return [e.x, e.y, e.x + e.width, e.y + e.height];
  let a = Infinity,
    b = Infinity,
    c = -Infinity,
    d = -Infinity;
  for (const [x, y] of e.points) {
    a = Math.min(a, x);
    b = Math.min(b, y);
    c = Math.max(c, x);
    d = Math.max(d, y);
  }
  return [e.x + a, e.y + b, e.x + c, e.y + d];
}
export const limitesDe = (es: Traco[]) =>
  es
    .map(limites)
    .reduce(
      (a, b) =>
        [
          Math.min(a[0], b[0]),
          Math.min(a[1], b[1]),
          Math.max(a[2], b[2]),
          Math.max(a[3], b[3]),
        ] as Caixa,
    );

const distanciaAoSegmento = (
  x: number,
  y: number,
  a: number,
  b: number,
  c: number,
  d: number,
) => {
  const dx = c - a,
    dy = d - b,
    k =
      dx || dy
        ? Math.max(
            0,
            Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)),
          )
        : 0;
  return Math.hypot(x - a - k * dx, y - b - k * dy);
};
/** Distância até o risco em si. O interior de um círculo não conta, para dar para clicar no texto circulado. */
export function distanciaDe(e: Traco, x: number, y: number): number {
  const [a, b, c, d] = limitesSemGiro(e);
  if (e.angle) [x, y] = girar(x, y, (a + c) / 2, (b + d) / 2, -e.angle);
  if (x < a - 30 || x > c + 30 || y < b - 30 || y > d + 30) return Infinity;
  if (e.points?.length) {
    let m = Math.hypot(x - e.x - e.points[0][0], y - e.y - e.points[0][1]);
    for (let i = 1; i < e.points.length; i++)
      m = Math.min(
        m,
        distanciaAoSegmento(
          x,
          y,
          e.x + e.points[i - 1][0],
          e.y + e.points[i - 1][1],
          e.x + e.points[i][0],
          e.y + e.points[i][1],
        ),
      );
    return Math.max(0, m - e.strokeWidth * (e.type === "freedraw" ? 2 : 0.5));
  }
  const dentro = x >= a && x <= c && y >= b && y <= d;
  if (
    e.type === "text" ||
    (dentro && e.backgroundColor && e.backgroundColor !== "transparent")
  )
    return dentro ? 0 : Infinity;
  if (e.type === "ellipse") {
    const rx = e.width / 2 || 1,
      ry = e.height / 2 || 1,
      ang = Math.atan2((y - b - ry) / ry, (x - a - rx) / rx);
    return Math.hypot(
      x - (a + rx + rx * Math.cos(ang)),
      y - (b + ry + ry * Math.sin(ang)),
    );
  }
  return Math.min(
    distanciaAoSegmento(x, y, a, b, c, b),
    distanciaAoSegmento(x, y, c, b, c, d),
    distanciaAoSegmento(x, y, c, d, a, d),
    distanciaAoSegmento(x, y, a, d, a, b),
  );
}

// ---------- figura ----------
const SVG = "http://www.w3.org/2000/svg";
/** Contorno do traço livre, com a função do próprio Excalidraw. A ponta vai até onde a mão parou, durante e depois do gesto. */
export function contorno(e: Traco): string {
  if (carregada)
    return carregada.getFreeDrawSvgPath({
      ...e,
      lastCommittedPoint: e.points.at(-1),
    });
  return e.points
    .map(([x, y]: number[], i: number) => `${i ? "L" : "M"}${x} ${y}`)
    .join("");
}
interface Figura {
  svg: SVGSVGElement;
  x: number;
  y: number;
}
/** Figuras são feitas aos poucos, para abrir uma nota cheia de traços não travar a digitação. */
const filaDeDesenho: (() => void)[] = [];
let processandoFila = false;
function enfileirarDesenho<T>(tarefa: () => Promise<T> | T): Promise<T> {
  return new Promise((ok, falha) => {
    filaDeDesenho.push(() => {
      try {
        Promise.resolve(tarefa()).then(ok, falha);
      } catch (e) {
        falha(e);
      }
    });
    if (processandoFila) return;
    processandoFila = true;
    const processarFila = () => {
      const limite = performance.now() + 8;
      while (filaDeDesenho.length && performance.now() < limite)
        filaDeDesenho.shift()!();
      if (filaDeDesenho.length) requestAnimationFrame(processarFila);
      else processandoFila = false;
    };
    queueMicrotask(processarFila);
  });
}
const figurasProntas = new Map<string, Promise<Figura>>();
const chaveDe = (es: Traco[]) =>
  es.map((e) => `${e.id}:${e.version}:${e.versionNonce}`).join();

async function desenharFigura(es: Traco[]): Promise<Figura> {
  const { exportToSvg, restoreElements, getCommonBounds } = await excalidraw(),
    [e] = es;
  if (es.length === 1 && e.type === "freedraw" && !e.angle) {
    const [x, y] = limites(e),
      svg = document.createElementNS(SVG, "svg"),
      risco = document.createElementNS(SVG, "path");
    risco.setAttribute("d", contorno(e));
    risco.setAttribute("transform", `translate(${e.x - x} ${e.y - y})`);
    risco.style.fill = corNaTela(e.strokeColor);
    risco.style.fillOpacity = String(e.opacity / 100);
    svg.append(risco);
    return { svg: removerMoldura(svg), x, y };
  }
  const elements = restoreElements(structuredClone(es) as any, null) as any;
  const [x, y] = getCommonBounds(elements.filter((f: Traco) => !f.containerId));
  const svg = await exportToSvg({
    elements,
    files: null,
    appState: { exportBackground: false, viewBackgroundColor: "transparent" },
    exportPadding: 0,
    skipInliningFonts: true,
  });
  svg.querySelectorAll("style, metadata").forEach((s: Element) => s.remove());
  for (const no of svg.querySelectorAll("[stroke],[fill]"))
    for (const atributo of ["stroke", "fill"]) {
      const v = variavelDe.get(no.getAttribute(atributo)?.toLowerCase() ?? "");
      if (v) {
        no.removeAttribute(atributo);
        (no as SVGElement).style.setProperty(atributo, v);
      }
    }
  if (es.some((f) => f.type === "text" && f.fontFamily === 2))
    svg.querySelectorAll("text").forEach((t: SVGTextElement) => {
      t.removeAttribute("font-family");
      t.style.fontFamily = "inherit";
    });
  return { svg: removerMoldura(svg), x, y };
}
/** Sem a moldura, uma linha perfeitamente reta, que tem altura zero, também aparece. */
function removerMoldura(svg: SVGSVGElement) {
  svg.removeAttribute("viewBox");
  svg.setAttribute("width", "1");
  svg.setAttribute("height", "1");
  return svg;
}
function figuraDe(es: Traco[]): Promise<Figura> {
  const k = chaveDe(es);
  let p = figurasProntas.get(k);
  if (!p) {
    p = enfileirarDesenho(() => desenharFigura(es));
    p.catch(() => figurasProntas.delete(k));
    figurasProntas.set(k, p);
    if (figurasProntas.size > 1500)
      figurasProntas.delete(figurasProntas.keys().next().value!);
  }
  return p;
}
/** Rótulo preso a uma forma é desenhado junto com ela. */
function agruparTracos(tracos: Traco[]): Traco[][] {
  const ids = new Set(tracos.map((e) => e.id));
  return tracos
    .filter((e) => !e.containerId || !ids.has(e.containerId))
    .map((e) => [e, ...tracos.filter((f) => f.containerId === e.id)]);
}

// ---------- onde cada traço está preso ----------
export type Ancora =
  | { tipo: "texto"; de: number; ate: number; marca: string; margem: boolean }
  | { tipo: "bloco"; pos: number };
export function ancorasDe(doc: Node): { ancora: Ancora; tracos: Traco[] }[] {
  const saida: { ancora: Ancora; tracos: Traco[] }[] = [],
    porMarca = new Map<string, Ancora & { tipo: "texto" }>();
  doc.descendants((no, pos) => {
    if (no.attrs.tracos?.length)
      saida.push({ ancora: { tipo: "bloco", pos }, tracos: no.attrs.tracos });
    if (no.isInline)
      for (const k of no.marks) {
        if (k.type !== esquema.marks.risco) continue;
        const ja = porMarca.get(k.attrs.id);
        // Se o parágrafo foi dividido no meio da marca, o traço fica com a primeira parte.
        if (ja) {
          if (ja.ate === pos) ja.ate = pos + no.nodeSize;
          continue;
        }
        const ancora = {
          tipo: "texto" as const,
          de: pos,
          ate: pos + no.nodeSize,
          marca: k.attrs.id,
          margem: k.attrs.margem,
        };
        porMarca.set(k.attrs.id, ancora);
        saida.push({ ancora, tracos: k.attrs.tracos });
      }
    return true;
  });
  return saida;
}

/** "sobra" é quanto a figura começa antes do ponto de origem do traço. A posição muda sozinha quando ele só anda. */
export interface Peca {
  id: string;
  el: HTMLElement;
  chave: string;
  dx: number;
  dy: number;
  sobra: [number, number] | null;
  tracos: Traco[];
  ancora: Ancora;
}

/** Desenha os traços de uma vista e responde a perguntas de posição. As coordenadas são da página, sem a escala. */
export class Camada {
  readonly el = document.createElement("div");
  readonly pecas = new Map<string, Peca>();
  private etiquetas = document.createElement("div");
  private provisorios = new Map<string, Element>();
  private origens = new Map<string, [number, number] | null>();

  constructor(
    private vista: () => EditorView,
    private escala: () => number,
    private etiqueta: (m: Momento) => HTMLElement,
  ) {
    this.el.className = "camada";
    this.etiquetas.className = "etiquetas-de-traco";
    this.el.append(this.etiquetas);
  }
  local(x: number, y: number): [number, number] {
    const r = this.el.getBoundingClientRect(),
      z = this.escala();
    return [(x - r.left) / z, (y - r.top) / z];
  }
  tela(x: number, y: number): [number, number] {
    const r = this.el.getBoundingClientRect(),
      z = this.escala();
    return [x * z + r.left, y * z + r.top];
  }

  origem(ancora: Ancora): [number, number] | null {
    const v = this.vista();
    // O que está num trecho fechado não aparece, e os traços dele também não.
    if (
      escondidoEm(
        v.state.doc,
        ancora.tipo === "texto" ? ancora.de : ancora.pos,
      ) !== null
    )
      return null;
    try {
      if (ancora.tipo === "texto") {
        const c = v.coordsAtPos(ancora.de, 1),
          $de = v.state.doc.resolve(ancora.de);
        const dom = ancora.margem ? v.nodeDOM($de.before()) : null;
        return this.local(
          dom instanceof HTMLElement
            ? dom.getBoundingClientRect().left
            : c.left,
          c.top,
        );
      }
      const dom = v.nodeDOM(ancora.pos);
      if (!(dom instanceof HTMLElement)) return null;
      const r = dom.getBoundingClientRect();
      return this.local(r.left, r.top);
    } catch {
      return null;
    }
  }
  private origemDe(a: Ancora) {
    const k = a.tipo === "texto" ? `t${a.de}${a.margem}` : `b${a.pos}`;
    if (!this.origens.has(k)) this.origens.set(k, this.origem(a));
    return this.origens.get(k)!;
  }

  sincronizar() {
    const vistos = new Set<string>(),
      etiquetas: HTMLElement[] = [];
    for (const { ancora, tracos } of ancorasDe(this.vista().state.doc)) {
      for (const u of agruparTracos(tracos)) {
        const { id } = u[0],
          chave = chaveDe(u);
        if (vistos.has(id)) continue;
        vistos.add(id);
        let peca = this.pecas.get(id);
        if (!peca) {
          const el = document.createElement("div"),
            [dx, dy] = limitesDe(u);
          el.className = "traco";
          peca = { id, el, chave: "", dx, dy, sobra: null, ancora, tracos: u };
          this.pecas.set(id, peca);
          this.el.insertBefore(el, this.etiquetas);
        }
        Object.assign(peca, { ancora, tracos: u });
        if (peca.sobra) {
          peca.dx = u[0].x + peca.sobra[0];
          peca.dy = u[0].y + peca.sobra[1];
        }
        const [x1, y1, x2, y2] = limitesDe(u);
        peca.el.style.setProperty("--w", `${x2 - x1}px`);
        peca.el.style.setProperty("--h", `${y2 - y1}px`);
        peca.el.classList.toggle("marca-texto", ehMarcaTexto(u[0]));
        if (peca.chave === chave) continue;
        peca.chave = chave;
        const alvo = peca;
        figuraDe(u)
          .then(({ svg, x, y }) => {
            if (alvo.chave !== chave) return;
            // A figura pode ter sido feita antes de um movimento; vale onde o traço está agora.
            alvo.sobra = [x - u[0].x, y - u[0].y];
            alvo.dx = alvo.tracos[0].x + alvo.sobra[0];
            alvo.dy = alvo.tracos[0].y + alvo.sobra[1];
            alvo.el.replaceChildren(svg.cloneNode(true));
            this.removerProvisorio(id);
            this.logo();
          })
          .catch((e) => console.error("traço não desenhado", e));
      }
      // Riscos feitos juntos mostram uma etiqueta só, a do primeiro.
      const ligado = tracos.find((e) => e.customData?.momento);
      if (ligado) {
        const el = this.etiqueta(ligado.customData.momento);
        el.dataset.de = ligado.containerId ?? ligado.id;
        etiquetas.push(el);
      }
    }
    for (const [id, p] of this.pecas)
      if (!vistos.has(id)) {
        p.el.remove();
        this.pecas.delete(id);
        this.removerProvisorio(id);
      }
    this.etiquetas.replaceChildren(...etiquetas);
    this.posicionar();
  }
  posicionar() {
    this.origens.clear();
    const { selection } = this.vista().state,
      escolhidos = selection instanceof SelecaoDeTracos ? selection.ids : null;
    for (const [id, p] of this.pecas) {
      const o = this.origemDe(p.ancora),
        [de, ate] =
          p.ancora.tipo === "texto"
            ? [p.ancora.de, p.ancora.ate]
            : [p.ancora.pos, p.ancora.pos + 1];
      p.el.hidden = !o;
      if (o)
        p.el.style.transform = `translate(${arredondar(o[0] + p.dx)}px, ${arredondar(o[1] + p.dy)}px)`;
      p.el.classList.toggle("escolhido", !!escolhidos?.has(id));
      // Dentro de um desenho escolhido, quem mostra a cor é o bloco inteiro.
      p.el.classList.toggle(
        "na-selecao",
        p.ancora.tipo === "texto" &&
          !escolhidos &&
          !selection.empty &&
          selection.from <= de &&
          selection.to >= ate,
      );
    }
    if (this.etiquetas.childElementCount) this.posicionarEtiquetas();
  }
  /** A etiqueta de um traço sobre texto fica na margem, como a das frases, para não cobrir palavras. Num desenho, fica junto do traço. */
  private posicionarEtiquetas() {
    const v = this.vista(),
      ocupadas = [
        ...v.dom.querySelectorAll<HTMLElement>(
          ":scope > * > .etiquetas.na-margem .etiqueta, :scope > .etiquetas.na-margem .etiqueta",
        ),
      ].map((e) => {
        const r = e.getBoundingClientRect();
        return this.local(r.left, r.top)[1];
      });
    for (const el of this.etiquetas.children as HTMLCollectionOf<HTMLElement>) {
      const p = this.pecas.get(el.dataset.de!),
        o = p && this.origemDe(p.ancora);
      el.hidden = !o;
      if (!p || !o) continue;
      let [x, y] = limitesDe(p.tracos);
      if (p.ancora.tipo === "bloco") {
        x += o[0];
        y += o[1] - 16;
      } else {
        const $de = v.state.doc.resolve(p.ancora.de),
          dom = v.nodeDOM($de.before()),
          r = dom instanceof HTMLElement ? dom.getBoundingClientRect() : null,
          solto = $de.depth === 1;
        x =
          (r ? this.local(r.left, r.top)[0] : o[0]) -
          el.offsetWidth -
          (solto ? 28 : 3);
        y = o[1] + 3;
        if (solto) {
          while (ocupadas.some((q) => Math.abs(q - y) < 15)) y += 16;
          ocupadas.push(y);
        }
      }
      el.style.transform = `translate(${arredondar(x)}px, ${arredondar(y)}px)`;
    }
  }
  private quadro = 0;
  /** Muitas figuras ficam prontas quase juntas. Reposiciona uma vez só por quadro. */
  private logo() {
    this.quadro ||= requestAnimationFrame(() => {
      this.quadro = 0;
      if (this.el.isConnected) this.posicionar();
    });
  }
  /** Mantém visível o risco recém-feito até a figura definitiva ficar pronta. */
  manterProvisorio(id: string, vivo: Element) {
    this.provisorios.set(id, vivo);
  }
  private removerProvisorio(id: string) {
    this.provisorios.get(id)?.remove();
    this.provisorios.delete(id);
  }

  /** Traços em coordenadas da página. */
  tracosNaPagina(p: Peca): Traco[] {
    const o = this.origem(p.ancora);
    return o ? deslocar(p.tracos, o[0], o[1]) : p.tracos;
  }
  limitesVerticais(): [number, number] {
    let a = Infinity,
      b = -Infinity;
    for (const p of this.pecas.values()) {
      const o = this.origemDe(p.ancora);
      if (!o) continue;
      const l = limitesDe(p.tracos);
      a = Math.min(a, o[0] + l[0]);
      b = Math.max(b, o[0] + l[2]);
    }
    return [a, b];
  }
  encontrarPeca(
    cx: number,
    cy: number,
    folga: number,
    marcaTextoTambem = false,
  ): Peca | null {
    const [x, y] = this.local(cx, cy);
    let melhor: Peca | null = null,
      menor = folga;
    this.origens.clear();
    for (const p of this.pecas.values()) {
      // Marca-texto sobre palavras não atrapalha clicar nelas.
      if (
        !marcaTextoTambem &&
        p.ancora.tipo === "texto" &&
        ehMarcaTexto(p.tracos[0])
      )
        continue;
      const o = this.origemDe(p.ancora);
      if (!o) continue;
      for (const e of p.tracos) {
        const d = distanciaDe(e, x - o[0], y - o[1]);
        if (d <= menor) {
          menor = d;
          melhor = p;
        }
      }
    }
    return melhor;
  }
  destacar(ids: ReadonlySet<string>) {
    for (const [id, p] of this.pecas)
      p.el.classList.toggle("soando", ids.has(id));
  }
}

export function comNovosIds(tracos: Traco[]): Traco[] {
  const troca = new Map(tracos.map((e) => [e.id, novoId() + novoId()]));
  const ponta = (b: any) =>
    b && troca.has(b.elementId)
      ? { ...b, elementId: troca.get(b.elementId) }
      : null;
  return tracos.map((e) => ({
    ...e,
    id: troca.get(e.id),
    ...(e.containerId ? { containerId: troca.get(e.containerId) ?? null } : {}),
    boundElements:
      e.boundElements
        ?.map((b: any) => ({ ...b, id: troca.get(b.id) }))
        .filter((b: any) => b.id) ?? null,
    ...("startBinding" in e
      ? { startBinding: ponta(e.startBinding), endBinding: ponta(e.endBinding) }
      : {}),
  }));
}
