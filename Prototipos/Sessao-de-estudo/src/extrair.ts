// Tornar uma parte da nota independente, sem perder o lugar onde ela estava.
import { t } from './idiomas'
import { Fragment, Node, Slice } from 'prosemirror-model'
import { TextSelection } from 'prosemirror-state'
import { criar, estudo, excluir, itens, lugares, novoId } from './acervo'
import { avisarUsuario } from './acoes'
import { faixaDaSecao } from './blocos'
import type { EditorVivo } from './editor'
import { esquema, renovarTracos } from './esquema'
import { comNovosIds } from './tinta'
import { descarregar, intocada, juntar, passoNovo, registrarAcao } from './vivas'

const n = esquema.nodes

/** Leva um bloco, ou a seção de um título, para uma nota própria e deixa essa nota incorporada no lugar. */
export function extrair(ed: EditorVivo, pos: number) {
  const { state } = ed.vista, { de, ate } = faixaDaSecao(state, pos), primeiro = state.doc.nodeAt(pos)
  if (!primeiro) return
  const eTitulo = primeiro.type === n.heading, partes = state.doc.slice(eTitulo ? pos + primeiro.nodeSize : de, ate).content
  const nome = primeiro.textContent.trim() || (primeiro.type === n.espaco ? t('Desenho') : primeiro.type === n.material ? itens.get(primeiro.attrs.id)?.titulo ?? t('Nota') : t('Nota')), titulo = nome.length > 60 ? `${nome.slice(0, 57).trimEnd()}…` : nome
  const corpo = partes.size ? partes : Fragment.from(n.paragraph.create())
  const doc = n.doc.create(null, Fragment.from(n.titulo.create(null, esquema.text(titulo))).append(corpo.lastChild!.type === n.paragraph ? corpo : corpo.addToEnd(n.paragraph.create())))
  try { doc.check() } catch { return avisarUsuario(t('Não foi possível extrair este bloco.')) }
  // Criar a nota e trocá-la na página são um passo só. Ao desfazer, a nota sai do acervo, a não ser que já tenha mudado.
  juntar(() => {
    const { id } = criar('nota', titulo, doc.toJSON())
    let trazer: (() => void) | null = null
    ed.vista.dispatch(passoNovo(state.tr.replaceWith(de, ate, n.material.create({ id }))))
    registrarAcao(() => { trazer = intocada(id) ? excluir(id) : null }, () => trazer?.(), ed.id)
  })
  avisarUsuario(t('“{0}” virou uma nova nota e está incorporada aqui.', titulo))
}
export function trocarPorVinculo(ed: EditorVivo, pos: number) {
  const { state } = ed.vista, no = state.doc.nodeAt(pos)
  if (no?.type !== n.material) return
  const tr = state.tr.replaceWith(pos, pos + 1, n.paragraph.create(null, n.vinculo.create({ id: no.attrs.id })))
  ed.vista.dispatch(passoNovo(tr.setSelection(TextSelection.create(tr.doc, pos + 2))))
}
/** Uma cópia da nota, na mesma pasta. Áudios e imagens são os mesmos arquivos. */
export function duplicar(id: string): string | null {
  descarregar()
  const nota = itens.get(id)
  if (nota?.tipo !== 'nota') return null
  const nome = nota.titulo.replace(/ \(cópia(?: \d+)?\)$/, ''), nomes = new Set([...itens.values()].map((i) => i.titulo))
  let titulo = t('{0} (cópia)', nome)
  for (let k = 2; nomes.has(titulo); k++) titulo = t('{0} (cópia {1})', nome, k)
  const onde = lugares(nota)
  return copiaDe(nota.conteudo, titulo, Object.keys(onde).length ? { ...onde } : { [estudo().id]: '' })
}
/** Uma nota nova com o mesmo conteúdo e outro título, que pode ficar vazio. */
export function copiaDe(conteudo: any, titulo: string, em: Record<string, string>): string | null {
  let doc: Node
  try { doc = Node.fromJSON(esquema, conteudo); doc = doc.copy(renovarTracos(new Slice(doc.content, 0, 0), comNovosIds, novoId).content) } catch { avisarUsuario(t('Não foi possível copiar esta nota.')); return null }
  const nova = criar('nota', titulo || t('Sem título'), doc.copy(doc.content.replaceChild(0, n.titulo.create(null, titulo ? esquema.text(titulo) : null))).toJSON(), em)
  let trazer: (() => void) | null = null
  registrarAcao(() => { trazer = excluir(nova.id) }, () => trazer?.(), nova.id)
  return nova.id
}
