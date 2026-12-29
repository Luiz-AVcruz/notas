import type { Lugar } from './barras'
import type { EditorVivo } from './editor'
import type { Gatilho } from './extensoes'
import { criarLoja } from './loja'

export type Secao = 'geral' | 'editor' | 'aparencia' | 'barras' | 'atalhos'

/** O que está aberto por cima da página. A interface lê daqui; o editor só avisa. */
export const menus = criarLoja<{
  sugestao: { editor: EditorVivo; gatilho: Gatilho; tecla?: (e: KeyboardEvent) => boolean } | null
  /** O menu do botão direito num texto. */
  texto: { editor: EditorVivo; x: number; y: number; /** O link para nota em que se clicou. */ vinculo?: number } | null
  bloco: { editor: EditorVivo; pos: number; x: number; y: number } | null
  /** O que ocupa a tela toda: um desenho no Excalidraw ou o código de um bloco interativo. */
  quadro: { editor: EditorVivo; pos: number } | null
  /** Uma nota ou um áudio, uma pasta, uma aba ou o vazio de um lugar. */
  lista: { id?: string; /** Os que estão selecionados na lista. */ ids?: string[]; parte?: string; /** Veio de uma lista dentro de uma página. Excluir ali só tira da lista. */ tirar?: () => void; /** O botão direito foi na linha da própria nota, na barra lateral. */ naLateral?: boolean; aba?: number; vazio?: 'lista' | 'abas'; /** Já na escolha do modelo. */ modelo?: boolean; /** O menu que mostra e oculta o que há numa barra. */ barra?: Lugar; secao?: 'mostrarAudios' | 'mostrarImagens'; recolher?: { nome: string; fazer: () => void }; x: number; y: number } | null
  /** A linha da barra lateral que está ganhando nome: "p:" e a pasta, "n:" e a nota, ou "f:" e a nota, nos favoritos. */
  nomeando: string | null
  /** Aberta, ou aberta já com um texto. */
  busca: boolean | string
  /** A seção aberta das configurações. */
  /** A nota que a barra lateral deve mostrar. */
  achar: string | null
  config: Secao | null
  lixeira: boolean
  /** O espaço que se está criando, sem id, ou editando. */
  espaco: { id?: string; x: number; y: number } | null
  /** Busca dentro da nota. "vez" muda a cada pedido, para o campo receber o foco de novo. */
  localizar: { id: string; trocar: boolean; vez: number } | null
  /** O endereço de um link que se está escrevendo ou editando. */
  link: { editor: EditorVivo; de: number; ate: number; href: string } | null
  imagem: { endereco: string; nome: string } | null
}>({ sugestao: null, texto: null, bloco: null, quadro: null, lista: null, nomeando: null, achar: null, busca: false, config: null, lixeira: false, espaco: null, localizar: null, link: null, imagem: null })
export const menuDaBarra = (barra: Lugar) => (ev: { shiftKey: boolean; defaultPrevented: boolean; preventDefault: () => void; clientX: number; clientY: number }) => {
  if (ev.defaultPrevented || ev.shiftKey) return
  ev.preventDefault()
  menus.mudar({ lista: { barra, x: ev.clientX, y: ev.clientY } })
}
