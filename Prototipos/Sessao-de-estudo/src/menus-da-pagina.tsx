// O botão direito no texto e as opções de um bloco. A ordem dos grupos é a mesma em todo menu:
// abrir e links, o que se faz com aquilo, área de transferência e, no fim, excluir.
import { useEffect, useRef } from "react";
import type { Node } from "prosemirror-model";
import {
  AllSelection,
  NodeSelection,
  TextSelection,
  type Command,
} from "prosemirror-state";
import { CellSelection } from "prosemirror-tables";
import { acoes, avisarUsuario } from "./acoes";
import { destinoDoLink, ehPagina, itens, novoId } from "./acervo";
import {
  blocoDoCursor,
  blocosDoGrupo,
  colocarLadoALado,
  faixaDaSecao,
  grupoDe,
  podeTerColunas,
  retirarGrupo,
  transformar,
  type Forma,
} from "./blocos";
import { OpcoesDaConsulta } from "./consultas";
import { comNovosIds, CORES } from "./desenho";
import {
  abrirVinculo,
  ancorarTrecho,
  iniciarPasso,
  trechosParaLigar,
} from "./documentos";
import { copiarLink } from "./exportar";
import type { EditorVivo } from "./editor";
import { esquema, renovarTracos } from "./esquema";
import { mudarTipo } from "./extensoes";
import {
  extrair,
  incorporarNotaDoLink,
  incorporarVideoDoLink,
  trocarPorLink,
} from "./extrair";
import { pintarTexto, type Trechos } from "./ferramentas-de-desenho";
import { executar, linkDaWeb, linkEm, vincular } from "./formatos";
import { t } from "./idiomas";
import { insercoes } from "./insercoes";
import {
  andarNoMenu,
  FileiraDeCores,
  ItemDoMenu,
  Submenu,
  useFecharMenu,
  usePosicaoDoMenu,
  type DadosDoItem,
} from "./menu";
import { menus } from "./menus";
import {
  criarDobra,
  desfazerDobra,
  dobrarBloco,
  recolherSecao,
} from "./recolher";
import { formatarInstante, instante, som } from "./som";
import {
  abrirForaDoNotas,
  abrirNoYouTube,
  codigoDoYouTube,
  verNoCanto,
} from "./arquivos";
import { inserirQuadroDoVideo } from "./quadro-do-video";
import {
  alinhar,
  distribuirColunas,
  dividir,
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
} from "./tabelas";

const { nodes: n, marks: k } = esquema;
const manterFoco = (e: React.MouseEvent) => e.preventDefault();
/** Fecha o menu, devolve o cursor à página e faz. */
type Fazer = (f: () => void) => () => void;
interface DoMenu {
  ed: EditorVivo;
  fazer: Fazer;
}

// ---------- parágrafo ----------
const FORMAS: ([forma: Forma, nome: string, atalho?: string] | null)[] = [
  ["texto", t("Texto")],
  null,
  ["titulo", t("Título 1"), "#"],
  ["subtitulo", t("Título 2"), "##"],
  ["titulo3", t("Título 3"), "###"],
  null,
  ["lista", t("Lista com marcadores"), "-"],
  ["numerada", t("Lista numerada"), "1."],
  ["tarefas", t("Lista de tarefas"), "[]"],
  null,
  ["citacao", t("Citação"), ">"],
  ["destaque", t("Callout"), "[!]"],
  ["codigo", t("Bloco de código"), "```"],
];
const TITULOS: Forma[] = ["titulo", "subtitulo", "titulo3"];
function formaDe(no: Node, pai: Node): Forma | null {
  if (no.type === n.paragraph) return "texto";
  if (no.type === n.heading) return TITULOS[no.attrs.level - 1] ?? null;
  if (no.type === n.code_block) return "codigo";
  if (no.type === n.citacao) return no.attrs.cor ? "destaque" : "citacao";
  const item = no.type === n.list_item ? no : no.firstChild,
    lista = no.type === n.list_item ? pai : no;
  if (lista.type === n.ordered_list) return "numerada";
  if (lista.type === n.bullet_list)
    return item?.attrs.feito === null ? "lista" : "tarefas";
  return null;
}
/** Com o cursor em vários blocos, e este entre eles, vale para todos. Um título fechado leva a seção. */
function alvoDe(ed: EditorVivo, pos: number) {
  const { state } = ed.vista,
    no = state.doc.nodeAt(pos)!,
    grupo = grupoDe(state, pos),
    nos = blocosDoGrupo(state.doc, grupo),
    titulo = no.type === n.heading,
    fechado =
      nos.length > 1 &&
      titulo &&
      no.attrs.fechado &&
      grupo.de === pos &&
      faixaDaSecao(state, pos).ate >= grupo.ate,
    varios = nos.length > 1 && !fechado;
  return { no, grupo, nos, titulo, fechado, varios };
}
const ehTexto = (nos: Node[]) =>
  nos.every((f) => !f.isAtom && f.type !== n.tabela && f.type !== n.colunas);
