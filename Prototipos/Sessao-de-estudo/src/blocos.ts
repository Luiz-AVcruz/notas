// Operações sobre blocos: localizar, mover, pôr lado a lado, extrair.
import { itens } from "./acervo";
import {
  Fragment,
  NodeRange,
  type Node,
  type NodeType,
} from "prosemirror-model";
import {
  NodeSelection,
  Plugin,
  TextSelection,
  type EditorState,
  type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { abrirEmVolta, escondidoEm, estaFechado, fimDaSecao } from "./recolher";
import { esquema } from "./esquema";

const {
  colunas,
  coluna,
  dobra,
  resumo,
  paragraph,
  titulo,
  heading,
  linha,
  celula,
  cabecalho,
  bullet_list,
  ordered_list,
  list_item,
  citacao,
  code_block,
} = esquema.nodes;
export const ehLista = (no: Node | null | undefined) =>
  no?.type === bullet_list || no?.type === ordered_list;
const temTamanho = (r: DOMRect) => !!(r.width || r.height);

export interface Bloco {
  pos: number;
  no: Node;
  dom: HTMLElement;
  fixo: boolean;
  coluna: { pos: number; no: Node; dom: HTMLElement } | null;
}

/** Com "comItens", cada item de lista é um bloco, no lugar da lista inteira. */
export function blocosDe(vista: EditorView, comItens = false): Bloco[] {
  const saida: Bloco[] = [];
  const elemento = (pos: number) => {
    const d = vista.nodeDOM(pos);
    return d instanceof HTMLElement ? d : null;
  };
  const juntar = (no: Node, pos: number, coluna: Bloco["coluna"]) => {
    if (no.type === colunas)
      return no.forEach((col, desvio) => {
        const posCol = pos + 1 + desvio,
          domCol = elemento(posCol);
        if (domCol)
          col.forEach((filho, d) =>
            juntar(filho, posCol + 1 + d, {
              pos: posCol,
              no: col,
              dom: domCol,
            }),
          );
      });
    // O conteúdo de um trecho aberto vem antes do trecho, para ganhar dele na altura em que os dois estão.
    if (no.type === dobra && no.attrs.aberta)
      no.forEach((filho, d, i) => {
        if (i) juntar(filho, pos + 1 + d, coluna);
      });
    // Pelo mesmo motivo, os itens de dentro vêm antes do item em que estão.
    if (comItens && ehLista(no))
      return no.forEach((li, d) => {
        const posLi = pos + 1 + d,
          domLi = elemento(posLi);
        li.forEach((f, df) => {
          if (ehLista(f)) juntar(f, posLi + 1 + df, coluna);
        });
        if (domLi)
          saida.push({ pos: posLi, no: li, dom: domLi, fixo: false, coluna });
      });
    const dom = elemento(pos);
    if (dom) saida.push({ pos, no, dom, fixo: no.type === titulo, coluna });
  };
  vista.state.doc.forEach((no, pos) => juntar(no, pos, null));
  return saida;
}

export const distancia = (v: number, a: number, b: number) =>
  v < a ? a - v : v > b ? v - b : 0;

/** O bloco na altura do ponto. Em colunas, o da coluna mais próxima. */
export function blocoPerto(
  vista: EditorView,
  x: number,
  y: number,
  comItens = false,
): { bloco: Bloco; fora: number } | null {
  let melhor: Bloco | null = null,
    menor = Infinity,
    fora = 0;
  for (const b of blocosDe(vista, comItens)) {
    const r = b.dom.getBoundingClientRect();
    if (!temTamanho(r)) continue;
    const dy = distancia(y, r.top, r.bottom);
    const q = b.coluna?.dom.getBoundingClientRect(),
      dx = q ? distancia(x, q.left, q.right) : 0;
    const d = dy + dx * 4;
    if (d < menor) {
      menor = d;
      melhor = b;
      fora = dy;
    }
  }
  return melhor && { bloco: melhor, fora };
}

/** Desce até o parágrafo, desenho ou áudio na altura do ponto, passando por listas, citações e tabelas. */
export function blocoMaisInterno(
  vista: EditorView,
  bloco: Bloco,
  x: number,
  y: number,
): Bloco {
  let atual = bloco;
  while (!atual.no.isTextblock && !atual.no.isAtom) {
    let melhor: Bloco | null = null,
      menor = Infinity;
    atual.no.forEach((no, d) => {
      const pos = atual.pos + 1 + d,
        dom = vista.nodeDOM(pos),
        r = dom instanceof HTMLElement ? dom.getBoundingClientRect() : null,
        d2 =
          r && (r.width || r.height)
            ? atual.no.type === linha
              ? distancia(x, r.left, r.right)
              : distancia(y, r.top, r.bottom)
            : Infinity;
      if (d2 < menor) {
        menor = d2;
        melhor = {
          pos,
          no,
          dom: dom as HTMLElement,
          fixo: false,
          coluna: bloco.coluna,
        };
      }
    });
    if (!melhor) break;
    atual = melhor;
  }
  return atual;
}

export type Lado =
  "antes" | "depois" | "direita" | "coluna-antes" | "coluna-depois";
export interface Alvo {
  pos: number;
  tamanho: number;
  lado: Lado;
  marca: { x: number; y: number; w: number; h: number };
}

/** Uma sequência de blocos vizinhos, dentro do mesmo pai. */
export interface Grupo {
  de: number;
  ate: number;
}
export const blocosDoGrupo = (doc: Node, { de, ate }: Grupo): Node[] => {
  const saida: Node[] = [];
  doc.slice(de, ate).content.forEach((f) => {
    saida.push(f);
  });
  return saida;
};
const PAIS_DE_BLOCOS = new Set([
  "doc",
  "coluna",
  "dobra",
  "citacao",
  "celula",
  "cabecalho",
  "list_item",
  "bullet_list",
  "ordered_list",
]);
/** O que se move junto com o bloco deste ponto: os outros que estão escolhidos com ele e a seção de um título fechado. */
export function grupoDe(estado: EditorState, pos: number): Grupo {
  const { doc, selection: s } = estado,
    $pos = doc.resolve(pos),
    pai = $pos.parent;
  let d = $pos.depth,
    i = $pos.index(),
    f = i + 1,
    $em = $pos;
  if (
    !(s instanceof NodeSelection) &&
    !s.empty &&
    !s.$from.sameParent(s.$to) &&
    s.from < pos + pai.child(i).nodeSize &&
    s.to > pos
  ) {
    let c = Math.min(d, s.$from.sharedDepth(s.to));
    // Dentro de uma tabela ou entre colunas, quem se move é o conjunto. Com o nome ou a primeira linha na escolha, também.
    while (
      c > 0 &&
      (!PAIS_DE_BLOCOS.has(s.$from.node(c).type.name) ||
        ((s.$from.node(c).type === dobra ||
          s.$from.node(c).type === list_item) &&
          !s.$from.index(c)))
    )
      c--;
    const no = s.$from.node(c),
      $to = s.$to;
    let a = s.$from.index(c),
      b = $to.depth === c ? $to.index(c) : $to.index(c) + 1;
    // Uma escolha que só encosta no começo do bloco seguinte não o inclui.
    if (
      $to.depth > c &&
      b - a > 1 &&
      $to.pos === $to.start() &&
      $to.parent.content.size &&
      Array.from({ length: $to.depth - c - 1 }, (_, k) =>
        $to.index(c + 1 + k),
      ).every((x) => !x)
    )
      b--;
    if (no.child(a).type === titulo) a++;
    const meu = $pos.index(c);
    if (meu >= a && meu < b && (b - a > 1 || c < d)) {
      d = c;
      i = a;
      f = b;
      $em = s.$from;
    }
  }
  const no = $em.node(d);
  for (let k = i; k < f; k++)
    if (no.child(k).type === heading && no.child(k).attrs.fechado)
      f = Math.max(f, fimDaSecao(no, k));
  return { de: $em.posAtIndex(i, d), ate: $em.posAtIndex(f, d) };
}

/** O que se leva, para saber onde cabe. "faixa" é de onde saiu, se foi desta mesma nota. */
export interface Carga {
  nos: readonly Node[];
  lista: NodeType;
  faixa?: Grupo;
}
/** Como um item entra na nota: incorporado ou, se for um PDF, como um link, que o abre ao lado. */
export const blocoDoItem = (id: string): Node =>
  itens.get(id)?.tipo === "pdf"
    ? paragraph.create(null, esquema.nodes.vinculo.create({ id }))
    : esquema.nodes.material.create({ id });
export const carregar = (doc: Node, g: Grupo, daqui: boolean): Carga => {
  const pai = doc.resolve(g.de).parent;
  return {
    nos: blocosDoGrupo(doc, g),
    lista: ehLista(pai) ? pai.type : bullet_list,
    faixa: daqui ? g : undefined,
  };
};
const ehTexto = (no: Node) =>
  no.type === paragraph ||
  no.type === heading ||
  no.type === list_item ||
  ehLista(no);
/** Os mesmos blocos, do jeito que cabem no lugar novo: texto numa lista vira item, e item fora dela leva a lista junto. */
function adaptarALista(
  naLista: boolean,
  { nos, lista }: Carga,
  feito: boolean | null = null,
): Node[] {
  if (naLista)
    return nos.flatMap((no) =>
      no.type === list_item
        ? [no]
        : ehLista(no)
          ? Array.from({ length: no.childCount }, (_, i) => no.child(i))
          : [
              list_item.create(
                { feito },
                no.type === paragraph
                  ? no
                  : no.type === heading
                    ? paragraph.create(null, no.content)
                    : [paragraph.create(), no],
              ),
            ],
    );
  const saida: Node[] = [];
  let itens: Node[] = [];
  const fechar = () => {
    if (itens.length) saida.push(lista.create(null, itens));
    itens = [];
  };
  for (const no of nos)
    if (no.type === list_item) itens.push(no);
    else {
      fechar();
      saida.push(no);
    }
  fechar();
  return saida;
}
const ehLateral = (alvo: Alvo) =>
  alvo.lado !== "antes" && alvo.lado !== "depois";
export function prepararParaAlvo(
  doc: Node,
  alvo: Alvo,
  carga: Carga,
): Node[] | null {
  const ins = alvo.lado === "antes" ? alvo.pos : alvo.pos + alvo.tamanho,
    $ins = doc.resolve(ins),
    naLista = !ehLateral(alvo) && ehLista($ins.parent);
  const vizinho = naLista ? ($ins.nodeBefore ?? $ins.nodeAfter) : null,
    nos = adaptarALista(
      naLista,
      carga,
      vizinho && vizinho.attrs.feito !== null ? false : null,
    ),
    f = Fragment.from(nos);
  return (
    ehLateral(alvo)
      ? coluna.validContent(f)
      : $ins.parent.canReplace($ins.index(), $ins.index(), f)
  )
    ? nos
    : null;
}

/** Decide onde o bloco cai. Beirada direita: vira coluna. Vão entre colunas: nova coluna. Num trecho aberto ou numa lista, entra neles. Resto: antes ou depois. */
export function alvoEm(
  vista: EditorView,
  x: number,
  y: number,
  carga: Carga,
): Alvo | null {
  const { doc } = vista.state,
    { faixa } = carga,
    itens = carga.nos.every((no) => no.type === list_item);
  interface Peca {
    pos: number;
    no: Node;
    r: DOMRect;
  }
  const pecas = (pai: Node, base: number, desde = 0): Peca[] => {
    const saida: Peca[] = [];
    pai.forEach((no, d, i) => {
      const dom = i >= desde ? vista.nodeDOM(base + d) : null,
        r = dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
      if (r && temTamanho(r)) saida.push({ pos: base + d, no, r });
    });
    return saida;
  };
  const naAltura = (l: Peca[]) =>
    l.reduce((a, b) =>
      distancia(y, b.r.top, b.r.bottom) < distancia(y, a.r.top, a.r.bottom)
        ? b
        : a,
    );
  const alvoValido = (alvo: Alvo | null) => {
    if (!alvo || !prepararParaAlvo(doc, alvo, carga)) return null;
    const ins = alvo.lado === "antes" ? alvo.pos : alvo.pos + alvo.tamanho;
    // Nada entra em si mesmo.
    return faixa &&
      (ehLateral(alvo)
        ? alvo.pos >= faixa.de && alvo.pos < faixa.ate
        : ins > faixa.de && ins < faixa.ate)
      ? null
      : alvo;
  };
  const alvoEntreBlocos = (
    pos: number,
    tamanho: number,
    depois: boolean,
    q: { left: number; right: number; top: number; bottom: number },
  ): Alvo => ({
    pos,
    tamanho,
    lado: depois ? "depois" : "antes",
    marca: {
      x: q.left,
      y: depois ? q.bottom + 2 : q.top - 4,
      w: q.right - q.left,
      h: 2,
    },
  });
  const horizontal = ({ pos, no, r: q }: Peca): Alvo | null => {
    const depois = y > (q.top + q.bottom) / 2,
      alvo = alvoEntreBlocos(pos, no.nodeSize, depois, {
        left: q.left,
        right: q.right,
        top: q.top - 2,
        bottom: q.bottom + 2,
      });
    if (!depois || !estaFechado(no) || no.type !== heading)
      return alvoValido(alvo);
    // Depois de um título fechado é depois da seção dele.
    const $p = doc.resolve(pos);
    return alvoValido({
      ...alvo,
      tamanho: $p.posAtIndex(fimDaSecao($p.parent, $p.index())) - pos,
    });
  };
  /** Entre dois itens, na altura do mouse. Mais para a direita, dentro do item. Áudio, imagem e desenho sempre entram no item. */
  const naLista = (l: Peca): Alvo | null => {
    const folga = itens ? -4 : 7;
    if (y < l.r.top + folga || y > l.r.bottom - folga) return horizontal(l);
    const li = naAltura(pecas(l.no, l.pos + 1)),
      filhos = pecas(li.no, li.pos + 1),
      dela = filhos.find((f) => ehLista(f.no)),
      linha1 = filhos[0].r;
    if (dela && y >= dela.r.top) {
      const dentro = naLista(dela);
      if (dentro) return dentro;
    }
    if (!carga.nos.every(ehTexto)) {
      const k = filhos.findIndex((f) => ehLista(f.no)),
        ancora = filhos[(k < 0 ? filhos.length : k) - 1];
      return (
        alvoValido(
          alvoEntreBlocos(ancora.pos, ancora.no.nodeSize, true, ancora.r),
        ) ?? horizontal(l)
      );
    }
    if (y < (linha1.top + linha1.bottom) / 2)
      return alvoValido(alvoEntreBlocos(li.pos, li.no.nodeSize, false, li.r));
    if (dela) {
      const [um] = pecas(dela.no, dela.pos + 1);
      return alvoValido(alvoEntreBlocos(um.pos, um.no.nodeSize, false, um.r));
    }
    if (x > li.r.left + 56) {
      const ultimo = li.no.lastChild!,
        pos = li.pos + li.no.nodeSize - 1 - ultimo.nodeSize,
        dentro = alvoEntreBlocos(pos, ultimo.nodeSize, true, {
          ...lados(li.r),
          left: li.r.left + 24,
        });
      return (
        alvoValido(dentro) ??
        alvoValido(alvoEntreBlocos(li.pos, li.no.nodeSize, true, li.r))
      );
    }
    return alvoValido(alvoEntreBlocos(li.pos, li.no.nodeSize, true, li.r));
  };
  const lados = ({ left, right, top, bottom }: DOMRect) => ({
    left,
    right,
    top,
    bottom,
  });
  const alvoNoBloco = (p: Peca) =>
    ehLista(p.no)
      ? (naLista(p) ?? (itens ? null : horizontal(p)))
      : horizontal(p);
  const raiz = pecas(doc, 0, 1);
  if (!raiz.length) return null;
  const perto = naAltura(raiz),
    { r } = perto;
  if (
    perto.no.type === dobra &&
    perto.no.attrs.aberta &&
    !(faixa && perto.pos >= faixa.de && perto.pos < faixa.ate)
  ) {
    const dentro = pecas(perto.no, perto.pos + 1, 1);
    if (dentro.length && y > dentro[0].r.top - 6 && y <= r.bottom)
      return alvoNoBloco(naAltura(dentro));
  }
  if (perto.no.type !== colunas) {
    if (
      y >= r.top - 4 &&
      y <= r.bottom + 4 &&
      x > r.right - r.width * (itens ? 0.08 : 0.25)
    ) {
      const ao = alvoValido({
        pos: perto.pos,
        tamanho: perto.no.nodeSize,
        lado: "direita",
        marca: { x: r.right - 2, y: r.top, w: 2, h: Math.max(24, r.height) },
      });
      if (ao) return ao;
    }
    return alvoNoBloco(perto);
  }
  if (y < r.top + 6 || y > r.bottom - 6) return horizontal(perto);
  const cols = pecas(perto.no, perto.pos + 1);
  if (!cols.length) return null;
  const col = cols.reduce((a, b) =>
    distancia(x, b.r.left, b.r.right) < distancia(x, a.r.left, a.r.right)
      ? b
      : a,
  );
  if (x < col.r.left - 2 || x > col.r.right - 12) {
    const depois = x > col.r.left;
    return alvoValido({
      pos: col.pos,
      tamanho: col.no.nodeSize,
      lado: depois ? "coluna-depois" : "coluna-antes",
      marca: {
        x: depois ? col.r.right + 14 : col.r.left - 16,
        y: r.top,
        w: 2,
        h: r.height,
      },
    });
  }
  const dentro = pecas(col.no, col.pos + 1);
  return dentro.length
    ? (alvoNoBloco(naAltura(dentro)) ?? horizontal(perto))
    : null;
}

export function inserir(
  tr: Transaction,
  alvo: Alvo,
  conteudo: Node | readonly Node[],
) {
  const f = Fragment.from(conteudo),
    fim = alvo.pos + alvo.tamanho;
  if (alvo.lado === "antes") return tr.insert(alvo.pos, f);
  if (alvo.lado === "depois") return tr.insert(fim, f);
  if (alvo.lado === "coluna-antes")
    return tr.insert(alvo.pos, coluna.create(null, f));
  if (alvo.lado === "coluna-depois")
    return tr.insert(fim, coluna.create(null, f));
  const par = tr.doc.nodeAt(alvo.pos)!,
    $de = tr.doc.resolve(alvo.pos);
  // Um parágrafo vazio não vira coluna vazia: o bloco simplesmente entra no lugar dele.
  if (par.type === paragraph && !par.content.size)
    return tr.replaceWith(alvo.pos, fim, f);
  // As colunas se fecham em volta do bloco, sem o refazer, para o que se tira de dentro dele continuar no lugar certo.
  return tr
    .wrap(new NodeRange($de, tr.doc.resolve(fim), $de.depth), [
      { type: colunas },
      { type: coluna },
    ])
    .insert(fim + 3, coluna.create(null, f));
}

/** Tira os blocos. O que ficaria vazio em volta sai junto ou continua com uma linha para escrever. */
export function retirarGrupo(tr: Transaction, { de, ate }: Grupo): Transaction {
  const r = tr.doc.resolve(de),
    pai = r.parent,
    primeiro = r.index(),
    tudo = r.posAtIndex(pai.childCount) === ate;
  if (de === ate) return tr;
  if (tudo && !primeiro) {
    if (pai.type === coluna && r.node(-1).childCount > 1)
      return tr.delete(r.before(), r.after());
    if (ehLista(pai) || pai.type === citacao)
      return retirarGrupo(tr, { de: r.before(), ate: r.after() });
    return tr.replaceWith(de, ate, paragraph.create());
  }
  if (tudo && primeiro === 1 && (pai.type === dobra || !r.depth))
    return tr.replaceWith(de, ate, paragraph.create());
  return tr.delete(de, ate);
}
export const retirar = (tr: Transaction, pos: number) => {
  const no = tr.doc.nodeAt(pos);
  return no ? retirarGrupo(tr, { de: pos, ate: pos + no.nodeSize }) : tr;
};

/** Leva os blocos para outro ponto da mesma nota. Se vier uma cópia, ela é inserida, e o original fica. */
export function moverGrupo(
  vista: EditorView,
  g: Grupo,
  alvo: Alvo,
  copia?: readonly Node[],
) {
  const { doc, tr } = vista.state,
    carga = carregar(doc, g, true),
    nos = prepararParaAlvo(doc, alvo, copia ? { ...carga, nos: copia } : carga),
    ins = alvo.lado === "antes" ? alvo.pos : alvo.pos + alvo.tamanho;
  if (!nos || (!copia && !ehLateral(alvo) && ins >= g.de && ins <= g.ate))
    return;
  inserir(tr, alvo, nos);
  const novo = ehLateral(alvo) ? null : tr.mapping.map(ins, -1),
    feitos = tr.mapping.maps.length;
  if (!copia)
    retirarGrupo(tr, {
      de: tr.mapping.map(g.de, 1),
      ate: tr.mapping.map(g.ate, -1),
    });
  // O que se solta numa seção fechada abre a seção, para não sumir da vista.
  if (novo !== null) {
    const p = tr.mapping.slice(feitos).map(novo, 1);
    if (escondidoEm(tr.doc, p) !== null) abrirEmVolta(tr, p);
    // Um grupo continua escolhido, para dar para mover de novo ou mudar de ideia.
    const fim = p + Fragment.from(nos).size - 1;
    if (nos.length > 1 && escondidoEm(tr.doc, fim) === null)
      tr.setSelection(
        TextSelection.between(tr.doc.resolve(p + 1), tr.doc.resolve(fim)),
      );
  }
  vista.dispatch(
    tr
      .setMeta("passo", true)
      .setMeta("deslizar", true)
      .setMeta(
        "lugar",
        Math.min(tr.doc.content.size, tr.mapping.map(alvo.pos, -1)),
      ),
  );
}

export type Forma =
  | "texto"
  | "titulo"
  | "subtitulo"
  | "titulo3"
  | "lista"
  | "numerada"
  | "tarefas"
  | "citacao"
  | "destaque"
  | "codigo";
const filhos = (no: Node) => {
  const l: Node[] = [];
  no.forEach((f) => {
    l.push(f);
  });
  return l;
};
const noDeTexto = (texto: string) => (texto ? esquema.text(texto) : null);
/** Desfaz listas, citações e nomes e deixa uma linha embaixo da outra. */
function separarEmParagrafos(no: Node): Node[] {
  if (
    ehLista(no) ||
    no.type === list_item ||
    no.type === citacao ||
    no.type === dobra
  )
    return filhos(no).flatMap(separarEmParagrafos);
  if (no.type === resumo)
    return no.content.size ? [paragraph.create(null, no.content)] : [];
  if (no.type === code_block)
    return no.textContent
      .split("\n")
      .map((l) => paragraph.create(null, noDeTexto(l)));
  return [no];
}
/** Item por item, com o que cada um tem embaixo. Áudio, imagem e desenho entram no item de cima. */
function converterEmItens(no: Node, feito: boolean | null, antes: Node[]) {
  if (no.type === list_item)
    antes.push(
      list_item.create(
        {
          ...no.attrs,
          feito: feito === null ? null : (no.attrs.feito ?? false),
        },
        no.content,
      ),
    );
  else if (ehLista(no) || no.type === citacao || no.type === dobra)
    no.forEach((f) => converterEmItens(f, feito, antes));
  else if (no.type === code_block)
    separarEmParagrafos(no).forEach((f) => converterEmItens(f, feito, antes));
  else if (no.type === paragraph || no.type === heading || no.type === resumo)
    antes.push(list_item.create({ feito }, paragraph.create(null, no.content)));
  else {
    const ultimo = antes.pop();
    antes.push(
      ultimo
        ? ultimo.copy(ultimo.content.addToEnd(no))
        : list_item.create({ feito }, [paragraph.create(), no]),
    );
  }
}
const NIVEL: Partial<Record<Forma, number>> = {
  titulo: 1,
  subtitulo: 2,
  titulo3: 3,
};
export const COR_DO_DESTAQUE = "#1864ab";
/** Os mesmos blocos em outra forma. Nada, se eles não cabem nela ou já são assim. */
function converterForma(nos: readonly Node[], forma: Forma): Node[] | null {
  const nivel = NIVEL[forma];
  let novos: Node[];
  if (forma === "texto" || nivel)
    novos = nos
      .flatMap(separarEmParagrafos)
      .map((no) =>
        no.type === paragraph || no.type === heading
          ? nivel
            ? no.type === heading && no.attrs.level === nivel
              ? no
              : heading.create({ level: nivel }, no.content)
            : no.type === paragraph
              ? no
              : paragraph.create(null, no.content)
          : no,
      );
  else if (forma === "codigo") {
    const linhas =
      nos.length === 1 && nos[0].type === code_block
        ? [nos[0]]
        : nos.flatMap(separarEmParagrafos);
    if (!linhas.every((no) => no.isTextblock)) return null;
    novos =
      nos.length === 1 && nos[0].type === code_block
        ? [nos[0]]
        : [
            code_block.create(
              null,
              noDeTexto(
                linhas
                  .map((no) =>
                    no.textBetween(0, no.content.size, "\n", (f) =>
                      f.type.name === "quebra"
                        ? "\n"
                        : (f.type.spec.leafText?.(f) ?? ""),
                    ),
                  )
                  .join("\n"),
              ),
            ),
          ];
  } else if (forma === "citacao" || forma === "destaque") {
    const cor = forma === "destaque" ? COR_DO_DESTAQUE : null;
    if (nos.length === 1 && nos[0].type === citacao)
      novos =
        !!nos[0].attrs.cor === !!cor
          ? [nos[0]]
          : [citacao.create({ cor }, nos[0].content)];
    else {
      const dentro = Fragment.from(
        adaptarALista(false, { nos, lista: bullet_list }),
      );
      if (!citacao.validContent(dentro)) return null;
      novos = [citacao.create({ cor }, dentro)];
    }
  } else {
    const itens: Node[] = [],
      lista = forma === "numerada" ? ordered_list : bullet_list,
      feito = forma === "tarefas" ? false : null;
    nos.forEach((no) => converterEmItens(no, feito, itens));
    if (!itens.length || !itens.every((i) => list_item.validContent(i.content)))
      return null;
    novos = [lista.create(null, itens)];
  }
  return novos.length === nos.length && novos.every((no, i) => no.eq(nos[i]))
    ? null
    : novos;
}
export function transformar(
  tr: Transaction,
  g: Grupo,
  forma: Forma,
): Transaction | null {
  const nos = blocosDoGrupo(tr.doc, g),
    $de = tr.doc.resolve(g.de),
    lista = $de.parent;
  let de = g.de,
    ate = g.ate,
    desvio = 0,
    novos = converterForma(nos, forma);
  if (!novos) return null;
  if (ehLista(lista)) {
    // Os outros itens continuam na lista. Se a forma nova é a mesma lista, os itens só mudam dentro dela.
    const i = $de.index(),
      f = tr.doc.resolve(g.ate).index(),
      antes = filhos(lista).slice(0, i),
      depois = filhos(lista).slice(f);
    if (novos.length === 1 && novos[0].type === lista.type) {
      novos = filhos(novos[0]);
      if (novos.length === nos.length && novos.every((no, k) => no.eq(nos[k])))
        return null;
    } else {
      de = $de.before();
      ate = $de.after();
      desvio = antes.length
        ? lista.type.create(lista.attrs, antes).nodeSize
        : 0;
      novos = [
        ...(antes.length ? [lista.type.create(lista.attrs, antes)] : []),
        ...novos,
        ...(depois.length
          ? [
              lista.type.create(
                lista.type === ordered_list
                  ? { order: antes.length ? lista.attrs.order + i : 1 }
                  : null,
                depois,
              ),
            ]
          : []),
      ];
    }
  }
  const $a = tr.doc.resolve(de),
    $b = tr.doc.resolve(ate);
  if (!$a.parent.canReplace($a.index(), $b.index(), Fragment.from(novos)))
    return null;
  tr.replaceWith(de, ate, novos);
  return tr
    .setSelection(
      TextSelection.near(
        tr.doc.resolve(Math.min(tr.doc.content.size, de + desvio + 1)),
      ),
    )
    .setMeta("passo", true)
    .setMeta("deslizar", true);
}

/** A seção inteira, se o bloco for um título. Senão, só o bloco. */
export function faixaDaSecao(
  estado: EditorState,
  pos: number,
): { de: number; ate: number } {
  const no = estado.doc.nodeAt(pos)!,
    r = estado.doc.resolve(pos);
  let ate = pos + no.nodeSize;
  if (no.type === heading) {
    for (let i = r.index() + 1; i < r.parent.childCount; i++) {
      const f = r.parent.child(i);
      if (f.type === heading && f.attrs.level <= no.attrs.level) break;
      ate += f.nodeSize;
    }
  }
  return { de: pos, ate };
}

/** Coluna sozinha volta a ser texto corrido, e a nota sempre termina num parágrafo onde dá para continuar escrevendo. */
export const normalizarDocumento = new Plugin({
  appendTransaction(trs, _antes, estado) {
    if (!trs.some((t) => t.docChanged) || trs.some((t) => t.getMeta("remota")))
      return null;
    const sozinhas: { pos: number; no: Node }[] = [];
    estado.doc.descendants((no, pos) => {
      if (no.type === colunas && no.childCount === 1)
        sozinhas.push({ pos, no });
      return !no.isTextblock;
    });
    const tr = estado.tr;
    for (const { pos, no } of sozinhas.reverse())
      tr.replaceWith(pos, pos + no.nodeSize, no.firstChild!.content);
    if (tr.doc.lastChild!.type !== paragraph)
      tr.insert(tr.doc.content.size, paragraph.create());
    return tr.docChanged ? tr : null;
  },
});

/** O bloco da página, da coluna ou do trecho aberto onde está o cursor. */
export function blocoDoCursor(estado: EditorState): number | null {
  const { $from } = estado.selection;
  let d = $from.depth;
  while (
    d > 0 &&
    (!["doc", "coluna", "dobra"].includes($from.node(d - 1).type.name) ||
      $from.node(d).type === resumo)
  )
    d--;
  return d && $from.node(d).type !== titulo ? $from.before(d) : null;
}

/** Numa célula ou numa lista não cabem colunas. */
export const podeTerColunas = (estado: EditorState, pos: number) =>
  ["doc", "coluna", "dobra"].includes(estado.doc.resolve(pos).parent.type.name);
export function colocarLadoALado(vista: EditorView, pos: number) {
  const no = vista.state.doc.nodeAt(pos);
  if (!no) return;
  const $pos = vista.state.doc.resolve(pos);
  const tr = vista.state.tr;
  let cursor: number;
  if ($pos.parent.type === coluna) {
    cursor = $pos.after() + 2;
    tr.insert($pos.after(), coluna.create(null, paragraph.create()));
  } else {
    cursor = pos + no.nodeSize + 5;
    tr.replaceWith(
      pos,
      pos + no.nodeSize,
      colunas.create(null, [
        coluna.create(null, no),
        coluna.create(null, paragraph.create()),
      ]),
    );
  }
  vista.dispatch(
    tr
      .setSelection(TextSelection.near(tr.doc.resolve(cursor)))
      .setMeta("passo", true)
      .scrollIntoView(),
  );
  vista.focus();
}
