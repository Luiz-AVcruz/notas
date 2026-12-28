// Operações sobre blocos: localizar, mover, pôr lado a lado, extrair.
import { Fragment, type Node } from 'prosemirror-model'
import { Plugin, TextSelection, type EditorState, type Transaction } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { esquema } from './esquema'

const { colunas, coluna, dobra, resumo, paragraph, titulo, heading, linha, celula, cabecalho } = esquema.nodes

export interface Bloco { pos: number; no: Node; dom: HTMLElement; fixo: boolean; coluna: { pos: number; no: Node; dom: HTMLElement } | null }

export function blocosDe(vista: EditorView): Bloco[] {
  const saida: Bloco[] = []
  const elemento = (pos: number) => { const d = vista.nodeDOM(pos); return d instanceof HTMLElement ? d : null }
  const juntar = (no: Node, pos: number, coluna: Bloco['coluna']) => {
    if (no.type === colunas) return no.forEach((col, desvio) => {
      const posCol = pos + 1 + desvio, domCol = elemento(posCol)
      if (domCol) col.forEach((filho, d) => juntar(filho, posCol + 1 + d, { pos: posCol, no: col, dom: domCol }))
    })
    // O conteúdo de um trecho aberto vem antes do trecho, para ganhar dele na altura em que os dois estão.
    if (no.type === dobra && no.attrs.aberta) no.forEach((filho, d, i) => { if (i) juntar(filho, pos + 1 + d, coluna) })
    const dom = elemento(pos)
    if (dom) saida.push({ pos, no, dom, fixo: no.type === titulo, coluna })
  }
  vista.state.doc.forEach((no, pos) => juntar(no, pos, null))
  return saida
}

export const distancia = (v: number, a: number, b: number) => (v < a ? a - v : v > b ? v - b : 0)

/** O bloco na altura do ponto. Em colunas, o da coluna mais próxima. */
export function blocoPerto(vista: EditorView, x: number, y: number): { bloco: Bloco; fora: number } | null {
  let melhor: Bloco | null = null, menor = Infinity, fora = 0
  for (const b of blocosDe(vista)) {
    const r = b.dom.getBoundingClientRect(), dy = distancia(y, r.top, r.bottom)
    const q = b.coluna?.dom.getBoundingClientRect(), dx = q ? distancia(x, q.left, q.right) : 0
    const d = dy + dx * 4
    if (d < menor) { menor = d; melhor = b; fora = dy }
  }
  return melhor && { bloco: melhor, fora }
}

/** Desce até o parágrafo, desenho ou áudio na altura do ponto, passando por listas, citações e tabelas. */
export function blocoFundo(vista: EditorView, bloco: Bloco, x: number, y: number): Bloco {
  let atual = bloco
  while (!atual.no.isTextblock && !atual.no.isAtom) {
    let melhor: Bloco | null = null, menor = Infinity
    atual.no.forEach((no, d) => {
      const pos = atual.pos + 1 + d, dom = vista.nodeDOM(pos), r = dom instanceof HTMLElement ? dom.getBoundingClientRect() : null, d2 = r && (r.width || r.height) ? (atual.no.type === linha ? distancia(x, r.left, r.right) : distancia(y, r.top, r.bottom)) : Infinity
      if (d2 < menor) { menor = d2; melhor = { pos, no, dom: dom as HTMLElement, fixo: false, coluna: bloco.coluna } }
    })
    if (!melhor) break
    atual = melhor
  }
  return atual
}

export type Lado = 'antes' | 'depois' | 'direita' | 'coluna-antes' | 'coluna-depois'
export interface Alvo { pos: number; tamanho: number; lado: Lado; marca: { x: number; y: number; w: number; h: number } }

/** Decide onde o bloco cai. Beirada direita: vira coluna. Vão entre colunas: nova coluna. Num trecho aberto, entra nele. Resto: antes ou depois.
 * "origem" é o bloco que se arrasta, para um trecho não entrar em si mesmo. */