function Paragrafo({ ed, fazer, pos }: DoMenu & { pos: number | null }) {
  const { state } = ed.vista,
    celulas = state.selection instanceof CellSelection,
    alvo = pos === null ? null : alvoDe(ed, pos);
  const mudar = (forma: Forma) => {
    if (!alvo) return null;
    return transformar(
      ed.vista.state.tr,
      alvo.fechado ? { de: pos!, ate: pos! + alvo.no.nodeSize } : alvo.grupo,
      forma,
    );
  };
  /** Em várias células, só muda o tipo de cada linha. */
  const nasCelulas = (forma: Forma): Command | null =>
    forma === "texto"
      ? mudarTipo(n.paragraph)
      : TITULOS.includes(forma)
        ? mudarTipo(n.heading, { level: TITULOS.indexOf(forma) + 1 })
        : null;
  const pai = alvo && state.doc.resolve(alvo.grupo.de).parent,
    formas = new Set(
      celulas || !alvo
        ? []
        : (alvo.fechado ? [alvo.no] : alvo.nos).map((x) => formaDe(x, pai!)),
    ),
    atual = formas.size === 1 ? [...formas][0] : null;
  return (
    <Submenu
      nome={t("Parágrafo")}
      parado={!celulas && (!alvo || !ehTexto(alvo.nos))}
    >
      {FORMAS.map((x, i) => {
        if (!x) return <hr key={i} />;
        const [forma, nome, atalho] = x,
          comando = celulas ? nasCelulas(forma) : null;
        return (
          <ItemDoMenu
            key={forma}
            nome={nome}
            atalho={forma === atual ? undefined : atalho}
            tipo="escolha"
            marcado={forma === atual}
            parado={
              celulas ? !comando?.(state) : forma !== atual && !mudar(forma)
            }
            fazer={fazer(() => {
              if (comando) return executar(ed, comando);
              const tr = mudar(forma);
              if (tr) ed.vista.dispatch(tr);
            })}
          />
        );
      })}
    </Submenu>
  );
}

