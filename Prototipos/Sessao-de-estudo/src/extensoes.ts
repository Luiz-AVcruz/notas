// Regras de digitação, atalhos, marcadores e o gatilho de sugestões.
import { t } from "./idiomas";
import {
  baseKeymap,
  chainCommands,
  toggleMark,
  wrapIn,
} from "prosemirror-commands";
import { gapCursor } from "prosemirror-gapcursor";
import { tableEditing } from "prosemirror-tables";
import {
  InputRule,
  inputRules,
  wrappingInputRule,
} from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import type { Attrs, MarkType, Node, NodeType } from "prosemirror-model";
import {
  liftListItem,
  sinkListItem,
  splitListItem,
} from "prosemirror-schema-list";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type Command,
  type EditorState,
  type Transaction,
} from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { COR_DO_DESTAQUE, grupoDe, normalizarDocumento } from "./blocos";
import { linguagemDe } from "./codigo";
import { preferencias } from "./preferencias";
import { ligado } from "./recursos";
import { realces } from "./realces";
import { paginas } from "./pagina";
import { menus } from "./menus";
import {
  manterCursorVisivel,
  criarDobra,
  escondidoEm,
  fimDaSecao,
  recolhidos,
  teclasDaDobra,
} from "./recolher";
import { avisarUsuario } from "./acoes";
import { itens, rotuloDoLink } from "./acervo";
import { BLOCOS_FECHADOS, esquema, type Traco } from "./esquema";
import { alterarTracos } from "./tracos";
import { localizarNaNota } from "./localizar";
import { SelecaoDeTracos } from "./selecao-de-tracos";
import {
  entrarNaTabela,
  andarNaTabela,
  copiarTabela,
  moverLinhaDaTabela,
} from "./tabelas";
import {
  emAndamento,
  instante,
  formatarInstante,
  ouvirMomento,
  som,
  type Momento,
} from "./som";

const n = esquema.nodes,
  m = esquema.marks;

export const mudarTipo =
  (tipo: NodeType, atributos: Attrs = {}): Command =>
  (estado, enviar) => {
    const { from, to } = estado.selection;
    const tr = estado.tr;
    let mudou = false;
    estado.doc.nodesBetween(from, to, (no, pos, pai, indice) => {
      if (!no.isTextblock) return true;
      if (
        no.type === n.titulo ||
        !pai!.canReplaceWith(indice, indice + 1, tipo) ||
        no.hasMarkup(tipo, tipo.create(atributos).attrs)
      )
        return false;
      tr.setBlockType(
        tr.mapping.map(pos),
        tr.mapping.map(pos + no.nodeSize),
        tipo,
        atributos,
      );
      mudou = true;
      return false;
    });
    if (mudou) enviar?.(tr.scrollIntoView());
    return mudou;
  };
const soTemTexto = (no: Node) => {
  let so = true;
  no.forEach((f) => {
    so &&= f.isText;
  });
  return so;
};
const tipoDigitado = (
  expressao: RegExp,
  tipo: NodeType,
  atributos: (a: RegExpMatchArray) => Attrs = () => ({}),
) =>
  new InputRule(expressao, (estado, achado, de, ate) => {
    const $de = estado.doc.resolve(de);
    if (
      $de.parent.type !== n.paragraph ||
      !$de.node(-1).canReplaceWith($de.index(-1), $de.indexAfter(-1), tipo) ||
      (tipo.spec.code && !soTemTexto($de.parent))
    )
      return null;
    return estado.tr
      .delete(de, ate)
      .setBlockType(de, de, tipo, atributos(achado));
  });

/** **negrito**, *itálico*, `código`, ==realce== e ~~tachado~~, sem perder as outras marcas do texto. */
function marcaDigitada(expressao: RegExp, marca: MarkType) {
  return new InputRule(expressao, (estado, achado, de, ate) => {
    if (
      estado.doc.resolve(de).parent.type.spec.code ||
      !estado.doc.resolve(de).parent.type.allowsMarkType(marca)
    )
      return null;
    const inicio = de + achado[0].indexOf(achado[1]),
      texto = inicio + achado[1].indexOf(achado[2]),
      fim = texto + achado[2].length;
    const tr = estado.tr;
    if (fim < ate) tr.delete(fim, ate);
    tr.delete(inicio, texto);
    return tr
      .addMark(inicio, inicio + achado[2].length, marca.create())
      .removeStoredMark(marca);
  });
}

