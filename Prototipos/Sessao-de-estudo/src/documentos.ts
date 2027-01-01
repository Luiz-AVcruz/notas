// Cada nota tem um documento e uma história, que não dependem de onde ela aparece na tela.
// As vistas são janelas para esse documento: guardam o cursor e recebem as mudanças feitas nas outras.
import { t } from "./idiomas";
import {
  closeHistory,
  history,
  redo,
  undo,
  undoDepth,
  redoDepth,
  isHistoryTransaction,
} from "prosemirror-history";
import { Node } from "prosemirror-model";
import {
  EditorState,
  Selection,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import { acoes, avisarUsuario, type Destino } from "./acoes";
import {
  acharPeloTitulo,
  dizEsteItem,
  acharTrecho,
  rotuloDoLink,
  normalizar,
  novoId,
  elementosDe,
  itemDoElemento,
  alterar,
  antesDeGravar,
  avisarLista,
  estudo,
  estudos,
  excluir,
  itens,
  lugares,
  modeloDeInicio,
  mudarEstudo,
  definirLugares,
} from "./acervo";
import { acharPorCaminho } from "../trazer/markdown.mjs";
import type { EditorVivo } from "./editor";
import { esquema, lerNota } from "./esquema";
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
interface NotaAberta {
  mestre: EditorState;
  vistas: Set<EditorVivo>;
  feitos: Passo[];
  refeitos: Passo[];
  /** O número de cada passo que o editor pode desfazer e refazer, na ordem dele. */
  pilha: Pilha;
  fechar: boolean;
  /** Onde o cursor ficou em cada espaço e em cada aba dele. */
  cursores: Map<string, number>;
  /** Como a nota estava antes de cada mudança feita por fora. */
  anteriores: { estado: EditorState; pilha: Pilha }[];
}
interface Pilha {
  feitos: readonly number[];
  desfeitos: readonly number[];
}

/** O valor diz se mudou o que está escrito, ou só o que se vê. */
const notasAbertas = new Map<string, NotaAberta>(),
  notasAlteradas = new Map<string, boolean>();
let temporizador = 0,
  ordem = 0,
  contadorDeDesfazer = 0,
  passoConjuntoAtual = 0,
  origemDoUltimoPasso = "";
/** As notas que uma mesma ação mudou. Ela só se desfaz, ou se refaz, em todas ao mesmo tempo. */
const passosConjuntos = new Map<number, Set<string>>();

/** Começa um passo de desfazer próprio, em vez de se somar ao que veio logo antes. */
export const iniciarPasso = (tr: Transaction) => tr.setMeta("passo", true);

export function notaAberta(id: string): NotaAberta {
  let v = notasAbertas.get(id);
  if (!v) {
    const doc = lerNota(itens.get(id)!.conteudo);
    notasAbertas.set(
      id,
      (v = {
        mestre: EditorState.create({ doc, plugins: [history({ depth: 500 })] }),
        vistas: new Set(),
        feitos: [],
        refeitos: [],
        pilha: { feitos: [], desfeitos: [] },
        fechar: false,
        cursores: new Map(),
        anteriores: [],
      }),
    );
  }
  return v;
}
export function registrar(ed: EditorVivo) {
  const v = notaAberta(ed.id);
  v.vistas.add(ed);
  return () => {
    v.vistas.delete(ed);
  };
}
export const vistasDe = (id: string) => [
  ...(notasAbertas.get(id)?.vistas ?? []),
];
const iguais = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);
let numeroDoPasso = 0;
/** Repete na pilha o que a mudança fez na história do editor: um passo novo, um desfeito ou um refeito. */
function acompanharPilha({ mestre, pilha }: NotaAberta, tr: Transaction) {
  const { feitos, desfeitos } = pilha,
    ha = undoDepth(mestre),
    voltaram = redoDepth(mestre);
  if (isHistoryTransaction(tr))
    return ha < feitos.length
      ? {
          feitos: feitos.slice(0, ha),
          desfeitos: [...desfeitos, ...feitos.slice(ha)].slice(0, voltaram),
        }
      : {
          feitos: [...feitos, ...desfeitos.slice(voltaram)].slice(0, ha),
          desfeitos: desfeitos.slice(0, voltaram),
        };
  if (!tr.docChanged || tr.getMeta("addToHistory") === false) return pilha;
  // O editor esquece os mais antigos quando passam do limite.
  return {
    feitos:
      ha === feitos.length ? feitos : [...feitos, ++numeroDoPasso].slice(-ha),
    desfeitos: [],
  };
}
/** Muda o documento mestre. Os cursores guardados acompanham o que mudou antes deles. */
function aplicarNoMestre(v: NotaAberta, tr: Transaction) {
  v.mestre = v.mestre.apply(tr);
  v.pilha = acompanharPilha(v, tr);
  if (tr.docChanged)
    for (const [onde, pos] of v.cursores)
      v.cursores.set(onde, tr.mapping.map(pos));
}
/** Guarda o cursor de uma nota que sai da tela. Uma aba que ainda não tem o seu começa do último do espaço. */
export function guardarCursor(
  id: string,
  pos: number,
  estudo: string,
  aba: string,
) {
  notaAberta(id).cursores.set(estudo, pos).set(`${estudo}:${aba}`, pos);
}
export const cursorGuardado = (id: string, estudo: string, aba: string) => {
  const c = notasAbertas.get(id)?.cursores;
  return c?.get(`${estudo}:${aba}`) ?? c?.get(estudo);
};
/** Em que ponto da nota um áudio ou uma imagem aparece. Nada, se ela só o cita numa ligação. */
export function ondeAparece(nota: string, material: string) {
  let onde: number | undefined;
  const item = itens.get(nota);
  if (item?.tipo === "quadro") {
    const i = elementosDe(item.conteudo).findIndex(
      (e) => itemDoElemento(e) === material,
    );
    return i < 0 ? undefined : i;
  }
  try {
    notaAberta(nota).mestre.doc.descendants((no, pos) => {
      if (no.type === esquema.nodes.material && no.attrs.id === material)
        onde ??= pos;
      return onde === undefined;
    });
  } catch {
    /* A nota não pôde ser lida. Quem a abre avisa. */
  }
  return onde;
}

