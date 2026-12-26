// Abas do estudo e o caminho percorrido em cada uma. Uma aba guarda as páginas que estavam lado a lado.
import { estudo, itens, mudarEstudo, novoId, type Aba, type Estudo } from './acervo'

/** Todas as abas, já com o que está na tela agora. */
export function abasDe(e: Estudo): { lista: Aba[]; atual: number } {
  const lista = e.abas?.length ? e.abas : [{ id: 'primeira', abertas: [], ativa: 0 }], atual = Math.min(e.aba ?? 0, lista.length - 1)
  return { lista: lista.with(atual, { id: lista[atual].id, abertas: e.abertas, ativa: e.ativa }), atual }
}
const mostrar = (lista: Aba[], atual: number) => mudarEstudo({ abas: lista, aba: atual, abertas: lista[atual].abertas.filter((id) => itens.has(id)), ativa: lista[atual].ativa })

export function irParaAba(i: number) { const { lista, atual } = abasDe(estudo()); if (i !== atual && lista[i]) mostrar(lista, i) }
export function andarNasAbas(passo: number) { const { lista, atual } = abasDe(estudo()); irParaAba((atual + passo + lista.length) % lista.length) }
export function abrirAba(abertas: string[] = []) { const { lista, atual } = abasDe(estudo()); mostrar(lista.toSpliced(atual + 1, 0, { id: novoId(), abertas, ativa: 0 }), atual + 1) }
/** Mostra o início nesta aba. Voltar traz de novo o que estava aberto. */
export function irParaInicio() { if (estudo().abertas.length) mudarEstudo({ abertas: [], ativa: 0 }) }
export function fecharAba(i = abasDe(estudo()).atual) {
  const { lista, atual } = abasDe(estudo())
  if (lista.length < 2 || !lista[i]) return
  caminhos.delete(`${estudo().id}:${lista[i].id}`)
  mostrar(lista.toSpliced(i, 1), i < atual ? atual - 1 : Math.min(atual, lista.length - 2))
}

// ---------- voltar e avançar ----------
type Lugar = Pick<Aba, 'abertas' | 'ativa'>
const caminhos = new Map<string, { atras: Lugar[]; frente: Lugar[]; agora: Lugar }>()
const daqui = () => { const e = estudo(), { lista, atual } = abasDe(e); return `${e.id}:${lista[atual].id}` }
const nota = (l: Lugar) => l.abertas[l.ativa]
/** Chamado a cada mudança na tela. Só trocar de nota conta como passo; passar o foco entre duas páginas abertas não. */
export function anotarPasso() {
  const { abertas, ativa } = estudo(), chave = daqui(), agora = { abertas, ativa }, c = caminhos.get(chave)
  if (!c) { caminhos.set(chave, { atras: [], frente: [], agora }); return }
  if (c.agora.abertas.join() !== abertas.join()) { if (nota(c.agora)) { c.atras.push(c.agora); c.frente = [] } }
  c.agora = agora
}
const existe = (l: Lugar) => l.abertas.some((id) => itens.has(id))
export function podeAndar(paraTras: boolean) { const c = caminhos.get(daqui()); return !!c && (paraTras ? c.atras : c.frente).some(existe) }
export function andar(paraTras: boolean) {
  const c = caminhos.get(daqui())
  if (!c) return
  const de = paraTras ? c.atras : c.frente
  let l = de.pop()
  while (l && !existe(l)) l = de.pop()
  if (!l) return
  ;(paraTras ? c.frente : c.atras).push(c.agora)
  c.agora = { abertas: l.abertas.filter((id) => itens.has(id)), ativa: l.ativa }
  mudarEstudo(c.agora)
}
