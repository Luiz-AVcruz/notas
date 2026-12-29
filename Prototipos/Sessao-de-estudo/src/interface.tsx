// O que aparece por cima da página: sugestões ao digitar, opções de um bloco e a barra de ferramentas.
import { useAoMudar } from "./ganchos";
import { inserirInterativo } from "./editor-interativo";
import { chaveDe, regiao, t } from "./idiomas";
import type { Node as ProseNode } from "prosemirror-model";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { wrapIn } from "prosemirror-commands";
import { wrapInList } from "prosemirror-schema-list";
import {
  NodeSelection,
  Selection,
  TextSelection,
  type Command,
  type Transaction,
} from "prosemirror-state";
import { acoes, avisarUsuario } from "./acoes";
import { useVisivel } from "./barras";
import {
  criar,
  estudo,
  itens,
  lugares,
  NOME_TIPO,
  normalizar,
  notaVazia,
  novoId,
  descreverLugar,
  useLista,
  type Consulta,
  type Item,
} from "./acervo";
import {
  blocoDoCursor,
  blocosDoGrupo,
  COR_DO_DESTAQUE,
  faixaDaSecao,
  grupoDe,
  podeTerColunas,
  colocarLadoALado,
  retirarGrupo,
  transformar,
  type Forma,
} from "./blocos";
import {
  criarDobra,
  desfazerDobra,
  dobrarBloco,
  recolherSecao,
} from "./recolher";
import { alternarRealce, aplicarCor } from "./ferramentas-de-desenho";
import { OpcoesDaConsulta } from "./consultas";
import type { EditorVivo } from "./editor";
import { esquema, renovarTracos } from "./esquema";
import { abrirCampoDe, ligadosNaSelecao, mudarTipo } from "./extensoes";
import { somarDias, dataDe, diaDe, hoje, lerDia, rotuloDoDia } from "./datas";
import { todasAsEtiquetas } from "./etiquetas";
import { colunasNovas } from "./kanban";
import { inserirModelo, notasModelo } from "./modelos";
import { VARIAVEIS } from "./variaveis-do-modelo";
import { ligado } from "./recursos";
import { extrair, trocarPorLink } from "./extrair";
import { Icone, IconeDaOpcao } from "./icones";
import {
  ferramentaAtiva,
  escolherFerramenta,
  preferencias,
  type Ferramenta,
} from "./preferencias";
import { menuDaBarra, menus } from "./menus";
import { comTecla } from "./atalhos";
import { mascaraDaOnda } from "./miniatura";
import { foco } from "./pagina";
import { SelecaoDeTracos } from "./selecao-de-tracos";
import { Submenu } from "./submenu";
import { naTabela, tabelaNova } from "./tabelas";
import {
  alternar,
  tocarProximaGravacao,
  duracaoDe,
  instante,
  formatarInstante,
  irAoInstante,
  pararGravacao,
  posicao,
  recuar,
  formatarTempo,
  som,
  ouvintesDoTempo,
} from "./som";
import { comNovosIds, corNaTela, CORES } from "./desenho";
import { iniciarPasso } from "./documentos";

const n = esquema.nodes;
const manterFoco = (e: React.MouseEvent) => e.preventDefault();

export function escolherArquivos(aoEscolher: (f: File[]) => void) {
  const campo = document.createElement("input");
  campo.type = "file";
  campo.multiple = true;
  campo.accept = "audio/*,image/*,.flac,.opus";
  campo.onchange = () => {
    if (campo.files?.length) aoEscolher([...campo.files]);
  };
  campo.click();
}

// ---------- sugestões ----------
/** Tira o "/texto" digitado e aplica o comando no mesmo passo de desfazer. */
function substituirGatilho(
  ed: EditorVivo,
  de: number,
  ate: number,
  comando: Command,
) {
  const tr = ed.vista.state.tr.delete(de, ate);
  comando(ed.vista.state.apply(tr), (t) => {
    for (const p of t.steps) tr.step(p);
    tr.setSelection(Selection.fromJSON(tr.doc, t.selection.toJSON()));
  });
  ed.vista.dispatch(iniciarPasso(tr).scrollIntoView());
  ed.vista.focus();
}
export const transformarEmTarefas: Command = (estado, enviar) => {
  const faixa = estado.selection.$from.blockRange();
  if (!faixa || estado.selection.$from.node(-1).type === n.list_item)
    return false;
  enviar?.(
    estado.tr.wrap(faixa, [
      { type: n.bullet_list },
      { type: n.list_item, attrs: { feito: false } },
    ]),
  );
  return true;
};
const inserirDivisoria: Command = (estado, enviar) => {
  const { $from } = estado.selection;
  enviar?.(estado.tr.insert($from.before(), n.regua.create()));
  return true;
};
/** Listas que se atualizam sozinhas. Depois de postas, o menu do bloco muda o que elas mostram. */
const LISTAS: [nome: string, attrs: Partial<Consulta>, outros: string][] = [
  [t("Notas recentes"), { mostra: "notas" }, t("lista ultimas")],
  [
    t("Notas em cartões"),
    { mostra: "notas", forma: "cartoes", quantas: 9, filtros: true },
    t("galeria lista"),
  ],
  [
    t("Notas da pasta"),
    { mostra: "notas", pasta: ".", ordem: "nome", quantas: 0 },
    t("lista indice"),
  ],
  [t("Favoritos"), { mostra: "favoritos", quantas: 0 }, t("lista estrela")],
  [
    t("Tabela de notas"),
    { mostra: "notas", forma: "tabela", ordem: "nome", quantas: 0 },
    t("propriedades banco de dados base dataview colunas"),
  ],
  [
    t("Tarefas pendentes"),
    { mostra: "tarefas", quantas: 12 },
    t("lista afazer"),
  ],
  [
    t("Tarefas por data"),
    { mostra: "tarefas", ordem: "dia", quantas: 0 },
    t("agenda prazo atrasadas"),
  ],
  [t("Gravações"), { mostra: "gravacoes" }, t("lista audios som")],
  [t("Próximo passo"), { mostra: "proximo" }, "lembrete"],
];
interface Opcao {
  chave: string;
  nome: string;
  dica?: string;
  fazer: () => void;
}

