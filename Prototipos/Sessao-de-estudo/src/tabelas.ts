// Tabelas: como aparecem na página, as teclas e o que dá para fazer com linhas e colunas.
import { t } from "./idiomas";
import { Fragment, type Node, type Slice } from "prosemirror-model";
import {
  Plugin,
  Selection,
  type Command,
  type EditorState,
  type Transaction,
} from "prosemirror-state";
import type {
  EditorView,
  NodeView,
  ViewMutationRecord,
} from "prosemirror-view";
import {
  addColumn,
  addRow,
  CellSelection,
  deleteColumn,
  deleteRow,
  goToNextCell,
  isInTable,
  mergeCells,
  moveTableColumn,
  moveTableRow,
  rowIsHeader,
  selectedRect,
  splitCell,
  TableMap,
  toggleHeader,
} from "prosemirror-tables";
import { retirar } from "./blocos";
import { esquema } from "./esquema";
import { acompanharArraste } from "./redimensionar";
import { iniciarPasso } from "./documentos";
import { textoDaParte } from "./acervo";

const n = esquema.nodes;
/** A soma das larguras guardadas. Na tela elas valem como proporção, e a tabela ocupa sempre a largura do texto. */
const LARGURA_TOTAL = 632;
export const naTabela = isInTable;

export const tabelaNova = (linhas = 3, colunas = 3) =>
  n.tabela.create(
    null,
    Array.from({ length: linhas }, (_, l) =>
      n.linha.create(
        null,
        Array.from({ length: colunas }, () =>
          (l ? n.celula : n.cabecalho).createAndFill()!,
        ),
      ),
    ),
  );

/** A parte de cada coluna na largura, somando 1. Nada, se ninguém mexeu nelas. */
function proporcoes(tabela: Node): number[] | null {
  const mapa = TableMap.get(tabela),
    larguras: (number | null)[] = Array(mapa.width).fill(null);
  for (const p of new Set(mapa.map))
    (tabela.nodeAt(p)!.attrs.colwidth as number[] | null)?.forEach((l, i) => {
      if (l) larguras[mapa.colCount(p) + i] ??= l;
    });
  const sabidas = larguras.filter((l) => l !== null);
  if (!sabidas.length) return null;
  const media = sabidas.reduce((a, b) => a + b, 0) / sabidas.length,
    todas = larguras.map((l) => l ?? media),
    soma = todas.reduce((a, b) => a + b, 0);
  return todas.map((l) => l / soma);
}
function definirLarguras(
  tr: Transaction,
  inicio: number,
  partes: number[] | null,
) {
  const tabela = tr.doc.nodeAt(inicio - 1)!,
    mapa = TableMap.get(tabela);
  for (const p of new Set(mapa.map)) {
    const { colspan } = tabela.nodeAt(p)!.attrs,
      esquerda = mapa.colCount(p);
    tr.setNodeAttribute(
      inicio + p,
      "colwidth",
      partes &&
        partes
          .slice(esquerda, esquerda + colspan)
          .map((x) => Math.max(1, Math.round(x * LARGURA_TOTAL))),
    );
  }
  return tr;
}

