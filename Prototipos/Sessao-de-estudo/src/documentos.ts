// Cada nota tem um documento e uma história, que não dependem de onde ela aparece na tela.
// As vistas são janelas para esse documento: guardam o cursor e recebem as mudanças feitas nas outras.
import { t } from "./idiomas";
import {
  closeHistory,
  history,
  redo,
  undo,
  undoDepth,
} from "prosemirror-history";
import { Node } from "prosemirror-model";
import {
  EditorState,
  Selection,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import { avisarUsuario } from "./acoes";
import {
  alterar,
  antesDeGravar,
  avisarLista,
  estudo,
  estudos,
  excluir,
  itens,
  modeloDeInicio,
  mudarEstudo,
  porEm,
} from "./acervo";
import type { EditorVivo } from "./editor";
import { esquema } from "./esquema";
import { deslizarBlocos } from "./animacoes";
import { posicao, som } from "./som";

/** "ordem" é única na janela. Passos com a mesma ordem foram uma ação só, na mesma nota ou em notas diferentes.
 * "volta" diz quando o passo foi desfeito, porque refazer devolve primeiro o que foi desfeito por último. */
interface Passo {
  ordem: number;
  volta?: number;
  gravacao?: string;
  daBiblioteca: boolean;
}
interface Viva {
  mestre: EditorState;
  vistas: Set<EditorVivo>;
  feitos: Passo[];
  refeitos: Passo[];
  fechar: boolean;
  cursorDe?: string;
}

/** "sujas" são as notas a gravar. O valor diz se mudou o que está escrito, ou só o que se vê. */
const vivas = new Map<string, Viva>(),
  sujas = new Map<string, boolean>();
let relogio = 0,
  ordem = 0,
  voltas = 0,
  juntando = 0,
  ultima = "";
/** As notas que uma mesma ação mudou. Ela só se desfaz, ou se refaz, em todas ao mesmo tempo. */
const conjuntas = new Map<number, Set<string>>();

/** Começa um passo de desfazer próprio, em vez de se somar ao que veio logo antes. */
export const passoNovo = (tr: Transaction) => tr.setMeta("passo", true);

export function viva(id: string): Viva {
  let v = vivas.get(id);
  if (!v) {
    const doc = Node.fromJSON(esquema, itens.get(id)!.conteudo);
    doc.check();
    vivas.set(
      id,
      (v = {
        mestre: EditorState.create({ doc, plugins: [history({ depth: 500 })] }),
        vistas: new Set(),
        feitos: [],
        refeitos: [],
        fechar: false,
      }),
    );
  }
  return v;
}
export function registrar(ed: EditorVivo) {
  const v = viva(ed.id);
  v.vistas.add(ed);
  return () => {
    v.vistas.delete(ed);
  };
}
export const vistasDe = (id: string) => [...(vivas.get(id)?.vistas ?? [])];
/** Guarda o cursor de uma nota que sai da tela. No documento mestre, ele acompanha o que mudar nela até voltar. Cada estudo tem o seu ponto. */
export function guardarCursor(id: string, pos: number, estudo: string) {
  const v = viva(id),
    { tr } = v.mestre;
  v.mestre = v.mestre.apply(
    tr.setSelection(Selection.near(tr.doc.resolve(pos))),
  );
  v.cursorDe = estudo;
}
export const cursorGuardado = (id: string, estudo: string) => {
  const v = vivas.get(id);
  return v?.cursorDe === estudo ? v.mestre.selection.to : undefined;
};
/** Em que ponto da nota um áudio ou uma imagem aparece. Nada, se ela só o cita numa ligação. */
export function ondeAparece(nota: string, material: string) {
  let onde: number | undefined;
  try {
    viva(nota).mestre.doc.descendants((no, pos) => {
      if (no.type === esquema.nodes.material && no.attrs.id === material)
        onde ??= pos;
      return onde === undefined;
    });
  } catch {
    /* A nota não pôde ser lida. Quem a abre avisa. */
  }
  return onde;
}

export function descarregar() {
  clearTimeout(relogio);
  relogio = 0;
  for (const [id, escrita] of sujas) {
    const { doc } = vivas.get(id)!.mestre;
    if (itens.has(id))
      alterar(
        id,
        {
          titulo: doc.firstChild!.textContent.trim() || t("Sem título"),
          conteudo: doc.toJSON(),
        },
        !escrita,
      );
  }
  sujas.clear();
}
antesDeGravar.add(descarregar);
function sujar(id: string, escrita = true) {
  sujas.set(id, escrita || !!sujas.get(id));
  relogio ||= window.setTimeout(descarregar, 250);
}

/** Leva os passos às outras vistas da nota. "olhar" diz que só um trecho abriu ou fechou. */
function espalhar(
  v: Viva,
  passos: Transaction["steps"],
  menos: EditorVivo | null,
  comSelecao?: { em: EditorVivo; selecao: Selection },
  olhar = false,
) {
  for (const outra of v.vistas) {
    if (outra === menos) continue;
    const tr = outra.vista.state.tr;
    for (const p of passos) tr.step(p);
    if (comSelecao?.em === outra) {
      tr.setSelection(Selection.fromJSON(tr.doc, comSelecao.selecao.toJSON()));
      // Se volta a escolher um áudio ou um traço, o cursor continua esperando onde estava.
      if (!(comSelecao.selecao instanceof TextSelection))
        tr.setMeta("lembrar", true);
    }
    outra.vista.updateState(
      outra.vista.state.apply(
        tr.setMeta("remota", true).setMeta("olhar", olhar),
      ),
    );
  }
}

const fila: [EditorVivo, Transaction][] = [];
let emCurso = false;
export function aplicar(ed: EditorVivo, tr: Transaction) {
  // Uma mudança pedida enquanto outra está sendo distribuída espera a vez, para as vistas não divergirem.
  if (emCurso) {
    fila.push([ed, tr]);
    return;
  }
  emCurso = true;
  try {
    processar(ed, tr);
    while (fila.length) {
      const [e, t] = fila.shift()!;
      if (!e.vista.isDestroyed && t.before === e.vista.state.doc)
        processar(e, t);
    }
  } finally {
    emCurso = false;
    fila.length = 0;
  }
}
/** O que foi pedido durante um desfazer acontece logo depois dele. */
function escoar() {
  emCurso = false;
  for (const [e, t] of fila.splice(0))
    if (!e.vista.isDestroyed && t.before === e.vista.state.doc) aplicar(e, t);
}
function processar(ed: EditorVivo, tr: Transaction) {
  const { id, vista } = ed,
    antes = vista.state;
  const { state, transactions } = antes.applyTransaction(tr),
    mudancas = transactions.filter((t) => t.docChanged);
  if (mudancas.length) anotar(id, ed, antes.selection, mudancas);
  const deslizar = tr.getMeta("deslizar") ? deslizarBlocos(vista) : undefined;
  vista.updateState(state);
  deslizar?.();
  if (!mudancas.length) return;
  const escrita = mudancas.some((t) => !t.getMeta("olhar"));
  espalhar(
    viva(id),
    mudancas.flatMap((t) => t.steps),
    ed,
    undefined,
    !escrita,
  );
  sujar(id, escrita);
  if (escrita) lembrarParada(ed, tr);
}

function anotar(
  id: string,
  ed: EditorVivo | null,
  selecao: Selection,
  mudancas: readonly Transaction[],
) {
  const v = viva(id),
    quem = `${id}:${ed?.numero}`,
    profundidade = undoDepth(v.mestre);
  v.mestre = v.mestre.apply(
    v.mestre.tr.setSelection(
      Selection.fromJSON(v.mestre.doc, selecao.toJSON()),
    ),
  );
  const proprio = mudancas.some((t) => t.getMeta("passo"));
  let raiz: Transaction | null = null;
  for (const t of mudancas) {
    const c = v.mestre.tr;
    for (const p of t.steps) c.step(p);
    c.setTime(t.time);
    if (t.getMeta("composition") !== undefined)
      c.setMeta("composition", t.getMeta("composition"));
    if (t.getMeta("olhar")) {
      v.mestre = v.mestre.apply(c.setMeta("addToHistory", false));
      continue;
    }
    if (raiz) c.setMeta("appendedTransaction", raiz);
    else {
      raiz = c;
      if (proprio || v.fechar || ultima !== quem || juntando) closeHistory(c);
    }
    v.mestre = v.mestre.apply(c);
  }
  v.fechar = proprio;
  ultima = quem;
  const agora = undoDepth(v.mestre);
  if (agora === profundidade) return;
  conjuntas.get(juntando)?.add(id);
  v.feitos.push({
    ordem: juntando || ++ordem,
    daBiblioteca: !ed,
    gravacao: mudancas.find((t) => t.getMeta("gravacao"))?.getMeta("gravacao"),
  });
  while (v.feitos.length > agora) v.feitos.shift();
  for (const outra of vivas.values()) outra.refeitos = [];
  soltas.refeitos = [];
}
/** Mudanças em mais de uma nota, como levar um bloco de uma para outra, contam como um passo só. */
export function juntar(acao: () => void) {
  passoLongo()(acao);
}
/** Um trabalho demorado, como um desenho em tela cheia: guarda aos poucos, e tudo conta como um passo só. */
export function passoLongo() {
  const meu = ++ordem;
  conjuntas.set(meu, new Set());
  return (acao: () => void) => {
    juntando = meu;
    try {
      acao();
    } finally {
      juntando = 0;
    }
  };
}

/** Ações fora do texto, como tirar algo do acervo, na mesma ordem das outras. */
interface Solta {
  ordem: number;
  volta?: number;
  nota?: string;
  desfazer: () => void;
  refazer: () => void;
}
const soltas: { feitos: Solta[]; refeitos: Solta[] } = {
  feitos: [],
  refeitos: [],
};
export function registrarAcao(
  desfazer: () => void,
  refazer: () => void,
  nota?: string,
) {
  const acao: Solta = { ordem: juntando || ++ordem, desfazer, refazer, nota };
  soltas.feitos.push(acao);
  soltas.refeitos = [];
  for (const v of vivas.values()) v.refeitos = [];
  ultima = "";
  // Para um botão que desfaz só esta ação: ela sai da história, e um Ctrl+Z depois não a repete.
  return () => {
    const i = soltas.feitos.indexOf(acao);
    if (i >= 0) {
      soltas.feitos.splice(i, 1);
      desfazer();
    }
  };
}
/** Muda o título sem abrir a nota. Só mexe nas letras que mudaram, para o que foi riscado nas outras continuar no lugar. */
export function renomearNota(id: string, titulo: string) {
  if (!itens.has(id)) return;
  const v = viva(id),
    antes = v.mestre.doc.firstChild!.textContent;
  let a = 0,
    b = 0;
  while (a < antes.length && a < titulo.length && antes[a] === titulo[a]) a++;
  while (
    b < antes.length - a &&
    b < titulo.length - a &&
    antes.at(-1 - b) === titulo.at(-1 - b)
  )
    b++;
  const tr = v.mestre.tr.insertText(
    titulo.slice(a, titulo.length - b),
    1 + a,
    1 + antes.length - b,
  );
  if (!tr.docChanged) return;
  anotar(id, null, v.mestre.selection, [passoNovo(tr)]);
  espalhar(v, tr.steps, null);
  sujar(id);
  descarregar();
}
/** Muda uma nota de fora dela, esteja aberta ou não. Não entra na história do texto: quem chama registra como desfazer. */
export function mudarPorFora(
  id: string,
  fazer: (tr: Transaction) => void,
): boolean {
  if (!itens.has(id)) return false;
  const v = viva(id),
    { tr } = v.mestre;
  fazer(tr);
  if (!tr.steps.length) return false;
  v.mestre = v.mestre.apply(tr.setMeta("addToHistory", false));
  espalhar(v, tr.steps, null);
  sujar(id);
  descarregar();
  avisarLista();
  return true;
}
/** Marca ou desmarca uma tarefa vista de outra página. Se a nota mudou desde então, vale a de mesmo texto mais perto dali. */
export function marcarTarefa(
  id: string,
  { pos, letras }: { pos: number; letras: string },
  feita: boolean,
) {
  const por = (valor: boolean) =>
    mudarPorFora(id, (tr) => {
      let onde = -1;
      tr.doc.descendants((no, p) => {
        if (
          no.type === esquema.nodes.list_item &&
          no.attrs.feito === !valor &&
          no.firstChild!.textContent === letras &&
          (onde < 0 || Math.abs(p - pos) < Math.abs(onde - pos))
        )
          onde = p;
      });
      if (onde >= 0) tr.setNodeAttribute(onde, "feito", valor);
    });
  if (por(feita))
    registrarAcao(
      () => por(!feita),
      () => por(feita),
    );
}
export const eLarga = (id: string): boolean => {
  try {
    return viva(id).mestre.doc.attrs.larga;
  } catch {
    return false;
  }
};
export function porLargura(id: string, larga: boolean) {
  const por = (valor: boolean) =>
    mudarPorFora(id, (tr) => {
      tr.setDocAttribute("larga", valor);
    });
  if (por(larga))
    registrarAcao(
      () => por(!larga),
      () => por(larga),
    );
}
/** Troca tudo o que há numa nota aberta. É um passo na história dela. */
export function trocarConteudo(id: string, conteudo: any) {
  const [ed] = vistasDe(id);
  if (!ed) return;
  const doc = Node.fromJSON(esquema, conteudo),
    { tr } = ed.vista.state;
  tr.replaceWith(0, tr.doc.content.size, doc.content);
  if (tr.doc.attrs.larga !== doc.attrs.larga)
    tr.setDocAttribute("larga", doc.attrs.larga);
  ed.vista.dispatch(passoNovo(tr));
}
/** Um início sem pasta que deixa de ser o início some, se nunca foi mexido, ou vira uma nota comum do espaço. Devolve como voltar atrás. */
export function dispensarInicio(id: string, espaco: string): () => void {
  descarregar();
  const nome = estudos.find((e) => e.id === espaco)?.nome ?? "";
  let intacto = false;
  try {
    intacto = Node.fromJSON(esquema, itens.get(id)!.conteudo).eq(
      Node.fromJSON(esquema, modeloDeInicio(nome)),
    );
  } catch {
    /* Se não dá para ler, fica como nota. */
  }
  if (intacto) return excluir(id);
  porEm(id, { [espaco]: "" });
  return () => porEm(id, {});
}
/** Se a nota ainda está como nasceu. */
export const intocada = (id: string) => !vivas.get(id)?.feitos.length;

/** Desfaz, ou refaz, a última coisa feita em qualquer uma das notas dadas. Devolve onde mudou. */
export function voltar(
  ids: Iterable<string>,
  refazer: boolean,
  preferida: (id: string) => EditorVivo | undefined,
): { ed: EditorVivo; tr: Transaction } | null {
  const de = refazer ? "refeitos" : "feitos",
    para = refazer ? "feitos" : "refeitos",
    lista = new Set(ids);
  let onde: { ed: EditorVivo; tr: Transaction } | null = null;
  emCurso = true;
  try {
    for (;;) {
      // Renomear pela biblioteca entra na história do texto, mas também se desfaz com a nota fechada.
      const topos: Passo[] = [];
      for (const [id, v] of vivas) {
        const p = v[de].at(-1);
        if (p && (lista.has(id) || p.daBiblioteca)) topos.push(p);
      }
      const vez = (p: Passo | Solta) => (refazer ? p.volta! : p.ordem),
        volta = ++voltas;
      // A extração só volta junto com o texto de origem, e uma cópia pode ter edições mais recentes. Essas esperam a vez na nota delas, sem segurar o resto.
      const naOutra = (s: Solta) => {
        const p = s.nota ? vivas.get(s.nota)?.[de].at(-1) : undefined;
        return !!s.nota && (conjuntas.has(s.ordem) || (!!p && vez(p) > vez(s)));
      };
      const solta = soltas[de]
        .filter((s) => !naOutra(s))
        .reduce<Solta | undefined>(
          (a, b) => (a && vez(a) > vez(b) ? a : b),
          undefined,
        );
      const passar = (s: Solta) => {
        soltas[de].splice(soltas[de].indexOf(s), 1);
        s.volta = volta;
        soltas[para].push(s);
        (refazer ? s.refazer : s.desfazer)();
      };
      if (solta && topos.every((p) => vez(p) < vez(solta))) {
        passar(solta);
        return onde;
      }
      if (!topos.length) return onde;
      const alvo = topos.reduce((a, b) => (vez(b) > vez(a) ? b : a));
      // Levar um bloco de uma nota para outra muda as duas. Desfazer só de um lado o faria sumir, ou aparecer em dobro.
      const presa = [...(conjuntas.get(alvo.ordem) ?? [])].find(
        (id) => vivas.get(id)?.[de].at(-1)?.ordem !== alvo.ordem,
      );
      if (presa) {
        avisarUsuario(
          t(
            "Isto também mudou “{0}”, que teve mudanças depois. {1} lá primeiro.",
            itens.get(presa)?.titulo ?? t("outra nota"),
            refazer ? t("Refaça") : t("Desfaça"),
          ),
        );
        return onde;
      }
      if (
        !refazer &&
        alvo.gravacao &&
        som.ler().gravando &&
        som.ler().audio === alvo.gravacao
      ) {
        avisarUsuario(t("Pare a gravação antes de desfazer a gravação."));
        return onde;
      }
      let mudou = false;
      for (const [id, v] of vivas)
        while (v[de].at(-1)?.ordem === alvo.ordem) {
          const passo = v[de].pop()!;
          passo.volta = volta;
          let tr = null as Transaction | null;
          (refazer ? redo : undo)(v.mestre, (t) => {
            tr = t;
          });
          if (!tr) continue;
          v[para].push(passo);
          v.mestre = v.mestre.apply(tr);
          if (!tr.docChanged) continue;
          mudou = true;
          const ed = preferida(id) ?? vistasDe(id)[0];
          espalhar(v, tr.steps, null, ed && { em: ed, selecao: tr.selection });
          sujar(id);
          if (passo.daBiblioteca) descarregar();
          if (ed && lista.has(id)) onde = { ed, tr };
        }
      for (const s of soltas[de]
        .filter((s) => s.ordem === alvo.ordem)
        .reverse())
        passar(s);
      ultima = "";
      if (mudou) return onde;
    }
  } finally {
    escoar();
  }
}

function lembrarParada(ed: EditorVivo, tr: Transaction) {
  if (!estudo()) return;
  const { doc, selection } = ed.vista.state,
    lugar = Math.min(tr.getMeta("lugar") ?? selection.head, doc.content.size),
    $lugar = doc.resolve(lugar);
  let d = $lugar.depth;
  while (d > 1 && !$lugar.node(d).isTextblock) d--;
  // Num desenho ou áudio, o trecho que ajuda a lembrar é o texto que vem antes.
  let no = d ? $lugar.node(d) : null,
    i = d ? $lugar.index(0) : Math.min($lugar.index(0), doc.childCount - 1);
  while (!no?.textContent.trim() && i > 0) no = doc.child(--i);
  const s = som.ler();
  mudarEstudo(
    {
      parada: {
        item: ed.id,
        pos: d ? $lugar.before(d) : lugar,
        trecho: no?.textBetween(0, no.content.size, " ", " ").slice(-140) ?? "",
        quando: new Date().toISOString(),
        ...(s.audio && itens.has(s.audio)
          ? {
              som: {
                audio: s.audio,
                t: Math.round(posicao(s.audio) * 10) / 10,
              },
            }
          : {}),
      },
    },
    true,
  );
}
