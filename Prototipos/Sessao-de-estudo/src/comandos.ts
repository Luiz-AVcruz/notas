// O que o Ctrl+K sabe fazer além de buscar.
import { t } from "./idiomas";
import { acoes, avisarUsuario } from "./acoes";
import {
  abaAtual,
  abasDe,
  abrirAba,
  mudarAba,
  fecharAba,
  irParaInicio,
  podeReabrir,
  reabrirAba,
} from "./abas";
import {
  estudo,
  estudosEmOrdem,
  itens,
  lugares,
  marcarModelo,
  pastaDaNotaAberta,
  trocarEstudo,
  podeAbrir,
} from "./acervo";
import { alternarFerramentas, alternarStatus } from "./barras";
import { abrirLayout } from "./layouts";
import { mostrarPainel, PAINEIS, buscarNoPainel } from "./paineis";
import { ligado } from "./recursos";
import {
  mostrarNaLateral,
  criarPasta,
  novaNota,
  adicionarPdf,
  novoQuadro,
} from "./biblioteca";
import { favoritar, irParaVizinha, vizinhasNaPasta } from "./pastas";
import { blocoDoCursor, colocarLadoALado } from "./blocos";
import { criarDobra, alternarTudo } from "./recolher";
import { copiarLink, copiarMarkdown } from "./exportar";
import { duplicar } from "./extrair";
import type { EditorVivo } from "./editor";
import { abrirMenuDoEspaco } from "./espacos";
import {
  escolherArquivos,
  alternarGravacao,
  inserirFormula,
} from "./interface";
import { colunasNovas } from "./kanban";
import { inserirModelo, modelos, notasModelo, usarModelo } from "./modelos";
import { esquema } from "./esquema";
import { abrirLocalizar } from "./localizar";
import { visorAtivo, zoomDaPagina } from "./pdf";
import {
  alternarBiblioteca,
  cabeOPainelDireito,
  pedirPainelDireito,
  alternarFoco,
  aparencia,
  PALETAS,
  escolherFerramenta,
  preferencias,
  mudarPreferencias,
  telaCheia,
  trocarTema,
} from "./preferencias";
import { menus } from "./menus";
import { foco } from "./pagina";
import { inserirInterativo } from "./editor-interativo";
import { som } from "./som";
import { iniciarPasso } from "./documentos";