export function Sugestoes() {
  const { sugestao } = menus.useEstado(),
    lista = useRef<HTMLDivElement>(null),
    [atual, setAtual] = useState(0);
  useLista();
  const g = sugestao?.gatilho,
    ed = sugestao?.editor;
  const achar = (): Opcao[] => {
    if (!g || !ed) return [];
    const { de, ate } = g,
      q = normalizar(g.consulta),
      tirar = (tr: Transaction) => {
        tr.delete(de, ate);
      };
    if (g.tipo === "inserir") {
      const como = (comando: Command) => () =>
        substituirGatilho(ed, de, ate, comando);
      const reescrever = (texto: string) => () => {
        ed.vista.dispatch(ed.vista.state.tr.insertText(texto, de, ate));
        ed.vista.focus();
      };
      const todas: (Opcao & { outros?: string })[] = [
        {
          chave: "gravar",
          nome: t("Gravar áudio"),
          dica: "Alt+G",
          outros: t("som voz microfone"),
          fazer: () => void ed.gravar(tirar),
        },
        {
          chave: "desenhar",
          nome: t("Desenhar"),
          dica: "Alt+C",
          outros: t("espaco caneta excalidraw"),
          fazer: () => {
            ed.vista.dispatch(ed.vista.state.tr.delete(de, ate));
            ed.vista.focus();
            escolherFerramenta("caneta");
          },
        },
        {
          chave: "arquivo",
          nome: t("Inserir áudio ou imagem"),
          outros: t("arquivo foto musica"),
          fazer: () => escolherArquivos((f) => ed.inserirArquivos(f, tirar)),
        },
        {
          chave: "colunas",
          nome: t("Duas colunas"),
          outros: "lado",
          fazer: () => {
            const { tr } = ed.vista.state;
            tirar(tr);
            ed.vista.dispatch(tr);
            const pos = blocoDoCursor(ed.vista.state);
            if (pos !== null) colocarLadoALado(ed.vista, pos);
          },
        },
        ...(naTabela(ed.vista.state)
          ? []
          : [
              {
                chave: "tabela",
                nome: t("Tabela"),
                outros: t("linhas colunas planilha"),
                fazer: () =>
                  ed.inserirBloco(tabelaNova(), {
                    preparar: tirar,
                    escreverDentro: true,
                  }),
              },
            ]),
        {
          chave: "interativo",
          nome: t("Bloco interativo"),
          outros: t("html simulador animacao llm visual codigo"),
          fazer: () => inserirInterativo(ed, tirar),
        },
        {
          chave: "h1",
          nome: t("Título 1"),
          dica: "#",
          outros: "heading",
          fazer: como(mudarTipo(n.heading, { level: 1 })),
        },
        {
          chave: "h2",
          nome: t("Título 2"),
          dica: "##",
          outros: "subtitulo heading",
          fazer: como(mudarTipo(n.heading, { level: 2 })),
        },
        {
          chave: "h3",
          nome: t("Título 3"),
          dica: "###",
          outros: "heading",
          fazer: como(mudarTipo(n.heading, { level: 3 })),
        },
        {
          chave: "lista",
          nome: t("Lista com marcadores"),
          dica: "-",
          fazer: como(wrapInList(n.bullet_list)),
        },
        {
          chave: "numerada",
          nome: t("Lista numerada"),
          dica: "1.",
          fazer: como(wrapInList(n.ordered_list)),
        },
        {
          chave: "tarefas",
          nome: t("Lista de tarefas"),
          dica: "[]",
          outros: t("lista afazer"),
          fazer: como(transformarEmTarefas),
        },
        {
          chave: "citacao",
          nome: t("Citação"),
          dica: ">",
          fazer: como(wrapIn(n.citacao)),
        },
        {
          chave: "destaque",
          nome: t("Callout"),
          dica: "[!]",
          outros: t("destaque caixa aviso cor nota"),
          fazer: como(wrapIn(n.citacao, { cor: COR_DO_DESTAQUE })),
        },
        {
          chave: "dobra",
          nome: t("Bloco recolhível"),
          dica: ">>",
          outros: t("recolher dobrar esconder detalhes"),
          fazer: como(criarDobra),
        },
        {
          chave: "codigo",
          nome: t("Código"),
          dica: "```",
          fazer: como(mudarTipo(n.code_block)),
        },
        ...(ligado("kanban")
          ? [
              {
                chave: "kanban",
                nome: t("Quadro kanban"),
                outros: t("colunas cartoes tarefas projeto"),
                fazer: () =>
                  ed.inserirBloco(
                    n.kanban.create({ colunas: colunasNovas() }),
                    { preparar: tirar },
                  ),
              },
            ]
          : []),
        ...(ligado("formulas")
          ? [
              {
                chave: "formula",
                nome: t("Fórmula"),
                dica: "$",
                outros: t("equacao latex matematica"),
                fazer: () => inserirFormula(ed, tirar),
              },
            ]
          : []),
        ...(ligado("diagramas")
          ? [
              {
                chave: "diagrama",
                nome: t("Diagrama"),
                outros: t("mermaid fluxograma mapa grafico"),
                fazer: como((estado, enviar) => {
                  const { $from } = estado.selection;
                  if ($from.parent.type !== n.paragraph) return false;
                  const tr = estado.tr.insertText(
                    "graph LR\n  A --> B",
                    $from.start(),
                    $from.end(),
                  );
                  tr.setBlockType($from.start(), $from.start(), n.code_block, {
                    linguagem: "mermaid",
                  });
                  enviar?.(tr);
                  return true;
                }),
              },
            ]
          : []),
        ...(ligado("datas")
          ? [
              {
                chave: "data",
                nome: t("Data"),
                dica: "@",
                outros: t("dia hoje amanha prazo"),
                fazer: reescrever("@"),
              },
            ]
          : []),
        {
          chave: "regua",
          nome: t("Linha divisória"),
          dica: "---",
          fazer: como(inserirDivisoria),
        },
        // Só aparecem quando se procura, para a lista não crescer com os modelos.
        ...(q
          ? notasModelo()
              .filter((i) => i.id !== ed.id)
              .map((i) => ({
                chave: `modelo:${i.id}`,
                nome: t("Modelo: {0}", i.titulo),
                outros: t("inserir template"),
                fazer: () => inserirModelo(ed, i.id, { de, ate }),
              }))
          : []),
        ...LISTAS.map(([nome, attrs, outros]) => ({
          chave: nome,
          nome,
          outros,
          fazer: () =>
            ed.inserirBloco(n.consulta.create(attrs), { preparar: tirar }),
        })),
        {
          chave: "vinculo",
          nome: t("Link para nota"),
          dica: "[[",
          outros: "link",
          fazer: reescrever("[["),
        },
        {
          chave: "incorporar",
          nome: t("Incorporar nota"),
          dica: "![[",
          outros: t("incorporar reaproveitar"),
          fazer: reescrever("![["),
        },
      ];
      return todas.filter(
        (o) =>
          !q ||
          normalizar(`${o.nome} ${chaveDe(o.nome)} ${o.outros ?? ""}`)
            .split(/\s+/)
            .some((p) => p.startsWith(q)) ||
          normalizar(o.nome).includes(q),
      );
    }
    const trocarPor =
      (no: ProseNode | string, espaco = true) =>
      () => {
        const { tr } = ed.vista.state,
          novo = typeof no === "string" ? esquema.text(no) : no;
        tr.replaceWith(de, ate, espaco ? [novo, esquema.text(" ")] : novo);
        ed.vista.dispatch(
          iniciarPasso(
            tr.setSelection(
              TextSelection.create(
                tr.doc,
                de + novo.nodeSize + (espaco ? 1 : 0),
              ),
            ),
          ),
        );
        ed.vista.focus();
      };
    if (g.tipo === "etiqueta") {
      const todas = todasAsEtiquetas().filter(
        (x) => normalizar(x.nome) !== q || x.notas > 1,
      );
      if (todas.some((x) => normalizar(x.nome) === q)) return [];
      return todas
        .filter(
          (x) =>
            normalizar(x.nome)
              .split("/")
              .some((p) => p.startsWith(q)) || normalizar(x.nome).startsWith(q),
        )
        .slice(0, 8)
        .map((x) => ({
          chave: x.nome,
          nome: `#${x.nome}`,
          dica: String(x.notas),
          fazer: trocarPor(`#${x.nome}`),
        }));
    }
    if (g.tipo === "data") {
      const lido = lerDia(g.consulta),
        dias = lido
          ? [lido]
          : [
              hoje(),
              ...Array.from({ length: 7 }, (_, k) => diaDe(somarDias(k + 1))),
            ];
      return dias
        .map((dia) => ({ dia, nome: rotuloDoDia(dia) }))
        .filter(({ nome }) => lido || !q || normalizar(nome).startsWith(q))
        .map(({ dia, nome }) => ({
          chave: dia,
          nome,
          dica: dataDe(dia).toLocaleDateString(regiao, {
            day: "numeric",
            month: "short",
          }),
          fazer: trocarPor(n.data.create({ dia })),
        }));
    }
    if (g.tipo === "variavel") {
      if (!itens.get(ed.id)?.modelo) return [];
      return VARIAVEIS.filter(
        ([x, nome]) => !q || x.startsWith(q) || normalizar(nome).includes(q),
      )
        .sort(([a], [b]) => Number(b.startsWith(q)) - Number(a.startsWith(q)))
        .map(([x, nome]) => ({
          chave: x,
          nome,
          dica: `{{${x}}}`,
          fazer: () => {
            const { tr, doc } = ed.vista.state,
              resto =
                doc.textBetween(
                  ate,
                  Math.min(ate + 2, doc.resolve(ate).end()),
                ) === "}}"
                  ? 2
                  : 0;
            tr.insertText(`{{${x}}}`, de, ate + resto);
            const dentro = x.startsWith("pergunta:")
              ? de + 11
              : de + x.length + 4;
            ed.vista.dispatch(
              iniciarPasso(
                tr.setSelection(TextSelection.create(tr.doc, dentro)),
              ),
            );
            ed.vista.focus();
          },
        }));
    }
    const incorporar = g.tipo === "incorporar",
      permitida = (i: Item) =>
        incorporar
          ? !(
              i.tipo === "nota" &&
              (i.id === ed.id || ed.caminho.includes(i.id))
            )
          : i.tipo === "nota" && i.id !== ed.id;
    const pontos = (i: Item) => {
      const t = normalizar(i.titulo);
      return t === q ? 3 : t.startsWith(q) ? 2 : t.includes(q) ? 1 : 0;
    };
    const usar = (id: string) => () => {
      if (incorporar)
        return ed.inserirBloco(n.material.create({ id }), { preparar: tirar });
      const { tr } = ed.vista.state;
      tr.replaceWith(de, ate, [
        n.vinculo.create({ id }, null, ed.vista.state.doc.resolve(ate).marks()),
        esquema.text(" "),
      ]);
      ed.vista.dispatch(
        iniciarPasso(tr.setSelection(TextSelection.create(tr.doc, de + 2))),
      );
      ed.vista.focus();
    };
    const achadas: Opcao[] = [...itens.values()]
      .filter((i) => permitida(i) && (!q || pontos(i)))
      .sort(
        (a, b) =>
          (q ? pontos(b) - pontos(a) : 0) ||
          b.alterado.localeCompare(a.alterado),
      )
      .slice(0, 8)
      .map((i) => ({
        chave: i.id,
        nome: i.titulo,
        dica:
          i.tipo !== "nota"
            ? NOME_TIPO[i.tipo]
            : estudo().id in lugares(i)
              ? undefined
              : descreverLugar(i),
        fazer: usar(i.id),
      }));
    if (
      q &&
      ![...itens.values()].some(
        (i) => i.tipo === "nota" && normalizar(i.titulo) === q,
      )
    )
      achadas.push({
        chave: "nova",
        nome: t("Criar a nota “{0}”", g.consulta.trim()),
        fazer: () =>
          usar(
            criar("nota", g.consulta.trim(), notaVazia(g.consulta.trim())).id,
          )(),
      });
    return achadas;
  };
  const opcoes = achar();
  useAoMudar(`${g?.tipo} ${g?.consulta}`, () => setAtual(0));
  const executar = (o?: Opcao) => {
    menus.mudar({ sugestao: null });
    o?.fazer();
  };
  // Quem lê as teclas é o editor, que conhece só a sugestão aberta.
  useLayoutEffect(() => {
    const aberta = menus.ler().sugestao;
    if (!aberta) return;
    aberta.tecla = (e) => {
      if (!opcoes.length) return false;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        setAtual(
          (i) =>
            (i + (e.key === "ArrowDown" ? 1 : opcoes.length - 1)) %
            opcoes.length,
        );
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        executar(opcoes[Math.min(atual, opcoes.length - 1)]);
        return true;
      }
      return false;
    };
  });
  useLayoutEffect(() => {
    lista.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [atual]);
  if (
    !g ||
    !ed ||
    !opcoes.length ||
    ed.vista.isDestroyed ||
    g.de > ed.vista.state.doc.content.size
  )
    return null;
  const c = ed.vista.coordsAtPos(g.de),
    alto = Math.min(320, opcoes.length * 32 + 10),
    acima = c.bottom + alto + 12 > innerHeight;
  return (
    <div
      className="flutuante sugestoes"
      ref={lista}
      role="listbox"
      aria-label={t("Sugestões")}
      style={{
        left: Math.min(c.left, innerWidth - 330),
        ...(acima
          ? { bottom: innerHeight - c.top + 6 }
          : { top: c.bottom + 6 }),
      }}
      onMouseDown={manterFoco}
    >
      {opcoes.map((o, i) => (
        <div
          key={o.chave}
          role="option"
          aria-selected={i === atual}
          onMouseMove={() => setAtual(i)}
          onClick={() => executar(o)}
        >
          <span className="com-icone">
            <IconeDaOpcao nome={o.nome} />
            {o.nome}
          </span>
          {o.dica && <kbd>{o.dica}</kbd>}
        </div>
      ))}
    </div>
  );
}