// ---------- formatar ----------
const MARCAS = [
  [k.strong, t("Negrito"), "Ctrl+B"],
  [k.em, t("Itálico"), "Ctrl+I"],
  [k.tachado, t("Tachado"), "~~"],
  [k.realce, t("Realce"), "Ctrl+Shift+H"],
  [k.code, t("Código"), "Ctrl+E"],
] as const;
/** A seleção ou, sem ela, o link em que se clicou. Sem nenhum dos dois, vale para o que se digitar em seguida. */
function trechosDe(ed: EditorVivo, vinculo?: number): Trechos {
  const { selection } = ed.vista.state;
  if (!selection.empty)
    return selection.ranges.map((r) => [r.$from.pos, r.$to.pos]);
  if (vinculo !== undefined) return [[vinculo, vinculo + 1]];
  const link = linkEm(ed);
  return link ? [[link.de, link.ate]] : [];
}
function Formatar({ ed, fazer, vinculo }: DoMenu & { vinculo?: number }) {
  const { state } = ed.vista,
    { $from } = state.selection,
    trechos = trechosDe(ed, vinculo),
    marcas = state.storedMarks ?? $from.marks();
  // Um título se pinta inteiro, porque quase nunca se quer uma palavra só.
  const paraCor: Trechos =
    !trechos.length &&
    $from.parent.type === n.heading &&
    $from.parent.content.size
      ? [[$from.start(), $from.end()]]
      : trechos;
  const usadas = new Set<string>();
  let temLink = false;
  for (const [de, ate] of paraCor)
    state.doc.nodesBetween(de, ate, (no) => {
      if (!no.isInline) return;
      usadas.add(k.cor.isInSet(no.marks)?.attrs.hex ?? "");
      temLink ||= no.type === n.vinculo || !!k.link.isInSet(no.marks);
    });
  if (!paraCor.length) usadas.add(k.cor.isInSet(marcas)?.attrs.hex ?? "");
  // Fora de um link, a cor padrão já é a do grafite.
  const cores = CORES.filter((c) => temLink || c.variavel !== "--tinta");
  return (
    <Submenu nome={t("Formatar")} parado={!!$from.parent.type.spec.code}>
      {MARCAS.map(([marca, nome, atalho]) => {
        const tem = trechos.length
          ? trechos.every(([de, ate]) => state.doc.rangeHasMark(de, ate, marca))
          : !!marca.isInSet(marcas);
        return (
          <ItemDoMenu
            key={marca.name}
            nome={nome}
            atalho={tem ? undefined : atalho}
            icone={marca === k.code ? "codigo" : undefined}
            tipo="chave"
            marcado={tem}
            fazer={fazer(() => {
              const { tr } = ed.vista.state;
              if (!trechos.length)
                ed.vista.dispatch(
                  tem
                    ? tr.removeStoredMark(marca)
                    : tr.addStoredMark(marca.create()),
                );
              else {
                for (const [de, ate] of trechos)
                  if (tem) tr.removeMark(de, ate, marca);
                  else tr.addMark(de, ate, marca.create());
                ed.vista.dispatch(iniciarPasso(tr));
              }
            })}
          />
        );
      })}
      <hr />
      <p className="titulo-do-menu">{t("Cor do texto")}</p>
      <FileiraDeCores
        nome={t("Cor do texto")}
        cores={[
          { chave: "", nome: t("Cor padrão") },
          ...cores.map((c) => ({
            chave: c.hex,
            nome: c.nome,
            fundo: `var(${c.variavel})`,
          })),
        ]}
        atual={usadas.size === 1 ? [...usadas][0] : undefined}
        aoEscolher={(hex) =>
          fazer(() => pintarTexto(ed, paraCor, hex || null))()
        }
      />
      <hr />
      <ItemDoMenu
        nome={t("Limpar formatação")}
        parado={!trechos.length && !marcas.length}
        fazer={fazer(() => {
          const { tr } = ed.vista.state,
            tirar = [...MARCAS.map(([m]) => m), k.cor];
          for (const m of tirar) {
            if (!trechos.length) tr.removeStoredMark(m);
            for (const [de, ate] of trechos) tr.removeMark(de, ate, m);
          }
          ed.vista.dispatch(trechos.length ? iniciarPasso(tr) : tr);
        })}
      />
    </Submenu>
  );
}

// ---------- inserir ----------
/** O que não é outra forma do mesmo texto. O resto está em Parágrafo e no "/". */
const PARA_INSERIR = [
  ["arquivo", "video", "pdf", "gravar", "desenhar", "quadro"],
  ["tabela", "kanban", "data", "regua"],
  ["formula", "diagrama", "interativo"],
];
function Inserir({ ed, fazer }: DoMenu) {
  const { selection } = ed.vista.state,
    code = !!selection.$from.parent.type.spec.code,
    todas = insercoes(ed, selection.to, selection.to);
  /** Um sinal só abre a lista dele depois de um espaço. */
  const digitar = (sinal: string) => {
    const { $from } = ed.vista.state.selection,
      antes = $from.parent.textBetween(0, $from.parentOffset, null, " x");
    ed.vista.dispatch(
      ed.vista.state.tr.insertText(
        antes && !/\s$/.test(antes) ? ` ${sinal}` : sinal,
      ),
    );
  };
  /** Entra depois do que está selecionado, sem tomar o lugar. */
  const depois = (f: () => void) =>
    fazer(() => {
      const { state } = ed.vista;
      if (!state.selection.empty)
        ed.vista.dispatch(
          state.tr.setSelection(TextSelection.near(state.selection.$to, -1)),
        );
      f();
    });
  return (
    <Submenu nome={t("Inserir")} parado={code}>
      {PARA_INSERIR.flatMap((grupo, i) => [
        ...grupo.flatMap((chave) => {
          const x = todas.find((y) => y.chave === chave);
          return x
            ? [
                <ItemDoMenu
                  key={chave}
                  nome={x.nome}
                  atalho={x.dica}
                  parado={chave === "gravar" && som.ler().gravando}
                  fazer={depois(
                    chave === "data"
                      ? () => digitar("@")
                      : () =>
                          insercoes(
                            ed,
                            ed.vista.state.selection.to,
                            ed.vista.state.selection.to,
                          )
                            .find((y) => y.chave === chave)
                            ?.fazer(),
                  )}
                />,
              ]
            : [];
        }),
        <hr key={i} />,
      ])}
      <ItemDoMenu
        nome={t("Mais…")}
        atalho="/"
        fazer={depois(() => digitar("/"))}
      />
    </Submenu>
  );
}

