// Gestos sobre a página: riscar, apagar, mover, marcar texto e escrever solto.
import { t } from "./idiomas";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { esquema, type Traco } from "./esquema";
import type { EditorVivo } from "./editor";
import { destinoDe, inserirTracos, palavrasNaArea } from "./ancoras";
import {
  corDe,
  ferramentaAtiva,
  escolherFerramenta,
  type Ferramenta,
} from "./preferencias";
import { menus } from "./menus";
import { foco, paginas, type Pagina } from "./pagina";
import { removerEspacosVazios, alterarTracos } from "./tracos";
import { posicoesDosTracos, SelecaoDeTracos } from "./selecao-de-tracos";
import { emAndamento, duracaoDe, instante, irAoInstante, som } from "./som";
import {
  contorno,
  corNaTela,
  deslocar,
  limitesDe,
  novoTraco,
  TAMANHO_SOLTO,
  tracoDeTexto,
  type Ancora,
  type Caixa,
  type Peca,
  type Ponto,
} from "./desenho";
import { agruparNumPasso, iniciarPasso } from "./documentos";

const SVG = "http://www.w3.org/2000/svg";
type Gesto =
  | {
      tipo: "riscar";
      ed: EditorVivo;
      ferramenta: Ferramenta;
      pontos: Ponto[];
      vivo: SVGSVGElement;
      caneta: boolean;
      cor: string;
      moveu: boolean;
      x: number;
      y: number;
      momento: Traco | null;
      escrita: EditorVivo | null;
    }
  | {
      tipo: "apagar";
      pagina: Pagina;
      tracos: Map<EditorVivo, Set<string>>;
      realces: Map<EditorVivo, Map<string, { de: number; ate: number }>>;
      ultimo: [number, number];
    }
  | {
      tipo: "mover";
      ed: EditorVivo;
      pecas: Peca[];
      x: number;
      y: number;
      origem: [number, number];
      noAr: HTMLElement | null;
      guia: HTMLElement;
    };

const momentoAgora = () => {
  const m = emAndamento() ? instante() : null;
  return m && { ...m, exato: !!m.fim };
};
/** O último risco, para juntar letras escritas em sequência. */
let ultimoTraco: {
  ed: EditorVivo;
  id: string;
  caixa: Caixa;
  quando: number;
} | null = null;

