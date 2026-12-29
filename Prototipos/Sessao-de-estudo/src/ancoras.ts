// Decide onde um traço fica preso: nas palavras, num espaço de desenho, num áudio ou numa imagem.
import type { Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { itens, novoId } from "./acervo";
import { blocoMaisInterno, blocoPerto, type Bloco } from "./blocos";
import type { EditorVivo } from "./editor";
import { BLOCOS_FECHADOS, esquema, type Traco } from "./esquema";
import { alterarMarca } from "./tracos";
import { posicoesDosTracos, SelecaoDeTracos } from "./selecao-de-tracos";
import { duracaoDe } from "./som";
import {
  ancorasDe,
  deslocar,
  limitesDe,
  type Ancora,
  type Caixa,
} from "./desenho";

const { espaco, list_item, material, paragraph } = esquema.nodes,
  { risco } = esquema.marks;
const FOLGA = 14;
const limitar = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v));
const vazio = (no: Node) => no.type === paragraph && !no.content.size;

export interface Palavras {
  de: number;
  ate: number;
  margem: boolean;
}
/** As palavras sob uma caixa da tela, sempre dentro de um único parágrafo. Ao lado do texto, a palavra mais próxima naquela altura. */
export function palavrasNaArea(
  ed: EditorVivo,
  [x1, y1, x2, y2]: Caixa,
): Palavras | null {
  const { vista } = ed,
    z = ed.pagina.escala,
    plano = y2 - y1 < 12 * z && x2 - x1 > (y2 - y1) * 3;
  // Um sublinhado costuma cair no vão entre duas linhas; vale a linha de cima.
  const sobe = plano ? 8 * z : 0,
    meio = (y1 + y2) / 2 - sobe,
    perto = blocoPerto(vista, (x1 + x2) / 2, meio),
    b = perto && blocoMaisInterno(vista, perto.bloco, (x1 + x2) / 2, meio);
  if (
    !b?.no.isTextblock ||
    !b.no.content.size ||
    !b.no.type.allowsMarkType(risco)
  )
    return null;
  const r = b.dom.getBoundingClientRect(),
    linha = parseFloat(getComputedStyle(b.dom).lineHeight) * z || 26 * z,
    margem = x2 < r.left + 4 || x1 > r.right - 4;
  const inicio = b.pos + 1,
    fim = inicio + b.no.content.size,
    recuoY = plano ? 0 : Math.min(linha * 0.5, (y2 - y1) / 2),
    recuoX = Math.min(6 * z, (x2 - x1) / 4);
  // Na margem só a altura importa: vale o começo da linha, dos dois lados do texto.
  const ponto = (x: number, y: number) =>
    limitar(
      vista.posAtCoords({
        left: margem ? r.left + 1 : limitar(x, r.left + 1, r.right - 1),
        top: limitar(y, r.top + 2, r.bottom - 2),
      })?.pos ?? inicio,
      inicio,
      fim,
    );
  let a = ponto(x1 + recuoX, y1 + recuoY - sobe),
    c = ponto(x2 - recuoX, y2 - recuoY - sobe);
  if (a > c) [a, c] = [c, a];
  const texto = b.no.textBetween(0, b.no.content.size, "\ufffc", (no) =>
      no.type.name === "quebra" ? "\n" : "\ufffc",
    ),
    letra = (p: number) => /[^\s]/.test(texto[p - inicio] ?? " ");
  while (a < c && !letra(a)) a++;
  while (c > a && !letra(c - 1)) c--;
  if (a === c) {
    // No espaço entre duas palavras, vale a mais próxima do ponto.
    let e = a;
    while (e > inicio && !letra(e - 1)) e--;
    if (!margem && e < a && e > inicio && letra(a)) {
      const x = (x1 + x2) / 2,
        antes = vista.coordsAtPos(e, -1),
        depois = vista.coordsAtPos(a, 1);
      if (antes.top === depois.top && x - antes.right < depois.left - x)
        a = e - 1;
    }
    while (a > inicio && !letra(a)) a--;
    c = Math.min(fim, a + 1);
  }
  while (a > inicio && letra(a - 1)) a--;
  while (c < fim && letra(c)) c++;
  return a < c ? { de: a, ate: c, margem } : null;
}

