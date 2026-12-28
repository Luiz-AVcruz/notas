// O trecho que abre e fecha: um nome, sempre à vista, e o conteúdo embaixo dele.
// Abrir e fechar muda o que se vê, não o que está escrito. Por isso não entra no desfazer nem conta como o ponto em que se parou.
import { t } from './idiomas'
import { Fragment, type Node } from 'prosemirror-model'
import { NodeSelection, Plugin, Selection, TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { itens } from './acervo'
import { esquema } from './esquema'

const { dobra, resumo, paragraph, heading, material, titulo } = esquema.nodes

/** O trecho fechado, o mais de fora, que esconde este ponto. Nada, se ele está à vista. */
export function escondidoEm(doc: Node, pos: number): number | null {
  const $p = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)))
  for (let d = 1; d <= $p.depth; d++) { const no = $p.node(d); if (no.type === dobra && !no.attrs.aberta && $p.index(d) > 0) return $p.before(d) }
  return null
}
const soOlhar = (tr: Transaction) => tr.setMeta('olhar', true).setMeta('addToHistory', false)
/** Abre tudo o que esconde este ponto. */
export function abrirAte(tr: Transaction, pos: number): Transaction {
  const $p = tr.doc.resolve(Math.max(0, Math.min(pos, tr.doc.content.size)))
  for (let d = 1; d <= $p.depth; d++) { const no = $p.node(d); if (no.type === dobra && !no.attrs.aberta && $p.index(d) > 0) tr.setNodeAttribute($p.before(d), 'aberta', true) }
  return soOlhar(tr)
}
/** O fim do nome, dado o começo do trecho. */
export const fimDoNome = (doc: Node, pos: number) => pos + doc.nodeAt(pos)!.firstChild!.nodeSize
/** Abre ou fecha. O que estava escolhido dentro do que se fecha dá lugar ao cursor, no nome. */
export function virar(tr: Transaction, pos: number): Transaction {
  const no = tr.doc.nodeAt(pos)!, nome = fimDoNome(tr.doc, pos), { from, to } = tr.selection
  tr.setNodeAttribute(pos, 'aberta', !no.attrs.aberta)
  if (no.attrs.aberta && from < pos + no.nodeSize && to > nome) tr.setSelection(TextSelection.create(tr.doc, nome))
  return soOlhar(tr).setMeta('deslizar', true)
}
const abrirOuFechar: Command = (estado, enviar) => {
  const { $from } = estado.selection
  if ($from.parent.type !== resumo) return false
  enviar?.(virar(estado.tr, $from.before(-1)))
  return true
}

