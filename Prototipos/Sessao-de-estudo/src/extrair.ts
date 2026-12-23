// Tornar uma parte da nota independente, sem perder o lugar onde ela estava.
import { Fragment } from 'prosemirror-model'
import { TextSelection } from 'prosemirror-state'
import { criar, excluir, itens } from './acervo'
import { avisarUsuario } from './acoes'
import { faixaDaSecao } from './blocos'
import type { EditorVivo } from './editor'
import { esquema } from './esquema'
import { intocada, juntar, passoNovo, registrarAcao } from './vivas'

const n = esquema.nodes

/** Leva um bloco, ou a seção de um título, para uma nota própria e deixa essa nota incorporada no lugar. */
export function extrair(ed: EditorVivo, pos: number) {
  const { state } = ed.vista, { de, ate } = faixaDaSecao(state, pos), primeiro = state.doc.nodeAt(pos)
  if (!primeiro) return
  const eTitulo = primeiro.type === n.heading, partes = state.doc.slice(eTitulo ? pos + primeiro.nodeSize : de, ate).content
  const nome = primeiro.textContent.trim() || (primeiro.type === n.espaco ? 'Desenho' : primeiro.type === n.material ? itens.get(primeiro.attrs.id)?.titulo ?? 'Nota' : 'Nota'), titulo = nome.length > 60 ? `${nome.slice(0, 57).trimEnd()}…` : nome
  const corpo = partes.size ? partes : Fragment.from(n.paragraph.create())
  const doc = n.doc.create(null, Fragment.from(n.titulo.create(null, esquema.text(titulo))).append(corpo.lastChild!.type === n.paragraph ? corpo : corpo.addToEnd(n.paragraph.create())))
  try { doc.check() } catch { return avisarUsuario('Não consegui separar esta parte.') }
  // Criar a nota e trocá-la na página são um passo só. Ao desfazer, a nota sai do acervo, a não ser que já tenha mudado.
  juntar(() => {
    const { id } = criar('nota', titulo, doc.toJSON())
    let trazer: (() => void) | null = null
    ed.vista.dispatch(passoNovo(state.tr.replaceWith(de, ate, n.material.create({ id }))))
    registrarAcao(() => { trazer = intocada(id) ? excluir(id) : null }, () => trazer?.())
  })
  avisarUsuario(`“${titulo}” agora é uma nota própria e continua aparecendo aqui.`)
}
export function trocarPorVinculo(ed: EditorVivo, pos: number) {
  const { state } = ed.vista, no = state.doc.nodeAt(pos)
  if (no?.type !== n.material) return
  const tr = state.tr.replaceWith(pos, pos + 1, n.paragraph.create(null, n.vinculo.create({ id: no.attrs.id })))
  ed.vista.dispatch(passoNovo(tr.setSelection(TextSelection.create(tr.doc, pos + 2))))
}