export class VistaDeTabela implements NodeView {
  dom = document.createElement("div");
  contentDOM = document.createElement("tbody");
  private colunas = document.createElement("colgroup");
  private divisas = document.createElement("div");
  constructor(
    private no: Node,
    private vista: EditorView,
    private onde: () => number | undefined,
  ) {
    this.dom.className = "tabela";
    this.divisas.className = "divisas-de-coluna";
    this.divisas.contentEditable = "false";
    const tabela = document.createElement("table");
    tabela.append(this.colunas, this.contentDOM);
    this.dom.append(
      tabela,
      this.divisas,
      this.mais("mais-linha", t("Adicionar linha"), (e) => linhaNova(e, true)),
      this.mais("mais-coluna", t("Adicionar coluna"), (e) =>
        colunaNova(e, true),
      ),
    );
    this.atualizar();
  }
  private mais(
    classe: string,
    nome: string,
    fazer: (e: SelecaoNaTabela) => Transaction,
  ) {
    const b = Object.assign(document.createElement("button"), {
      type: "button",
      tabIndex: -1,
      className: `${classe} clicavel`,
      contentEditable: "false",
      title: nome,
    });
    b.setAttribute("aria-label", nome);
    b.innerHTML =
      '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M6 2v8M2 6h8" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round"/></svg>';
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => {
      const pos = this.onde();
      if (pos === undefined) return;
      const mapa = TableMap.get(this.no);
      this.vista.dispatch(
        iniciarPasso(
          fazer({
            tr: this.vista.state.tr,
            tabela: this.no,
            inicio: pos + 1,
            mapa,
            left: 0,
            right: mapa.width,
            top: 0,
            bottom: mapa.height,
          }),
        ),
      );
      this.vista.focus();
    });
    return b;
  }
  private atualizar() {
    const { width } = TableMap.get(this.no),
      partes = proporcoes(this.no) ?? Array<number>(width).fill(1 / width);
    while (this.colunas.childElementCount > width)
      this.colunas.lastChild!.remove();
    while (this.colunas.childElementCount < width)
      this.colunas.append(document.createElement("col"));
    while (this.divisas.childElementCount > width - 1)
      this.divisas.lastChild!.remove();
    while (this.divisas.childElementCount < width - 1)
      this.divisas.append(this.divisa(this.divisas.childElementCount));
    this.medir(partes);
  }
  private medir(partes: number[]) {
    let soma = 0;
    partes.forEach((p, i) => {
      (this.colunas.children[i] as HTMLElement).style.width = `${p * 100}%`;
      soma += p;
      if (this.divisas.children[i])
        (this.divisas.children[i] as HTMLElement).style.left = `${soma * 100}%`;
    });
  }
  /** A linha entre duas colunas. Arrastar tira de uma e dá à outra. */
  private divisa(i: number) {
    const d = document.createElement("div");
    d.className = "clicavel";
    d.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const { width } = TableMap.get(this.no),
        partes = proporcoes(this.no) ?? Array<number>(width).fill(1 / width),
        largura = this.dom.getBoundingClientRect().width,
        menor = Math.min(0.06, partes[i], partes[i + 1]);
      let atual = partes;
      d.classList.add("puxando");
      acompanharArraste(
        e,
        (dx) => {
          const muda = Math.max(
            menor - partes[i],
            Math.min(partes[i + 1] - menor, dx / largura),
          );
          this.medir(
            (atual = partes.map((p, k) =>
              k === i ? p + muda : k === i + 1 ? p - muda : p,
            )),
          );
        },
        () => {
          d.classList.remove("puxando");
          const pos = this.onde();
          if (atual !== partes && pos !== undefined)
            this.vista.dispatch(
              iniciarPasso(
                definirLarguras(this.vista.state.tr, pos + 1, atual),
              ),
            );
        },
      );
    });
    return d;
  }
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    this.no = no;
    this.atualizar();
    return true;
  }
  stopEvent(e: Event) {
    return (
      !!(e.target as HTMLElement).closest?.(
        ".divisas-de-coluna, .mais-linha, .mais-coluna",
      ) && this.dom.contains(e.target as HTMLElement)
    );
  }
  ignoreMutation(m: ViewMutationRecord) {
    return m.type !== "selection" && !this.contentDOM.contains(m.target);
  }
}

// ---------- linhas e colunas ----------
/** Onde se está mexendo: as linhas de "top" a "bottom" e as colunas de "left" a "right", sem contar as últimas. */
interface SelecaoNaTabela {
  tr: Transaction;
  tabela: Node;
  inicio: number;
  mapa: TableMap;
  left: number;
  right: number;
  top: number;
  bottom: number;
}
function selecaoNaTabela(estado: EditorState): SelecaoNaTabela | null {
  if (!isInTable(estado)) return null;
  const { table, tableStart, map, left, right, top, bottom } =
    selectedRect(estado);
  return {
    tr: estado.tr,
    tabela: table,
    inicio: tableStart,
    mapa: map,
    left,
    right,
    top,
    bottom,
  };
}
const comCabecalho = (p: SelecaoNaTabela) => rowIsHeader(p.mapa, p.tabela, 0);
const temMescladas = (p: SelecaoNaTabela) =>
  new Set(p.mapa.map).size < p.mapa.map.length;