export function gravarAlteradas() {
  clearTimeout(temporizador);
  temporizador = 0;
  for (const [id, escrita] of notasAlteradas) {
    const { doc } = notasAbertas.get(id)!.mestre;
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
  notasAlteradas.clear();
}
antesDeGravar.add(gravarAlteradas);
function marcarAlterada(id: string, escrita = true) {
  notasAlteradas.set(id, escrita || !!notasAlteradas.get(id));
  temporizador ||= window.setTimeout(gravarAlteradas, 250);
}

/** Leva os passos às outras vistas da nota. "olhar" diz que só um trecho abriu ou fechou. */
function propagarPassos(
  v: NotaAberta,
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

const mudancasPendentes: [EditorVivo, Transaction][] = [];
let aplicandoMudanca = false;
export function aplicar(ed: EditorVivo, tr: Transaction) {
  // Uma mudança pedida enquanto outra está sendo distribuída espera a vez, para as vistas não divergirem.
  if (aplicandoMudanca) {
    mudancasPendentes.push([ed, tr]);
    return;
  }
  aplicandoMudanca = true;
  try {
    processarMudanca(ed, tr);
    while (mudancasPendentes.length) {
      const [e, t] = mudancasPendentes.shift()!;
      if (!e.vista.isDestroyed && t.before === e.vista.state.doc)
        processarMudanca(e, t);
    }
  } finally {
    aplicandoMudanca = false;
    mudancasPendentes.length = 0;
  }
}
/** O que foi pedido durante um desfazer acontece logo depois dele. */
function aplicarPendentes() {
  aplicandoMudanca = false;
  for (const [e, t] of mudancasPendentes.splice(0))
    if (!e.vista.isDestroyed && t.before === e.vista.state.doc) aplicar(e, t);
}
function processarMudanca(ed: EditorVivo, tr: Transaction) {
  const { id, vista } = ed,
    antes = vista.state;
  const { state, transactions } = antes.applyTransaction(tr),
    mudancas = transactions.filter((t) => t.docChanged);
  if (mudancas.length) registrarPasso(id, ed, antes.selection, mudancas);
  const deslizar = tr.getMeta("deslizar") ? deslizarBlocos(vista) : undefined;
  vista.updateState(state);
  deslizar?.();
  if (!mudancas.length) return;
  const escrita = mudancas.some((t) => !t.getMeta("olhar"));
  propagarPassos(
    notaAberta(id),
    mudancas.flatMap((t) => t.steps),
    ed,
    undefined,
    !escrita,
  );
  marcarAlterada(id, escrita);
  if (escrita) lembrarParada(ed, tr);
}

function registrarPasso(
  id: string,
  ed: EditorVivo | null,
  selecao: Selection,
  mudancas: readonly Transaction[],
) {
  const v = notaAberta(id),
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
      aplicarNoMestre(v, c.setMeta("addToHistory", false));
      continue;
    }
    if (raiz) c.setMeta("appendedTransaction", raiz);
    else {
      raiz = c;
      if (
        proprio ||
        v.fechar ||
        origemDoUltimoPasso !== quem ||
        passoConjuntoAtual
      )
        closeHistory(c);
    }
    aplicarNoMestre(v, c);
  }
  v.fechar = proprio;
  origemDoUltimoPasso = quem;
  const agora = undoDepth(v.mestre);
  if (agora === profundidade) return;
  passosConjuntos.get(passoConjuntoAtual)?.add(id);
  v.feitos.push({
    ordem: passoConjuntoAtual || ++ordem,
    daBiblioteca: !ed,
    gravacao: mudancas.find((t) => t.getMeta("gravacao"))?.getMeta("gravacao"),
  });
  while (v.feitos.length > agora) v.feitos.shift();
  for (const outra of notasAbertas.values()) outra.refeitos = [];
  acoesAvulsas.refeitos = [];
}
/** Mudanças em mais de uma nota, como levar um bloco de uma para outra, contam como um passo só. */
export function agruparNumPasso(acao: () => void) {
  criarPassoConjunto()(acao);
}
/** Um trabalho demorado, como um desenho em tela cheia: guarda aos poucos, e tudo conta como um passo só. */
export function criarPassoConjunto() {
  const meu = ++ordem;
  passosConjuntos.set(meu, new Set());
  return (acao: () => void) => {
    passoConjuntoAtual = meu;
    try {
      acao();
    } finally {
      passoConjuntoAtual = 0;
    }
  };
}