export function ligarGestos(pagina: Pagina): () => void {
  const { area } = pagina;
  let gesto: Gesto | null = null;

  const ferramentaDe = (e: PointerEvent): Ferramenta => {
    if (e.pointerType === "pen" && e.buttons & 32) return "borracha";
    const { ferramenta, ultima } = ferramentaAtiva.ler(),
      desenho: Ferramenta =
        ultima === "texto" || ultima === "borracha" ? "caneta" : ultima;
    if (ferramenta !== "escrever")
      return e.ctrlKey || e.metaKey ? "escrever" : ferramenta; // Ctrl solta a caneta por um instante, para escolher e mover
    return e.pointerType === "pen" || e.altKey ? desenho : "escrever";
  };

  const baixar = (e: PointerEvent) => {
    if (
      gesto ||
      (e.button !== 0 && !(e.pointerType === "pen" && e.buttons & 32))
    )
      return;
    const alvo = e.target as HTMLElement,
      r = area.getBoundingClientRect();
    if (
      e.clientX > r.left + area.clientWidth ||
      alvo.closest(".solto-em-edicao")
    )
      return;
    const ferramenta = ferramentaDe(e);
    // Botões continuam sendo botões com a caneta na mão. A onda não: riscar em cima dela aponta para o som.
    const clicavel = alvo.closest(".clicavel, input, textarea, button");
    if (
      clicavel &&
      (ferramenta === "escrever" || !clicavel.classList.contains("onda"))
    )
      return;
    const ed = pagina.editoresEm(e.clientX, e.clientY)[0];
    if (!ed) return;
    if (ferramenta === "escrever") return escolherTraco(e, ed);

    e.preventDefault();
    e.stopPropagation();
    const escrita = foco.ler().editor;
    pagina.focar(ed);
    if (ferramenta === "texto") {
      editarTextoSolto(
        ed,
        ...ed.camada.local(e.clientX, e.clientY),
        undefined,
        escrita,
      );
      return;
    }
    area.setPointerCapture(e.pointerId);
    if (ferramenta === "borracha") {
      gesto = {
        tipo: "apagar",
        pagina,
        tracos: new Map(),
        realces: new Map(),
        ultimo: [e.clientX, e.clientY],
      };
      apagarEm(gesto, e.clientX, e.clientY);
      return;
    }
    const vivo = document.createElementNS(SVG, "svg");
    vivo.classList.add("vivo");
    if (ferramenta === "marca") vivo.classList.add("marca-texto");
    ed.camada.el.append(vivo);
    const [x, y] = ed.camada.local(e.clientX, e.clientY);
    gesto = {
      tipo: "riscar",
      ed,
      ferramenta,
      pontos: [[x, y, e.pressure || 0.5]],
      vivo,
      caneta: e.pointerType === "pen",
      cor: corDe(ferramenta),
      moveu: false,
      x: e.clientX,
      y: e.clientY,
      momento: momentoAgora(),
      escrita,
    };
  };

  /** No modo de escrever, clicar em cima de um risco o escolhe. Clicar no texto dentro de um círculo continua sendo clicar no texto. */
  const escolherTraco = (e: PointerEvent, ed: EditorVivo) => {
    let dono = ed,
      peca: Peca | null = null;
    for (const x of pagina.editoresEm(e.clientX, e.clientY)) {
      peca = x.camada.encontrarPeca(e.clientX, e.clientY, 5);
      if (peca) {
        dono = x;
        break;
      }
    }
    if (!peca) return;
    e.preventDefault();
    e.stopPropagation();
    const antes = dono.escolhidos;
    if (e.shiftKey) {
      const s = new Set(antes);
      if (s.has(peca.id)) s.delete(peca.id);
      else s.add(peca.id);
      if (s.size) dono.escolher(s);
      else dono.escreverPerto();
      return;
    }
    if (!antes.has(peca.id)) dono.escolher([peca.id]);
    area.setPointerCapture(e.pointerId);
    const guia = document.createElement("div");
    guia.className = "guia-de-palavras";
    gesto = {
      tipo: "mover",
      ed: dono,
      pecas: [...dono.escolhidos].flatMap(
        (id) => dono.camada.pecas.get(id) ?? [],
      ),
      x: e.clientX,
      y: e.clientY,
      origem: dono.camada.local(e.clientX, e.clientY),
      noAr: null,
      guia,
    };
  };

  const mexer = (e: PointerEvent) => {
    if (!gesto) return passar(e);
    const eventos = e.getCoalescedEvents?.() ?? [];
    if (gesto.tipo === "riscar") {
      for (const p of eventos.length ? eventos : [e])
        continuarTraco(gesto, p, e.shiftKey);
      desenharProvisorio(gesto);
    } else if (gesto.tipo === "apagar") {
      const [x, y] = gesto.ultimo,
        passos = Math.max(
          1,
          Math.ceil(Math.hypot(e.clientX - x, e.clientY - y) / 6),
        );
      for (let i = 1; i <= passos; i++)
        apagarEm(
          gesto,
          x + ((e.clientX - x) * i) / passos,
          y + ((e.clientY - y) * i) / passos,
        );
      gesto.ultimo = [e.clientX, e.clientY];
    } else moverTracos(gesto, e.clientX, e.clientY);
  };
  const soltar = (e: PointerEvent) => {
    if (!gesto) return;
    const g = gesto;
    gesto = null;
    if (area.hasPointerCapture(e.pointerId))
      area.releasePointerCapture(e.pointerId);
    if (g.tipo === "riscar") terminarTraco(g);
    else if (g.tipo === "apagar") terminarBorracha(g);
    else terminarMovimento(g, e.clientX, e.clientY);
  };
  const cancelar = () => {
    if (!gesto) return;
    if (gesto.tipo === "riscar") gesto.vivo.remove();
    else if (gesto.tipo === "mover") encerrarMovimento(gesto);
    else
      for (const [ed, ids] of gesto.tracos)
        for (const id of ids)
          ed.camada.pecas.get(id)?.el.classList.remove("apagando");
    gesto = null;
  };
  // Esc, ou desfazer, no meio de um gesto desiste dele.
  const tecla = (e: KeyboardEvent) => {
    if (
      gesto &&
      (e.key === "Escape" ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z"))
    ) {
      e.preventDefault();
      e.stopPropagation();
      cancelar();
    }
  };

  /** Mostra que dá para pegar um risco, e deixa a caneta de mesa riscar em vez de rolar a página. */
  const passar = (e: PointerEvent) => {
    area.classList.toggle("com-caneta", e.pointerType === "pen");
    if (
      e.buttons ||
      ferramentaDe(e) !== "escrever" ||
      (e.target as HTMLElement).closest?.(".clicavel")
    ) {
      area.classList.remove("sobre-traco");
      return;
    }
    area.classList.toggle(
      "sobre-traco",
      pagina
        .editoresEm(e.clientX, e.clientY)
        .some(
          (ed) =>
            ed.camada.pecas.size &&
            ed.camada.encontrarPeca(e.clientX, e.clientY, 5),
        ),
    );
  };
  const cliqueDuplo = (e: MouseEvent) => {
    if (
      ferramentaAtiva.ler().ferramenta !== "escrever" ||
      (e.target as HTMLElement).closest(".clicavel")
    )
      return;
    for (const ed of pagina.editoresEm(e.clientX, e.clientY)) {
      const peca = ed.camada.encontrarPeca(e.clientX, e.clientY, 5),
        texto = peca?.tracos.find((t) => t.type === "text");
      if (peca && texto && peca.tracos.length === 1) {
        e.preventDefault();
        e.stopPropagation();
        const [t] = ed.camada.tracosNaPagina(peca);
        editarTextoSolto(ed, t.x, t.y, { id: peca.id, traco: t });
        return;
      }
    }
    const espaco = (e.target as HTMLElement).closest<HTMLElement>(".espaco"),
      ed = pagina.editoresEm(e.clientX, e.clientY)[0];
    if (espaco && ed?.el.contains(espaco)) {
      e.preventDefault();
      menus.mudar({
        quadro: { editor: ed, pos: ed.vista.posAtDOM(espaco, 0) },
      });
    }
  };

  area.addEventListener("pointerdown", baixar, true);
  area.addEventListener("pointermove", mexer, true);
  area.addEventListener("pointerup", soltar, true);
  area.addEventListener("pointercancel", cancelar, true);
  area.addEventListener("dblclick", cliqueDuplo, true);
  addEventListener("keydown", tecla, true);
  return () => {
    cancelar();
    area.removeEventListener("pointerdown", baixar, true);
    area.removeEventListener("pointermove", mexer, true);
    area.removeEventListener("pointerup", soltar, true);
    area.removeEventListener("pointercancel", cancelar, true);
    area.removeEventListener("dblclick", cliqueDuplo, true);
    removeEventListener("keydown", tecla, true);
  };
}

// ---------- riscar ----------
function continuarTraco(
  g: Gesto & { tipo: "riscar" },
  e: PointerEvent,
  reto: boolean,
) {
  let [x, y] = g.ed.camada.local(e.clientX, e.clientY);
  g.moveu ||= Math.hypot(e.clientX - g.x, e.clientY - g.y) > 3;
  if (g.ferramenta === "caneta" || g.ferramenta === "marca") {
    const [a, b] = g.pontos.at(-1)!;
    if (Math.hypot(x - a, y - b) >= 1) g.pontos.push([x, y, e.pressure || 0.5]);
    return;
  }
  const [x0, y0] = g.pontos[0];
  if (reto) {
    if (g.ferramenta === "linha" || g.ferramenta === "seta") {
      const ang =
          Math.round(Math.atan2(y - y0, x - x0) / (Math.PI / 12)) *
          (Math.PI / 12),
        d = Math.hypot(x - x0, y - y0);
      x = x0 + d * Math.cos(ang);
      y = y0 + d * Math.sin(ang);
    } else {
      const l = Math.max(Math.abs(x - x0), Math.abs(y - y0));
      x = x0 + l * Math.sign(x - x0 || 1);
      y = y0 + l * Math.sign(y - y0 || 1);
    }
  }
  g.pontos[1] = [x, y, 0.5];
}
function desenharProvisorio(g: Gesto & { tipo: "riscar" }) {
  const [x0, y0] = g.pontos[0],
    [x1, y1] = g.pontos.at(-1)!,
    risco = document.createElementNS(SVG, "path");
  if (g.ferramenta === "caneta" || g.ferramenta === "marca") {
    const t = novoTraco(g.ferramenta, g.pontos, g.cor, g.caneta);
    risco.setAttribute("d", contorno(t));
    risco.setAttribute("transform", `translate(${t.x} ${t.y})`);
    risco.style.fill = corNaTela(g.cor);
    risco.style.fillOpacity = String(t.opacity / 100);
  } else {
    let d = `M${x0} ${y0}L${x1} ${y1}`;
    if (g.ferramenta === "seta") {
      const a = Math.atan2(y1 - y0, x1 - x0),
        l = Math.min(20, Math.hypot(x1 - x0, y1 - y0) / 2);
      for (const v of [-0.35, 0.35])
        d += `M${x1} ${y1}L${x1 - l * Math.cos(a + v)} ${y1 - l * Math.sin(a + v)}`;
    }
    const [a, b, w, h] = [
      Math.min(x0, x1),
      Math.min(y0, y1),
      Math.abs(x1 - x0),
      Math.abs(y1 - y0),
    ];
    if (g.ferramenta === "elipse")
      d = `M${a} ${b + h / 2}a${w / 2} ${h / 2} 0 1 0 ${w} 0a${w / 2} ${h / 2} 0 1 0 ${-w} 0`;
    if (g.ferramenta === "retangulo") {
      const q = Math.min(32, Math.min(w, h) * 0.25);
      d = `M${a + q} ${b}h${w - 2 * q}q${q} 0 ${q} ${q}v${h - 2 * q}q0 ${q} ${-q} ${q}h${2 * q - w}q${-q} 0 ${-q} ${-q}v${2 * q - h}q0 ${-q} ${q} ${-q}`;
    }
    risco.setAttribute("d", d);
    Object.assign(risco.style, {
      fill: "none",
      stroke: corNaTela(g.cor),
      strokeWidth: "2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
    });
  }
  g.vivo.replaceChildren(risco);
}
function terminarTraco(g: Gesto & { tipo: "riscar" }) {
  const { ed, pontos } = g;
  // Com o mouse, clicar sem arrastar quer dizer "quero escrever aqui". Com a caneta, é um ponto.
  if (!g.moveu && !g.caneta) {
    g.vivo.remove();
    // Na onda, um clique continua indo ao ponto do som, sem largar a caneta.
    const onda = document
        .elementFromPoint(g.x, g.y)
        ?.closest<HTMLElement>(".onda"),
      audio = onda?.closest<HTMLElement>("[data-audio]")?.dataset.audio;
    if (onda && audio) {
      if (som.ler().gravando) return;
      const r = onda.getBoundingClientRect();
      ed.escolherSom(
        ed.vista.posAtDOM(onda.closest(".material")!, 0),
        g.escrita,
      );
      return irAoInstante(
        audio,
        Math.min(1, Math.max(0, (g.x - r.left) / r.width)) * duracaoDe(audio),
      );
    }
    escolherFerramenta("escrever");
    return posicionarCursor(ed, g.x, g.y);
  }
  if (g.ferramenta === "marca" && marcarTexto(ed, pontos, g.cor)) {
    g.vivo.remove();
    return;
  }
  const traco = novoTraco(g.ferramenta, pontos, g.cor, g.caneta),
    caixa = limitesDe([traco]);
  if (
    g.ferramenta !== "caneta" &&
    g.ferramenta !== "marca" &&
    Math.max(caixa[2] - caixa[0], caixa[3] - caixa[1]) < 4
  ) {
    g.vivo.remove();
    return;
  }
  if (g.momento) traco.customData = { momento: g.momento };
  const u = ultimoTraco,
    vizinho =
      u &&
      u.ed === ed &&
      Date.now() - u.quando < 1400 &&
      Math.max(
        u.caixa[0] - caixa[2],
        caixa[0] - u.caixa[2],
        u.caixa[1] - caixa[3],
        caixa[1] - u.caixa[3],
      ) < 40;
  const { tr } = ed.vista.state,
    tamanho = tr.doc.content.size;
  try {
    inserirTracos(
      ed,
      tr,
      [traco],
      [pontos[0][0], pontos[0][1]],
      vizinho ? u.id : undefined,
    );
  } catch (e) {
    console.error(e);
    g.vivo.remove();
    return;
  }
  // Um desenho novo, aberto entre as linhas, leva a escrita para baixo dele. Riscar o que já existe não tira o cursor do lugar.
  if (tr.doc.content.size === tamanho) ed.guardarLugar(tr, g.escrita);
  ed.camada.manterProvisorio(traco.id, g.vivo);
  ed.vista.dispatch(iniciarPasso(tr));
  ultimoTraco = { ed, id: traco.id, quando: Date.now(), caixa };
  if (!ed.vista.hasFocus()) ed.vista.focus();
}
function posicionarCursor(ed: EditorVivo, x: number, y: number) {
  const { vista } = ed,
    r = vista.dom.getBoundingClientRect(),
    achado = vista.posAtCoords({
      left: Math.max(r.left + 2, Math.min(r.right - 2, x)),
      top: y,
    });
  const pos = achado?.pos ?? vista.state.doc.content.size;
  vista.dispatch(
    vista.state.tr.setSelection(
      TextSelection.near(vista.state.doc.resolve(pos), y > r.top ? -1 : 1),
    ),
  );
  vista.focus();
}

/** O marca-texto sobre palavras gruda nelas, como realce de verdade. Fora do texto, é tinta. */
function marcarTexto(ed: EditorVivo, pontos: Ponto[], hex: string): boolean {
  const { vista, camada } = ed,
    a = pontos[0],
    b = pontos.at(-1)!,
    [, y1, , y2] = limitesDe([
      { x: 0, y: 0, points: pontos.map(([x, y]) => [x, y]) },
    ]);
  // Começar um pouco antes da linha, ou acabar um pouco depois, é o gesto normal.
  const sobre = (p: Ponto) => {
    const r = vista.dom.getBoundingClientRect(),
      [x, y] = camada.tela(p[0], p[1]),
      pos = vista.posAtCoords({
        left: Math.max(r.left + 2, Math.min(r.right - 2, x)),
        top: y,
      })?.pos;
    if (
      pos === undefined ||
      !vista.state.doc
        .resolve(pos)
        .parent.type.allowsMarkType(esquema.marks.realce)
    )
      return null;
    return [-1, 1].some((lado) => {
      const c = vista.coordsAtPos(pos, lado);
      return y > c.top - 8 && y < c.bottom + 8 && Math.abs(x - c.left) < 40;
    })
      ? pos
      : null;
  };
  const de = sobre(a),
    ate = sobre(b);
  if (
    de === null ||
    ate === null ||
    (y2 - y1 > 40 && Math.abs(b[1] - a[1]) < 12)
  )
    return false;
  const [x1, y1t] = camada.tela(Math.min(a[0], b[0]), Math.min(a[1], b[1])),
    [x2, y2t] = camada.tela(Math.max(a[0], b[0]), Math.max(a[1], b[1]));
  const mesmaLinha = Math.abs(a[1] - b[1]) < 14,
    palavras = mesmaLinha
      ? palavrasNaArea(ed, [x1, (y1t + y2t) / 2 - 1, x2, (y1t + y2t) / 2 + 1])
      : null;
  const inicio = palavras?.de ?? Math.min(de, ate),
    fim = palavras?.ate ?? Math.max(de, ate);
  if (inicio === fim) return false;
  alternarRealce(ed, inicio, fim, hex);
  return true;
}
export function alternarRealce(
  ed: EditorVivo,
  de: number,
  ate: number,
  hex: string,
) {
  const { state } = ed.vista,
    marca = esquema.marks.realce.create({ hex });
  let tudo = true;
  state.doc.nodesBetween(de, ate, (no) => {
    if (no.isText && !marca.isInSet(no.marks)) tudo = false;
  });
  const tr = tudo
    ? state.tr.removeMark(de, ate, esquema.marks.realce)
    : state.tr.addMark(de, ate, marca);
  ed.vista.dispatch(iniciarPasso(tr.setMeta("lugar", de)));
}

// ---------- apagar ----------
function apagarEm(g: Gesto & { tipo: "apagar" }, x: number, y: number) {
  for (const ed of g.pagina.editoresEm(x, y)) {
    const peca = ed.camada.encontrarPeca(x, y, 7, true);
    if (peca) {
      if (!g.tracos.has(ed)) g.tracos.set(ed, new Set());
      g.tracos.get(ed)!.add(peca.id);
      peca.el.classList.add("apagando");
      return;
    }
    // Sem risco ali, a borracha tira o marca-texto das palavras.
    const pos = ed.vista.posAtCoords({ left: x, top: y })?.pos;
    if (pos === undefined) continue;
    const no = ed.vista.state.doc.nodeAt(pos),
      c = ed.vista.coordsAtPos(pos);
    if (
      !no?.isText ||
      !no.marks.some((m) => m.type === esquema.marks.realce) ||
      y < c.top ||
      y > c.bottom ||
      Math.abs(x - c.left) > 20
    )
      continue;
    const $p = ed.vista.state.doc.resolve(pos);
    // Vai até as pontas do realce, mesmo que ele atravesse trechos com outras marcas.
    const pai = $p.parent,
      tem = (i: number) =>
        i >= 0 &&
        i < pai.childCount &&
        pai.child(i).marks.some((m) => m.type === esquema.marks.realce);
    let i = $p.index(),
      j = i;
    while (tem(i - 1)) i--;
    while (tem(j + 1)) j++;
    let de = $p.start();
    for (let k = 0; k < i; k++) de += pai.child(k).nodeSize;
    let ate = de;
    for (let k = i; k <= j; k++) ate += pai.child(k).nodeSize;
    if (!g.realces.has(ed)) g.realces.set(ed, new Map());
    g.realces.get(ed)!.set(`${de}-${ate}`, { de, ate });
    return;
  }
}
function terminarBorracha(g: Gesto & { tipo: "apagar" }) {
  for (const ed of new Set([...g.tracos.keys(), ...g.realces.keys()])) {
    const { tr } = ed.vista.state,
      ids = g.tracos.get(ed);
    for (const { de, ate } of g.realces.get(ed)?.values() ?? [])
      tr.removeMark(de, ate, esquema.marks.realce);
    if (ids) {
      const lugar = ed.camada.pecas.get([...ids][0])?.ancora;
      alterarTracos(tr, ids, null);
      removerEspacosVazios(tr);
      if (lugar)
        tr.setMeta(
          "lugar",
          Math.min(
            tr.doc.content.size,
            lugar.tipo === "texto" ? lugar.de : lugar.pos,
          ),
        );
    }
    if (tr.docChanged) ed.vista.dispatch(iniciarPasso(tr));
  }
}

// ---------- mover ----------
type Mover = Gesto & { tipo: "mover" };
const editorEm = (x: number, y: number): EditorVivo | undefined => {
  for (const p of paginas) {
    const r = p.area.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
      return p.editoresEm(x, y)[0];
  }
};
/** Onde os traços cairiam se fossem soltos ali. Quem estava junto continua junto; os outros se prendem cada um ao que está sob ele.
 * Só muda de nota o que saiu de uma e entrou em outra. */
function destinoDosTracos(
  g: Mover,
  x: number,
  y: number,
): { ed: EditorVivo; grupos: Traco[][] } | null {
  const sob = editorEm(x, y),
    ed = sob === editorEm(g.x, g.y) ? g.ed : sob;
  if (!ed) return null;
  const [px, py] = ed.camada.local(x, y),
    grupos = new Map<Ancora, Traco[]>();
  for (const p of g.pecas)
    grupos.set(p.ancora, [
      ...(grupos.get(p.ancora) ?? []),
      ...deslocar(
        g.ed.camada.tracosNaPagina(p),
        px - g.origem[0],
        py - g.origem[1],
      ),
    ]);
  return { ed, grupos: [...grupos.values()] };
}
const centroDe = (tracos: Traco[]): [number, number] => {
  const [a, b, c, d] = limitesDe(tracos);
  return [(a + c) / 2, (b + d) / 2];
};
/** Enquanto anda, o traço passa por cima de tudo, até de uma página para outra, e um risco mostra a que palavras vai se prender. */
function moverTracos(g: Mover, x: number, y: number) {
  if (!g.noAr) {
    if (Math.hypot(x - g.x, y - g.y) <= 3) return;
    const { el } = g.ed.camada,
      r = el.getBoundingClientRect();
    g.noAr = el.cloneNode(false) as HTMLElement;
    g.noAr.classList.add("no-ar");
    g.noAr.append(...g.pecas.map((p) => p.el.cloneNode(true)));
    Object.assign(g.noAr.style, {
      left: `${r.left}px`,
      top: `${r.top}px`,
      transform: `scale(${g.ed.pagina.escala})`,
    });
    document.body.append(g.noAr);
    for (const p of g.pecas) p.el.classList.add("levado");
  }
  g.noAr.style.translate = `${x - g.x}px ${y - g.y}px`;
  const q = destinoDosTracos(g, x, y),
    { palavras } =
      q?.grupos.length === 1
        ? destinoDe(q.ed, q.grupos[0], centroDe(q.grupos[0]))
        : { palavras: null };
  const i = palavras && q!.ed.vista.coordsAtPos(palavras.de, 1),
    f = palavras && q!.ed.vista.coordsAtPos(palavras.ate, -1);
  if (!q || !i || !f || Math.abs(i.top - f.top) > 4) {
    g.guia.remove();
    return;
  }
  const [gx, gy] = q.ed.camada.local(i.left, i.bottom),
    [ate] = q.ed.camada.local(f.right, f.bottom);
  Object.assign(g.guia.style, {
    transform: `translate(${gx}px, ${gy}px)`,
    width: `${Math.max(0, ate - gx)}px`,
  });
  if (g.guia.parentElement !== q.ed.camada.el) q.ed.camada.el.append(g.guia);
}
function encerrarMovimento(g: Mover) {
  g.guia.remove();
  g.noAr?.remove();
  for (const p of g.pecas) p.el.classList.remove("levado");
}
function terminarMovimento(g: Mover, x: number, y: number) {
  const q = g.noAr && destinoDosTracos(g, x, y);
  encerrarMovimento(g);
  if (!q) return;
  const { ed, grupos } = q,
    ids = new Set(g.pecas.map((p) => p.id)),
    { tr } = ed.vista.state,
    mesma = ed.id === g.ed.id;
  if (mesma) alterarTracos(tr, ids, null);
  for (const tracos of grupos) inserirTracos(ed, tr, tracos, centroDe(tracos));
  if (mesma) removerEspacosVazios(tr);
  const selecao = SelecaoDeTracos.criar(
    tr.doc,
    ids,
    posicoesDosTracos(grupos.flat()),
  );
  if (selecao) tr.setSelection(selecao).setMeta("lembrar", true);
  if (mesma) ed.vista.dispatch(iniciarPasso(tr));
  else
    agruparNumPasso(() => {
      ed.vista.dispatch(iniciarPasso(tr));
      const t = g.ed.vista.state.tr;
      alterarTracos(t, ids, null);
      removerEspacosVazios(t);
      g.ed.vista.dispatch(iniciarPasso(t));
    });
  ed.vista.focus();
}

export type Trechos = [de: number, ate: number][];
/** Sem cor, cada texto volta à que teria: a da nota ou, num link, a da página. */
export function pintarTexto(
  ed: EditorVivo,
  trechos: Trechos,
  hex: string | null,
) {
  const { tr } = ed.vista.state,
    { cor } = esquema.marks;
  for (const [de, ate] of trechos) {
    tr.removeMark(de, ate, cor);
    if (hex) tr.addMark(de, ate, cor.create({ hex }));
  }
  if (trechos.length) return ed.vista.dispatch(iniciarPasso(tr));
  // Sem trecho, vale para o que se digitar em seguida.
  ed.vista.dispatch(
    hex ? tr.addStoredMark(cor.create({ hex })) : tr.removeStoredMark(cor),
  );
}

// ---------- escrever solto ----------
/** Texto colocado em qualquer ponto da página, com a mesma letra do resto. */
export function editarTextoSolto(
  ed: EditorVivo,
  x: number,
  y: number,
  existente?: { id: string; traco: Traco },
  escrita = foco.ler().editor,
) {
  const caixa = document.createElement("textarea"),
    cor = existente?.traco.strokeColor ?? corDe("texto"),
    momento = momentoAgora(),
    topo = existente ? y : y - TAMANHO_SOLTO * 0.62;
  caixa.className = "solto-em-edicao clicavel";
  caixa.rows = 1;
  caixa.spellcheck = false;
  caixa.setAttribute("aria-label", t("Caixa de texto"));
  caixa.value = existente?.traco.text ?? "";
  Object.assign(caixa.style, {
    left: `${x}px`,
    top: `${topo}px`,
    color: corNaTela(cor),
    fontSize: `${existente?.traco.fontSize ?? TAMANHO_SOLTO}px`,
  });
  const medir = () => {
    caixa.style.width = "1ch";
    caixa.style.height = "auto";
    caixa.style.width = `${caixa.scrollWidth + 12}px`;
    caixa.style.height = `${caixa.scrollHeight}px`;
  };
  if (existente)
    ed.camada.pecas.get(existente.id)?.el.classList.add("em-edicao");
  let feito = false;
  const concluir = (guardar: boolean) => {
    if (feito) return;
    feito = true;
    const texto = caixa.value.replace(/\s+$/, "");
    caixa.remove();
    if (existente)
      ed.camada.pecas.get(existente.id)?.el.classList.remove("em-edicao");
    if (ed.vista.isDestroyed) return;
    if (guardar && texto !== (existente?.traco.text ?? "")) {
      const { tr } = ed.vista.state,
        tamanho = tr.doc.content.size;
      if (existente)
        alterarTracos(
          tr,
          new Set([existente.id]),
          texto
            ? (e) => {
                const n = tracoDeTexto(texto, e.x, e.y, e.strokeColor);
                return {
                  text: texto,
                  originalText: texto,
                  width: n.width,
                  height: n.height,
                };
              }
            : null,
        );
      else if (texto) {
        const t = tracoDeTexto(texto, x, topo, cor);
        if (momento) t.customData = { momento };
        inserirTracos(ed, tr, [t], [x, y]);
        if (tr.doc.content.size === tamanho) ed.guardarLugar(tr, escrita);
      }
      removerEspacosVazios(tr);
      if (tr.docChanged) ed.vista.dispatch(iniciarPasso(tr));
    }
    ed.vista.focus();
  };
  caixa.addEventListener("input", medir);
  caixa.addEventListener("blur", () => concluir(true));
  caixa.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
      e.preventDefault();
      concluir(true);
      escolherFerramenta("escrever");
    }
  });
  ed.camada.el.append(caixa);
  medir();
  caixa.focus({ preventScroll: true });
  caixa.select();
}
/** A cor escolhida vale para o que estiver selecionado, traço ou texto. Com a caneta na mão, ou sem seleção, passa a ser a cor dela. */
export function aplicarCor(ed: EditorVivo | null, hex: string) {
  const { ferramenta } = ferramentaAtiva.ler();
  if (
    ed &&
    !ed.vista.isDestroyed &&
    (ferramenta === "escrever" || ferramenta === "marca")
  ) {
    const { state } = ed.vista,
      { selection } = state;
    if (selection instanceof SelecaoDeTracos && ferramenta === "escrever") {
      ed.mudarTracos(() => ({ strokeColor: hex }));
      return;
    }
    const doBloco =
      selection instanceof NodeSelection
        ? (selection.node.attrs.tracos as Traco[] | null)
        : null;
    if (doBloco?.length && ferramenta === "escrever") {
      ed.vista.dispatch(
        iniciarPasso(
          alterarTracos(state.tr, new Set(doBloco.map((e) => e.id)), () => ({
            strokeColor: hex,
          })),
        ),
      );
      return;
    }
    if (selection instanceof TextSelection && !selection.empty) {
      if (ferramenta === "marca") {
        alternarRealce(ed, selection.from, selection.to, hex);
        return;
      }
      pintarTexto(
        ed,
        [[selection.from, selection.to]],
        hex === "#1e1e1e" ? null : hex,
      );
      return;
    }
  }
  ferramentaAtiva.mudar(
    ferramenta === "marca" ? { corMarca: hex } : { cor: hex },
  );
}
