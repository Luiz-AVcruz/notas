// Ponto de encontro entre a interface e o conteúdo da página.
import type { EditorVivo } from './editor'

export type Como = 'aqui' | 'lado' | 'aba' | 'espiar'
export interface Destino { como?: Como; origem?: string; pos?: number }
/** A interface diz como abrir. O conteúdo só pede. */
export const acoes: { abrir: (id: string, destino?: Destino) => void } = { abrir: () => {} }

let avisador: (texto: string, desfazer?: () => void) => void = () => {}
export const definirAvisador = (f: typeof avisador) => { avisador = f }
export const avisarUsuario = (texto: string, desfazer?: () => void) => avisador(texto, desfazer)

/** Trecho a destacar assim que a nota aparecer. */
export const irPara = new Map<string, number>()

export type Arrastado = { tipo: 'item'; id: string; /** Quando são vários, todos eles. */ ids?: string[] } | { tipo: 'pasta'; pasta: string } | { tipo: 'bloco'; ed: EditorVivo; pos: number }
let naMao: Arrastado | null = null
export const arrastado = () => naMao
/** Tudo que vem junto do que se arrasta. */
export const levados = (a: Arrastado | null) => (a?.tipo === 'item' ? a.ids ?? [a.id] : [])
export function arrastar(a: Arrastado | null) { naMao = a; document.body.classList.toggle('arrastando', !!a) }
/** Começa a arrastar algo de uma lista. Quem acompanha o mouse é só o nome, e não a linha inteira. */
export function levar(ev: { dataTransfer: DataTransfer }, a: Arrastado, nome: string) {
  const chip = document.createElement('div')
  chip.className = 'chip-de-arraste'
  chip.append(Object.assign(document.createElement('span'), { textContent: nome }))
  document.body.append(chip)
  ev.dataTransfer.setData('text/plain', nome)
  ev.dataTransfer.effectAllowed = 'copyMove'
  ev.dataTransfer.setDragImage(chip, 0, 0)
  setTimeout(() => chip.remove())
  arrastar(a)
}
