// A barra da janela fica junto das abas. Só vale na janela própria: no navegador, quem cuida disso é ele.
import { useEffect, useState } from 'react'

type Tauri = { invoke<T>(comando: string, dados?: unknown): Promise<T> }
const w = window as unknown as { __notasSemBorda?: boolean; __TAURI_INTERNALS__?: Tauri }
export const janelaPropria = !!w.__notasSemBorda && !!w.__TAURI_INTERNALS__
const pedir = <T,>(acao: string) => w.__TAURI_INTERNALS__!.invoke<T>(`plugin:window|${acao}`, { label: 'notas' }).catch((e) => { console.error(acao, e); return undefined })
export const alternarMaximizar = () => pedir('toggle_maximize')

/** Lugares que movem a janela quando se arrasta uma parte vazia deles. */
const ALCAS = '.faixa, .folga, .abas, .topo, .atividades, .vao, .barra-solta'

export function ligarJanela() {
  if (!janelaPropria) return
  document.documentElement.dataset.janela = ''
  const aoVazio = (e: MouseEvent) => e.button === 0 && e.target instanceof Element && e.target.matches(ALCAS) && !document.fullscreenElement
  let inicio: { x: number; y: number } | null = null
  addEventListener('pointerdown', (e) => { inicio = aoVazio(e) ? { x: e.clientX, y: e.clientY } : null })
  addEventListener('mousedown', (e) => { if (aoVazio(e)) e.preventDefault() })
  // Só depois de andar um pouco, para o duplo clique continuar sendo duplo clique.
  addEventListener('pointermove', (e) => { if (inicio && e.buttons & 1 && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 3) { inicio = null; void pedir('start_dragging') } })
  addEventListener('pointerup', () => { inicio = null })
  addEventListener('dblclick', (e) => { if (aoVazio(e)) void alternarMaximizar() })
}

export function BotoesDaJanela() {
  const [cheia, setCheia] = useState(false)
  useEffect(() => {
    if (!janelaPropria) return
    const ver = () => void pedir<boolean>('is_maximized').then((v) => { setCheia(!!v); document.documentElement.toggleAttribute('data-maximizada', !!v) })
    ver()
    addEventListener('resize', ver)
    return () => removeEventListener('resize', ver)
  }, [])
  if (!janelaPropria) return null
  const botao = (nome: string, acao: string, d: string) => <button type="button" aria-label={nome} title={nome} className={acao} onClick={() => void pedir(acao)}><svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg></button>
  return (
    <div className="botoes-da-janela" role="group" aria-label="Janela">
      {botao('Minimizar', 'minimize', 'M1.5 6h9')}
      {botao(cheia ? 'Restaurar' : 'Maximizar', 'toggle_maximize', cheia ? 'M1.5 3.500h7v7h-7zM3.5 3.500v-2h7v7h-2' : 'M1.5 1.500h9v9h-9z')}
      {botao('Fechar', 'close', 'M1.5 1.500l9 9M10.5 1.500l-9 9')}
    </div>
  )
}