export function alvoEm(vista: EditorView, x: number, y: number, origem?: number): Alvo | null {
  const raiz: { pos: number; no: Node; r: DOMRect }[] = []
  vista.state.doc.forEach((no, pos) => { const d = vista.nodeDOM(pos); if (no.type !== titulo && d instanceof HTMLElement) raiz.push({ pos, no, r: d.getBoundingClientRect() }) })
  if (!raiz.length) return null
  const perto = raiz.reduce((a, b) => (distancia(y, b.r.top, b.r.bottom) < distancia(y, a.r.top, a.r.bottom) ? b : a))
  const { r } = perto
  const horizontal = (pos: number, tamanho: number, q: DOMRect): Alvo => {
    const depois = y > (q.top + q.bottom) / 2
    return { pos, tamanho, lado: depois ? 'depois' : 'antes', marca: { x: q.left, y: depois ? q.bottom + 4 : q.top - 6, w: q.width, h: 2 } }
  }
  if (perto.no.type === dobra && perto.no.attrs.aberta && perto.pos !== origem) {
    const dentro: { pos: number; no: Node; r: DOMRect }[] = []
    perto.no.forEach((no, d, i) => { const pos = perto.pos + 1 + d, dom = vista.nodeDOM(pos); if (i && dom instanceof HTMLElement) dentro.push({ pos, no, r: dom.getBoundingClientRect() }) })
    if (dentro.length && y > dentro[0].r.top - 6 && y <= r.bottom) { const d = dentro.reduce((a, b) => (distancia(y, b.r.top, b.r.bottom) < distancia(y, a.r.top, a.r.bottom) ? b : a)); return horizontal(d.pos, d.no.nodeSize, d.r) }
  }
  if (perto.no.type !== colunas) {
    if (y >= r.top - 4 && y <= r.bottom + 4 && x > r.right - r.width * 0.25)
      return { pos: perto.pos, tamanho: perto.no.nodeSize, lado: 'direita', marca: { x: r.right - 2, y: r.top, w: 2, h: Math.max(24, r.height) } }
    return horizontal(perto.pos, perto.no.nodeSize, r)
  }
  if (y < r.top + 6 || y > r.bottom - 6) return horizontal(perto.pos, perto.no.nodeSize, r)
  const cols: { pos: number; no: Node; r: DOMRect }[] = []
  perto.no.forEach((no, d) => { const pos = perto.pos + 1 + d, dom = vista.nodeDOM(pos); if (dom instanceof HTMLElement) cols.push({ pos, no, r: dom.getBoundingClientRect() }) })
  if (!cols.length) return null
  const col = cols.reduce((a, b) => (distancia(x, b.r.left, b.r.right) < distancia(x, a.r.left, a.r.right) ? b : a))
  if (x < col.r.left - 2 || x > col.r.right - 12) {
    const depois = x > col.r.left
    return { pos: col.pos, tamanho: col.no.nodeSize, lado: depois ? 'coluna-depois' : 'coluna-antes', marca: { x: depois ? col.r.right + 14 : col.r.left - 16, y: r.top, w: 2, h: r.height } }
  }
  const dentro: { pos: number; no: Node; r: DOMRect }[] = []
  col.no.forEach((no, d) => { const pos = col.pos + 1 + d, dom = vista.nodeDOM(pos); if (dom instanceof HTMLElement) dentro.push({ pos, no, r: dom.getBoundingClientRect() }) })
  if (!dentro.length) return null
  const d = dentro.reduce((a, b) => (distancia(y, b.r.top, b.r.bottom) < distancia(y, a.r.top, a.r.bottom) ? b : a))
  return horizontal(d.pos, d.no.nodeSize, d.r)
}

export function inserir(tr: Transaction, alvo: Alvo, conteudo: Node | readonly Node[]) {
  const f = Fragment.from(conteudo), fim = alvo.pos + alvo.tamanho
  if (alvo.lado === 'antes') return tr.insert(alvo.pos, f)
  if (alvo.lado === 'depois') return tr.insert(fim, f)
  if (alvo.lado === 'coluna-antes') return tr.insert(alvo.pos, coluna.create(null, f))
  if (alvo.lado === 'coluna-depois') return tr.insert(fim, coluna.create(null, f))
  const par = tr.doc.nodeAt(alvo.pos)!
  // Um parágrafo vazio não vira coluna vazia: o bloco simplesmente entra no lugar dele.
  if (par.type === paragraph && !par.content.size) return tr.replaceWith(alvo.pos, fim, f)
  return tr.replaceWith(alvo.pos, fim, colunas.create(null, [coluna.create(null, par), coluna.create(null, f)]))
}

