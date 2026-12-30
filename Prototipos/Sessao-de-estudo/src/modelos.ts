// Notas feitas a partir de um modelo, e a nota que serve de início de cada espaço.
import { t } from "./idiomas";
import { Fragment, Node, Slice } from "prosemirror-model";
import { acoes, avisarUsuario } from "./acoes";
import {
  ajustarEstudo,
  criar,
  estaNaPasta,
  estudo,
  estudos,
  garantirInicio,
  ehInicioSemPasta,
  itens,
  lugares,
  definirDadosDaNota,
  modeloDeInicio,
  modeloDePasta,
  mudarEstudo,
  nomeDaPasta,
  notaVazia,
  novoId,
  pastaDaNotaAberta,
  type Item,
} from "./acervo";
import { destinoDaNotaNova } from "./biblioteca";
import type { EditorVivo } from "./editor";
import { esquema, renovarTracos } from "./esquema";
import { copiaDe } from "./extrair";
import { menus } from "./menus";
import {
  perguntasEm,
  preencher,
  preencherTexto,
  type Situacao,
} from "./variaveis-do-modelo";
import { definirPropriedades } from "./propriedades";
import { comNovosIds } from "./desenho";
import {
  gravarAlteradas,
  descartarInicio,
  iniciarPasso,
  registrarAcao,
  trocarConteudo,
} from "./documentos";

export interface Modelo {
  nome: string;
  /** Quando é uma nota, e não um dos que vêm prontos. */ id?: string;
  fazer: (pasta: string, aoCriar: (id: string) => void) => void;
}
export const notasModelo = () =>
  [...itens.values()]
    .filter((i) => i.tipo === "nota" && i.modelo)
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
const prepararConteudo = (conteudo: any, titulo: string, pasta: string) =>
  copiaDe(conteudo, titulo, { [estudo().id]: pasta });
export const criarPaginaDaPasta = (pasta: string) =>
  prepararConteudo(modeloDePasta(), nomeDaPasta(pasta), pasta);