/** Numa linha vazia, a fórmula fica sozinha. No meio de um texto, entra na frase. */
export function inserirFormula(
  ed: EditorVivo,
  preparar?: (tr: Transaction) => void,
) {
  const { tr } = ed.vista.state;
  preparar?.(tr);
  const { $from } = tr.selection;
  if (
    !$from.parent.content.size ||
    !$from.parent.type.contentMatch.matchType(n.formula)
  ) {
    const novo = n.equacao.create();
    ed.inserirBloco(novo, { preparar });
    return abrirCampoDe(novo);
  }
  const novo = n.formula.create();
  ed.vista.dispatch(iniciarPasso(tr.replaceSelectionWith(novo, false)));
  abrirCampoDe(novo);
}

// ---------- opções de um bloco ----------
const FORMAS: [forma: Forma, nome: string][] = [
  ["texto", t("Texto")],
  ["titulo", t("Título 1")],
  ["subtitulo", t("Título 2")],
  ["titulo3", t("Título 3")],
  ["lista", t("Lista com marcadores")],
  ["numerada", t("Lista numerada")],
  ["tarefas", t("Lista de tarefas")],
  ["citacao", t("Citação")],
  ["destaque", t("Callout")],
  ["codigo", t("Código")],
];
export function MenuDoBloco() {
  const { bloco } = menus.useEstado(),
    caixa = useRef<HTMLDivElement>(null);
  // O menu fica inteiro na tela, qualquer que seja o tamanho dele.
  useLayoutEffect(() => {
    const c = caixa.current;
    if (bloco && c)
      Object.assign(c.style, {
        left: `${Math.max(8, Math.min(bloco.x, innerWidth - c.offsetWidth - 8))}px`,
        top: `${Math.max(8, Math.min(bloco.y, innerHeight - c.offsetHeight - 8))}px`,
      });
  }, [bloco]);
  useEffect(() => {
    if (!bloco) return;
    const fora = (e: PointerEvent) => {
      if (
        !caixa.current?.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest?.(".alca")
      )
        menus.mudar({ bloco: null });
    };
    const sair = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        menus.mudar({ bloco: null });
        bloco.editor.vista.focus();
      }
    };
    addEventListener("pointerdown", fora, true);
    addEventListener("keydown", sair, true);
    caixa.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      removeEventListener("pointerdown", fora, true);
      removeEventListener("keydown", sair, true);
    };
  }, [bloco]);
  if (!bloco || bloco.editor.vista.isDestroyed) return null;
  const { editor: ed, pos } = bloco,
    no = ed.vista.state.doc.nodeAt(pos);
  if (!no) return null;
  const item = no.type === n.material ? itens.get(no.attrs.id) : undefined,
    titulo = no.type === n.heading,
    m = instante(),
    aoLado = no.type === n.tabela ? t("Duas colunas") : t("Adicionar coluna");
  // Com vários blocos escolhidos, e este entre eles, as opções valem para todos. Um título fechado leva a seção.
  const grupo = grupoDe(ed.vista.state, pos),
    nos = blocosDoGrupo(ed.vista.state.doc, grupo),
    fechado =
      nos.length > 1 &&
      titulo &&
      no.attrs.fechado &&
      grupo.de === pos &&
      faixaDaSecao(ed.vista.state, pos).ate >= grupo.ate,
    varios = nos.length > 1 && !fechado;
  const fazer = (f: () => void) => () => {
    menus.mudar({ bloco: null });
    f();
    if (!ed.vista.isDestroyed) ed.vista.focus();
  };
  const umTexto = nos.every(
      (f) => !f.isAtom && f.type !== n.tabela && f.type !== n.colunas,
    ),
    daLista = nos[0]?.type === n.list_item,
    emOutra = (forma: Forma) =>
      transformar(
        ed.vista.state.tr,
        fechado ? { de: pos, ate: pos + no.nodeSize } : grupo,
        forma,
      ),
    formas = umTexto ? FORMAS.filter(([f]) => emOutra(f)) : [];
  const mudarForma = (forma: Forma) =>
    fazer(() => {
      const tr = emOutra(forma);
      if (tr) ed.vista.dispatch(tr);
    });
  const ligarEste = () => {
    const { doc, tr } = ed.vista.state;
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
  };
  const mover = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const bs = [
        ...caixa.current!.querySelectorAll<HTMLElement>("[role=menuitem]"),
      ],
      i = bs.indexOf(document.activeElement as HTMLElement);
    bs[(i + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length].focus();
  };
  return (
    <div
      className="flutuante menu"
      role="menu"
      ref={caixa}
      style={{ left: bloco.x, top: bloco.y }}
      onKeyDown={mover}
    >
      {no.type === n.consulta && (
        <OpcoesDaConsulta key={pos} ed={ed} pos={pos} />
      )}
      {item?.tipo === "nota" && (
        <>
          <button
            role="menuitem"
            onClick={fazer(() =>
              acoes.abrir(item.id, {
                como: "lado",
                origem: ed.pagina.raiz?.id,
              }),
            )}
          >
            <IconeDaOpcao nome={t("Abrir ao lado")} />
            {t("Abrir ao lado")}
          </button>
          <button role="menuitem" onClick={fazer(() => trocarPorLink(ed, pos))}>
            <IconeDaOpcao nome={t("Converter em link")} />
            {t("Converter em link")}
          </button>
        </>
      )}
      {no.type === n.citacao && !varios && (
        <div className="cores-do-bloco" role="group" aria-label={t("Cor")}>
          {[null, ...CORES].map((c) => (
            <button
              key={c?.hex ?? ""}
              type="button"
              role="menuitemradio"
              aria-checked={no.attrs.cor === (c?.hex ?? null)}
              aria-label={c?.nome ?? t("Sem cor")}
              title={c?.nome ?? t("Sem cor")}
              style={c ? { background: `var(${c.variavel})` } : undefined}
              onClick={fazer(() =>
                ed.vista.dispatch(
                  iniciarPasso(
                    ed.vista.state.tr.setNodeAttribute(
                      pos,
                      "cor",
                      c?.hex ?? null,
                    ),
                  ),
                ),
              )}
            >
              {!c && <Icone nome="fechar" tamanho={14} />}
            </button>
          ))}
        </div>
      )}
      {!!formas.length && (
        <Submenu nome={t("Transformar em")}>
          {formas.map(([f, nome]) => (
            <button
              key={f}
              type="button"
              role="menuitem"
              onClick={mudarForma(f)}
            >
              <IconeDaOpcao nome={nome} />
              {nome}
            </button>
          ))}
        </Submenu>
      )}
      {no.type === n.espaco && (
        <button
          role="menuitem"
          onClick={fazer(() => menus.mudar({ quadro: { editor: ed, pos } }))}
        >
          <IconeDaOpcao nome={t("Abrir no Excalidraw")} />
          {t("Abrir no Excalidraw")}
        </button>
      )}
      {no.type === n.interativo && !varios && (
        <>
          <button
            role="menuitem"
            onClick={() =>
              menus.mudar({ bloco: null, quadro: { editor: ed, pos } })
            }
          >
            <IconeDaOpcao nome={t("Editar bloco interativo")} />
            {t("Editar bloco interativo")}
          </button>
          <button
            role="menuitem"
            onClick={fazer(() =>
              ed.vista.nodeDOM(pos)?.dispatchEvent(new Event("reiniciar")),
            )}
          >
            <IconeDaOpcao nome={t("Reiniciar")} />
            {t("Reiniciar")}
          </button>
          {no.attrs.fixa && (
            <button
              role="menuitem"
              onClick={fazer(() => {
                ed.vista.dispatch(
                  iniciarPasso(
                    ed.vista.state.tr.setNodeAttribute(pos, "fixa", false),
                  ),
                );
              })}
            >
              <IconeDaOpcao nome={t("Altura automática")} />
              {t("Altura automática")}
            </button>
          )}
        </>
      )}
      {no.type === n.equacao && !varios && (
        <button
          role="menuitem"
          onClick={() =>
            menus.mudar({ bloco: null, formula: { editor: ed, pos } })
          }
        >
          <IconeDaOpcao nome={t("Editar fórmula")} />
          {t("Editar fórmula")}
        </button>
      )}
      {(varios || (item?.tipo !== "nota" && no.type !== n.consulta)) && (
        <button
          role="menuitem"
          onClick={fazer(() =>
            extrair(ed, pos, varios || daLista ? grupo : undefined),
          )}
        >
          <IconeDaOpcao
            nome={
              titulo && !varios
                ? t("Extrair seção para nova nota")
                : t("Extrair para nova nota")
            }
          />
          {titulo && !varios
            ? t("Extrair seção para nova nota")
            : t("Extrair para nova nota")}
        </button>
      )}
      {m && item?.id !== m.audio && item?.tipo !== "nota" && (
        <button role="menuitem" onClick={fazer(ligarEste)}>
          <IconeDaOpcao nome={t("Marcar tempo")} />
          {t("Marcar tempo")} {formatarInstante(m.t)}
        </button>
      )}
      {no.type === n.dobra ? (
        <button
          role="menuitem"
          onClick={fazer(() =>
            ed.vista.dispatch(desfazerDobra(ed.vista.state.tr, pos)),
          )}
        >
          <IconeDaOpcao nome={t("Remover bloco recolhível")} />
          {t("Remover bloco recolhível")}
        </button>
      ) : (
        !daLista && (
          <button
            role="menuitem"
            onClick={fazer(() => {
              const { tr } = ed.vista.state;
              if (titulo && !varios) {
                const { de, ate } = faixaDaSecao(ed.vista.state, pos);
                ed.vista.dispatch(recolherSecao(tr, de, ate));
              } else if (varios) criarDobra(ed.vista.state, ed.vista.dispatch);
              else ed.vista.dispatch(dobrarBloco(tr, pos));
            })}
          >
            <IconeDaOpcao nome={t("Transformar em bloco recolhível")} />
            {t("Transformar em bloco recolhível")}
          </button>
        )
      )}
      {!varios && podeTerColunas(ed.vista.state, pos) && (
        <button
          role="menuitem"
          onClick={fazer(() => colocarLadoALado(ed.vista, pos))}
        >
          <IconeDaOpcao nome={aoLado} />
          {aoLado}
        </button>
      )}
      <button
        role="menuitem"
        onClick={fazer(() => {
          const copias = nos.map(
            (f) =>
              renovarTracos(ed.fatiaDe(f), comNovosIds, novoId).content
                .firstChild!,
          );
          ed.vista.dispatch(
            iniciarPasso(ed.vista.state.tr.insert(grupo.ate, copias)).setMeta(
              "deslizar",
              true,
            ),
          );
        })}
      >
        <IconeDaOpcao nome={t("Duplicar")} />
        {t("Duplicar")}
      </button>
      <button
        role="menuitem"
        onClick={fazer(() =>
          ed.vista.dispatch(
            iniciarPasso(retirarGrupo(ed.vista.state.tr, grupo)).setMeta(
              "deslizar",
              true,
            ),
          ),
        )}
      >
        <IconeDaOpcao nome={t("Excluir")} />
        {varios ? t("Excluir {0} blocos", nos.length) : t("Excluir")}
      </button>
    </div>
  );
}