const noFimDaCelula = (
  tr: Transaction,
  inicio: number,
  linha: number,
  coluna: number,
) => {
  const tabela = tr.doc.nodeAt(inicio - 1)!,
    mapa = TableMap.get(tabela),
    p = mapa.map[linha * mapa.width + coluna];
  return tr
    .setSelection(
      Selection.near(
        tr.doc.resolve(inicio + p + tabela.nodeAt(p)!.nodeSize - 1),
        -1,
      ),
    )
    .scrollIntoView();
};
/** A linha nova segue o alinhamento e a largura das colunas. */
function linhaNova(p: SelecaoNaTabela, depois: boolean) {
  const { tr, inicio, tabela, mapa } = p,
    onde = depois ? p.bottom : p.top;
  addRow(
    tr,
    {
      map: mapa,
      tableStart: inicio,
      table: tabela,
      left: p.left,
      right: p.right,
      top: p.top,
      bottom: p.bottom,
    },
    onde,
  );
  const nova = tr.doc.nodeAt(inicio - 1)!,
    m = TableMap.get(nova),
    vizinha = onde ? onde - 1 : 1;
  for (let c = 0; c < m.width; c++) {
    const aqui = m.map[onde * m.width + c],
      ali = nova.nodeAt(m.map[vizinha * m.width + c])!;
    if (
      nova.nodeAt(aqui)!.attrs.colspan === 1 &&
      ali.attrs.colspan === 1 &&
      !nova.nodeAt(aqui)!.content.firstChild!.content.size
    )
      tr.setNodeMarkup(inicio + aqui, null, {
        ...nova.nodeAt(aqui)!.attrs,
        alinhar: ali.attrs.alinhar,
        colwidth: ali.attrs.colwidth,
      });
  }
  return noFimDaCelula(tr, inicio, onde, p.left);
}
function colunaNova(p: SelecaoNaTabela, depois: boolean) {
  const onde = depois ? p.right : p.left;
  addColumn(
    p.tr,
    {
      map: p.mapa,
      tableStart: p.inicio,
      table: p.tabela,
      left: p.left,
      right: p.right,
      top: p.top,
      bottom: p.bottom,
    },
    onde,
  );
  return noFimDaCelula(p.tr, p.inicio, p.top, onde);
}
const comando =
  (
    vale: (p: SelecaoNaTabela) => boolean,
    fazer: (p: SelecaoNaTabela) => Transaction,
  ): Command =>
  (estado, enviar) => {
    const p = selecaoNaTabela(estado);
    if (!p || !vale(p)) return false;
    enviar?.(iniciarPasso(fazer(p)));
    return true;
  };
export const inserirLinha = (depois: boolean) =>
  comando(
    (p) => depois || p.top > 0 || !comCabecalho(p),
    (p) => linhaNova(p, depois),
  );
export const inserirColuna = (depois: boolean) =>
  comando(
    () => true,
    (p) => colunaNova(p, depois),
  );
export const excluirTabela = comando(
  () => true,
  (p) => {
    const tr = retirar(p.tr, p.inicio - 1);
    return tr.setSelection(
      Selection.near(
        tr.doc.resolve(Math.min(p.inicio - 1, tr.doc.content.size)),
      ),
    );
  },
);
const excluirTabelaSe =
  (vale: (p: SelecaoNaTabela) => boolean, c: Command): Command =>
  (estado, enviar) => {
    const p = selecaoNaTabela(estado);
    return (
      !!p &&
      (vale(p)
        ? excluirTabela(estado, enviar)
        : c(estado, enviar && ((tr) => enviar(iniciarPasso(tr)))))
    );
  };
export const excluirLinha = excluirTabelaSe(
  (p) => p.top === 0 && p.bottom === p.mapa.height,
  deleteRow,
);
export const excluirColuna = excluirTabelaSe(
  (p) => p.left === 0 && p.right === p.mapa.width,
  deleteColumn,
);

