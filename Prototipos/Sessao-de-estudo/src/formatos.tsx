// Formatar sem decorar atalho: a barrinha que aparece ao selecionar um texto e o menu do botão direito.
import { t } from "./idiomas";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toggleMark, wrapIn } from "prosemirror-commands";
import { liftListItem, wrapInList } from "prosemirror-schema-list";
import type { MarkType, NodeType } from "prosemirror-model";
import { TextSelection, type Command } from "prosemirror-state";
import { CellSelection } from "prosemirror-tables";
import { acoes, avisarUsuario } from "./acoes";
import {
  blocoDoCursor,
  blocoMaisInterno,
  blocoPerto,
  colocarLadoALado,
} from "./blocos";
import { criarDobra } from "./recolher";
import { CORES } from "./desenho";
import type { EditorVivo } from "./editor";
import { BLOCOS_FECHADOS, esquema } from "./esquema";
import { mudarTipo } from "./extensoes";
import { incorporarNotaDoLink } from "./extrair";
import { pintarTexto, type Trechos } from "./ferramentas-de-desenho";
import { Icone, IconeDaOpcao } from "./icones";
import { escolherArquivos, transformarEmTarefas } from "./interface";
import { ferramentaAtiva, preferencias } from "./preferencias";
import { menus } from "./menus";
import { comTecla } from "./atalhos";
import { foco } from "./pagina";
import { instante, formatarInstante, som } from "./som";
import {
  alinhar,
  dividir,
  distribuirColunas,
  excluirColuna,
  excluirLinha,
  excluirTabela,
  inserirColuna,
  inserirLinha,
  linhaDeCabecalho,
  mesclar,
  moverColuna,
  moverLinhaDaTabela,
  ordenarPelaColuna,
  situacaoDaTabela,
  type Alinhamento,
} from "./tabelas";
import { iniciarPasso } from "./documentos";

const { nodes: n, marks: k } = esquema;
const manterFoco = (e: React.MouseEvent) => e.preventDefault();
export const executar = (ed: EditorVivo, comando: Command) => {
  comando(ed.vista.state, (t) => ed.vista.dispatch(iniciarPasso(t)));
  ed.vista.focus();
};

function temMarca(ed: EditorVivo, marca: MarkType) {
  const { from, to, empty, $from } = ed.vista.state.selection;
  return empty
    ? !!marca.isInSet(ed.vista.state.storedMarks ?? $from.marks())
    : ed.vista.state.doc.rangeHasMark(from, to, marca);
}
/** O tipo do bloco em que o texto está, subindo até o que envolve a linha. */
function dentroDe(
  ed: EditorVivo,
  tipo: NodeType,
  atributos?: Record<string, unknown>,
) {
  const { $from } = ed.vista.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const no = $from.node(d);
    if (
      no.type === tipo &&
      Object.entries(atributos ?? {}).every(([a, v]) => no.attrs[a] === v)
    )
      return true;
  }
  return false;
}
const emTarefa = (ed: EditorVivo) => {
  const { $from } = ed.vista.state.selection;
  for (let d = $from.depth; d > 0; d--)
    if ($from.node(d).type === n.list_item)
      return $from.node(d).attrs.feito !== null;
  return false;
};

/** Troca o texto escolhido por "[[texto", e a lista de notas aparece já filtrada por ele. */
export function vincular(ed: EditorVivo) {
  const { state } = ed.vista,
    { from, to } = state.selection;
  ed.vista.focus();
  ed.vista.dispatch(
    iniciarPasso(
      state.tr.insertText(
        `[[${state.doc.textBetween(from, to, " ")}`,
        from,
        to,
      ),
    ),
  );
}