// ---------- bloco ----------
/** Um link que leva a este ponto da nota: as palavras escolhidas ou, sem escolha, o parágrafo ou título todo. */
function CopiarLinkDoTrecho({
  ed,
  fazer,
  pos,
}: DoMenu & { pos: number | null }) {
  const { doc, selection } = ed.vista.state,
    escolhido = pos === null && !selection.empty,
    em = pos ?? selection.from,
    fim = em + (pos === null ? 0 : doc.nodeAt(pos)!.nodeSize),
    bloco = trechosParaLigar(ed.id, doc).find((x) =>
      pos === null ? x.de <= em && x.ate >= em : x.de > em && x.ate < fim,
    );
  if (!bloco) return null;
  return (
    <ItemDoMenu
      nome={t("Copiar link do trecho")}
      fazer={fazer(
        () =>
          void copiarLink(
            ed.id,
            ancorarTrecho(
              ed.id,
              escolhido ? selection.from : bloco.de,
              escolhido ? Math.min(selection.to, bloco.ate) : bloco.ate,
            ),
          ),
      )}
    />
  );
}
/** O bloco da página em que este está. Nada, se está numa tabela. */
function naPagina(doc: Node, pos: number): number | null {
  const $pos = doc.resolve(pos);
  let de = pos;
  for (let d = $pos.depth; d >= 0; d--) {
    const tipo = $pos.node(d).type;
    if (tipo === n.tabela) return null;
    if (tipo === n.coluna || tipo === n.dobra || !d) return de;
    de = $pos.before(d);
  }
  return null;
}
function OpcoesDoBloco({ ed, fazer, pos }: DoMenu & { pos: number }) {
  const { state } = ed.vista,
    { no, grupo, nos, titulo, varios } = alvoDe(ed, pos),
    daLista = nos[0]?.type === n.list_item,
    tabela = no.type === n.tabela,
    dobra = no.type === n.dobra,
    deColuna = varios ? null : naPagina(state.doc, pos),
    secao = titulo && !varios;
  return (
    <>
      {no.type === n.citacao && !varios && (
        <Submenu nome={t("Cor")}>
          <FileiraDeCores
            nome={t("Cor")}
            cores={[
              { chave: "", nome: t("Sem cor") },
              ...CORES.map((c) => ({
                chave: c.hex,
                nome: c.nome,
                fundo: `var(${c.variavel})`,
              })),
            ]}
            atual={no.attrs.cor ?? ""}
            aoEscolher={(hex) =>
              fazer(() =>
                ed.vista.dispatch(
                  iniciarPasso(
                    ed.vista.state.tr.setNodeAttribute(pos, "cor", hex || null),
                  ),
                ),
              )()
            }
          />
        </Submenu>
      )}
      {!daLista && (
        <ItemDoMenu
          nome={t("Bloco recolhível")}
          tipo="chave"
          marcado={dobra}
          fazer={fazer(() => {
            const { tr } = ed.vista.state;
            if (dobra) ed.vista.dispatch(desfazerDobra(tr, pos));
            else if (secao) {
              const { de, ate } = faixaDaSecao(state, pos);
              ed.vista.dispatch(recolherSecao(tr, de, ate));
            } else if (varios) criarDobra(state, ed.vista.dispatch);
            else ed.vista.dispatch(dobrarBloco(tr, pos));
          })}
        />
      )}
      {deColuna !== null && podeTerColunas(state, deColuna) && (
        <ItemDoMenu
          nome={t("Adicionar coluna")}
          fazer={fazer(() => colocarLadoALado(ed.vista, deColuna))}
        />
      )}
      {no.type !== n.consulta &&
        !(no.type === n.material && ehPagina(itens.get(no.attrs.id))) && (
          <ItemDoMenu
            nome={
              secao
                ? t("Extrair seção para nova nota")
                : t("Extrair para nova nota")
            }
            fazer={fazer(() =>
              extrair(ed, pos, varios || daLista ? grupo : undefined),
            )}
          />
        )}
      <ItemDoMenu
        nome={t("Duplicar")}
        fazer={fazer(() => {
          const copias = nos.map(
            (f) =>
              renovarTracos(ed.fatiaDe(f), comNovosIds, novoId).content
                .firstChild!,
          );
          ed.vista.dispatch(
            iniciarPasso(state.tr.insert(grupo.ate, copias)).setMeta(
              "deslizar",
              true,
            ),
          );
        })}
      />
      {!varios && <CopiarLinkDoTrecho ed={ed} fazer={fazer} pos={pos} />}
      <hr />
      <ItemDoMenu
        nome={
          varios
            ? t("Excluir {0} blocos", nos.length)
            : tabela
              ? t("Excluir tabela")
              : t("Excluir")
        }
        icone="lixeira"
        perigo
        fazer={fazer(() =>
          tabela && !varios && excluirTabela(state)
            ? executar(ed, excluirTabela)
            : ed.vista.dispatch(
                iniciarPasso(retirarGrupo(state.tr, grupo)).setMeta(
                  "deslizar",
                  true,
                ),
              ),
        )}
      />
    </>
  );
}
function marcarTempoDo(ed: EditorVivo, pos: number) {
  const { no, grupo, varios } = alvoDe(ed, pos),
    { doc, tr } = ed.vista.state;
  // Numa lista, citação ou coluna, vale todo o texto que há dentro.
  ed.vista.dispatch(
    tr.setSelection(
      varios
        ? TextSelection.between(
            doc.resolve(grupo.de + 1),
            doc.resolve(grupo.ate - 1),
          )
        : no.isAtom
          ? NodeSelection.create(doc, pos)
          : no.isTextblock
            ? TextSelection.create(doc, pos + 1)
            : TextSelection.between(
                doc.resolve(pos + 1),
                doc.resolve(pos + no.nodeSize - 1),
              ),
    ),
  );
  ed.ligarAgora();
  const { selection } = ed.vista.state;
  // Não deixa o trecho escolhido, para a próxima letra não substituir tudo.
  if (selection instanceof TextSelection && !selection.empty)
    ed.vista.dispatch(
      ed.vista.state.tr.setSelection(
        TextSelection.create(ed.vista.state.doc, selection.to),
      ),
    );
}
/** As opções de um áudio, um desenho ou outro bloco inteiro, e as da alça. */
export function MenuDoBloco() {
  const { bloco } = menus.useEstado(),
    caixa = useRef<HTMLDivElement>(null);
  usePosicaoDoMenu(caixa, bloco);
  useFecharMenu(
    caixa,
    bloco,
    (comTecla) => {
      menus.mudar({ bloco: null });
      if (comTecla && !bloco!.editor.vista.isDestroyed)
        bloco!.editor.vista.focus();
    },
    ".alca",
  );
  useEffect(() => {
    if (bloco) caixa.current?.focus();
  }, [bloco]);
  if (!bloco || bloco.editor.vista.isDestroyed) return null;
  const { editor: ed, pos } = bloco,
    no = ed.vista.state.doc.nodeAt(pos);
  if (!no) return null;
  const item = no.type === n.material ? itens.get(no.attrs.id) : undefined,
    m = instante(),
    { nos, varios } = alvoDe(ed, pos);
  const fazer: Fazer = (f) => () => {
    menus.mudar({ bloco: null });
    f();
    if (!ed.vista.isDestroyed) ed.vista.focus();
  };
  const atributo = (nome: string, valor: unknown) =>
    ed.vista.dispatch(
      iniciarPasso(ed.vista.state.tr.setNodeAttribute(pos, nome, valor)),
    );
  return (
    <div
      className="flutuante menu"
      role="menu"
      tabIndex={-1}
      aria-label={t("Opções do bloco")}
      ref={caixa}
      style={{ left: bloco.x, top: bloco.y }}
      onKeyDown={(e) => andarNoMenu(e, caixa.current)}
      onContextMenu={manterFoco}
    >
      {no.type === n.consulta && (
        <OpcoesDaConsulta key={pos} ed={ed} pos={pos} />
      )}
      {ehPagina(item) && (
        <>
          <ItemDoMenu
            nome={t("Abrir ao lado")}
            fazer={fazer(() =>
              acoes.abrir(item.id, {
                como: "lado",
                origem: ed.pagina.raiz?.id,
              }),
            )}
          />
          <ItemDoMenu
            nome={t("Converter em link")}
            fazer={fazer(() => trocarPorLink(ed, pos))}
          />
        </>
      )}
      {item?.tipo === "video" && (
        <>
          {item.conteudo.youtube ? (
            <ItemDoMenu
              nome={t("Abrir no YouTube")}
              fazer={fazer(() => void abrirNoYouTube(item.id))}
            />
          ) : (
            <>
              <ItemDoMenu
                nome={t("Abrir no programa padrão")}
                fazer={fazer(() => void abrirForaDoNotas(item.id))}
              />
              <ItemDoMenu
                nome={t("Inserir imagem deste instante")}
                fazer={fazer(() => void inserirQuadroDoVideo(ed, pos))}
              />
            </>
          )}
        </>
      )}
      {no.type === n.espaco && (
        <ItemDoMenu
          nome={t("Abrir no Excalidraw")}
          fazer={fazer(() => menus.mudar({ quadro: { editor: ed, pos } }))}
        />
      )}
      {no.type === n.interativo && !varios && (
        <>
          <ItemDoMenu
            nome={t("Editar bloco interativo")}
            fazer={() =>
              menus.mudar({ bloco: null, quadro: { editor: ed, pos } })
            }
          />
          <ItemDoMenu
            nome={t("Reiniciar")}
            fazer={fazer(() =>
              ed.vista.nodeDOM(pos)?.dispatchEvent(new Event("reiniciar")),
            )}
          />
          {no.attrs.fixa && (
            <ItemDoMenu
              nome={t("Altura automática")}
              fazer={fazer(() => atributo("fixa", false))}
            />
          )}
        </>
      )}
      {no.type === n.equacao && !varios && (
        <ItemDoMenu
          nome={t("Editar fórmula")}
          fazer={() =>
            menus.mudar({ bloco: null, formula: { editor: ed, pos } })
          }
        />
      )}
      <hr />
      {ehTexto(nos) && <Paragrafo ed={ed} fazer={fazer} pos={pos} />}
      {m && item?.id !== m.audio && !ehPagina(item) && (
        <ItemDoMenu
          nome={t("Marcar tempo {0}", formatarInstante(m.t))}
          icone="relogio"
          fazer={fazer(() => marcarTempoDo(ed, pos))}
        />
      )}
      <OpcoesDoBloco ed={ed} fazer={fazer} pos={pos} />
    </div>
  );
}