export function retirar(tr: Transaction, pos: number) {
  const no = tr.doc.nodeAt(pos)
  if (!no) return tr
  const r = tr.doc.resolve(pos)
  if (r.parent.type === coluna && r.parent.childCount === 1) return tr.delete(r.before(), r.after())
  // Um trecho ou uma célula sem nada dentro continua ali, com uma linha para escrever.
  if ((r.parent.type === dobra && r.parent.childCount === 2) || ((r.parent.type === celula || r.parent.type === cabecalho) && r.parent.childCount === 1)) return tr.replaceWith(pos, pos + no.nodeSize, paragraph.create())
  if (r.depth === 0 && r.parent.childCount === 2) return tr.replaceWith(pos, pos + no.nodeSize, paragraph.create())
  return tr.delete(pos, pos + no.nodeSize)
}

/** Leva um bloco para outro ponto da mesma nota. Se vier uma cópia, ela é inserida e o original fica. */
export function moverBloco(vista: EditorView, origem: number, alvo: Alvo, copia?: Node) {
  const no = vista.state.doc.nodeAt(origem)
  if (!no || (!copia && origem === alvo.pos && ['antes', 'depois', 'direita'].includes(alvo.lado))) return
  const tr = vista.state.tr
  inserir(tr, alvo, copia ?? no)
  if (!copia) retirar(tr, tr.mapping.map(origem, 1))
  vista.dispatch(tr.setMeta('passo', true).setMeta('deslizar', true).setMeta('lugar', Math.min(tr.doc.content.size, tr.mapping.map(alvo.pos, -1))))
}

/** A seção inteira, se o bloco for um título. Senão, só o bloco. */
export function faixaDaSecao(estado: EditorState, pos: number): { de: number; ate: number } {
  const no = estado.doc.nodeAt(pos)!, r = estado.doc.resolve(pos)
  let ate = pos + no.nodeSize
  if (no.type === heading) {
    for (let i = r.index() + 1; i < r.parent.childCount; i++) {
      const f = r.parent.child(i)
      if (f.type === heading && f.attrs.level <= no.attrs.level) break
      ate += f.nodeSize
    }
  }
  return { de: pos, ate }
}

/** Coluna sozinha volta a ser texto corrido, e a nota sempre termina num parágrafo onde dá para continuar escrevendo. */
export const arrumacao = new Plugin({
  appendTransaction(trs, _antes, estado) {
    if (!trs.some((t) => t.docChanged) || trs.some((t) => t.getMeta('remota'))) return null
    const sozinhas: { pos: number; no: Node }[] = []
    estado.doc.descendants((no, pos) => { if (no.type === colunas && no.childCount === 1) sozinhas.push({ pos, no }); return !no.isTextblock })
    const tr = estado.tr
    for (const { pos, no } of sozinhas.reverse()) tr.replaceWith(pos, pos + no.nodeSize, no.firstChild!.content)
    if (tr.doc.lastChild!.type !== paragraph) tr.insert(tr.doc.content.size, paragraph.create())
    return tr.docChanged ? tr : null
  },
})

/** O bloco da página, da coluna ou do trecho aberto onde está o cursor. */
export function blocoDoCursor(estado: EditorState): number | null {
  const { $from } = estado.selection
  let d = $from.depth
  while (d > 0 && (!['doc', 'coluna', 'dobra'].includes($from.node(d - 1).type.name) || $from.node(d).type === resumo)) d--
  return d && $from.node(d).type !== titulo ? $from.before(d) : null
}

/** Numa célula ou numa lista não cabem colunas. */
export const podeTerColunas = (estado: EditorState, pos: number) => ['doc', 'coluna', 'dobra'].includes(estado.doc.resolve(pos).parent.type.name)
export function porLadoALado(vista: EditorView, pos: number) {
  const no = vista.state.doc.nodeAt(pos)
  if (!no) return
  const $pos = vista.state.doc.resolve(pos)
  const tr = vista.state.tr
  let cursor: number
  if ($pos.parent.type === coluna) {
    cursor = $pos.after() + 2
    tr.insert($pos.after(), coluna.create(null, paragraph.create()))
  } else {
    cursor = pos + no.nodeSize + 5
    tr.replaceWith(pos, pos + no.nodeSize, colunas.create(null, [coluna.create(null, no), coluna.create(null, paragraph.create())]))
  }
  vista.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(cursor))).setMeta('passo', true).scrollIntoView())
  vista.focus()
}
