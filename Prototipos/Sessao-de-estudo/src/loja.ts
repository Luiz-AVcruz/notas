import { useSyncExternalStore } from 'react'

export function criarLoja<T extends object>(inicial: T) {
  let valor = inicial
  const ouvintes = new Set<() => void>()
  const ouvir = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }
  return {
    ler: () => valor,
    mudar(m: Partial<T>) { valor = { ...valor, ...m }; for (const f of [...ouvintes]) f() },
    ouvir,
    usar: () => useSyncExternalStore(ouvir, () => valor),
  }
}

export type Tema = 'claro' | 'escuro'
/** Aparências em comparação. "tamanho" aumenta a página inteira, para os riscos continuarem no lugar em relação ao texto. */
export const VISUAIS = { maquina: { nome: 'Máquina', tamanho: 1.18 }, estudio: { nome: 'Estúdio', tamanho: 1.1 }, partitura: { nome: 'Partitura', tamanho: 1.15 } }
export type Visual = keyof typeof VISUAIS
const visualGuardado = localStorage.getItem('notas:visual') as Visual | null
const escuroNoSistema = matchMedia('(prefers-color-scheme: dark)')
const temaGuardado = localStorage.getItem('notas:tema') as Tema | null
export const aparencia = criarLoja<{ tema: Tema; visual: Visual; biblioteca: boolean }>({ visual: visualGuardado && visualGuardado in VISUAIS ? visualGuardado : 'maquina', tema: temaGuardado ?? (escuroNoSistema.matches ? 'escuro' : 'claro'), biblioteca: localStorage.getItem('notas:biblioteca') !== 'fechada' })
const vestir = () => { const { tema, visual } = aparencia.ler(); Object.assign(document.documentElement.dataset, { tema, visual }) }
aparencia.ouvir(vestir)
vestir()
escuroNoSistema.addEventListener('change', (e) => { if (!localStorage.getItem('notas:tema')) aparencia.mudar({ tema: e.matches ? 'escuro' : 'claro' }) })
export function trocarTema() {
  const tema = aparencia.ler().tema === 'escuro' ? 'claro' : 'escuro'
  localStorage.setItem('notas:tema', tema)
  aparencia.mudar({ tema })
}
export function trocarVisual(visual: Visual) {
  localStorage.setItem('notas:visual', visual)
  aparencia.mudar({ visual })
}
export function alternarBiblioteca() {
  const biblioteca = !aparencia.ler().biblioteca
  localStorage.setItem('notas:biblioteca', biblioteca ? 'aberta' : 'fechada')
  aparencia.mudar({ biblioteca })
}

export type Ferramenta = 'escrever' | 'caneta' | 'marca' | 'linha' | 'seta' | 'retangulo' | 'elipse' | 'texto' | 'borracha'
/** O que está na mão. A caneta e o marca-texto lembram cada um a sua cor. */
export const mao = criarLoja<{ ferramenta: Ferramenta; ultima: Ferramenta; cor: string; corMarca: string }>({ ferramenta: 'escrever', ultima: 'caneta', cor: '#1e1e1e', corMarca: '#f2b705' })
export const pegar = (ferramenta: Ferramenta) => mao.mudar(ferramenta === 'escrever' ? { ferramenta } : { ferramenta, ultima: ferramenta })
export const corDe = (f: Ferramenta) => (f === 'marca' ? mao.ler().corMarca : mao.ler().cor)