// ---------- tabela ----------
function OpcoesDaTabela({ ed, fazer, pos }: DoMenu & { pos: number | null }) {
  const { state } = ed.vista,
    s = situacaoDaTabela(state)!;
  const opcao = (
    nome: string,
    comando: Command,
    mais: Partial<DadosDoItem> = {},
  ) => (
    <ItemDoMenu
      nome={nome}
      parado={!comando(state)}
      fazer={fazer(() => executar(ed, comando))}
      {...mais}
    />
  );
  const lado = (valor: typeof s.alinhamento, nome: string, icone: string) =>
    opcao(nome, alinhar(valor), {
      icone,
      tipo: "escolha",
      marcado: s.alinhamento === valor,
      parado: false,
    });
  return (
    <>
      <Submenu nome={t("Linhas")}>
        {opcao(t("Inserir acima"), inserirLinha(false))}
        {opcao(t("Inserir abaixo"), inserirLinha(true))}
        <hr />
        {opcao(t("Mover para cima"), moverLinhaDaTabela(-1), {
          atalho: "Alt+↑",
        })}
        {opcao(t("Mover para baixo"), moverLinhaDaTabela(1), {
          atalho: "Alt+↓",
        })}
        <hr />
        {opcao(t("Linha de cabeçalho"), linhaDeCabecalho, {
          tipo: "chave",
          marcado: s.cabecalho,
        })}
        <hr />
        {opcao(t("Excluir linha"), excluirLinha, { perigo: true })}
      </Submenu>
      <Submenu nome={t("Colunas")}>
        {opcao(t("Inserir à esquerda"), inserirColuna(false))}
        {opcao(t("Inserir à direita"), inserirColuna(true))}
        <hr />
        {opcao(t("Mover para a esquerda"), moverColuna(-1))}
        {opcao(t("Mover para a direita"), moverColuna(1))}
        <hr />
        {lado(null, t("Alinhar à esquerda"), "aEsquerda")}
        {lado("center", t("Centralizar"), "aoCentro")}
        {lado("right", t("Alinhar à direita"), "aDireita")}
        <hr />
        {opcao(t("Ordenar de A a Z"), ordenarPelaColuna(1))}
        {opcao(t("Ordenar de Z a A"), ordenarPelaColuna(-1))}
        {opcao(t("Distribuir colunas"), distribuirColunas)}
        <hr />
        {opcao(t("Excluir coluna"), excluirColuna, { perigo: true })}
      </Submenu>
      {pos !== null && (
        <Submenu nome={t("Tabela")}>
          <OpcoesDoBloco ed={ed} fazer={fazer} pos={pos} />
        </Submenu>
      )}
      {mesclar(state) && opcao(t("Mesclar células"), mesclar)}
      {dividir(state) && opcao(t("Dividir célula"), dividir)}
    </>
  );
}