/** Ações fora do texto, como tirar algo do acervo, na mesma ordem das outras. */
interface AcaoAvulsa {
  ordem: number;
  volta?: number;
  nota?: string;
  desfazer: () => void;
  refazer: () => void;
}
const acoesAvulsas: { feitos: AcaoAvulsa[]; refeitos: AcaoAvulsa[] } = {
  feitos: [],
  refeitos: [],
};
export function registrarAcao(
  desfazer: () => void,
  refazer: () => void,
  nota?: string,
) {
  const acao: AcaoAvulsa = {
    ordem: passoConjuntoAtual || ++ordem,
    desfazer,
    refazer,
    nota,
  };
  acoesAvulsas.feitos.push(acao);
  acoesAvulsas.refeitos = [];
  for (const v of notasAbertas.values()) v.refeitos = [];
  origemDoUltimoPasso = "";
  // Para um botão que desfaz só esta ação: ela sai da história, e um Ctrl+Z depois não a repete.
  return () => {
    const i = acoesAvulsas.feitos.indexOf(acao);
    if (i >= 0) {
      acoesAvulsas.feitos.splice(i, 1);
      desfazer();
    }
  };
}
/** Muda o título sem abrir a nota. Só mexe nas letras que mudaram, para o que foi riscado nas outras continuar no lugar. */
export function renomearNota(id: string, titulo: string) {
  if (!itens.has(id)) return;
  const v = notaAberta(id),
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
  registrarPasso(id, null, v.mestre.selection, [iniciarPasso(tr)]);
  propagarPassos(v, tr.steps, null);
  marcarAlterada(id);
  gravarAlteradas();
}
/** Muda uma nota de fora dela, esteja aberta ou não. Não entra na história do texto: quem chama registra como desfazer. */
export function mudarPorFora(
  id: string,
  fazer: (tr: Transaction) => void,
): boolean {
  if (!itens.has(id)) return false;
  const v = notaAberta(id),
    { tr } = v.mestre;
  fazer(tr);
  if (!tr.steps.length) return false;
  // O estado de agora também conta: trocar tudo pelo mesmo texto não pode apagar a história.
  v.anteriores = [...v.anteriores, { estado: v.mestre, pilha: v.pilha }].slice(
    -ANTERIORES,
  );
  aplicarNoMestre(v, tr.setMeta("addToHistory", false));
  retomarHistoria(v);
  propagarPassos(v, tr.steps, null);
  marcarAlterada(id);
  gravarAlteradas();
  avisarLista();
  return true;
}
const ANTERIORES = 40;
interface Historia {
  done: { eventCount: number };
  undone: { eventCount: number };
}
/** Trocar um trecho por fora apaga da história o que se escreveu dentro dele. Quando a troca é desfeita, ou refeita, a nota volta a ser igual a uma de antes, e a história daquele momento vale de novo. */
function retomarHistoria(v: NotaAberta) {
  const iguaisAntes = v.anteriores.filter((a) => a.estado.doc.eq(v.mestre.doc));
  if (!iguaisAntes.length) return;
  const { key } = v.mestre.plugins[0] as unknown as { key: string },
    ler = (e: EditorState) => (e as unknown as Record<string, Historia>)[key],
    agora = ler(v.mestre),
    // A mesma quantidade não basta: os passos podem ser outros, e desfazer tiraria a palavra errada. A mesma nota pode ter passado por aqui com outra história.
    lado = (qual: "done" | "undone", passos: keyof Pilha) => {
      const era = iguaisAntes.findLast((a) =>
        iguais(v.pilha[passos], a.pilha[passos]),
      );
      return (era ? ler(era.estado) : agora)[qual];
    };
  const Classe = agora.constructor as new (...a: unknown[]) => Historia;
  (v.mestre as unknown as Record<string, Historia>)[key] = new Classe(
    lado("done", "feitos"),
    lado("undone", "desfeitos"),
    null,
    0,
    -1,
  );
}
/** Dá ao trecho um ponto a que um link possa levar, ou devolve o que ele já tem. Não conta como mudança na nota. */
export function ancorarTrecho(id: string, de: number, ate: number): string {
  const v = notaAberta(id),
    { doc, tr } = v.mestre,
    faixas = new Map<string, [number, number]>();
  doc.nodesBetween(de, ate, (no, pos) => {
    for (const m of no.marks)
      if (m.type === esquema.marks.ancora) {
        const { id: ancora } = m.attrs,
          fim = pos + no.nodeSize;
        faixas.set(ancora, [faixas.get(ancora)?.[0] ?? pos, fim]);
      }
  });
  for (const [ancora, [a, b]] of faixas)
    if (a === de && b === ate) return ancora;
  const nova = novoId();
  tr.addMark(de, ate, esquema.marks.ancora.create({ id: nova }));
  aplicarNoMestre(v, tr.setMeta("addToHistory", false));
  propagarPassos(v, tr.steps, null, undefined, true);
  marcarAlterada(id, false);
  gravarAlteradas();
  return nova;
}
export interface TrechoDaNota {
  de: number;
  ate: number;
  texto: string;
  /** Zero é um texto comum. */ nivel: number;
}
/** O que tem texto na nota e pode receber um link, na ordem em que aparece. */
export function trechosParaLigar(
  id: string,
  doc = notaAberta(id).mestre.doc,
): TrechoDaNota[] {
  const saida: TrechoDaNota[] = [];
  doc.descendants((no, pos) => {
    if (!no.isTextblock) return true;
    const texto = no.textBetween(0, no.content.size, " ", " ").trim();
    if (texto && no.type !== esquema.nodes.titulo)
      saida.push({
        de: pos + 1,
        ate: pos + 1 + no.content.size,
        texto,
        nivel: no.type === esquema.nodes.heading ? no.attrs.level : 0,
      });
    return false;
  });
  return saida;
}
/** O Obsidian tira alguns sinais do título ao escrever o link. */
const semSinais = (s: string) =>
  s
    .replace(/[#|^[\]:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const planoDoTitulo = (s: string) => normalizar(semSinais(s));
function acharTitulo(titulos: TrechoDaNota[], partes: string[]) {
  return acharPorCaminho(
    titulos.map((x) => ({ nivel: x.nivel, texto: planoDoTitulo(x.texto) })),
    partes.map(planoDoTitulo).filter(Boolean),
  );
}
/** O ponto de um [[Nota#Título]] escrito à mão. */
export function ancorarTitulo(id: string, ponto: string): string | undefined {
  const titulos = trechosParaLigar(id).filter((x) => x.nivel),
    achado = titulos[acharTitulo(titulos, ponto.split("#"))];
  return achado && ancorarTrecho(id, achado.de, achado.ate);
}
/** O que escrever depois de [[Nota# para chegar ao título que começa em "pos". Entre iguais, entram também as seções em que ele está. "certo" é falso se nem assim dá para distinguir. */
export function caminhoDoTitulo(id: string, pos: number) {
  let titulos: TrechoDaNota[] = [];
  try {
    titulos = trechosParaLigar(id).filter((x) => x.nivel);
  } catch {
    /* Uma nota que o editor não abre. */
  }
  const qual = titulos.findIndex((x) => x.de === pos + 1);
  if (qual < 0) return null;
  const partes = [semSinais(titulos[qual].texto)];
  let { nivel } = titulos[qual],
    certo = acharTitulo(titulos, partes) === qual;
  for (let i = qual - 1; i >= 0 && !certo; i--) {
    if (titulos[i].nivel >= nivel) continue;
    ({ nivel } = titulos[i]);
    partes.unshift(semSinais(titulos[i].texto));
    certo = acharTitulo(titulos, partes) === qual;
  }
  return { escrito: partes.join("#"), certo };
}
/** O que o conversor de Markdown procura para um [[link]] ou um ![[item]]. "de" é a nota em que ele está. "outro" diz que a pasta ou o tipo escritos não são os do achado, e "sobra", que o link não guarda tudo o que vem depois do "#". */
export function acharParaMarkdown(alvo: string, ponto = "", de: string) {
  const i = alvo
    ? (/\.pdf$/i.test(alvo) && acharPeloTitulo(alvo, de, "pdf")) ||
      acharPeloTitulo(alvo, de)
    : ponto
      ? itens.get(de)
      : undefined;
  if (!i) return null;
  const outro = !!alvo && !dizEsteItem(alvo, i);
  if (i.tipo === "pdf") {
    const trecho = /(?:^|&)page=0*([1-9]\d*)/.exec(ponto)?.[1];
    return {
      nota: i.id,
      titulo: `${i.titulo}.pdf`,
      rotulo: rotuloDoLink({ id: i.id, trecho }),
      soLink: true,
      trecho,
      sobra: !/^page=\d+$/.test(ponto),
      outro,
    };
  }
  if (i.tipo === "quadro") return { nota: i.id, titulo: i.titulo, outro };
  return i.tipo === "nota"
    ? {
        nota: i.id,
        titulo: i.titulo,
        trecho: ponto && !outro ? ancorarTitulo(i.id, ponto) : undefined,
        outro,
      }
    : { material: i.id, outro };
}
/** Abre a nota de um link, no trecho dele se houver um. */
export function abrirVinculo(
  { id, trecho }: { id: string; trecho?: string | null },
  destino: Destino,
) {
  gravarAlteradas();
  const lugar = trecho ? acharTrecho(id, trecho) : undefined;
  acoes.abrir(lugar?.nota ?? id, { ...destino, pos: lugar?.pos });
}
/** Marca ou desmarca uma tarefa vista de outra página. Se a nota mudou desde então, vale a de mesmo texto mais perto dali. */
export function marcarTarefa(
  id: string,
  { pos, letras }: { pos: number; letras: string },
  feita: boolean,
) {
  const aplicarValor = (valor: boolean) =>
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
  if (aplicarValor(feita))
    registrarAcao(
      () => aplicarValor(!feita),
      () => aplicarValor(feita),
    );
}
export const ehPaginaLarga = (id: string): boolean => {
  try {
    return notaAberta(id).mestre.doc.attrs.larga;
  } catch {
    return false;
  }
};
export function definirPaginaLarga(id: string, larga: boolean) {
  const aplicarValor = (valor: boolean) =>
    mudarPorFora(id, (tr) => {
      tr.setDocAttribute("larga", valor);
    });
  if (aplicarValor(larga))
    registrarAcao(
      () => aplicarValor(!larga),
      () => aplicarValor(larga),
    );
}
/** Troca tudo o que há numa nota aberta. É um passo na história dela. */
export function trocarConteudo(id: string, conteudo: any) {
  const [ed] = vistasDe(id);
  if (!ed) return;
  const doc = lerNota(conteudo),
    { tr } = ed.vista.state;
  tr.replaceWith(0, tr.doc.content.size, doc.content);
  if (tr.doc.attrs.larga !== doc.attrs.larga)
    tr.setDocAttribute("larga", doc.attrs.larga);
  ed.vista.dispatch(iniciarPasso(tr));
}
/** Um início sem pasta que deixa de ser o início some, se nunca foi mexido, ou vira uma nota comum do espaço. Devolve como voltar atrás. */
export function descartarInicio(id: string, espaco: string): () => void {
  gravarAlteradas();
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
  definirLugares(id, { [espaco]: "" });
  return () => definirLugares(id, {});
}
/** Se a nota ainda está como nasceu. */
const semAlteracoes = (id: string) => !notasAbertas.get(id)?.feitos.length;
/** A nota que nasceu de uma ação, como extrair um trecho, sai do acervo quando a ação é desfeita. Ela fica se já mudou ou se algo passou a depender dela. */
export function registrarCriacao(id: string, origem: string) {
  const dados = () => {
    const i = itens.get(id);
    return JSON.stringify(
      i && [lugares(i), i.propriedades, i.icone, i.modelo, i.doModelo],
    );
  };
  const emUso = () =>
    estudos.some(
      (e) =>
        e.inicio === id ||
        e.favoritos?.includes(id) ||
        Object.values(e.modeloDe ?? {}).includes(id),
    ) ||
    [...itens.values()].some(
      (i) => i.id !== id && JSON.stringify(i.conteudo).includes(id),
    );
  let nasceu = dados(),
    trazer: (() => void) | null = null;
  registrarAcao(
    () => {
      gravarAlteradas();
      trazer =
        semAlteracoes(id) && dados() === nasceu && !emUso()
          ? excluir(id)
          : null;
    },
    () => {
      trazer?.();
      nasceu = dados();
    },
    origem,
  );
}

/** Desfaz, ou refaz, a última coisa feita em qualquer uma das notas dadas. Devolve onde mudou. */
export function desfazerOuRefazer(
  ids: Iterable<string>,
  refazer: boolean,
  preferida: (id: string) => EditorVivo | undefined,
): { ed: EditorVivo; tr: Transaction } | null {
  const de = refazer ? "refeitos" : "feitos",
    para = refazer ? "feitos" : "refeitos",
    lista = new Set(ids);
  let onde: { ed: EditorVivo; tr: Transaction } | null = null;
  aplicandoMudanca = true;
  try {
    for (;;) {
      // Renomear pela biblioteca entra na história do texto, mas também se desfaz com a nota fechada.
      const topos: Passo[] = [];
      for (const [id, v] of notasAbertas) {
        const p = v[de].at(-1);
        if (p && (lista.has(id) || p.daBiblioteca)) topos.push(p);
      }
      const ordemDaAcao = (p: Passo | AcaoAvulsa) =>
          refazer ? p.volta! : p.ordem,
        volta = ++contadorDeDesfazer;
      // A extração só volta junto com o texto de origem, e uma cópia pode ter edições mais recentes. Essas esperam a vez na nota delas, sem segurar o resto.
      const naOutra = (s: AcaoAvulsa) => {
        const p = s.nota ? notasAbertas.get(s.nota)?.[de].at(-1) : undefined;
        return (
          !!s.nota &&
          (passosConjuntos.has(s.ordem) ||
            (!!p && ordemDaAcao(p) > ordemDaAcao(s)))
        );
      };
      const solta = acoesAvulsas[de]
        .filter((s) => !naOutra(s))
        .reduce<AcaoAvulsa | undefined>(
          (a, b) => (a && ordemDaAcao(a) > ordemDaAcao(b) ? a : b),
          undefined,
        );
      const passar = (s: AcaoAvulsa) => {
        acoesAvulsas[de].splice(acoesAvulsas[de].indexOf(s), 1);
        s.volta = volta;
        acoesAvulsas[para].push(s);
        (refazer ? s.refazer : s.desfazer)();
      };
      if (solta && topos.every((p) => ordemDaAcao(p) < ordemDaAcao(solta))) {
        passar(solta);
        return onde;
      }
      if (!topos.length) return onde;
      const alvo = topos.reduce((a, b) =>
        ordemDaAcao(b) > ordemDaAcao(a) ? b : a,
      );
      // Levar um bloco de uma nota para outra muda as duas. Desfazer só de um lado o faria sumir, ou aparecer em dobro.
      const presa = [...(passosConjuntos.get(alvo.ordem) ?? [])].find(
        (id) => notasAbertas.get(id)?.[de].at(-1)?.ordem !== alvo.ordem,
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
      for (const [id, v] of notasAbertas)
        while (v[de].at(-1)?.ordem === alvo.ordem) {
          const passo = v[de].pop()!;
          passo.volta = volta;
          let tr = null as Transaction | null;
          (refazer ? redo : undo)(v.mestre, (t) => {
            tr = t;
          });
          if (!tr) continue;
          v[para].push(passo);
          aplicarNoMestre(v, tr);
          if (!tr.docChanged) continue;
          mudou = true;
          const ed = preferida(id) ?? vistasDe(id)[0];
          propagarPassos(
            v,
            tr.steps,
            null,
            ed && { em: ed, selecao: tr.selection },
          );
          marcarAlterada(id);
          if (passo.daBiblioteca) gravarAlteradas();
          if (ed && lista.has(id)) onde = { ed, tr };
        }
      for (const s of acoesAvulsas[de]
        .filter((s) => s.ordem === alvo.ordem)
        .reverse())
        passar(s);
      origemDoUltimoPasso = "";
      if (mudou) return onde;
    }
  } finally {
    aplicarPendentes();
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