/** Os dois que vêm prontos e as notas marcadas como modelo. */
export function modelos(daPasta: boolean): Modelo[] {
  return [
    ...(daPasta
      ? [
          {
            nome: t("Página da pasta"),
            fazer: (p: string, criada: (id: string) => void) => {
              const id = criarPaginaDaPasta(p);
              if (id) criada(id);
            },
          },
        ]
      : []),
    ...notasModelo().map((i) => ({
      nome: i.titulo || t("Sem título"),
      id: i.id,
      fazer: (p: string, criada: (id: string) => void) =>
        criarDoModelo(i.id, p, criada),
    })),
    {
      nome: t("Página inicial"),
      fazer: (p: string, criada: (id: string) => void) => {
        const id = prepararConteudo(
          modeloDeInicio(),
          p ? nomeDaPasta(p) : "",
          p,
        );
        if (id) criada(id);
      },
    },
  ];
}
/** Pergunta o que o modelo quer saber. Se ele não pergunta nada, segue direto. */
function perguntarEContinuar(
  nome: string,
  partes: unknown[],
  { titulo, pedirTitulo }: { titulo: string; pedirTitulo: boolean },
  seguir: (s: Pick<Situacao, "titulo" | "respostas">) => void,
) {
  const { perguntas, usaTitulo } = perguntasEm(...partes),
    doTitulo = t("Título"),
    pede = pedirTitulo && usaTitulo;
  if (!perguntas.length && !pede) return seguir({ titulo, respostas: {} });
  menus.mudar({
    perguntas: {
      nome,
      perguntas: [
        ...(pede ? [{ nome: doTitulo, opcoes: [] }] : []),
        ...perguntas,
      ],
      pronto: (respostas) =>
        seguir({
          titulo: pede ? (respostas[doTitulo] ?? "") : titulo,
          respostas,
        }),
    },
  });
}
/** Faz uma nota a partir de outra. O modelo pode dizer em que pasta ela nasce e que título tem. */
function criarDoModelo(
  id: string,
  pasta: string,
  aoCriar: (id: string) => void,
) {
  gravarAlteradas();
  const m = itens.get(id);
  if (!m) return;
  const doTitulo = m.doModelo?.titulo?.trim() ?? "",
    onde = m.doModelo?.pasta ?? pasta;
  perguntarEContinuar(
    m.titulo,
    [m.conteudo.content.slice(1), m.propriedades ?? {}, doTitulo],
    { titulo: "", pedirTitulo: !doTitulo },
    ({ titulo, respostas }) => {
      const s: Situacao = { titulo, pasta: onde, respostas };
      if (doTitulo)
        s.titulo = preencherTexto(doTitulo, s).replace(/\s+/g, " ").trim();
      const nova = prepararConteudo(preencher(m.conteudo, s), s.titulo, onde);
      if (!nova) return;
      if (m.propriedades || m.icone)
        definirDadosDaNota(nova, {
          propriedades: m.propriedades && preencher(m.propriedades, s),
          icone: m.icone,
        });
      aoCriar(nova);
    },
  );
}
export function usarModelo(m: Modelo, pasta: string) {
  m.fazer(pasta, (id) => acoes.abrir(id, { como: destinoDaNotaNova() }));
}
/** O modelo das notas novas de uma pasta. Vale também para as que estão dentro dela. */
export function modeloDaPasta(pasta: string, e = estudo()): Item | undefined {
  const da = Object.keys(e.modeloDe ?? {})
    .filter(
      (p) =>
        (p === "" ? pasta === "" : estaNaPasta(pasta, p)) &&
        itens.get(e.modeloDe![p])?.modelo,
    )
    .sort((a, b) => b.length - a.length)[0];
  return da === undefined ? undefined : itens.get(e.modeloDe![da]);
}
export function definirModeloDaPasta(pasta: string, id: string | undefined) {
  const { [pasta]: _, ...resto } = estudo().modeloDe ?? {};
  mudarEstudo({ modeloDe: id ? { ...resto, [pasta]: id } : resto });
}
/** Uma nota nova numa pasta, com o modelo dela se houver. Antes de criar, o modelo ainda pode perguntar algo. */
export function criarNotaNaPasta(
  pasta: string | undefined,
  aoCriar: (id: string) => void,
) {
  const onde = pasta ?? pastaDaNotaAberta(),
    m = modeloDaPasta(onde);
  if (m) criarDoModelo(m.id, onde, aoCriar);
  else
    aoCriar(
      criar("nota", t("Sem título"), notaVazia(), { [estudo().id]: onde }).id,
    );
}
/** Põe o que há num modelo no ponto da nota em que se está. As propriedades que ela já tem ficam como estão. */
export function inserirModelo(
  ed: EditorVivo,
  id: string,
  preparar?: { de: number; ate: number },
) {
  gravarAlteradas();
  const m = itens.get(id),
    nota = itens.get(ed.id);
  if (!m || !nota) return;
  if (preparar)
    ed.vista.dispatch(ed.vista.state.tr.delete(preparar.de, preparar.ate));
  perguntarEContinuar(
    m.titulo,
    [m.conteudo.content.slice(1), m.propriedades ?? {}],
    { titulo: nota.titulo, pedirTitulo: false },
    ({ titulo, respostas }) => {
      if (ed.vista.isDestroyed) return;
      const s: Situacao = {
        titulo,
        pasta: lugares(nota)[estudo().id] ?? "",
        respostas,
      };
      let corpo: Fragment;
      try {
        corpo = renovarTracos(
          new Slice(
            Node.fromJSON(esquema, preencher(m.conteudo, s)).content,
            0,
            0,
          ),
          comNovosIds,
          novoId,
        ).content;
      } catch (e) {
        console.error(e);
        return avisarUsuario(t("Não foi possível usar este modelo."));
      }
      corpo = corpo.cut(corpo.firstChild!.nodeSize);
      const ultimo = corpo.lastChild;
      if (
        corpo.childCount > 1 &&
        ultimo?.type === esquema.nodes.paragraph &&
        !ultimo.content.size
      )
        corpo = corpo.cut(0, corpo.size - 2);
      const { tr, selection } = ed.vista.state,
        { $from } = selection;
      let d = $from.parent.isTextblock ? $from.depth : 0;
      // Sobe até um lugar em que tudo caiba, como fora de uma lista.
      for (
        ;
        d > 1 &&
        !$from
          .node(d - 1)
          .canReplace($from.indexAfter(d - 1), $from.indexAfter(d - 1), corpo);
        d--
      );
      const vazia =
          d === $from.depth &&
          $from.parent.type === esquema.nodes.paragraph &&
          !$from.parent.content.size &&
          $from.node(d - 1).type !== esquema.nodes.list_item,
        de = d
          ? vazia
            ? $from.before(d)
            : $from.after(d)
          : Math.max(selection.to, tr.doc.firstChild!.nodeSize);
      tr.replaceWith(de, vazia ? $from.after(d) : de, corpo);
      ed.vista.dispatch(iniciarPasso(tr).scrollIntoView());
      ed.vista.focus();
      if (m.propriedades)
        definirPropriedades(ed.id, {
          ...preencher(m.propriedades, s),
          ...itens.get(ed.id)?.propriedades,
        });
    },
  );
}

/** Troca a nota que serve de início. O início anterior, se não estava em pasta nenhuma, vira uma nota comum, ou some se nunca foi mexido. */
export function usarComoInicio(id: string | undefined) {
  const e = estudo(),
    antes = e.inicio !== undefined ? itens.get(e.inicio) : undefined;
  let trazer = () => {};
  const aplicarInicio = () => {
    trazer = () => {};
    if (antes && antes.id !== id && ehInicioSemPasta(antes))
      trazer = descartarInicio(antes.id, e.id);
    ajustarEstudo(e.id, { inicio: id });
  };
  aplicarInicio();
  /** O início que ocupou o lugar enquanto isso. Refazer o põe de volta. */
  let retomar = () => {};
  registrarAcao(
    () => {
      const agora = estudos.find((x) => x.id === e.id)?.inicio,
        i = agora !== undefined && itens.get(agora);
      trazer();
      ajustarEstudo(e.id, { inicio: antes?.id });
      retomar = () => {};
      if (
        i &&
        i.id !== id &&
        i.id !== antes?.id &&
        !Object.keys(lugares(i)).length
      ) {
        const volta = descartarInicio(i.id, e.id);
        retomar = () => {
          volta();
          ajustarEstudo(e.id, { inicio: i.id });
        };
      }
    },
    () => {
      aplicarInicio();
      retomar();
    },
  );
}
export function restaurarInicio() {
  const e = estudo();
  trocarConteudo(garantirInicio(), modeloDeInicio(e.nome));
  avisarUsuario(
    t("A página inicial voltou ao modelo original. Ctrl+Z desfaz."),
  );
}