/** O que está sob os traços: um bloco e, se for de texto, as palavras. "inicio" é por onde o desenho começou.
 * Uma seta pertence ao que ela aponta; com a ponta no vazio, ao lugar de onde ela sai. */
export function destinoDe(
  ed: EditorVivo,
  tracos: Traco[],
  inicio: [number, number],
) {
  const { vista, camada } = ed,
    [t] = tracos,
    seta = tracos.length === 1 && t.type === "arrow";
  const em = (p: [number, number]) => {
    const [x, y] = camada.tela(...p),
      { bloco, fora } = blocoPerto(vista, x, y)!,
      abaixo =
        fora > 10 * ed.pagina.escala &&
        y > bloco.dom.getBoundingClientRect().bottom;
    return {
      ponto: p,
      abaixo,
      b: abaixo ? bloco : blocoMaisInterno(vista, bloco, x, y),
    };
  };
  const pontoDaSeta = (i: number): [number, number] => {
    const [x, y] = t.points.at(i)!;
    return [t.x + x, t.y + y];
  };
  let onde = em(seta ? pontoDaSeta(-1) : inicio);
  if (seta && (onde.abaixo || vazio(onde.b.no))) onde = em(pontoDaSeta(0));
  const sob = (c: Caixa) =>
    palavrasNaArea(ed, [
      ...camada.tela(c[0], c[1]),
      ...camada.tela(c[2], c[3]),
    ] as Caixa);
  const palavras =
    onde.abaixo || !onde.b.no.isTextblock || vazio(onde.b.no)
      ? null
      : ((seta ? null : sob(limitesDe(tracos))) ??
        sob([...onde.ponto, ...onde.ponto]));
  return { ...onde, palavras };
}

/** Coloca traços, dados em coordenadas da página, na transação, e os deixa escolhidos: o que vier depois, seja digitar, apagar
 * ou ligar ao áudio, parte deles. As posições vêm da tela, que ainda mostra o documento anterior. */
