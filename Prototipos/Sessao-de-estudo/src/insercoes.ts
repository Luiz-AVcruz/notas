// O que se insere numa nota, pela barra "/" ou pelo botão direito. Cada coisa tem um nome só nos dois.
import { criarQuadro } from "./quadros";
import { acoes } from "./acoes";
import { wrapIn } from "prosemirror-commands";
import { wrapInList } from "prosemirror-schema-list";
import { Selection, type Command, type Transaction } from "prosemirror-state";
import type { Consulta } from "./acervo";
import { escolherVideos } from "./arquivos";
import { blocoDoCursor, colocarLadoALado, COR_DO_DESTAQUE } from "./blocos";
import { iniciarPasso } from "./documentos";
import type { EditorVivo } from "./editor";
import { inserirInterativo } from "./editor-interativo";
import { esquema } from "./esquema";
import { mudarTipo } from "./extensoes";
import { t } from "./idiomas";
import {
  escolherArquivos,
  inserirFormula,
  transformarEmTarefas,
} from "./interface";
import { colunasNovas } from "./kanban";
import { inserirModelo, notasModelo } from "./modelos";
import { escolherFerramenta } from "./preferencias";
import { criarDobra } from "./recolher";
import { ligado } from "./recursos";
import { naTabela, tabelaNova } from "./tabelas";

const n = esquema.nodes;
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
export interface Insercao {
  chave: string;
  nome: string;
  dica?: string;
  /** Outras palavras que levam a ela na busca. */ outros?: string;
  fazer: () => void;
}
/** Tudo que se pode inserir no lugar do trecho, que é o "/texto" digitado ou nada. */
export function insercoes(
  ed: EditorVivo,
  de: number,
  ate: number,
  comModelos = false,
): Insercao[] {
  const tirar = (tr: Transaction) => {
    tr.delete(de, ate);
  };
  const como = (comando: Command) => () =>
    substituirGatilho(ed, de, ate, comando);
  const reescrever = (texto: string) => () => {
    ed.vista.dispatch(ed.vista.state.tr.insertText(texto, de, ate));
    ed.vista.focus();
  };
  const todas: Insercao[] = [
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
      nome: t("Áudio ou imagem…"),
      outros: t("arquivo foto musica"),
      fazer: () => escolherArquivos((f) => ed.inserirArquivos(f, tirar)),
    },
    {
      chave: "video",
      nome: t("Vídeo…"),
      outros: t("filme aula mp4 youtube assistir"),
      fazer: () => {
        void escolherVideos().then((v) => ed.inserirItens(v, tirar));
      },
    },
    {
      chave: "pdf",
      nome: t("PDF…"),
      outros: t("importar livro apostila documento"),
      fazer: () =>
        escolherArquivos(
          (f) => ed.inserirArquivos(f, tirar),
          ".pdf,application/pdf",
        ),
    },
    {
      chave: "quadro",
      nome: t("Quadro livre"),
      outros: t("criar canvas livre mapa desenho"),
      fazer: () => {
        const { id } = criarQuadro();
        ed.inserirBloco(n.material.create({ id }), { preparar: tirar });
        acoes.abrir(id, { como: "lado", origem: ed.pagina.raiz?.id });
      },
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
      nome: t("Bloco de código"),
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
              ed.inserirBloco(n.kanban.create({ colunas: colunasNovas() }), {
                preparar: tirar,
              }),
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
            fazer: () =>
              ed.inserirBloco(
                n.code_block.create(
                  { linguagem: "mermaid" },
                  esquema.text("graph LR\n  A --> B"),
                ),
                { preparar: tirar, escreverDentro: true },
              ),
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
      fazer: () =>
        ed.inserirBloco(n.regua.create(), {
          preparar: tirar,
          escreverDepois: true,
        }),
    },
    // Só aparecem quando se procura, para a lista não crescer com os modelos.
    ...(comModelos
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
  return todas;
}