const corpoDe = (blocos: Fragment) => (blocos.size ? blocos : Fragment.from(paragraph.create()))
const montar = (nome: Fragment, corpo: Fragment) => dobra.create({ aberta: true }, Fragment.from(resumo.create(null, nome)).append(corpoDe(corpo)))
const passo = (tr: Transaction) => tr.setMeta('passo', true)
/** Uma linha de texto vira o nome. Vários blocos escolhidos, ou um áudio, uma imagem ou um desenho, viram o conteúdo. */
export const criarDobra: Command = (estado, enviar) => {
  const { selection } = estado, { $from, $to } = selection, faixa = $from.blockRange($to)
  const umBloco = selection instanceof NodeSelection && selection.node.isBlock, pai = umBloco ? $from.parent : faixa?.parent
  if (!pai) return false
  const de = umBloco ? $from.index() : faixa!.startIndex, ate = umBloco ? de + 1 : faixa!.endIndex, ini = umBloco ? $from.pos : faixa!.start, fim = umBloco ? selection.to : faixa!.end
  const blocos: Node[] = []
  for (let i = de; i < ate; i++) blocos.push(pai.child(i))
  const linha = blocos.length === 1 && blocos[0].isTextblock && !blocos[0].type.spec.code ? blocos[0] : null
  // O primeiro parágrafo de um item de lista não pode virar outra coisa. O trecho entra logo abaixo.
  if (linha && !pai.canReplaceWith(de, ate, dobra)) {
    if (linha.type === titulo || linha.type === resumo || !pai.canReplaceWith(ate, ate, dobra)) return false
    if (enviar) { const tr = estado.tr.insert(fim, montar(Fragment.empty, Fragment.empty)); enviar(passo(tr.setSelection(TextSelection.create(tr.doc, fim + 2))).scrollIntoView()) }
    return true
  }
  const nome = linha ? linha.content : blocos[0].type === material ? Fragment.from(esquema.text(itens.get(blocos[0].attrs.id)?.titulo || t('Sem nome'))) : Fragment.empty
  const corpo = linha ? Fragment.empty : Fragment.from(blocos)
  if (!pai.canReplaceWith(de, ate, dobra) || !dobra.validContent(Fragment.from(resumo.create()).append(corpoDe(corpo)))) return false
  if (enviar) {
    const novo = montar(nome, corpo), tr = estado.tr.replaceWith(ini, fim, novo)
    enviar(passo(tr.setSelection(TextSelection.create(tr.doc, linha ? Math.min(ini + 2 + $from.parentOffset, fimDoNome(tr.doc, ini)) : fimDoNome(tr.doc, ini)))).scrollIntoView())
  }
  return true
}
/** Põe um bloco num trecho. Um parágrafo vira o nome; o resto vira o conteúdo. */
export function dobrarBloco(tr: Transaction, pos: number): Transaction {
  const no = tr.doc.nodeAt(pos)!, linha = no.type === paragraph, nome = linha ? no.content : no.type === material ? Fragment.from(esquema.text(itens.get(no.attrs.id)?.titulo || t('Sem nome'))) : Fragment.empty
  tr.replaceWith(pos, pos + no.nodeSize, montar(nome, linha ? Fragment.empty : Fragment.from(no)))
  return passo(tr.setSelection(TextSelection.create(tr.doc, fimDoNome(tr.doc, pos))))
}
/** Recolhe uma seção: o título vira o nome, e o que vem até o próximo título do mesmo nível vira o conteúdo. */
export function recolherSecao(tr: Transaction, de: number, ate: number): Transaction {
  const tit = tr.doc.nodeAt(de)!, corpo = tr.doc.slice(de + tit.nodeSize, ate).content, novo = montar(tit.content, corpo)
  novo.check()
  tr.replaceWith(de, ate, novo)
  return passo(tr.setSelection(TextSelection.create(tr.doc, fimDoNome(tr.doc, de))))
}
/** Desfaz o trecho e deixa tudo à vista: o nome vira um parágrafo, e o conteúdo vem embaixo. */
export function desfazerDobra(tr: Transaction, pos: number): Transaction {
  const no = tr.doc.nodeAt(pos)!, nome = no.firstChild!, corpo = no.content.cut(nome.nodeSize), so = no.childCount === 2 && no.child(1).type === paragraph && !no.child(1).content.size
  const linha = Fragment.from(paragraph.create(null, nome.content))
  tr.replaceWith(pos, pos + no.nodeSize, so ? linha : nome.content.size ? linha.append(corpo) : corpo)
  return passo(tr.setSelection(Selection.near(tr.doc.resolve(pos), 1)))
}