/** Mantém o cursor, ou as células escolhidas, na linha ou na coluna que mudou de lugar. */
function manterSelecao(
  estado: EditorState,
  tr: Transaction,
  p: SelecaoNaTabela,
  linhas: (l: number) => number,
  colunas: (c: number) => number,
) {
  const { selection: s } = estado,
    tabela = tr.doc.nodeAt(p.inicio - 1)!,
    mapa = TableMap.get(tabela);
  const nova = (pos: number) => {
    const { top, left } = p.mapa.findCell(pos - p.inicio);
    return p.inicio + mapa.map[linhas(top) * mapa.width + colunas(left)];
  };
  if (s instanceof CellSelection)
    return tr.setSelection(
      new CellSelection(
        tr.doc.resolve(nova(s.$anchorCell.pos)),
        tr.doc.resolve(nova(s.$headCell.pos)),
      ),
    );
  const antes = p.inicio + p.mapa.map[p.top * p.mapa.width + p.left];
  return tr.setSelection(
    Selection.near(tr.doc.resolve(nova(antes) + (s.head - antes))),
  );
}
/** Leva o que está escolhido para além da linha, ou da coluna, vizinha. O cabeçalho fica no alto. */
const moverSelecionadas =
  (oQue: "linha" | "coluna", sentido: -1 | 1): Command =>
  (estado, enviar) => {
    const p = selecaoNaTabela(estado);
    if (!p) return false;
    const [de, ate, fim] =
        oQue === "linha"
          ? [p.top, p.bottom, p.mapa.height]
          : [p.left, p.right, p.mapa.width],
      vizinha = sentido < 0 ? de - 1 : ate;
    if (
      vizinha < 0 ||
      vizinha >= fim ||
      (oQue === "linha" && comCabecalho(p) && (vizinha === 0 || de === 0))
    )
      return false;
    const passar = {
        from: vizinha,
        to: sentido < 0 ? ate - 1 : de,
        select: false,
      },
      indiceVizinho = (i: number) => i + sentido,
      mesmoIndice = (i: number) => i;
    return (oQue === "linha" ? moveTableRow : moveTableColumn)(passar)(
      estado,
      enviar &&
        ((tr) =>
          enviar(
            iniciarPasso(
              manterSelecao(
                estado,
                tr,
                p,
                oQue === "linha" ? indiceVizinho : mesmoIndice,
                oQue === "linha" ? mesmoIndice : indiceVizinho,
              ),
            ).scrollIntoView(),
          )),
    );
  };
export const moverLinhaDaTabela = (sentido: -1 | 1) =>
  moverSelecionadas("linha", sentido);
export const moverColuna = (sentido: -1 | 1) =>
  moverSelecionadas("coluna", sentido);

const ordem = new Intl.Collator("pt-BR", {
  numeric: true,
  sensitivity: "base",
});
/** Datas, links e fórmulas guardam o que dizem fora do texto. A data entra como AAAA-MM-DD, que em ordem de texto fica em ordem de dia. */
const textoDaCelula = (celula: Node) =>
  celula
    .textBetween(0, celula.content.size, "\n", (no) =>
      no.type.name === "data" ? no.attrs.dia : textoDaParte(no.toJSON()),
    )
    .trim();
export const ordenarPelaColuna =
  (sentido: -1 | 1): Command =>
  (estado, enviar) => {
    const p = selecaoNaTabela(estado),
      topo = p && comCabecalho(p) ? 1 : 0;
    if (!p || temMescladas(p) || p.mapa.height - topo < 2) return false;
    const linhas = p.tabela.children.map((no, i) => ({
      no,
      i,
      texto: textoDaCelula(no.child(p.left)),
    }));
    const outras = linhas
        .slice(topo)
        .sort(
          (a, b) =>
            (!a.texto || !b.texto
              ? Number(!a.texto) - Number(!b.texto)
              : ordem.compare(a.texto, b.texto) * sentido) || a.i - b.i,
        ),
      todas = [...linhas.slice(0, topo), ...outras];
    enviar?.(
      iniciarPasso(
        manterSelecao(
          estado,
          p.tr.replaceWith(
            p.inicio,
            p.inicio + p.tabela.content.size,
            Fragment.from(todas.map((l) => l.no)),
          ),
          p,
          (l) => todas.findIndex((x) => x.i === l),
          (c) => c,
        ),
      ),
    );
    return true;
  };

