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
const escuroNoSistema = matchMedia('(prefers-color-scheme: dark)')
const temaGuardado = localStorage.getItem('notas:tema') as Tema | null
export const aparencia = criarLoja<{ tema: Tema; biblioteca: boolean; detalhes: boolean }>({ tema: temaGuardado ?? (escuroNoSistema.matches ? 'escuro' : 'claro'), biblioteca: localStorage.getItem('notas:biblioteca') !== 'fechada', detalhes: (localStorage.getItem('notas:detalhes') ?? (innerWidth >= 1500 ? 'aberto' : '')) === 'aberto' })
const vestir = () => { document.documentElement.dataset.tema = aparencia.ler().tema }
aparencia.ouvir(vestir)
vestir()
escuroNoSistema.addEventListener('change', (e) => { if (!localStorage.getItem('notas:tema')) aparencia.mudar({ tema: e.matches ? 'escuro' : 'claro' }) })
export function trocarTema() {
  const tema = aparencia.ler().tema === 'escuro' ? 'claro' : 'escuro'
  localStorage.setItem('notas:tema', tema)
  aparencia.mudar({ tema })
}
export function alternarBiblioteca() {
  const biblioteca = !aparencia.ler().biblioteca
  localStorage.setItem('notas:biblioteca', biblioteca ? 'aberta' : 'fechada')
  aparencia.mudar({ biblioteca })
}

export function alternarDetalhes() {
  const detalhes = !aparencia.ler().detalhes
  localStorage.setItem('notas:detalhes', detalhes ? 'aberto' : 'fechado')
  aparencia.mudar({ detalhes })
}

export type Ferramenta = 'escrever' | 'caneta' | 'marca' | 'linha' | 'seta' | 'retangulo' | 'elipse' | 'texto' | 'borracha'
/** O que está na mão. A caneta e o marca-texto lembram cada um a sua cor. */
export const mao = criarLoja<{ ferramenta: Ferramenta; ultima: Ferramenta; cor: string; corMarca: string }>({ ferramenta: 'escrever', ultima: 'caneta', cor: '#1e1e1e', corMarca: '#f2b705' })
export const pegar = (ferramenta: Ferramenta) => mao.mudar(ferramenta === 'escrever' ? { ferramenta } : { ferramenta, ultima: ferramenta })
export const corDe = (f: Ferramenta) => (f === 'marca' ? mao.ler().corMarca : mao.ler().cor)