// ---------- teclado ----------
const vazio = (no: Node | null | undefined) => no?.type === paragraph && !no.content.size
/** Enter no nome: com o trecho aberto, desce para o conteúdo. Fechado, a linha nova vem depois dele. */
const enterNoNome: Command = (estado, enviar) => {
  const { $from, $to } = estado.selection
  if ($from.parent.type !== resumo || !$from.sameParent($to)) return false
  const pos = $from.before(-1), { aberta } = $from.node(-1).attrs, resto = $from.parent.content.cut($to.parentOffset), tr = estado.tr
  if (!enviar) return true
  if (!$from.parentOffset && resto.size && $from.pos === $to.pos) {
    // No começo do nome, abre uma linha antes do trecho.
    if ($from.node(-2).canReplaceWith($from.index(-2), $from.index(-2), paragraph)) { enviar(passo(tr.insert(pos, paragraph.create())).scrollIntoView()); return true }
  }
  if ($from.pos < $from.end()) tr.delete($from.pos, $from.end())
  if (!aberta && !resto.size) {
    const depois = pos + tr.doc.nodeAt(pos)!.nodeSize
    if (vazio(tr.doc.nodeAt(depois))) tr.setSelection(TextSelection.create(tr.doc, depois + 1))
    else { tr.insert(depois, paragraph.create()); tr.setSelection(TextSelection.create(tr.doc, depois + 1)) }
  } else {
    const dentro = fimDoNome(tr.doc, pos) + 1
    if (resto.size || !vazio(tr.doc.nodeAt(dentro))) tr.insert(dentro, paragraph.create(null, resto))
    tr.setSelection(TextSelection.create(tr.doc, dentro + 1))
  }
  enviar(tr.scrollIntoView())
  return true
}
/** Enter na única linha do conteúdo, ainda vazia, sai do trecho. Com mais linhas, sair já é o comum das listas e citações. */
const enterParaSair: Command = (estado, enviar) => {
  const { $cursor } = estado.selection as TextSelection
  if (!$cursor || $cursor.parent.content.size || $cursor.depth < 2 || $cursor.node(-1).type !== dobra || $cursor.node(-1).childCount !== 2) return false
  const depois = $cursor.after(-1), tr = estado.tr
  if (!vazio(tr.doc.nodeAt(depois))) tr.insert(depois, paragraph.create())
  enviar?.(tr.setSelection(TextSelection.create(tr.doc, depois + 1)).scrollIntoView())
  return true
}
/** Leva a primeira linha do conteúdo para o fim do nome. */
function juntarAoNome(tr: Transaction, pos: number): Transaction | null {
  const no = tr.doc.nodeAt(pos)!, fim = fimDoNome(tr.doc, pos), linha = no.child(1), de = fim + 1
  if (linha.type !== paragraph && linha.type !== heading) return null
  if (no.childCount > 2) tr.delete(de, de + linha.nodeSize); else if (linha.content.size) tr.delete(de + 1, de + 1 + linha.content.size)
  tr.insert(fim, linha.content)
  return tr.setSelection(TextSelection.create(tr.doc, fim)).scrollIntoView()
}
const apagarAntes: Command = (estado, enviar) => {
  const { $cursor } = estado.selection as TextSelection
  if (!$cursor || $cursor.parentOffset) return false
  const { depth } = $cursor
  if ($cursor.parent.type === resumo) { enviar?.(desfazerDobra(estado.tr, $cursor.before(-1)).scrollIntoView()); return true }
  if (depth >= 2 && $cursor.node(-1).type === dobra && $cursor.index(-1) === 1) {
    const tr = juntarAoNome(estado.tr, $cursor.before(-1))
    if (tr) enviar?.(tr)
    return !!tr
  }
  const pos = $cursor.before(), antes = estado.doc.resolve(pos).nodeBefore
  if (antes?.type !== dobra || (antes.attrs.aberta && !vazio($cursor.parent))) return false
  const ini = pos - antes.nodeSize, tr = estado.tr
  // Uma linha vazia depois do trecho só some. Com texto, o trecho fica escolhido, para nada entrar nele sem se ver.
  if (vazio($cursor.parent)) { tr.delete(pos, pos + 2); tr.setSelection(antes.attrs.aberta ? Selection.near(tr.doc.resolve(pos - 1), -1) : TextSelection.create(tr.doc, fimDoNome(tr.doc, ini))) } else tr.setSelection(NodeSelection.create(tr.doc, ini))
  enviar?.(tr.scrollIntoView())
  return true
}
const apagarDepois: Command = (estado, enviar) => {
  const { $cursor } = estado.selection as TextSelection
  if (!$cursor || $cursor.pos < $cursor.end()) return false
  if ($cursor.parent.type === resumo) {
    const pos = $cursor.before(-1), no = $cursor.node(-1)
    // Fechado, primeiro mostra o que seria puxado para o nome.
    if (!no.attrs.aberta) { enviar?.(soOlhar(estado.tr.setNodeAttribute(pos, 'aberta', true))); return true }
    const tr = juntarAoNome(estado.tr, pos) ?? (no.child(1).isAtom ? estado.tr.setSelection(NodeSelection.create(estado.doc, $cursor.after())) : null)
    if (tr) enviar?.(tr)
    return !!tr
  }
  const depois = $cursor.after(), seguinte = $cursor.depth ? estado.doc.resolve(depois).nodeAfter : null
  if (seguinte?.type !== dobra) return false
  const tr = estado.tr
  if (vazio($cursor.parent) && $cursor.node(-1).canReplace($cursor.index(-1), $cursor.index(-1) + 1)) { tr.delete($cursor.before(), depois); tr.setSelection(TextSelection.create(tr.doc, $cursor.before() + 2)) } else tr.setSelection(NodeSelection.create(tr.doc, depois))
  enviar?.(tr.scrollIntoView())
  return true
}
/** As setas passam por fora do que está fechado. */
const passarPorFora = (sentido: 1 | -1, tecla: 'up' | 'down' | 'left' | 'right'): Command => (estado, enviar, vista) => {
  const { selection, doc } = estado, { $from, $to } = selection, texto = selection instanceof TextSelection
  if (texto && (!selection.empty || !vista?.endOfTextblock(tecla))) return false
  if (!texto && !(selection instanceof NodeSelection && selection.node.isBlock)) return false
  const beirada = sentido > 0 ? (texto ? $to.after() : $to.pos) : texto ? $from.before() : $from.pos, proxima = Selection.findFrom(doc.resolve(beirada), sentido), fechado = proxima && escondidoEm(doc, sentido > 0 ? proxima.from : proxima.to)
  if (fechado === null || fechado === undefined) return false
  const s = sentido > 0 ? Selection.findFrom(doc.resolve(fechado + doc.nodeAt(fechado)!.nodeSize), 1) : TextSelection.create(doc, fimDoNome(doc, fechado))
  if (s) enviar?.(estado.tr.setSelection(s).scrollIntoView())
  return true
}
export const teclasDaDobra: Record<string, Command> = {
  Enter: (e, d, v) => enterNoNome(e, d, v) || enterParaSair(e, d, v), Backspace: apagarAntes, Delete: apagarDepois, 'Mod-Enter': abrirOuFechar,
  ArrowDown: passarPorFora(1, 'down'), ArrowRight: passarPorFora(1, 'right'), ArrowUp: passarPorFora(-1, 'up'), ArrowLeft: passarPorFora(-1, 'left'),
}