export interface Comando {
  nome: string;
  /** Para o atalho escolhido continuar valendo quando o nome muda com o estado. */ id?: string;
  dica?: string;
  outros?: string;
  /** Não vale para um PDF, que aqui não se muda. */ semPdf?: boolean;
  /** Só aparece quando se procura por ele. */ raro?: boolean;
  fazer: () => void;
}
const comEditor = (f: (ed: EditorVivo) => void) => () => {
  const { editor } = foco.ler();
  if (editor && !editor.vista.isDestroyed) {
    editor.vista.focus();
    f(editor);
  } else avisarUsuario(t("Clique antes no ponto da nota."));
};
export function comandos(): Comando[] {
  const { tema, biblioteca, detalhes, foco: soANota } = aparencia.ler(),
    e = estudo(),
    aberta = e.abertas.filter(podeAbrir)[e.ativa],
    nota = itens.has(aberta) ? aberta : undefined;
  const todos: Comando[] = [
    {
      nome: t("Nova nota"),
      dica: "Ctrl+N",
      outros: t("criar"),
      fazer: () => novaNota(),
    },
    {
      nome: t("Novo quadro"),
      outros: t("criar canvas livre mapa desenho"),
      fazer: () => novoQuadro(),
    },
    {
      nome: t("Adicionar PDF…"),
      outros: t("importar livro apostila documento"),
      fazer: () => adicionarPdf(),
    },
    {
      nome: t("Nova nota a partir de modelo…"),
      outros: t("criar template"),
      fazer: () =>
        menus.mudar({
          lista: {
            vazio: "lista",
            modelo: true,
            x: innerWidth / 2 - 130,
            y: 120,
          },
        }),
    },
    ...notasModelo().map((i) => ({
      nome: t("Nova nota: {0}", i.titulo),
      outros: t("criar template"),
      fazer: () => {
        const m = modelos(false).find((x) => x.id === i.id);
        if (m) usarModelo(m, pastaDaNotaAberta());
      },
    })),
    ...notasModelo()
      .filter((i) => i.id !== nota)
      .map((i) => ({
        nome: t("Inserir modelo: {0}", i.titulo),
        outros: "template",
        raro: true,
        fazer: comEditor((ed) => inserirModelo(ed, i.id)),
      })),
    ...(ligado("captura")
      ? [
          {
            nome: t("Nota rápida"),
            dica: "Ctrl+Shift+N",
            outros: t("anotar entrada inbox quickadd"),
            fazer: () => menus.mudar({ captura: true }),
          },
        ]
      : []),
    {
      nome: t("Nova pasta"),
      dica: "",
      outros: t("criar"),
      fazer: () => criarPasta(),
    },
    {
      nome: som.ler().gravando ? t("Parar gravação") : t("Gravar áudio"),
      dica: "Alt+G",
      outros: t("gravacao microfone voz som"),
      fazer: alternarGravacao,
    },
    {
      nome: t("Inserir áudio ou imagem"),
      outros: t("arquivo foto musica importar"),
      fazer: comEditor((ed) => escolherArquivos((f) => ed.inserirArquivos(f))),
    },
    {
      nome: t("Desenhar"),
      dica: "Alt+C",
      outros: t("caneta riscar"),
      fazer: () => escolherFerramenta("caneta"),
    },
    {
      nome: t("Adicionar coluna"),
      outros: t("duas colunas"),
      fazer: comEditor((ed) => {
        const pos = blocoDoCursor(ed.vista.state);
        if (pos !== null) colocarLadoALado(ed.vista, pos);
      }),
    },
    {
      nome: t("Bloco interativo"),
      outros: t("html simulador animacao llm visual"),
      fazer: comEditor((ed) => inserirInterativo(ed)),
    },
    ...(ligado("kanban")
      ? [
          {
            nome: t("Quadro kanban"),
            outros: t("colunas cartoes tarefas projeto"),
            fazer: comEditor((ed) =>
              ed.inserirBloco(
                esquema.nodes.kanban.create({ colunas: colunasNovas() }),
              ),
            ),
          },
        ]
      : []),
    ...(ligado("formulas")
      ? [
          {
            nome: t("Fórmula"),
            outros: t("equacao latex matematica"),
            fazer: comEditor((ed) => inserirFormula(ed)),
          },
        ]
      : []),
    {
      nome: t("Bloco recolhível"),
      dica: ">>",
      outros: t("recolher dobrar esconder"),
      fazer: comEditor((ed) => {
        criarDobra(ed.vista.state, (t) => ed.vista.dispatch(iniciarPasso(t)));
      }),
    },
    ...(nota
      ? [
          {
            nome: t("Recolher títulos e listas"),
            semPdf: true,
            outros: t("recolher dobrar fechar tudo secoes"),
            fazer: comEditor((ed) =>
              ed.vista.dispatch(alternarTudo(ed.vista.state.tr, false)),
            ),
          },
          {
            nome: t("Expandir títulos e listas"),
            semPdf: true,
            outros: t("expandir abrir tudo secoes"),
            fazer: comEditor((ed) =>
              ed.vista.dispatch(alternarTudo(ed.vista.state.tr, true)),
            ),
          },
          {
            id: "Localizar na nota",
            nome: visorAtivo() ? t("Localizar no PDF") : t("Localizar na nota"),
            dica: "Ctrl+F",
            outros: t("procurar buscar texto"),
            fazer: () => abrirLocalizar(),
          },
          {
            nome: t("Substituir na nota"),
            semPdf: true,
            dica: "Ctrl+H",
            outros: t("trocar localizar"),
            fazer: () => abrirLocalizar(true),
          },
          {
            nome: t("Duplicar nota"),
            semPdf: true,
            outros: t("copia clonar"),
            fazer: () => {
              const nova = duplicar(nota);
              if (nova) acoes.abrir(nova, { como: "aqui" });
            },
          },
          {
            id: "favoritar",
            nome: e.favoritos?.includes(nota)
              ? t("Remover dos favoritos")
              : t("Adicionar aos favoritos"),
            outros: t("fixar estrela"),
            fazer: () => favoritar(nota),
          },
          ...(ligado("versoes")
            ? [
                {
                  nome: t("Histórico de versões"),
                  semPdf: true,
                  outros: t("historico recuperar voltar"),
                  fazer: () => menus.mudar({ versoes: nota }),
                },
              ]
            : []),
          {
            id: "modelo",
            semPdf: true,
            nome: itens.get(nota)!.modelo
              ? t("Deixar de usar como modelo")
              : t("Usar como modelo"),
            outros: "template",
            fazer: () => marcarModelo(nota, !itens.get(nota)?.modelo),
          },
          ...(vizinhasNaPasta(nota)
            ? [
                {
                  nome: t("Próxima nota da pasta"),
                  dica: "Alt+PageDown",
                  outros: t("seguinte avancar aula capitulo"),
                  fazer: () => irParaVizinha(nota, 1),
                },
                {
                  nome: t("Nota anterior da pasta"),
                  dica: "Alt+PageUp",
                  outros: t("voltar aula capitulo"),
                  fazer: () => irParaVizinha(nota, -1),
                },
              ]
            : []),
          {
            id: "Copiar link da nota",
            nome: visorAtivo()
              ? t("Copiar link do PDF")
              : t("Copiar link da nota"),
            outros: t("vinculo endereco"),
            fazer: () => void copiarLink(nota),
          },
          ...(e.id in lugares(itens.get(nota)!)
            ? [
                {
                  nome: t("Mostrar na barra lateral"),
                  outros: t("localizar pasta revelar onde esta"),
                  fazer: () => mostrarNaLateral(nota),
                },
              ]
            : []),
          {
            nome: t("Copiar como Markdown"),
            semPdf: true,
            outros: t("exportar texto"),
            fazer: () => void copiarMarkdown(nota),
          },
          {
            nome: t("Imprimir ou salvar em PDF"),
            semPdf: true,
            dica: "Ctrl+P",
            outros: t("exportar papel"),
            fazer: () => print(),
          },
        ]
      : []),
    { nome: t("Início"), outros: t("recentes gravacoes"), fazer: irParaInicio },
    {
      nome: t("Novo espaço"),
      outros: t("criar"),
      fazer: () => abrirMenuDoEspaco(),
    },
    {
      nome: t("Editar espaço"),
      outros: t("renomear icone cor tema"),
      fazer: () => abrirMenuDoEspaco(e.id),
    },
    { nome: t("Nova aba"), dica: "Ctrl+T", fazer: () => abrirAba() },
    ...(abasDe(estudo()).lista.length > 1
      ? [{ nome: t("Fechar aba"), dica: "Ctrl+W", fazer: () => fecharAba() }]
      : []),
    {
      id: "fixar aba",
      nome: abaAtual().fixa ? t("Desafixar aba") : t("Fixar aba"),
      outros: t("prender alfinete"),
      fazer: () => mudarAba(abasDe(estudo()).atual, { fixa: !abaAtual().fixa }),
    },
    ...(e.abertas.length > 1
      ? [
          {
            id: "empilhar",
            nome: abaAtual().empilhada
              ? t("Páginas lado a lado")
              : t("Empilhar páginas"),
            outros: t("dividir embaixo horizontal"),
            fazer: () =>
              mudarAba(abasDe(estudo()).atual, {
                empilhada: !abaAtual().empilhada,
              }),
          },
        ]
      : []),
    ...(podeReabrir()
      ? [
          {
            nome: t("Reabrir aba fechada"),
            dica: "Ctrl+Shift+T",
            fazer: reabrirAba,
          },
        ]
      : []),
    {
      nome: biblioteca
        ? t("Ocultar barra lateral")
        : t("Mostrar barra lateral"),
      dica: "Ctrl+\\",
      outros: t("lista esquerda"),
      fazer: alternarBiblioteca,
    },
    {
      nome:
        detalhes && cabeOPainelDireito()
          ? t("Ocultar painel direito")
          : t("Mostrar painel direito"),
      dica: "Alt+P",
      outros: t("sumario direita audios citada"),
      fazer: pedirPainelDireito,
    },
    {
      id: "claro ou escuro",
      nome: tema === "escuro" ? t("Usar tema claro") : t("Usar tema escuro"),
      outros: t("aparencia cor"),
      fazer: trocarTema,
    },
    {
      nome: soANota ? t("Sair do modo foco") : t("Modo foco"),
      dica: "Alt+F",
      outros: t("zen so nota esconder"),
      fazer: alternarFoco,
    },
    { nome: t("Tela cheia"), dica: "F11", fazer: telaCheia },
    {
      nome: t("Aumentar zoom"),
      dica: "Ctrl+=",
      outros: t("zoom tamanho letra fonte"),
      fazer: () => zoomDaPagina(1),
    },
    {
      nome: t("Diminuir zoom"),
      dica: "Ctrl+−",
      outros: t("zoom tamanho letra fonte"),
      fazer: () => zoomDaPagina(-1),
    },
    {
      id: "barra de ferramentas",
      nome: preferencias.ler().ferramentas
        ? t("Ocultar barra de ferramentas")
        : t("Mostrar barra de ferramentas"),
      outros: t("desenho gravar embaixo"),
      fazer: alternarFerramentas,
    },
    {
      id: "barra de status",
      nome: preferencias.ler().barraDeStatus
        ? t("Ocultar barra de status")
        : t("Mostrar barra de status"),
      outros: t("palavras caracteres contagem"),
      fazer: alternarStatus,
    },
    {
      nome: t("Buscar nas notas"),
      dica: "Ctrl+Shift+F",
      outros: t("procurar painel todas"),
      fazer: () => buscarNoPainel(),
    },
    ...PAINEIS.filter(
      (x) => x.id !== "busca" && (!x.recurso || ligado(x.recurso)),
    ).map((x) => ({
      nome: t("Painel: {0}", x.nome),
      outros: t("mostrar abrir lateral"),
      fazer: () => mostrarPainel(x.id),
    })),
    ...(ligado("grafo")
      ? [
          {
            nome: t("Abrir o grafo"),
            outros: t("conexoes links mapa rede"),
            fazer: () => menus.mudar({ grafo: true }),
          },
        ]
      : []),
    ...(ligado("layouts")
      ? [
          {
            nome: t("Gerenciar layouts…"),
            outros: t("salvar excluir workspace area de trabalho guardar tela"),
            fazer: () => menus.mudar({ layouts: true }),
          },
          ...(e.layouts ?? []).map((l) => ({
            nome: t("Abrir o layout {0}", l.nome),
            outros: "workspace",
            fazer: () => abrirLayout(l),
          })),
        ]
      : []),
    {
      nome: t("Personalizar barras"),
      outros: t("botoes ocultar mostrar"),
      fazer: () => menus.mudar({ config: "barras" }),
    },
    {
      nome: t("Mudar fonte"),
      outros: t("letra tipografia"),
      fazer: () => menus.mudar({ config: "aparencia" }),
    },
    {
      nome: t("Mudar tema"),
      outros: t("aparencia cor paleta"),
      fazer: () => menus.mudar({ config: "aparencia" }),
    },
    {
      nome: t("Configurações"),
      dica: "Ctrl+,",
      outros: t("preferencias opcoes ajustes"),
      fazer: () => menus.mudar({ config: "geral" }),
    },
    {
      nome: t("Lixeira"),
      outros: t("excluidas apagadas restaurar recuperar"),
      fazer: () => menus.mudar({ lixeira: true }),
    },
    {
      nome: t("Atalhos de teclado"),
      dica: "Ctrl+/",
      outros: t("ajuda"),
      fazer: () => menus.mudar({ config: "atalhos" }),
    },
    ...PALETAS.filter(([id]) => id !== preferencias.ler().paleta).map(
      ([paleta, nome]) => ({
        nome: t("Tema: {0}", nome),
        outros: t("cor aparencia"),
        raro: true,
        fazer: () => mudarPreferencias({ paleta }),
      }),
    ),
    ...estudosEmOrdem()
      .filter((e) => e.id !== estudo().id)
      .map((e) => ({
        nome: t("Ir para o espaço {0}", e.nome),
        outros: t("trocar abrir"),
        fazer: () => trocarEstudo(e.id),
      })),
  ];
  return visorAtivo() ? todos.filter((c) => !c.semPdf) : todos;
}