/** O link em volta do cursor, inteiro, mesmo que tenha negrito no meio. */
export function linkEm(
  ed: EditorVivo,
): { de: number; ate: number; href: string } | null {
  const { $from } = ed.vista.state.selection,
    pai = $from.parent;
  if (!pai.isTextblock) return null;
  const partes: { de: number; ate: number; href?: string }[] = [];
  pai.forEach((no, d) => {
    const de = $from.start() + d;
    partes.push({
      de,
      ate: de + no.nodeSize,
      href: k.link.isInSet(no.marks)?.attrs.href,
    });
  });
  let i = partes.findIndex(
    (p) => p.href && $from.pos >= p.de && $from.pos <= p.ate,
  );
  if (i < 0) return null;
  const { href } = partes[i];
  let j = i;
  while (partes[i - 1]?.href === href) i--;
  while (partes[j + 1]?.href === href) j++;
  return { de: partes[i].de, ate: partes[j].ate, href: href! };
}
export function linkDaWeb() {
  const { editor: ed } = foco.ler();
  if (!ed || ed.vista.isDestroyed) return;
  const { from, to, empty, $from, $to } = ed.vista.state.selection,
    tem = linkEm(ed);
  if (!$from.parent.type.allowsMarkType(k.link) || !$from.sameParent($to))
    return;
  menus.mudar({
    texto: null,
    link:
      tem && (empty || (from >= tem.de && to <= tem.ate))
        ? { editor: ed, ...tem }
        : { editor: ed, de: from, ate: to, href: "" },
  });
}
function inserirLink(ed: EditorVivo, de: number, ate: number, escrito: string) {
  const { tr } = ed.vista.state,
    limpo = escrito.trim(),
    href =
      !limpo || /^(https?:|\/api\/)/i.test(limpo) ? limpo : `https://${limpo}`;
  if (!href) tr.removeMark(de, ate, k.link);
  else if (de === ate)
    tr.replaceWith(de, ate, esquema.text(limpo, [k.link.create({ href })]));
  else tr.removeMark(de, ate, k.link).addMark(de, ate, k.link.create({ href }));
  ed.vista.dispatch(
    iniciarPasso(
      tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(ate))),
    ),
  );
  ed.vista.focus();
}
/** O campo do endereço, embaixo do texto que vai receber o link. */
export function CampoDoLink() {
  const { link } = menus.useEstado(),
    caixa = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!link) return;
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node))
        menus.mudar({ link: null });
    };
    addEventListener("pointerdown", fora, true);
    return () => removeEventListener("pointerdown", fora, true);
  }, [link]);
  if (!link || link.editor.vista.isDestroyed) return null;
  const { editor: ed, de, ate, href } = link,
    a = ed.vista.coordsAtPos(de),
    b = ed.vista.coordsAtPos(ate, -1),
    fechar = () => menus.mudar({ link: null });
  return (
    <form
      className="flutuante campo-do-link"
      ref={caixa}
      style={{
        left: Math.max(8, Math.min(a.left, innerWidth - 390)),
        top: Math.min(b.bottom + 8, innerHeight - 60),
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const v = new FormData(e.currentTarget).get("endereco") as string;
        fechar();
        inserirLink(ed, de, ate, v);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          fechar();
          ed.vista.focus();
        }
      }}
    >
      <Icone nome="web" tamanho={17} />
      <input
        name="endereco"
        autoFocus
        defaultValue={href}
        placeholder="https://"
        aria-label={t("Endereço")}
        spellCheck={false}
        onFocus={(e) => e.target.select()}
      />
      {href && (
        <button
          type="button"
          aria-label={t("Remover link")}
          title={t("Remover link")}
          onClick={() => {
            fechar();
            inserirLink(ed, de, ate, "");
          }}
        >
          <Icone nome="lixeira" tamanho={16} />
        </button>
      )}
      <button
        type="submit"
        aria-label={t("Aplicar")}
        title={t("Aplicar (Enter)")}
      >
        <Icone nome="feito" tamanho={17} />
      </button>
    </form>
  );
}