/** O cursor nunca fica num lugar que não se vê: se for parar dentro de um trecho fechado, o trecho abre. */
const escondida = (estado: EditorState) => { const { $from, $to, $head } = estado.selection; return estado.selection instanceof NodeSelection ? escondidoEm(estado.doc, $from.pos) : escondidoEm(estado.doc, $head.pos) ?? ($from.pos === $to.pos ? null : escondidoEm(estado.doc, estado.selection.$anchor.pos)) }
/** Abre o trecho em que o cursor ficou escondido, se for o caso. */
export function mostrarCursor(vista: EditorView) { if (!vista.isDestroyed && escondida(vista.state) !== null) vista.dispatch(abrirAte(vista.state.tr, vista.state.selection.from)) }
export const aVista = new Plugin({
  appendTransaction(trs, _antes, estado) {
    const fechado = escondida(estado)
    if (fechado === null) return null
    // Uma mudança que veio de outra vista não pode gerar outra aqui, para as vistas não divergirem. Se lá fecharam o trecho, o cursor vai
    // para o nome. Se foi um desfazer, a página mostra o cursor logo em seguida.
    if (trs.some((t) => t.getMeta('remota'))) return trs.some((t) => t.getMeta('olhar')) ? estado.tr.setSelection(TextSelection.create(estado.doc, fimDoNome(estado.doc, fechado))) : null
    const { selection } = estado, tr = abrirAte(estado.tr, selection.from)
    if (!selection.empty && !(selection instanceof NodeSelection)) { abrirAte(tr, selection.to) }
    return tr
  },
  props: { handleDOMEvents: { focus: (vista) => { queueMicrotask(() => mostrarCursor(vista)); return false } } },
})