export function inserirTracos(
  ed: EditorVivo,
  tr: Transaction,
  tracos: Traco[],
  inicio: [number, number],
  juntoDe?: string,
): void {
  ancorarTracos(ed, tr, tracos, inicio, juntoDe);
  const selecao = SelecaoDeTracos.criar(
    tr.doc,
    new Set(tracos.filter((e) => !e.containerId).map((e) => e.id)),
    posicoesDosTracos(tracos),
  );
  if (selecao) tr.setSelection(selecao);
}
function ancorarTracos(
  ed: EditorVivo,
  tr: Transaction,
  tracos: Traco[],
  inicio: [number, number],
  juntoDe?: string,
): void {
  const { vista, camada } = ed,
    caixa = limitesDe(tracos),
    agora = (pos: number) => tr.mapping.map(pos);

  // Letras escritas em sequência na margem ficam presas no mesmo lugar. Sobre o texto, cada risco é da palavra que está sob ele.
  const grupo = juntoDe
    ? ancorasDe(vista.state.doc).find((g) =>
        g.tracos.some((e) => e.id === juntoDe),
      )
    : undefined;
  if (grupo?.ancora.tipo === "texto" && grupo.ancora.margem) {
    const { de, ate, marca } = grupo.ancora,
      o = camada.origem(grupo.ancora);
    if (o) {
      alterarMarca(tr, marca, agora(de), agora(ate), [
        ...grupo.tracos,
        ...deslocar(tracos, -o[0], -o[1]),
      ]);
      return;
    }
  }

  const { palavras, ponto, ...onde } = destinoDe(ed, tracos, inicio);
  let b: Bloco = onde.b;
  const $b = vista.state.doc.resolve(b.pos),
    acima = $b.nodeBefore;
  // Continuar logo abaixo de um desenho aumenta o desenho, em vez de abrir outro.
  if (grupo?.ancora.tipo === "bloco") {
    const { pos } = grupo.ancora,
      dom = vista.nodeDOM(pos);
    if (dom instanceof HTMLElement)
      b = { ...b, pos, no: vista.state.doc.nodeAt(pos)!, dom };
  } else if (vazio(b.no) && acima?.type === espaco) {
    const pos = b.pos - acima.nodeSize,
      dom = vista.nodeDOM(pos);
    if (
      dom instanceof HTMLElement &&
      ponto[1] - camada.local(0, dom.getBoundingClientRect().bottom)[1] < 90
    )
      b = { ...b, pos, no: acima, dom };
  }
  const r = b.dom.getBoundingClientRect(),
    [esquerda, topo] = camada.local(r.left, r.top),
    [, fundo] = camada.local(r.left, r.bottom);

  if (BLOCOS_FECHADOS.has(b.no.type.name)) {
    const pos = agora(b.pos),
      no = tr.doc.nodeAt(pos)!,
      altura = Math.ceil(caixa[3] - topo + FOLGA);
    tr.setNodeAttribute(pos, "tracos", [
      ...(no.attrs.tracos ?? []),
      ...deslocar(ancorarNaOnda(ed, b, tracos, caixa), -esquerda, -topo),
    ]);
    if (no.type === espaco && altura > no.attrs.altura)
      tr.setNodeAttribute(pos, "altura", altura);
    return;
  }

  if (palavras) {
    const ancora: Ancora = { tipo: "texto", marca: "", ...palavras },
      o = camada.origem(ancora)!;
    tr.addMark(
      agora(palavras.de),
      agora(palavras.ate),
      risco.create({
        id: novoId(),
        margem: palavras.margem,
        tracos: deslocar(tracos, -o[0], -o[1]),
      }),
    );
    return;
  }

  // Numa linha vazia, ou abaixo do fim, o desenho abre o próprio espaço no fluxo do texto. Um item de lista precisa começar
  // por um parágrafo, então ali o espaço vem logo depois dele.
  const troca =
    vazio(b.no) && !($b.parent.type === list_item && $b.index() === 0);
  const pos = agora(troca ? b.pos : b.pos + b.no.nodeSize),
    y = troca
      ? topo
      : fundo + (parseFloat(getComputedStyle(b.dom).marginBottom) || 0);
  const novo = espaco.create({
    altura: Math.max(60, Math.ceil(caixa[3] - y + FOLGA)),
    tracos: deslocar(tracos, -esquerda, -y),
  });
  if (troca) tr.replaceWith(pos, pos + 2, novo);
  else tr.insert(pos, novo);
}

/** Riscar em cima da onda aponta para aquele ponto, ou trecho, do som. */
function ancorarNaOnda(
  ed: EditorVivo,
  b: Bloco,
  tracos: Traco[],
  caixa: Caixa,
): Traco[] {
  const audio = b.no.type === material ? b.no.attrs.id : null;
  if (!audio || itens.get(audio)?.tipo !== "audio") return tracos;
  const onda = b.dom.querySelector(".onda")?.getBoundingClientRect(),
    d = duracaoDe(audio);
  if (!onda || !d) return tracos;
  const [x1] = ed.camada.local(onda.left, onda.top),
    [x2, y2] = ed.camada.local(onda.right, onda.bottom);
  if (caixa[1] > y2 + 6 || caixa[2] < x1 || caixa[0] > x2) return tracos;
  const t = (x: number) =>
    Math.round(limitar((x - x1) / (x2 - x1), 0, 1) * d * 10) / 10;
  const momento = {
    audio,
    t: t(caixa[0]),
    fim:
      caixa[2] - caixa[0] > 14 && t(caixa[2]) - t(caixa[0]) >= 0.2
        ? t(caixa[2])
        : null,
    exato: true,
  };
  return tracos.map((e) => ({
    ...e,
    customData: { ...e.customData, momento },
  }));
}