function Marcas({ ed, feito }: { ed: EditorVivo; feito?: () => void }) {
  const botao = (
    marca: MarkType,
    rotulo: string,
    atalho: string,
    sinal: React.ReactNode,
  ) => (
    <button
      type="button"
      aria-pressed={temMarca(ed, marca)}
      aria-label={rotulo}
      title={atalho ? `${rotulo} (${atalho})` : rotulo}
      onClick={() => {
        executar(ed, toggleMark(marca));
        feito?.();
      }}
    >
      {sinal}
    </button>
  );
  return (
    <>
      {botao(k.strong, t("Negrito"), "Ctrl+B", <strong>N</strong>)}
      {botao(k.em, t("Itálico"), "Ctrl+I", <em>I</em>)}
      {botao(k.tachado, t("Tachado"), "~~texto~~", <s>T</s>)}
      {botao(
        k.realce,
        t("Realce"),
        "Ctrl+Shift+H",
        <Icone nome="marca" tamanho={18} />,
      )}
      {botao(k.code, t("Código"), "Ctrl+E", <code>{"<>"}</code>)}
    </>
  );
}
function Tipos({ ed, feito }: { ed: EditorVivo; feito?: () => void }) {
  const lista = (tipo: NodeType) => () =>
    executar(
      ed,
      dentroDe(ed, tipo) && !emTarefa(ed)
        ? liftListItem(n.list_item)
        : wrapInList(tipo),
    );
  const titulo = (level: number): Command =>
    dentroDe(ed, n.heading, { level })
      ? mudarTipo(n.paragraph)
      : mudarTipo(n.heading, { level });
  const botao = (
    rotulo: string,
    sinal: React.ReactNode,
    ligado: boolean,
    fazer: () => void,
  ) => (
    <button
      type="button"
      aria-pressed={ligado}
      aria-label={rotulo}
      title={rotulo}
      onClick={() => {
        fazer();
        feito?.();
      }}
    >
      {sinal}
    </button>
  );
  return (
    <>
      {botao(t("Título 1"), "H1", dentroDe(ed, n.heading, { level: 1 }), () =>
        executar(ed, titulo(1)),
      )}
      {botao(t("Título 2"), "H2", dentroDe(ed, n.heading, { level: 2 }), () =>
        executar(ed, titulo(2)),
      )}
      {botao(
        t("Lista com marcadores"),
        <Icone nome="marcadores" tamanho={18} />,
        dentroDe(ed, n.bullet_list) && !emTarefa(ed),
        lista(n.bullet_list),
      )}
      {botao(
        t("Lista numerada"),
        <Icone nome="numeros" tamanho={18} />,
        dentroDe(ed, n.ordered_list),
        lista(n.ordered_list),
      )}
      {botao(
        t("Lista de tarefas"),
        <Icone nome="tarefa" tamanho={18} />,
        emTarefa(ed),
        () =>
          executar(
            ed,
            emTarefa(ed) ? liftListItem(n.list_item) : transformarEmTarefas,
          ),
      )}
      {botao(
        t("Citação"),
        <Icone nome="citacao" tamanho={18} />,
        dentroDe(ed, n.citacao),
        () => executar(ed, wrapIn(n.citacao)),
      )}
    </>
  );
}

/** Aparece acima do texto escolhido, depois de soltar o mouse ou de parar de estender com o teclado. */
export function BarraDaSelecao() {
  const { editor: ed } = foco.useEstado(),
    { bloco, texto, busca, sugestao, link, config } = menus.useEstado(),
    { barrinha } = preferencias.useEstado(),
    { ferramenta } = ferramentaAtiva.useEstado(),
    caixa = useRef<HTMLDivElement>(null);
  som.useEstado();
  const [calma, setCalma] = useState(true),
    mousePressionado = useRef(false),
    s = ed && !ed.vista.isDestroyed ? ed.vista.state.selection : null;
  const vale =
    barrinha &&
    !link &&
    !config &&
    !!ed &&
    s instanceof TextSelection &&
    !s.empty &&
    !s.$from.parent.type.spec.code &&
    s.$from.parent.type !== n.titulo &&
    ferramenta === "escrever" &&
    !bloco &&
    !texto &&
    !busca &&
    !sugestao;
  const chave = vale ? `${s!.from}-${s!.to}` : "";
  useEffect(() => {
    const baixar = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) {
        mousePressionado.current = true;
        setCalma(false);
      }
    };
    const soltar = () => {
      mousePressionado.current = false;
      setTimeout(() => setCalma(!mousePressionado.current), 60);
    };
    const rolar = () => {
      if (caixa.current) setCalma(false);
      clearTimeout(volta);
      volta = window.setTimeout(() => setCalma(!mousePressionado.current), 180);
    };
    let volta = 0;
    addEventListener("pointerdown", baixar, true);
    addEventListener("pointerup", soltar, true);
    addEventListener("scroll", rolar, true);
    return () => {
      clearTimeout(volta);
      removeEventListener("pointerdown", baixar, true);
      removeEventListener("pointerup", soltar, true);
      removeEventListener("scroll", rolar, true);
    };
  }, []);
  useEffect(() => {
    if (!chave || mousePressionado.current) return;
    setCalma(false);
    const r = setTimeout(() => setCalma(!mousePressionado.current), 220);
    return () => clearTimeout(r);
  }, [chave]);
  const visivel = vale && calma && ed!.vista.hasFocus();
  useLayoutEffect(() => {
    // Trocar de nota fecha o editor antes de esta barra sumir.
    if (!visivel || !caixa.current || ed!.vista.isDestroyed) return;
    const a = ed!.vista.coordsAtPos(s!.from),
      b = ed!.vista.coordsAtPos(s!.to, -1),
      r = caixa.current.getBoundingClientRect(),
      area = ed!.pagina.area.getBoundingClientRect();
    const x =
        Math.abs(a.top - b.top) < 4
          ? (a.left + b.right) / 2
          : a.left + r.width / 2,
      acima = a.top - r.height - 8;
    // Sem espaço em cima, vai para baixo do texto. Se o texto inteiro saiu da vista, some.
    const y = acima > area.top + 2 ? acima : b.bottom + 8;
    Object.assign(caixa.current.style, {
      // Num painel mais estreito que a barra, ela passa por cima do vizinho, mas não sai da janela.
      left: `${Math.max(6, Math.min(Math.max(area.left + 6, Math.min(x - r.width / 2, area.right - r.width - 6)), innerWidth - r.width - 6))}px`,
      top: `${y}px`,
      visibility:
        b.bottom < area.top || a.top > area.bottom ? "hidden" : "visible",
    });
  });
  if (!visivel) return null;
  const m = instante();
  return (
    <div
      className="flutuante formatos na-selecao-de-texto"
      role="toolbar"
      aria-label={t("Formatar seleção")}
      ref={caixa}
      style={{ visibility: "hidden" }}
      onMouseDown={manterFoco}
    >
      <Marcas ed={ed!} />
      <span className="barrinha" />
      <button
        type="button"
        aria-label={t("Adicionar link para nota")}
        title={t("Adicionar link para nota ([[)")}
        onClick={() => vincular(ed!)}
      >
        <Icone nome="ligar" tamanho={18} />
      </button>
      <button
        type="button"
        aria-label={t("Link da web")}
        title="Link da web (Ctrl+Shift+K)"
        onClick={linkDaWeb}
      >
        <Icone nome="web" tamanho={18} />
      </button>
      {m && (
        <button
          type="button"
          title={comTecla(t("Marcar este tempo do áudio (Ctrl+J)"))}
          onClick={() => {
            ed!.ligarAgora();
            ed!.vista.focus();
          }}
        >
          {formatarInstante(m.t)}
        </button>
      )}
      <span className="barrinha" />
      <Tipos ed={ed!} />
    </div>
  );
}