// ---------- barra ----------
export const FERRAMENTAS: {
  nome: Ferramenta;
  texto: string;
  atalho?: string;
}[] = [
  { nome: "escrever", texto: t("Selecionar"), atalho: "Esc" },
  { nome: "caneta", texto: t("Caneta"), atalho: "Alt+C" },
  { nome: "marca", texto: t("Marca-texto"), atalho: "Alt+M" },
  { nome: "linha", texto: t("Linha") },
  { nome: "seta", texto: t("Seta"), atalho: "Alt+S" },
  { nome: "retangulo", texto: t("Retângulo") },
  { nome: "elipse", texto: t("Elipse") },
  { nome: "texto", texto: t("Caixa de texto"), atalho: "Alt+X" },
  { nome: "borracha", texto: t("Borracha"), atalho: "Alt+B" },
];
export const alternarGravacao = () => {
  if (som.ler().gravando) return pararGravacao();
  const { editor } = foco.ler();
  if (editor && !editor.vista.isDestroyed) void editor.gravar();
  else avisarUsuario(t("Clique antes no ponto da nota em que quer gravar."));
};
export function BarraDeFerramentas() {
  const { ferramenta, cor, corMarca } = ferramentaAtiva.useEstado(),
    { editor } = foco.useEstado(),
    s = som.useEstado(),
    { quadro } = menus.useEstado();
  const visivel = useVisivel(),
    { ferramentas } = preferencias.useEstado();
  const selecao =
    editor && !editor.vista.isDestroyed ? editor.vista.state.selection : null;
  // As cores mostram a do que está escolhido; sem escolha, a da ferramenta.
  const doTraco =
      ferramenta === "escrever" && selecao instanceof SelecaoDeTracos
        ? selecao.tracos()[0]?.strokeColor
        : null,
    corAtual = doTraco ?? (ferramenta === "marca" ? corMarca : cor);
  const usar = (f: Ferramenta) => {
    if (
      f === "marca" &&
      editor &&
      selecao instanceof TextSelection &&
      !selecao.empty
    )
      return alternarRealce(editor, selecao.from, selecao.to, corMarca);
    escolherFerramenta(ferramenta === f ? "escrever" : f);
  };
  // Na tela cheia do Excalidraw ficam só os controles do som, para dar para parar uma gravação.
  if (quadro)
    return s.audio && itens.has(s.audio) ? (
      <div className="barras no-quadro" onMouseDown={manterFoco}>
        <Tocador audio={s.audio} editor={editor} semLigar parar />
      </div>
    ) : null;
  // Sem nenhuma ferramenta de desenho, o botão de selecionar não teria o que desligar.
  const desenho = FERRAMENTAS.filter(
      (f) => f.nome === "escrever" || visivel(f.nome),
    ),
    arquivos = visivel("gravar") || visivel("inserir"),
    temBarra =
      ferramentas && (desenho.length > 1 || visivel("cores") || arquivos),
    temSom = !!s.audio && itens.has(s.audio);
  if (!temBarra && !temSom) return null;
  return (
    <div
      className="barras"
      onMouseDown={manterFoco}
      onContextMenu={menuDaBarra("ferramentas")}
    >
      {temBarra && (
        <div
          className="barra"
          role="toolbar"
          aria-label={t("Ferramentas da página")}
        >
          {desenho.length > 1 && (
            <div className="grupo">
              {desenho.map((f) => (
                <button
                  key={f.nome}
                  type="button"
                  aria-pressed={ferramenta === f.nome}
                  aria-label={f.texto}
                  title={f.atalho ? `${f.texto} (${f.atalho})` : f.texto}
                  onClick={() => usar(f.nome)}
                >
                  <Icone nome={f.nome} />
                </button>
              ))}
            </div>
          )}
          {visivel("cores") && (
            <div className="grupo cores">
              {CORES.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  aria-pressed={corAtual === c.hex}
                  aria-label={c.nome}
                  title={c.nome}
                  onClick={() => aplicarCor(editor, c.hex)}
                >
                  <span style={{ background: corNaTela(c.hex) }} />
                </button>
              ))}
            </div>
          )}
          {arquivos && (
            <div className="grupo">
              {visivel("gravar") && (
                <button
                  type="button"
                  data-nome={s.gravando ? t("Parar") : t("Gravar")}
                  className={`gravar${s.gravando ? " ligado" : ""}`}
                  aria-pressed={s.gravando}
                  aria-label={
                    s.gravando ? t("Parar gravação") : t("Gravar áudio")
                  }
                  title={
                    s.gravando
                      ? comTecla(t("Parar gravação (Alt+G)"))
                      : comTecla(t("Gravar áudio (Alt+G)"))
                  }
                  onClick={alternarGravacao}
                >
                  <Icone nome={s.gravando ? "parar" : "gravar"} />
                </button>
              )}
              {visivel("inserir") && (
                <button
                  type="button"
                  aria-label={t("Inserir áudio ou imagem")}
                  title={t("Inserir áudio ou imagem")}
                  onClick={() => {
                    if (editor)
                      escolherArquivos((f) => editor.inserirArquivos(f));
                    else
                      avisarUsuario(
                        t(
                          "Clique antes no ponto da nota em que quer inserir o arquivo.",
                        ),
                      );
                  }}
                >
                  <Icone nome="arquivo" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {s.audio && itens.has(s.audio) && (
        <Tocador
          audio={s.audio}
          editor={editor}
          parar={!temBarra || !visivel("gravar")}
        />
      )}
    </div>
  );
}

/** O áudio em uso, ao alcance mesmo quando o bloco dele está fora da vista. "parar" é para quando o botão de gravar, que também para, não está na tela. */
function Tocador({
  audio,
  editor,
  semLigar = false,
  parar,
}: {
  audio: string;
  editor: EditorVivo | null;
  semLigar?: boolean;
  parar: boolean;
}) {
  const s = som.useEstado(),
    trilho = useRef<HTMLDivElement>(null),
    ponto = useRef<HTMLDivElement>(null),
    tempo = useRef<HTMLSpanElement>(null),
    [alvo, setAlvo] = useState<string | null>(null);
  foco.useEstado();
  useEffect(() => {
    const mover = () => {
      const d = duracaoDe(audio),
        t = posicao(audio),
        m = instante();
      if (ponto.current)
        ponto.current.style.width = som.ler().gravando
          ? "100%"
          : `${d ? (t / d) * 100 : 0}%`;
      if (tempo.current) tempo.current.textContent = formatarTempo(t);
      setAlvo(
        m
          ? m.fim
            ? `${formatarInstante(m.t)}–${formatarInstante(m.fim)}`
            : formatarInstante(m.t)
          : null,
      );
    };
    mover();
    ouvintesDoTempo.add(mover);
    return () => {
      ouvintesDoTempo.delete(mover);
    };
  }, [audio, s.laco, s.tocando, s.gravando]);
  const ir = (x: number) => {
    const r = trilho.current!.getBoundingClientRect();
    irAoInstante(
      audio,
      Math.max(0, Math.min(1, (x - r.left) / r.width)) * duracaoDe(audio),
    );
  };
  const baixar = (e: React.PointerEvent) => {
    if (s.gravando) return;
    e.preventDefault();
    ir(e.clientX);
    const mover = (m: PointerEvent) => ir(m.clientX),
      soltar = () => {
        removeEventListener("pointermove", mover);
        removeEventListener("pointerup", soltar);
      };
    addEventListener("pointermove", mover);
    addEventListener("pointerup", soltar);
  };
  const vivo = editor && !editor.vista.isDestroyed ? editor : null,
    outros = vivo?.pagina.audios() ?? [],
    m = instante(),
    alvoAtual = m && vivo?.alvoDaLigacao();
  const ligado =
    !!m &&
    !!alvoAtual &&
    ligadosNaSelecao(alvoAtual.estado).some(
      (x) =>
        x.audio === m.audio && Math.abs(x.t - m.t) < 0.06 && x.fim === m.fim,
    );
  const mascara = s.gravando
    ? undefined
    : mascaraDaOnda(itens.get(audio)?.conteudo.picos, 72);
  return (
    <div className="barra tocador" role="toolbar" aria-label={t("Áudio")}>
      {s.gravando && parar && (
        <button
          type="button"
          data-nome={t("Parar")}
          className="gravar ligado"
          aria-label={t("Parar gravação")}
          title={comTecla(t("Parar gravação (Alt+G)"))}
          onClick={pararGravacao}
        >
          <Icone nome="parar" />
        </button>
      )}
      {!s.gravando && (
        <>
          <button
            type="button"
            className="recuar"
            aria-label={t("Voltar 3 segundos")}
            title={comTecla(t("Voltar 3 segundos (Alt+R)"))}
            onClick={() => recuar(3)}
          >
            −3s
          </button>
          <button
            type="button"
            className="principal"
            aria-label={s.tocando ? t("Pausar") : t("Reproduzir")}
            title={`${s.tocando ? t("Pausar") : t("Reproduzir")} (Alt+T)`}
            onClick={() => alternar(audio)}
          >
            <Icone nome={s.tocando ? "pausar" : "tocar"} />
          </button>
        </>
      )}
      {outros.length > 1 && !s.gravando && (
        <button
          type="button"
          aria-label={t("Próxima gravação da nota")}
          title={comTecla(t("Próxima gravação da nota (Alt+A)"))}
          onClick={() => tocarProximaGravacao(outros)}
        >
          <Icone nome="trocar" tamanho={18} />
        </button>
      )}
      <div
        className="trilho"
        ref={trilho}
        onPointerDown={baixar}
        title={itens.get(audio)?.titulo}
        style={{ maskImage: mascara, WebkitMaskImage: mascara }}
      >
        <div ref={ponto} />
      </div>
      <span className="tempo" ref={tempo} />
      {!s.gravando && !semLigar && !outros.includes(audio) && (
        <span className="de-fora" title={itens.get(audio)?.titulo}>
          {itens.get(audio)?.titulo}
        </span>
      )}
      {!semLigar && (
        <button
          type="button"
          className="ligar"
          disabled={!alvo}
          aria-pressed={ligado}
          title={comTecla(t("Marcar este tempo do áudio na seleção (Ctrl+J)"))}
          onClick={() => editor?.ligarAgora()}
        >
          <Icone nome="ligar" tamanho={18} />
          {ligado
            ? t("Remover marcação de tempo")
            : alvo
              ? t("Marcar {0}", alvo)
              : t("Marcar tempo")}
        </button>
      )}
    </div>
  );
}
