import type { EditorVivo } from './editor'
import type { Gatilho } from './extensoes'
import { criarLoja } from './loja'

/** O que está aberto por cima da página. A interface lê daqui; o editor só avisa. */
export const menus = criarLoja<{
  sugestao: { editor: EditorVivo; gatilho: Gatilho; tecla?: (e: KeyboardEvent) => boolean } | null
  bloco: { editor: EditorVivo; pos: number; x: number; y: number } | null
  quadro: { editor: EditorVivo; pos: number } | null
  /** Uma nota, um áudio ou uma parte da biblioteca. */
  lista: { id?: string; parte?: string; x: number; y: number; nomear?: () => void } | null
  /** Aberta, ou aberta já com um texto. */
  busca: boolean | string
  ajuda: boolean
}>({ sugestao: null, bloco: null, quadro: null, lista: null, busca: false, ajuda: false })