/** Abre o campo de uma fórmula que acabou de entrar na página. */
export function abrirCampoDe(novo: Node) {
  for (const p of paginas)
    for (const ed of p.editores) {
      let pos = -1;
      ed.vista.state.doc.descendants((no, x) => {
        if (no === novo) pos = x;
        return pos < 0;
      });
      if (pos >= 0)
        return menus.mudar({ sugestao: null, formula: { editor: ed, pos } });
    }
}
/** Num bloco de código recém-aberto, escrever só o nome da linguagem e dar Enter a escolhe. */
const escolherLinguagem: Command = (estado, enviar) => {
  const { $from, empty } = estado.selection,
    no = $from.parent,
    linguagem =
      no.type === n.code_block &&
      !no.attrs.linguagem &&
      empty &&
      $from.pos === $from.end() &&
      /^[\w+#]{1,12}$/.test(no.textContent)
        ? linguagemDe(no.textContent)
        : null;
  if (!linguagem) return false;
  enviar?.(
    estado.tr
      .delete($from.start(), $from.end())
      .setNodeAttribute($from.before(), "linguagem", linguagem)
      .setMeta("passo", true),
  );
  return true;
};
const regrasDeDigitacao = inputRules({
  rules: [
    tipoDigitado(/^(#{1,3})\s$/, n.heading, (a) => ({ level: a[1].length })),
    wrappingInputRule(/^\s*[-*]\s$/, n.bullet_list),
    wrappingInputRule(
      /^(\d+)\.\s$/,
      n.ordered_list,
      (a) => ({ order: Number(a[1]) }),
      (a, no) => no.childCount + no.attrs.order === Number(a[1]),
    ),
    wrappingInputRule(/^>\s$/, n.citacao),
    wrappingInputRule(/^\[!\]\s$/, n.citacao, { cor: COR_DO_DESTAQUE }),
    // Reticências, travessão, setas e aspas curvas, para quem ligar
    ...(
      [
        [/\.\.\.$/, "…"],
        [/[^-\s]\s?(--)$/, "—"],
        [/(->)$/, "→"],
        [/(<-)$/, "←"],
        [/(?:^|[\s([{“‘—])(")$/, "“"],
        [/(")$/, "”"],
        [/(?:^|[\s([{“‘—])(')$/, "‘"],
        [/(')$/, "’"],
      ] as const
    ).map(
      ([expressao, por]) =>
        new InputRule(expressao, (estado, achado, _de, ate) =>
          preferencias.ler().tipografia &&
          !estado.storedMarks?.some((x) => x.type === m.code) &&
          !estado.doc
            .resolve(ate)
            .marks()
            .some((x) => x.type === m.code)
            ? estado.tr.insertText(
                por,
                ate - (achado[1] ?? achado[0]).length + 1,
                ate,
              )
            : null,
        ),
    ),
    new InputRule(/^>>\s$/, (estado, _a, de, ate) => {
      const $de = estado.doc.resolve(de),
        tr = estado.tr.delete(de, ate);
      if ($de.parent.type !== n.paragraph) return null;
      // O que já estava escrito na linha vira o nome.
      return criarDobra(estado.apply(tr), (d) => {
        for (const p of d.steps) tr.step(p);
        tr.setSelection(Selection.fromJSON(tr.doc, d.selection.toJSON()));
      })
        ? tr
        : null;
    }),
    tipoDigitado(/^```$/, n.code_block),
    // $x^2$ no meio do texto, e $$ para uma fórmula numa linha só dela
    new InputRule(
      /(?:^|[\s(])(\$([^$\s](?:[^$]*[^$\s])?)\$)$/,
      (estado, achado, de, ate) => {
        const pai = estado.doc.resolve(de).parent,
          inicio = de + achado[0].indexOf("$");
        return ligado("formulas") &&
          !pai.type.spec.code &&
          pai.type.contentMatch.matchType(n.formula)
          ? estado.tr.replaceWith(
              inicio,
              ate,
              n.formula.create({ tex: achado[2] }),
            )
          : null;
      },
    ),
    new InputRule(/^\$\$$/, (estado, _a, de) => {
      const $de = estado.doc.resolve(de),
        i = $de.index(-1);
      if (
        !ligado("formulas") ||
        $de.parent.type !== n.paragraph ||
        !$de.node(-1).canReplaceWith(i, i, n.equacao)
      )
        return null;
      const novo = n.equacao.create(),
        tr = estado.tr
          .delete($de.start(), $de.start() + 1)
          .insert($de.before(), novo);
      setTimeout(() => abrirCampoDe(novo));
      return tr;
    }),
    new InputRule(/^\[( |x)?\]\s$/, (estado, achado, de, ate) => {
      const $de = estado.doc.resolve(de),
        feito = achado[1] === "x";
      if ($de.parent.type !== n.paragraph) return null;
      const tr = estado.tr.delete(de, ate);
      if ($de.node(-1).type === n.list_item)
        return $de.index(-1) === 0
          ? tr.setNodeAttribute($de.before(-1), "feito", feito)
          : null;
      const faixa = tr.doc.resolve(de).blockRange();
      return faixa
        ? tr.wrap(faixa, [
            { type: n.bullet_list },
            { type: n.list_item, attrs: { feito } },
          ])
        : null;
    }),
    new InputRule(/^---$/, (estado, _a, de, ate) => {
      const $de = estado.doc.resolve(de),
        i = $de.index(-1);
      // A régua entra antes do parágrafo; o que já estava escrito nele continua.
      return $de.parent.type === n.paragraph &&
        $de.node(-1).canReplaceWith(i, i, n.regua)
        ? estado.tr.delete(de, ate).insert($de.before(), n.regua.create())
        : null;
    }),
    marcaDigitada(/(\*\*([^*\s](?:[^*]*[^*\s])?)\*\*)$/, m.strong),
    marcaDigitada(/(~~([^~\s](?:[^~]*[^~\s])?)~~)$/, m.tachado),
    marcaDigitada(/(?:^|[^*])(\*([^*\s](?:[^*]*[^*\s])?)\*)$/, m.em),
    marcaDigitada(/(`([^`]+)`)$/, m.code),
    // [texto](endereço), e um endereço seguido de espaço
    new InputRule(
      /\[([^[\]]+)\]\((https?:\/\/[^\s)]+)\)$/,
      (estado, achado, de, ate) =>
        estado.doc.resolve(de).parent.type.allowsMarkType(m.link)
          ? estado.tr
              .replaceWith(
                de,
                ate,
                esquema.text(achado[1], [m.link.create({ href: achado[2] })]),
              )
              .removeStoredMark(m.link)
          : null,
    ),
    new InputRule(
      /(?:^|\s)(https?:\/\/[^\s]*[^\s.,;:!?)\]}'"])\s$/,
      (estado, achado, _de, ate) => {
        const { $from } = estado.selection,
          inicio = ate - achado[1].length;
        return $from.parent.type.allowsMarkType(m.link) &&
          !estado.doc.rangeHasMark(inicio, ate, m.link)
          ? estado.tr
              .addMark(inicio, ate, m.link.create({ href: achado[1] }))
              .insertText(" ", ate)
          : null;
      },
    ),
    marcaDigitada(/(==([^=\s](?:[^=]*[^=\s])?)==)$/, m.realce),
  ],
});

const quebrarLinha: Command = (estado, enviar) => {
  if (!estado.selection.$from.parent.inlineContent) return false;
  if (estado.selection.$from.parent.type === n.titulo) return false;
  enviar?.(estado.tr.replaceSelectionWith(n.quebra.create()).scrollIntoView());
  return true;
};
/** Enter no título leva ao texto, em vez de criar outro título. */
const sairDoTitulo: Command = (estado, enviar) => {
  const { $from, $to } = estado.selection;
  if ($from.parent.type !== n.titulo || !$from.sameParent($to)) return false;
  const depois = $from.parent.content.cut($to.parentOffset);
  const tr = estado.tr;
  if ($from.pos < $from.end()) tr.delete($from.pos, $from.end());
  const fim = tr.doc.firstChild!.nodeSize;
  tr.insert(fim, n.paragraph.create(null, depois));
  // Se o texto já começa com um parágrafo vazio, usa esse em vez de empilhar outro.
  const seguinte = tr.doc.maybeChild(2);
  if (!depois.size && seguinte?.type === n.paragraph && !seguinte.content.size)
    tr.delete(fim, fim + 2);
  enviar?.(
    tr.setSelection(TextSelection.create(tr.doc, fim + 1)).scrollIntoView(),
  );
  return true;
};
/** Enter em item de tarefa cria outra tarefa, ainda por fazer. */
const dividirItem: Command = (estado, enviar) => {
  const { $from } = estado.selection;
  const item = $from.depth >= 2 ? $from.node(-1) : null;
  const tarefa = item?.type === n.list_item && item.attrs.feito !== null;
  return splitListItem(n.list_item, tarefa ? { feito: false } : undefined)(
    estado,
    enviar,
  );
};
const alternarTarefa: Command = (estado, enviar) => {
  const { $from } = estado.selection;
  for (let d = $from.depth; d > 0; d--)
    if ($from.node(d).type === n.list_item) {
      const { feito } = $from.node(d).attrs;
      enviar?.(
        estado.tr.setNodeAttribute(
          $from.before(d),
          "feito",
          feito === null ? false : !feito,
        ),
      );
      return true;
    }
  return false;
};
const PAIS_DE_BLOCOS = new Set([
  "doc",
  "coluna",
  "bullet_list",
  "ordered_list",
  "citacao",
  "dobra",
]);
/** Vários blocos escolhidos, ou um título fechado com a seção dele, trocam de lugar com o vizinho. Um vizinho fechado também vale inteiro. */
const moverJuntos =
  (sentido: -1 | 1): Command =>
  (estado, enviar) => {
    const { doc, selection: s } = estado,
      umNo = s instanceof NodeSelection;
    if (umNo && !s.node.isBlock) return false;
    let d = umNo ? s.$from.depth : s.$from.depth - 1;
    while (d > 0 && !PAIS_DE_BLOCOS.has(s.$from.node(d).type.name)) d--;
    if (d < 0) return false;
    const g = grupoDe(estado, umNo ? s.from : s.$from.before(d + 1)),
      $de = doc.resolve(g.de),
      pai = $de.parent,
      i = $de.index(),
      f = doc.resolve(g.ate).index(),
      meu = f - i > 1;
    const primeiro = pai.type === n.doc || pai.type === n.dobra ? 1 : 0;
    if (pai.child(i).type === n.titulo || pai.child(i).type === n.resumo)
      return false;
    if (sentido < 0 ? i <= primeiro : f >= pai.childCount) return meu;
    const fora = escondidoEm(doc, $de.posAtIndex(sentido < 0 ? i - 1 : f)),
      j =
        fora !== null && doc.resolve(fora).depth === $de.depth
          ? doc.resolve(fora).index()
          : sentido < 0
            ? i - 1
            : f,
      vizinho = pai.child(j);
    const fim =
      vizinho.type === n.heading && vizinho.attrs.fechado
        ? fimDaSecao(pai, j)
        : j + 1;
    if (!meu && fim - j === 1) return false;
    if (sentido < 0 ? j < primeiro || fim > i : j !== f) return true;
    if (!enviar) return true;
    const de = $de.posAtIndex(j),
      ate = $de.posAtIndex(fim),
      tr = estado.tr,
      anda = sentido < 0 ? de - g.de : ate - de;
    tr.insert(sentido < 0 ? g.ate : g.de, doc.slice(de, ate).content);
    tr.delete(
      sentido < 0 ? de : tr.mapping.map(de, 1),
      sentido < 0 ? ate : tr.mapping.map(ate, 1),
    );
    tr.setSelection(
      umNo
        ? NodeSelection.create(tr.doc, s.from + anda)
        : TextSelection.between(
            tr.doc.resolve(s.anchor + anda),
            tr.doc.resolve(s.head + anda),
          ),
    );
    enviar(
      tr.setMeta("passo", true).setMeta("deslizar", true).scrollIntoView(),
    );
    return true;
  };
/** Alt+seta troca o menor bloco selecionado com o vizinho: parágrafo, item de lista, áudio ou desenho. */
const moverLinha =
  (sentido: -1 | 1): Command =>
  (estado, enviar) => {
    const { selection } = estado,
      { $from } = selection,
      bloco = selection instanceof NodeSelection && selection.node.isBlock;
    let d = bloco ? $from.depth + 1 : $from.depth;
    for (; d > 0; d--) {
      const pai = $from.node(d - 1);
      if (!PAIS_DE_BLOCOS.has(pai.type.name)) continue;
      const i = $from.index(d - 1),
        j = i + sentido;
      if (pai.child(i).type === n.titulo) return true;
      // O nome não troca de lugar com o conteúdo: no nome, quem se move é o trecho inteiro.
      if (pai.child(i).type === n.resumo) continue;
      // Na beirada de uma lista ou coluna, quem se move é o conjunto.
      if (
        j < 0 ||
        j >= pai.childCount ||
        pai.child(j).type === n.titulo ||
        pai.child(j).type === n.resumo
      ) {
        if (d === 1 || pai.type === n.coluna) return true;
        continue;
      }
      if (!enviar) return true;
      const pos = bloco && d === $from.depth + 1 ? $from.pos : $from.before(d),
        no = pai.child(i),
        destino =
          sentido < 0
            ? pos - pai.child(j).nodeSize
            : pos + pai.child(j).nodeSize;
      const tr = estado.tr.delete(pos, pos + no.nodeSize).insert(destino, no);
      tr.setSelection(
        bloco && d === $from.depth + 1
          ? NodeSelection.create(tr.doc, destino)
          : TextSelection.near(tr.doc.resolve(destino + ($from.pos - pos))),
      );
      enviar(
        tr.setMeta("passo", true).setMeta("deslizar", true).scrollIntoView(),
      );
      return true;
    }
    return false;
  };
/** Apagar no começo de uma coluna vazia desfaz a coluna. */
const apagarColuna: Command = (estado, enviar) => {
  const { $cursor } = estado.selection as TextSelection;
  if (
    !$cursor ||
    $cursor.parent.content.size ||
    $cursor.depth < 3 ||
    $cursor.node(-1).type !== n.coluna ||
    $cursor.node(-1).childCount > 1
  )
    return false;
  const tr = estado.tr.delete($cursor.before(-1), $cursor.after(-1));
  enviar?.(
    tr
      .setSelection(
        TextSelection.near(
          tr.doc.resolve(Math.min($cursor.before(-1), tr.doc.content.size)),
          -1,
        ),
      )
      .scrollIntoView(),
  );
  return true;
};

const atalhos = keymap({
  "Mod-b": toggleMark(m.strong),
  "Mod-i": toggleMark(m.em),
  "Mod-e": toggleMark(m.code),
  "Mod-Shift-h": toggleMark(m.realce),
  "Mod-Shift-x": toggleMark(m.tachado),
  "Mod-Alt-1": mudarTipo(n.heading, { level: 1 }),
  "Mod-Alt-2": mudarTipo(n.heading, { level: 2 }),
  "Mod-Alt-3": mudarTipo(n.heading, { level: 3 }),
  "Mod-Alt-0": mudarTipo(n.paragraph),
  "Mod->": wrapIn(n.citacao),
  "Mod-Enter": alternarTarefa,
  "Alt-ArrowUp": chainCommands(
    moverLinhaDaTabela(-1),
    moverJuntos(-1),
    moverLinha(-1),
  ),
  "Alt-ArrowDown": chainCommands(
    moverLinhaDaTabela(1),
    moverJuntos(1),
    moverLinha(1),
  ),
  Enter: chainCommands(sairDoTitulo, escolherLinguagem, dividirItem),
  "Shift-Enter": quebrarLinha,
  Tab: chainCommands(sinkListItem(n.list_item), andarNaTabela(1), () => true),
  "Shift-Tab": chainCommands(
    liftListItem(n.list_item),
    andarNaTabela(-1),
    () => true,
  ),
  Delete: entrarNaTabela(1),
  Backspace: chainCommands(
    apagarColuna,
    entrarNaTabela(-1),
    (estado, enviar) => {
      const { $cursor } = estado.selection as TextSelection;
      if (!$cursor || $cursor.parentOffset) return false;
      if ($cursor.parent.type === n.heading)
        return mudarTipo(n.paragraph)(estado, enviar);
      if (
        $cursor.depth >= 2 &&
        $cursor.node(-1).type === n.list_item &&
        $cursor.index(-1) === 0
      )
        return liftListItem(n.list_item)(estado, enviar);
      return false;
    },
  ),
});

// ---------- marcadores ----------
export const chaveMarca = new PluginKey<DecorationSet>("marca");
type Marca =
  | { tipo: "parada" | "achado"; pos: number }
  | { tipo: "soando"; trechos: { de: number; ate: number }[] }
  | { tipo: "limpar"; qual: "parada" | "achado" | "soando" };
export function mostrarMarca(vista: EditorView, marca: Marca) {
  vista.dispatch(vista.state.tr.setMeta(chaveMarca, marca));
}

const marcadores = new Plugin<DecorationSet>({
  key: chaveMarca,
  state: {
    init: () => DecorationSet.empty,
    apply(tr, conjunto) {
      let c = conjunto.map(tr.mapping, tr.doc);
      const pedido = tr.getMeta(chaveMarca) as Marca | undefined;
      if (tr.docChanged && !tr.getMeta("remota") && !tr.getMeta("olhar"))
        c = c.remove(c.find(undefined, undefined, (s) => s.qual === "parada"));
      if (!pedido) return c;
      const qual = pedido.tipo === "limpar" ? pedido.qual : pedido.tipo;
      c = c.remove(c.find(undefined, undefined, (s) => s.qual === qual));
      if (pedido.tipo === "limpar") return c;
      if (pedido.tipo === "soando")
        return c.add(
          tr.doc,
          pedido.trechos.map(({ de, ate }) =>
            tr.doc.nodeAt(de)?.isBlock
              ? Decoration.node(de, ate, { class: "soando" }, { qual })
              : Decoration.inline(de, ate, { class: "soando" }, { qual }),
          ),
        );
      const no =
        pedido.pos >= 0 && pedido.pos < tr.doc.content.size
          ? tr.doc.nodeAt(pedido.pos)
          : null;
      return no?.isBlock
        ? c.add(tr.doc, [
            Decoration.node(
              pedido.pos,
              pedido.pos + no.nodeSize,
              { class: `marca-${qual}` },
              { qual },
            ),
          ])
        : c;
    },
  },
  props: { decorations: (estado) => chaveMarca.getState(estado) },
});

/** Convites em lugares vazios e a mesma cor de seleção para tudo que está dentro dela. */
const textosDeDica = new Plugin({
  props: {
    decorations(estado) {
      const { doc, selection } = estado,
        saida: Decoration[] = [],
        corpo = doc.childCount === 2 ? doc.child(1) : null;
      if (!doc.firstChild!.content.size)
        saida.push(
          Decoration.node(0, doc.firstChild!.nodeSize, {
            class: "convite",
            "data-convite": t("Título"),
          }),
        );
      const { $from, empty } = selection,
        fim = doc.content.size;
      if (corpo?.type === n.paragraph && !corpo.content.size)
        saida.push(
          Decoration.node(fim - 2, fim, {
            class: "convite",
            "data-convite": t("Digite / para inserir"),
          }),
        );
      else if (
        empty &&
        $from.parent.type === n.paragraph &&
        !$from.parent.content.size
      )
        saida.push(
          Decoration.node($from.before(), $from.after(), {
            class: "convite discreto",
            "data-convite": "/",
          }),
        );
      if (doc.lastChild!.type === n.paragraph && !doc.lastChild!.content.size)
        saida.push(Decoration.node(fim - 2, fim, { class: "fim-vazio" }));
      if ($from.parent.type === n.code_block)
        saida.push(
          Decoration.node($from.before(), $from.after(), {
            class: "com-cursor",
          }),
        );
      doc.descendants((no, pos) => {
        if (no.type === n.resumo && !no.content.size)
          saida.push(
            Decoration.node(pos, pos + no.nodeSize, {
              class: "convite",
              "data-convite": t("Título do bloco"),
            }),
          );
        return !no.isTextblock;
      });
      // Com um traço escolhido, mostra a que palavras ele está preso.
      if (selection instanceof SelecaoDeTracos)
        doc.descendants((no, pos) => {
          if (
            no.isInline &&
            no.marks.some(
              (k) =>
                k.type === m.risco &&
                k.attrs.tracos.some((e: Traco) => selection.ids.has(e.id)),
            )
          )
            saida.push(
              Decoration.inline(pos, pos + no.nodeSize, { class: "preso" }),
            );
        });
      else if (!empty && !(selection instanceof NodeSelection))
        doc.nodesBetween(selection.from, selection.to, (no, pos) => {
          if (
            BLOCOS_FECHADOS.has(no.type.name) &&
            pos >= selection.from &&
            pos + no.nodeSize <= selection.to
          )
            saida.push(
              Decoration.node(pos, pos + no.nodeSize, { class: "na-selecao" }),
            );
        });
      return DecorationSet.create(doc, saida);
    },
  },
});

// ---------- ligação com o áudio ----------
export interface TrechoLigado extends Momento {
  de: number;
  ate: number;
  texto: string;
}
const chaveDoMomento = (x: Momento) => `${x.audio}:${x.t}:${x.fim}`;
/** Tudo que está ligado a um áudio no texto e nos blocos. */
export function momentosDe(doc: Node): TrechoLigado[] {
  const saida: TrechoLigado[] = [];
  let abertos = new Map<string, TrechoLigado>();
  doc.descendants((no, pos) => {
    for (const x of (no.attrs.momentos ?? []) as Momento[])
      saida.push({
        ...x,
        de: pos,
        ate: pos + no.nodeSize,
        texto:
          no.type === n.espaco
            ? "desenho"
            : (itens.get(no.attrs.id)?.titulo ?? ""),
      });
    if (!no.isInline) {
      abertos = new Map();
      return true;
    }
    const agora = new Map<string, TrechoLigado>(),
      texto = no.isText
        ? no.text!
        : no.type === n.vinculo
          ? rotuloDoLink(no.attrs as never)
          : " ";
    for (const k of no.marks) {
      if (k.type !== m.momento) continue;
      const x = k.attrs as Momento,
        chave = chaveDoMomento(x);
      let aberto = abertos.get(chave);
      if (aberto) {
        aberto.ate = pos + no.nodeSize;
        aberto.texto += texto;
      } else
        saida.push((aberto = { ...x, de: pos, ate: pos + no.nodeSize, texto }));
      agora.set(chave, aberto);
    }
    abertos = agora;
    return false;
  });
  return saida;
}
/** A etiqueta "0:12", igual para frase, desenho e imagem. */
export function etiqueta(x: Momento): HTMLElement {
  const b = document.createElement("button"),
    item = itens.get(x.audio);
  b.type = "button";
  b.contentEditable = "false";
  b.tabIndex = -1;
  b.className = `etiqueta clicavel${item ? "" : " perdida"}`;
  // O número é desenhado pelo CSS: como texto de verdade, o cursor entraria nele.
  b.dataset.rotulo = formatarInstante(x.t);
  b.title = item
    ? `${x.fim ? t("Repetir de {0} a {1}", formatarInstante(x.t), formatarInstante(x.fim)) : t("Ouvir a partir de {0}", formatarInstante(x.t))} · ${item.titulo}`
    : t("O áudio foi excluído");
  b.setAttribute("aria-label", b.title);
  b.addEventListener("mousedown", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  b.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    ouvirMomento(x);
  });
  return b;
}
function etiquetas(doc: Node) {
  const porLugar = new Map<number, TrechoLigado[]>();
  for (const x of momentosDe(doc))
    porLugar.set(x.de, [...(porLugar.get(x.de) ?? []), x]);
  return DecorationSet.create(
    doc,
    [...porLugar].map(([pos, lista]) => {
      const $pos = doc.resolve(pos),
        naMargem =
          $pos.depth === 0 || ($pos.depth === 1 && $pos.parentOffset === 0);
      return Decoration.widget(
        pos,
        () => {
          const el = document.createElement($pos.depth ? "span" : "div");
          el.className = `etiquetas${naMargem ? " na-margem" : ""}`;
          el.append(...lista.map(etiqueta));
          return el;
        },
        {
          side: -1,
          marks: [],
          key: `${naMargem}|${lista.map((x) => `${chaveDoMomento(x)}${itens.has(x.audio)}`).join("|")}`,
          stopEvent: (e) => /^(mouse|click|pointer)/.test(e.type),
        },
      );
    }),
  );
}
const chaveEtiquetas = new PluginKey<{
  conjunto: DecorationSet;
  compondo: boolean;
}>("etiquetas");
/** Durante uma composição, como a de um acento, nada muda em volta do cursor. As etiquetas esperam ela terminar. */
const mostrarEtiquetas = new Plugin({
  key: chaveEtiquetas,
  state: {
    init: (_c, estado) => ({
      conjunto: etiquetas(estado.doc),
      compondo: false,
    }),
    apply(tr, antes) {
      const compondo = tr.getMeta(chaveEtiquetas)?.compondo ?? antes.compondo;
      if (compondo)
        return { conjunto: antes.conjunto.map(tr.mapping, tr.doc), compondo };
      return tr.docChanged || antes.compondo
        ? { conjunto: etiquetas(tr.doc), compondo }
        : antes;
    },
  },
  props: {
    decorations: (estado) => chaveEtiquetas.getState(estado)!.conjunto,
    handleDOMEvents: {
      compositionstart: (vista) => {
        vista.dispatch(
          vista.state.tr
            .setMeta(chaveEtiquetas, { compondo: true })
            .setStoredMarks(vista.state.storedMarks),
        );
        return false;
      },
      compositionend: (vista) => {
        setTimeout(() => {
          if (!vista.isDestroyed && !vista.composing)
            vista.dispatch(
              vista.state.tr
                .setMeta(chaveEtiquetas, { compondo: false })
                .setStoredMarks(vista.state.storedMarks),
            );
        }, 60);
        return false;
      },
    },
  },
});

const mesmoMomento = (a: Momento, b: Momento) =>
  a.audio === b.audio && a.fim === b.fim && Math.abs(a.t - b.t) < 0.06;
/** O que já está ligado na seleção, seja texto, traço ou bloco. */
export function ligadosNaSelecao(estado: EditorState): Momento[] {
  const { selection, doc } = estado,
    { $from, from, to, empty } = selection;
  if (selection instanceof SelecaoDeTracos)
    return selection
      .tracos()
      .flatMap((e) => (e.customData?.momento ? [e.customData.momento] : []));
  if (selection instanceof NodeSelection && "momentos" in selection.node.attrs)
    return selection.node.attrs.momentos ?? [];
  if (!$from.parent.isTextblock) return [];
  const de = empty ? $from.start() : from,
    ate = empty ? $from.end() : to;
  return momentosDe(doc).filter((x) => x.de < ate && x.ate > de);
}
/** Um gesto só para ligar o que estiver escolhido. Repetir no mesmo instante, ou passar nada, solta. */
export const ligarAoAudio =
  (momento: Momento | null): Command =>
  (estado, enviar) => {
    const { selection } = estado,
      { $from, from, to, empty } = selection,
      tr = estado.tr;
    const jaEsta = momento
        ? ligadosNaSelecao(estado).some((x) => mesmoMomento(x, momento))
        : false,
      novo = jaEsta ? null : momento;
    if (selection instanceof SelecaoDeTracos) {
      alterarTracos(tr, selection.ids, (e) => ({
        customData: { ...e.customData, momento: novo ?? undefined },
      }));
    } else if (
      selection instanceof NodeSelection &&
      "momentos" in selection.node.attrs
    ) {
      if (momento && selection.node.attrs.id === momento.audio) return false;
      const outros = (
          (selection.node.attrs.momentos ?? []) as Momento[]
        ).filter((x) => momento && x.audio !== momento.audio),
        lista = novo ? [...outros, novo] : outros;
      tr.setNodeAttribute(
        selection.from,
        "momentos",
        lista.length ? lista : null,
      );
    } else {
      if (
        !$from.parent.isTextblock ||
        !$from.parent.type.allowsMarkType(m.momento)
      )
        return false;
      const de = empty ? $from.start() : from,
        ate = empty ? $from.end() : to;
      const doMesmoAudio = new Set(
        momentosDe(estado.doc)
          .filter(
            (x) =>
              x.de < ate &&
              x.ate > de &&
              (!momento || x.audio === momento.audio),
          )
          .map(chaveDoMomento),
      );
      estado.doc.nodesBetween(de, ate, (no) => {
        for (const k of no.marks)
          if (
            k.type === m.momento &&
            doMesmoAudio.has(chaveDoMomento(k.attrs as Momento))
          )
            tr.removeMark(de, ate, k);
      });
      if (novo) {
        if (de === ate) tr.addStoredMark(m.momento.create(novo));
        else tr.addMark(de, ate, m.momento.create(novo));
      }
      // Desenhos e imagens no meio da seleção também se ligam.
      if (!empty)
        estado.doc.nodesBetween(de, ate, (no, pos) => {
          if (
            !("momentos" in no.attrs) ||
            pos < de ||
            pos + no.nodeSize > ate ||
            no.attrs.id === momento?.audio
          )
            return;
          const outros = ((no.attrs.momentos ?? []) as Momento[]).filter(
              (x) => momento && x.audio !== momento.audio,
            ),
            lista = novo ? [...outros, novo] : outros;
          tr.setNodeAttribute(pos, "momentos", lista.length ? lista : null);
        });
    }
    enviar?.(tr.setMeta("passo", true));
    return true;
  };

const PAUSA = 6000;
/** Com o áudio correndo, o que se escreve no fim de um parágrafo fica ligado ao segundo. Correção no meio do texto, não.
 * A marca é posta antes de cada tecla, nunca durante uma composição: mexer nela ali interromperia o acento. */
export function criarEscritaLigada() {
  let ultima = 0;
  /** A ligação em que se estava escrevendo e o ponto do áudio na última tecla. */
  let usada: Momento | null = null,
    ouvido = 0;
  const doTexto = (estado: EditorState) =>
    (estado.storedMarks ?? []).find((k) => k.type === m.momento);
  return {
    /** Chamado antes de cada tecla que escreve. A marca fica guardada, e a letra, com ou sem acento, já nasce com ela. */
    antesDeEscrever(vista: EditorView, tecla: string) {
      const { state } = vista,
        { selection } = state,
        passou = Date.now() - ultima,
        pausou = passou >= PAUSA;
      ultima = Date.now();
      const guardada = doTexto(state),
        agora = emAndamento() ? instante() : null;
      if (!agora) {
        if (guardada && !guardada.attrs.exato)
          vista.dispatch(state.tr.removeStoredMark(guardada));
        return;
      }
      if (!(selection instanceof TextSelection) || !selection.empty) return;
      const { $from } = selection;
      if (
        $from.pos !== $from.end() ||
        $from.parent.type === n.code_block ||
        !$from.parent.type.allowsMarkType(m.momento)
      )
        return;
      if (guardada?.attrs.exato) return;
      const anterior = $from.nodeBefore?.marks.find(
          (k) => k.type === m.momento && k.attrs.audio === agora.audio,
        ),
        vazio = !$from.parent.content.size;
      const noMeioDaPalavra =
          /\S$/.test($from.parent.textContent) &&
          /^([\p{L}\d]|Dead|Process|Unidentified)$/u.test(tecla),
        tr = state.tr;
      // Quem foi a uma frase antiga, ou voltou e avançou o áudio, já está em outro momento, mesmo sem ter parado de escrever.
      const saltou =
          !agora.fim &&
          (agora.t < ouvido - 0.3 || agora.t > ouvido + passou / 1000 + 1),
        segue =
          !pausou &&
          !saltou &&
          !!anterior &&
          !!usada &&
          chaveDoMomento(anterior.attrs as Momento) === chaveDoMomento(usada);
      ouvido = agora.t;
      // Sem pausa, segue na mesma ligação. No meio de uma palavra, nunca começa outra.
      if (!vazio && (noMeioDaPalavra || segue)) {
        if (anterior && !guardada) vista.dispatch(tr.addStoredMark(anterior));
        return;
      }
      if (guardada) tr.removeStoredMark(guardada);
      usada = { ...agora, exato: !!agora.fim };
      vista.dispatch(tr.addStoredMark(m.momento.create(usada)));
    },
  };
}
/** Se a gravação em curso sairia da página com esta mudança. */
function tiraGravacao(antes: Node, depois: Node) {
  const s = som.ler();
  if (!s.gravando) return false;
  const tem = (doc: Node) => {
    let achou = false;
    doc.descendants((no) => {
      achou ||= no.type === n.material && no.attrs.id === s.audio;
      return !achou && !no.isTextblock;
    });
    return achou;
  };
  return tem(antes) && !tem(depois);
}
/** Quem leva um trecho para outra nota pergunta antes de criar ou mudar a outra. Se a retirada fosse recusada depois, o trecho ficaria nas duas. */
export function gravacaoImpede(retirada: Transaction) {
  if (!tiraGravacao(retirada.before, retirada.doc)) return false;
  avisarUsuario(t("Pare a gravação antes de levá-la para outra nota."));
  return true;
}
/** A gravação em curso não sai da página por engano. */
const protegerGravacao = new Plugin({
  filterTransaction(tr, estado) {
    if (!tr.docChanged || tr.getMeta("remota")) return true;
    if (!tiraGravacao(estado.doc, tr.doc)) return true;
    avisarUsuario(t("Pare a gravação antes de excluí-la."));
    return false;
  },
});

// ---------- sugestões ----------
export interface Gatilho {
  tipo:
    "inserir" | "vincular" | "incorporar" | "etiqueta" | "data" | "variavel";
  de: number;
  ate: number;
  consulta: string;
}
export function gatilhoEm(estado: EditorState): Gatilho | null {
  const { $from, empty } = estado.selection;
  if (
    !empty ||
    !$from.parent.isTextblock ||
    $from.parent.type.spec.code ||
    $from.parent.type === n.titulo
  )
    return null;
  const antes = $from.parent.textBetween(
    0,
    $from.parentOffset,
    "\ufffc",
    "\ufffc",
  );
  const liga = /(!?)\[\[([^[\]]{0,120})$/.exec(antes);
  if (liga)
    return {
      tipo: liga[1] ? "incorporar" : "vincular",
      de: $from.pos - liga[0].length,
      ate: $from.pos,
      consulta: liga[2],
    };
  const variavel = /\{\{([^{}]{0,30})$/.exec(antes);
  if (variavel)
    return {
      tipo: "variavel",
      de: $from.pos - variavel[0].length,
      ate: $from.pos,
      consulta: variavel[1],
    };
  const etiqueta =
    ligado("etiquetas") && /(?:^|[\s(])#([\p{L}\p{N}_/-]{1,40})$/u.exec(antes);
  if (etiqueta)
    return {
      tipo: "etiqueta",
      de: $from.pos - etiqueta[1].length - 1,
      ate: $from.pos,
      consulta: etiqueta[1],
    };
  const dia = ligado("datas") && /(?:^|\s)@([\p{L}\d/+.-]{0,16})$/u.exec(antes);
  if (dia)
    return {
      tipo: "data",
      de: $from.pos - dia[1].length - 1,
      ate: $from.pos,
      consulta: dia[1],
    };
  // O nome inteiro também vale, como "/tabela de notas". Sem nada parecido, a lista some.
  const barra =
    /(?:^|\s)\/([\p{L}\d]{0,20}|[\p{L}\d]{2,20}(?: [\p{L}\d]{1,20}){1,3})$/u.exec(
      antes,
    );
  if (barra)
    return {
      tipo: "inserir",
      de: $from.pos - barra[1].length - 1,
      ate: $from.pos,
      consulta: barra[1],
    };
  return null;
}
export function sugestoes(
  aoMudar: (g: Gatilho | null) => void,
  tecla: (e: KeyboardEvent) => boolean,
) {
  let dispensado = -1,
    ultimo = "";
  return new Plugin({
    view: () => ({
      update(vista) {
        let g = vista.hasFocus() ? gatilhoEm(vista.state) : null;
        if (!g) dispensado = -1;
        else if (g.de === dispensado) g = null;
        const chave = g ? `${g.tipo}${g.de}:${g.consulta}` : "";
        if (chave !== ultimo) {
          ultimo = chave;
          aoMudar(g);
        }
      },
      destroy() {
        if (ultimo) aoMudar(null);
      },
    }),
    props: {
      handleKeyDown(vista, e) {
        if (!ultimo) return false;
        if (e.key === "Escape") {
          dispensado = gatilhoEm(vista.state)?.de ?? -1;
          ultimo = "";
          aoMudar(null);
          e.stopPropagation();
          return true;
        }
        return tecla(e);
      },
      handleDOMEvents: {
        blur: () => {
          if (ultimo) {
            ultimo = "";
            aoMudar(null);
          }
          return false;
        },
      },
    },
  });
}

export const plugins = (
  extras: Plugin[],
  aoClicarNaEtiqueta: (etiqueta: string) => void,
) => [
  ...extras,
  realces(aoClicarNaEtiqueta),
  recolhidos,
  regrasDeDigitacao,
  keymap(teclasDaDobra),
  atalhos,
  tableEditing({ allowTableNodeSelection: true }),
  copiarTabela,
  keymap(baseKeymap),
  gapCursor(),
  normalizarDocumento,
  manterCursorVisivel,
  protegerGravacao,
  mostrarEtiquetas,
  marcadores,
  localizarNaNota,
  textosDeDica,
];