/** Botão direito na página. Num áudio, desenho ou imagem, abre as opções do bloco. Com Shift, fica o menu do sistema, que tem o corretor. */
export function abrirMenuDoTexto(ed: EditorVivo, e: MouseEvent): boolean {
  if (e.shiftKey || ferramentaAtiva.ler().ferramenta !== "escrever")
    return false;
  const { vista } = ed,
    r = vista.dom.getBoundingClientRect(),
    { doc } = vista.state;
  // Fora do texto, vale o ponto mais próximo.
  const achado = vista.posAtCoords({ left: e.clientX, top: e.clientY }) ??
    (e.clientY >= r.bottom
      ? { pos: doc.content.size }
      : vista.posAtCoords({
          left: Math.max(r.left + 2, Math.min(r.right - 2, e.clientX)),
          top: Math.max(r.top + 2, e.clientY),
        })) ?? { pos: doc.content.size };
  const bloco = blocoPerto(vista, e.clientX, e.clientY)?.bloco,
    perto =
      bloco?.no.type === n.tabela
        ? blocoMaisInterno(vista, bloco, e.clientX, e.clientY)
        : bloco;
  if (perto && BLOCOS_FECHADOS.has(perto.no.type.name)) {
    menus.mudar({
      texto: null,
      bloco: {
        editor: ed,
        pos: perto.pos,
        x: Math.min(e.clientX, innerWidth - 290),
        y: e.clientY,
      },
    });
    return true;
  }
  const { selection } = vista.state;
  // Clicar dentro do que já está escolhido mantém a escolha.
  const nasCelulas =
    selection instanceof CellSelection &&
    !!(e.target as HTMLElement).closest?.(".selectedCell");
  if (
    !nasCelulas &&
    !(
      selection instanceof TextSelection &&
      !selection.empty &&
      achado.pos >= selection.from &&
      achado.pos <= selection.to
    )
  )
    vista.dispatch(
      vista.state.tr.setSelection(
        TextSelection.near(doc.resolve(achado.pos), -1),
      ),
    );
  vista.focus();
  const elo = (e.target as HTMLElement).closest?.(".vinculo"),
    noElo = elo ? vista.posAtDOM(elo, 0) : -1,
    ehLink = (p: number) => p >= 0 && doc.nodeAt(p)?.type === n.vinculo;
  const vinculo = elo ? [noElo, noElo - 1].find(ehLink) : undefined;
  menus.mudar({
    bloco: null,
    sugestao: null,
    texto: { editor: ed, x: e.clientX, y: e.clientY, vinculo },
  });
  return true;
}
