// A alça ao lado de cada bloco e o arraste, iguais para texto, desenho, áudio, imagem e nota.
import { t } from './idiomas'
import type { Node as No } from 'prosemirror-model'
import { NodeSelection } from 'prosemirror-state'
import { arrastado, arrastar, avisarUsuario, levados } from './acoes'
import { importarArquivo, itens, novoId } from './acervo'
import { alvoEm, blocoPerto, inserir, moverBloco, retirar, type Alvo, type Bloco } from './blocos'
import type { EditorVivo } from './editor'
import { esquema, renovarTracos } from './esquema'
import { pousarEm } from './figura'
import { mao } from './loja'
import { menus } from './menus'
import type { Pagina } from './pagina'
import { comNovosIds } from './tinta'
import { juntar, passoNovo } from './vivas'

const { material } = esquema.nodes

export function ligarArraste(pagina: Pagina): () => void {
  const { area } = pagina
  const alca = document.createElement('div'), marca = document.createElement('div')
  alca.className = 'alca clicavel'
  alca.draggable = true
  alca.title = t('Arraste para mover. Clique para ver opções.')
  alca.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"><path d="M9 6v.01M9 12v.01M9 18v.01M15 6v.01M15 12v.01M15 18v.01"/></svg>'
  alca.hidden = true
  marca.className = 'marca-de-soltar'
  marca.hidden = true
  area.append(alca)
  document.body.append(marca)
  let atual: { ed: EditorVivo; bloco: Bloco } | null = null

  const esconder = () => { alca.hidden = true; atual = null }
  const passar = (e: PointerEvent) => {
    if (e.buttons || arrastado() || e.target === alca || alca.contains(e.target as Node)) return
    if (mao.ler().ferramenta !== 'escrever' || menus.ler().bloco) return menus.ler().bloco ? undefined : esconder()
    for (const ed of pagina.editoresEm(e.clientX, e.clientY)) {
      const perto = blocoPerto(ed.vista, e.clientX, e.clientY)
      if (!perto || perto.bloco.fixo || perto.fora > 6 * pagina.escala) continue
      atual = { ed, bloco: perto.bloco }
      const r = perto.bloco.dom.getBoundingClientRect(), a = area.getBoundingClientRect(), linha = perto.bloco.no.isTextblock ? parseFloat(getComputedStyle(perto.bloco.dom).lineHeight) * pagina.escala : 28 * pagina.escala
      alca.hidden = false
      alca.style.transform = `translate(${r.left - a.left + area.scrollLeft - 24}px, ${r.top - a.top + area.scrollTop + Math.min(linha, r.height || linha) / 2 - 11}px)`
      return
    }
    esconder()
  }
  const comecar = (e: DragEvent) => {
    if (!atual || !e.dataTransfer) return
    menus.mudar({ bloco: null })
    arrastar({ tipo: 'bloco', ed: atual.ed, pos: atual.bloco.pos })
    e.dataTransfer.effectAllowed = 'copyMove'
    e.dataTransfer.setData('text/plain', atual.bloco.no.textContent || ' ')
  }
  const terminar = () => { arrastar(null); marca.hidden = true; esconder() }
  const abrirMenu = () => {
    if (!atual) return
    const r = alca.getBoundingClientRect()
    menus.mudar({ bloco: menus.ler().bloco ? null : { editor: atual.ed, pos: atual.bloco.pos, x: r.left, y: r.bottom + 4 } })
  }

  const destino = (e: DragEvent): { ed: EditorVivo; alvo: Alvo } | null => {
    const ed = pagina.editoresEm(e.clientX, e.clientY)[0], a = arrastado(), alvo = ed && alvoEm(ed.vista, e.clientX, e.clientY, a?.tipo === 'bloco' && a.ed.id === ed.id ? a.pos : undefined)
    return alvo ? { ed, alvo } : null
  }
  /** Uma lista ou um filtro que recebe a nota por conta própria. */
  const temDono = (e: DragEvent) => arrastado()?.tipo === 'item' && !!(e.target as Element).closest?.('[data-recebe]')
  /** O que saiu de uma lista desta página só entra nela como cópia, com Ctrl. Sem ele, a nota volta para a lista. */
  const aceita = (e: DragEvent) => {
    const a = arrastado()
    if (!a) return e.dataTransfer?.types.includes('Files')
    if (a.tipo === 'item') return !temDono(e) && (e.ctrlKey || a.de === undefined || ![...pagina.editores].some((ed) => ed.id === a.de))
    return a.tipo === 'bloco'
  }
  const sobre = (e: DragEvent) => {
    if (!aceita(e)) {
      marca.hidden = true
      // Sem isto, o editor aceitaria o nome do que se arrasta como texto.
      if (arrastado() && !temDono(e)) e.stopPropagation()
      return
    }
    e.preventDefault()
    e.stopPropagation()
    const d = destino(e)
    marca.hidden = !d
    if (!d) return
    const { x, y, w, h } = d.alvo.marca
    Object.assign(marca.style, { transform: `translate(${x}px, ${y}px)`, width: `${w}px`, height: `${h}px` })
    e.dataTransfer!.dropEffect = arrastado()?.tipo === 'bloco' && !e.ctrlKey ? 'move' : 'copy'
  }
  const sair = (e: DragEvent) => { if (!area.contains(e.relatedTarget as Node | null)) marca.hidden = true }
  const soltar = (e: DragEvent) => {
    if (!aceita(e)) { if (arrastado() && !temDono(e)) { e.preventDefault(); e.stopPropagation() } return }
    e.preventDefault()
    e.stopPropagation()
    marca.hidden = true
    const d = destino(e), a = arrastado()
    arrastar(null)
    if (!d) return
    const { ed, alvo } = d, { tr } = ed.vista.state
    if (!a) {
      const novos = [...(e.dataTransfer?.files ?? [])].flatMap((f) => { const i = importarArquivo(f); if (!i) avisarUsuario(t('“{0}” não é compatível. Use áudio ou imagem.', f.name)); return i ? [material.create({ id: i.id })] : [] })
      if (novos.length) ed.vista.dispatch(passoNovo(inserir(tr, alvo, novos)))
      return
    }
    if (a.tipo === 'item') {
      const cabem = levados(a).filter((id) => !contem(id, ed))
      if (!cabem.length) return avisarUsuario(t('Não é possível incorporar uma nota nela mesma.'))
      const novos = cabem.map((id) => material.create({ id }))
      ed.vista.dispatch(passoNovo(inserir(tr, alvo, novos)).setMeta('deslizar', true))
      pousarNo(ed, novos[0])
      return
    }
    if (a?.tipo !== 'bloco' || a.ed.vista.isDestroyed) return
    const no = a.ed.vista.state.doc.nodeAt(a.pos)
    if (!no) return
    const copia = e.ctrlKey ? renovarTracos(ed.fatiaDe(no), comNovosIds, novoId).content.firstChild! : undefined
    if (a.ed.id === ed.id) { moverBloco(ed.vista, a.pos, alvo, copia); return pousarNo(ed, copia ?? no) }
    if (no.type === material && contem(no.attrs.id, ed)) return avisarUsuario(t('Não é possível incorporar uma nota nela mesma.'))
    // Entre notas, tirar de uma e pôr na outra é uma ação só para o desfazer.
    juntar(() => {
      ed.vista.dispatch(passoNovo(inserir(tr, alvo, copia ?? no)).setMeta('deslizar', true))
      if (!copia) a.ed.vista.dispatch(passoNovo(retirar(a.ed.vista.state.tr, a.pos)).setMeta('deslizar', true))
    })
    pousarNo(ed, copia ?? no)
  }
  /** O que se segurava assenta em cima do bloco, no lugar em que ele ficou. */
  const pousarNo = (ed: EditorVivo, no: No) => pousarEm(() => {
    let onde: number | null = null
    if (ed.vista.isDestroyed) return null
    ed.vista.state.doc.descendants((n, pos) => { if (n === no) onde ??= pos; return onde === null && !n.isTextblock })
    const dom = onde === null ? null : ed.vista.nodeDOM(onde)
    return dom instanceof HTMLElement ? dom : null
  })
  /** Arrastar um bloco já escolhido, como um áudio, segue o mesmo caminho da alça. */
  const arrasteDoEditor = (e: DragEvent) => {
    if (alca.contains(e.target as Node)) return
    for (const ed of pagina.editores) {
      const { selection } = ed.vista.state
      if (selection instanceof NodeSelection && selection.node.isBlock && ed.vista.dom.contains(e.target as Node)) { arrastar({ tipo: 'bloco', ed, pos: selection.from }); return }
    }
  }

  alca.addEventListener('dragstart', comecar)
  alca.addEventListener('dragend', terminar)
  alca.addEventListener('click', abrirMenu)
  area.addEventListener('pointermove', passar)
  area.addEventListener('pointerleave', esconder)
  area.addEventListener('keydown', esconder, true)
  area.addEventListener('dragstart', arrasteDoEditor)
  area.addEventListener('dragend', terminar)
  area.addEventListener('dragover', sobre, true)
  area.addEventListener('dragleave', sair, true)
  area.addEventListener('drop', soltar, true)
  return () => { alca.remove(); marca.remove() }
}
/** Verdadeiro se pôr "id" em "ed" faria uma nota aparecer dentro dela mesma. */
function contem(id: string, ed: EditorVivo): boolean { return itens.get(id)?.tipo === 'nota' && (id === ed.id || ed.caminho.includes(id)) }