// ---------- área de transferência ----------
/** Entra pelo mesmo caminho do Ctrl+V, com formatação, links e imagens. */
async function colarAqui(ed: EditorVivo, soTexto: boolean) {
  try {
    const dados = new DataTransfer();
    if (!soTexto)
      for (const x of await navigator.clipboard.read())
        for (const tipo of x.types) {
          const parte = await x.getType(tipo);
          if (tipo.startsWith("text/")) dados.setData(tipo, await parte.text());
          else if (tipo.startsWith("image/"))
            dados.items.add(
              new File([parte], `${t("Imagem")}.${tipo.slice(6)}`, {
                type: tipo,
              }),
            );
        }
    const texto = soTexto ? await navigator.clipboard.readText() : "";
    if (ed.vista.isDestroyed) return;
    ed.vista.focus();
    if (soTexto) ed.vista.pasteText(texto);
    else
      ed.vista.dom.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: dados,
          bubbles: true,
          cancelable: true,
        }),
      );
  } catch {
    avisarUsuario(t("Sem acesso à área de transferência. Use Ctrl+V."));
  }
}

// ---------- texto ----------
/** O item da lista ou o bloco em que está o cursor, também dentro de uma célula. */
function blocoDoTexto(ed: EditorVivo): number | null {
  const { $from } = ed.vista.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const no = $from.node(d),
      pai = $from.node(d - 1).type;
    if (no.type === n.titulo) return null;
    if (no.type === n.list_item) return $from.before(d);
    if (
      no.type !== n.resumo &&
      [n.doc, n.coluna, n.dobra, n.celula, n.cabecalho].includes(pai)
    )
      return $from.before(d);
  }
  return null;
}
function selecionarTudo(ed: EditorVivo) {
  const { tr } = ed.vista.state;
  ed.vista.dispatch(tr.setSelection(new AllSelection(tr.doc)));
}
export function MenuDoTexto() {
  const { texto } = menus.useEstado(),
    caixa = useRef<HTMLDivElement>(null);
  usePosicaoDoMenu(caixa, texto);
  useFecharMenu(caixa, texto, (comTecla) => {
    menus.mudar({ texto: null });
    if (comTecla) texto!.editor.vista.focus();
  });
  useEffect(() => {
    if (!texto) return;
    // O cursor continua na página. As setas entram no menu, e qualquer letra o fecha e é escrita.
    const tecla = (e: KeyboardEvent) => {
      if (andarNoMenu(e, caixa.current)) return;
      if (
        !caixa.current?.contains(document.activeElement) &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key !== "Shift"
      )
        menus.mudar({ texto: null });
    };
    addEventListener("keydown", tecla, true);
    return () => removeEventListener("keydown", tecla, true);
  }, [texto]);
  if (!texto || texto.editor.vista.isDestroyed) return null;
  const { editor: ed, vinculo } = texto,
    { state } = ed.vista,
    { selection } = state,
    link = linkEm(ed),
    codigo = link && codigoDoYouTube(link.href),
    m = instante(),
    pai = selection.$from.parent,
    noTitulo = pai.type === n.titulo,
    // Um link não passa de um bloco para outro.
    varios = !selection.$from.sameParent(selection.$to),
    elo = vinculo === undefined ? null : state.doc.nodeAt(vinculo),
    destino = elo && destinoDoLink(elo.attrs as never),
    pos = blocoDoTexto(ed),
    tabela = !!situacaoDaTabela(state);
  const fazer: Fazer = (f) => () => {
    menus.mudar({ texto: null });
    ed.vista.focus();
    f();
  };
  const abrir = (como: "lado" | "aba") =>
    fazer(() =>
      abrirVinculo(elo!.attrs as never, { como, origem: ed.pagina.raiz?.id }),
    );
  return (
    <div
      className="flutuante menu do-texto"
      role="menu"
      aria-label={t("Opções do texto")}
      ref={caixa}
      style={{ left: texto.x, top: texto.y }}
      onMouseDown={manterFoco}
      onContextMenu={manterFoco}
    >
      {destino && itens.has(destino) && (
        <>
          <ItemDoMenu nome={t("Abrir ao lado")} fazer={abrir("lado")} />
          <ItemDoMenu nome={t("Abrir em nova aba")} fazer={abrir("aba")} />
          {destino !== ed.id && !ed.caminho.includes(destino) && (
            <ItemDoMenu
              nome={t("Incorporar esta nota")}
              fazer={fazer(() => incorporarNotaDoLink(ed, vinculo!))}
            />
          )}
        </>
      )}
      {link && (
        <>
          {codigo && (
            <>
              <ItemDoMenu
                nome={t("Reproduzir vídeo")}
                atalho={t("Ctrl+clique")}
                fazer={fazer(() => verNoCanto(codigo))}
              />
              <ItemDoMenu
                nome={t("Incorporar vídeo")}
                fazer={fazer(() => incorporarVideoDoLink(ed, codigo))}
              />
            </>
          )}
          <ItemDoMenu
            nome={t("Abrir link")}
            atalho={codigo ? undefined : t("Ctrl+clique")}
            fazer={fazer(() => void open(link.href, "_blank", "noopener"))}
          />
          <ItemDoMenu
            nome={t("Copiar endereço")}
            fazer={fazer(
              () =>
                void navigator.clipboard
                  .writeText(link.href)
                  .catch(() =>
                    avisarUsuario(t("Sem acesso à área de transferência.")),
                  ),
            )}
          />
          <ItemDoMenu
            nome={t("Editar link")}
            atalho="Ctrl+Shift+K"
            fazer={fazer(linkDaWeb)}
          />
        </>
      )}
      {!noTitulo && !elo && !link && !pai.type.spec.code && (
        <>
          <ItemDoMenu
            nome={t("Adicionar link para nota")}
            atalho="[["
            parado={varios}
            fazer={fazer(() => vincular(ed))}
          />
          <ItemDoMenu
            nome={t("Adicionar link da web")}
            atalho="Ctrl+Shift+K"
            parado={varios}
            fazer={fazer(linkDaWeb)}
          />
        </>
      )}
      <hr />
      {!noTitulo && (
        <>
          {tabela && (
            <>
              <OpcoesDaTabela
                ed={ed}
                fazer={fazer}
                pos={blocoDoCursor(state)}
              />
              <hr />
            </>
          )}
          <Formatar ed={ed} fazer={fazer} vinculo={vinculo} />
          <Paragrafo ed={ed} fazer={fazer} pos={pos} />
          <Inserir ed={ed} fazer={fazer} />
          {!tabela && pos !== null && (
            <Submenu nome={t("Bloco")}>
              <OpcoesDoBloco ed={ed} fazer={fazer} pos={pos} />
            </Submenu>
          )}
          {m && (
            <ItemDoMenu
              nome={t("Marcar tempo {0}", formatarInstante(m.t))}
              icone="relogio"
              atalho="Ctrl+J"
              fazer={fazer(() => ed.ligarAgora())}
            />
          )}
        </>
      )}
      <hr />
      <ItemDoMenu
        nome={t("Recortar")}
        atalho="Ctrl+X"
        parado={selection.empty}
        fazer={fazer(() => document.execCommand("cut"))}
      />
      <ItemDoMenu
        nome={t("Copiar")}
        atalho="Ctrl+C"
        parado={selection.empty}
        fazer={fazer(() => document.execCommand("copy"))}
      />
      {/* Sem texto selecionado, vale para o parágrafo todo e fica em Bloco. */}
      {!elo && !ed.vista.state.selection.empty && (
        <CopiarLinkDoTrecho ed={ed} fazer={fazer} pos={null} />
      )}
      <ItemDoMenu
        nome={t("Colar")}
        atalho="Ctrl+V"
        fazer={fazer(() => void colarAqui(ed, false))}
      />
      <ItemDoMenu
        nome={t("Colar sem formatação")}
        atalho="Ctrl+Shift+V"
        fazer={fazer(() => void colarAqui(ed, true))}
      />
      <ItemDoMenu
        nome={t("Selecionar tudo")}
        atalho="Ctrl+A"
        fazer={fazer(() => selecionarTudo(ed))}
      />
    </div>
  );
}