export type Alinhamento = "center" | "right" | null;
export const alinhar = (valor: Alinhamento) =>
  comando(
    () => true,
    (p) => {
      for (const pos of p.mapa.cellsInRect({
        left: p.left,
        right: p.right,
        top: 0,
        bottom: p.mapa.height,
      }))
        p.tr.setNodeAttribute(p.inicio + pos, "alinhar", valor);
      return p.tr;
    },
  );
export const distribuirColunas = comando(
  (p) => p.mapa.width > 1 && !!proporcoes(p.tabela),
  (p) => definirLarguras(p.tr, p.inicio, null),
);
export const linhaDeCabecalho = toggleHeader("row");
export const mesclar = mergeCells,
  dividir = splitCell;
export function situacaoDaTabela(estado: EditorState) {
  const p = selecaoNaTabela(estado);
  return (
    p && {
      cabecalho: comCabecalho(p),
      alinhamento: p.tabela.nodeAt(p.mapa.map[p.top * p.mapa.width + p.left])!
        .attrs.alinhar as Alinhamento,
    }
  );
}

/** Tab anda pelas células. Na última, cria uma linha. O cursor vai para o fim do texto, sem deixar nada escolhido. */
export const andarNaTabela =
  (sentido: -1 | 1): Command =>
  (estado, enviar) => {
    const p = selecaoNaTabela(estado);
    if (!p) return false;
    if (
      goToNextCell(sentido)(
        estado,
        enviar &&
          ((tr) =>
            enviar(
              tr.setSelection(
                Selection.near(tr.doc.resolve(tr.selection.to), -1),
              ),
            )),
      )
    )
      return true;
    if (sentido > 0)
      enviar?.(
        iniciarPasso(
          linhaNova(
            {
              ...p,
              top: p.mapa.height - 1,
              bottom: p.mapa.height,
              left: 0,
              right: 1,
            },
            true,
          ),
        ),
      );
    return true;
  };

const textoTabulado = (linhas: readonly Node[]) =>
  linhas
    .map((l) =>
      l.children
        .map((c) => c.textBetween(0, c.content.size, " ", " "))
        .join("\t"),
    )
    .join("\n");
/** Células copiadas chegam separadas por tabulação a uma planilha ou a um editor de texto. */
/** Apagar encostado na tabela só leva o cursor para dentro dela. Segurar a tecla não pode levar a tabela junto. */
export const entrarNaTabela =
  (sentido: -1 | 1): Command =>
  (estado, enviar) => {
    const { $from, empty } = estado.selection;
    if (
      !empty ||
      !$from.parent.isTextblock ||
      $from.depth < 1 ||
      $from.parentOffset !== (sentido < 0 ? 0 : $from.parent.content.size)
    )
      return false;
    const borda = sentido < 0 ? $from.before() : $from.after(),
      $borda = estado.doc.resolve(borda),
      vizinho = sentido < 0 ? $borda.nodeBefore : $borda.nodeAfter;
    if (vizinho?.type !== n.tabela) return false;
    if (enviar) {
      const tr = estado.tr;
      // A linha vazia sai, menos quando é a última, que serve para continuar escrevendo.
      if (
        !$from.parent.content.size &&
        $borda.parent.type.name !== "celula" &&
        (sentido > 0 || $from.after() < $borda.end())
      )
        tr.delete($from.before(), $from.after());
      const dentro = Selection.findFrom(
        tr.doc.resolve(tr.mapping.map(borda, sentido)),
        sentido,
        true,
      );
      enviar((dentro ? tr.setSelection(dentro) : tr).scrollIntoView());
    }
    return true;
  };
export const copiarTabela = new Plugin({
  props: {
    clipboardTextSerializer: (fatia: Slice) => {
      const [so, outra] = fatia.content.content;
      return so?.type === n.tabela && !outra
        ? textoTabulado(so.children)
        : so?.type === n.linha
          ? textoTabulado(fatia.content.content)
          : "";
    },
  },
});
