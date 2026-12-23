import type { EditorVivo } from './editor'
import type { Gatilho } from './extensoes'
import { criarLoja } from './loja'

/** O que está aberto por cima da página. A interface lê daqui; o editor só avisa. */
export const menus = criarLoja<{
  sugestao: { editor: EditorVivo; gatilho: Gatilho; tecla?: (e: KeyboardEvent) => boolean } | null
  bloco: { editor: EditorVivo; pos: number; x: number; y: number } | null
  quadro: { editor: EditorVivo; pos: number } | null
  busca: boolean
  ajuda: boolean
}>({ sugestao: null, bloco: null, quadro: null, busca: false, ajuda: false })
