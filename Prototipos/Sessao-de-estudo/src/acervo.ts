// Estado do acervo no navegador: itens, estudos, assinaturas e gravação.
import { useSyncExternalStore } from 'react'

export type Tipo = 'nota' | 'audio' | 'imagem'
export interface Item { id: string; tipo: Tipo; titulo: string; criado: string; alterado: string; conteudo: any }
export interface Parada { item: string; pos: number; trecho: string; quando: string; som?: { audio: string; t: number } }
export interface Estudo {
  id: string; nome: string; proximo: string; alterado: string
  abertas: string[]; ativa: number; rolagem: Record<string, number>; parada?: Parada
}

export const itens = new Map<string, Item>()
export let estudos: Estudo[] = []
let atualId = ''

type Ouvinte = () => void
const porItem = new Map<string, Set<Ouvinte>>()
const daLista = new Set<Ouvinte>(), deEstudo = new Set<Ouvinte>(), deTexto = new Set<Ouvinte>()
let versaoLista = 0, versaoEstudo = 0, versaoTexto = 0, relogioTexto = 0

const avisar = (grupo?: Set<Ouvinte>) => { if (grupo) for (const f of [...grupo]) f() }
const avisarLista = () => { versaoLista++; avisar(daLista) }
const avisarEstudo = () => { versaoEstudo++; avisar(deEstudo) }
function avisarTexto() {
  clearTimeout(relogioTexto)
  relogioTexto = window.setTimeout(() => { versaoTexto++; avisar(deTexto) }, 350)
}
const assinar = (grupo: Set<Ouvinte>) => (f: Ouvinte) => { grupo.add(f); return () => { grupo.delete(f) } }
export function ouvirItem(id: string, f: Ouvinte) {
  let grupo = porItem.get(id)
  if (!grupo) porItem.set(id, (grupo = new Set()))
  return assinar(grupo)(f)
}

export const useItem = (id: string) => useSyncExternalStore((f) => ouvirItem(id, f), () => itens.get(id))
export const useLista = () => { useSyncExternalStore(assinar(daLista), () => versaoLista); return [...itens.values()] }
export const useVersaoTexto = () => useSyncExternalStore(assinar(deTexto), () => versaoTexto)
export const useEstudo = () => { useSyncExternalStore(assinar(deEstudo), () => versaoEstudo); return estudo() }
export const estudo = () => estudos.find((e) => e.id === atualId)!

// ---------- gravação ----------
export type Situacao = 'salvo' | 'salvando' | 'falha' | 'outra-janela'
let situacao: Situacao = 'salvo', sessao = '0', emVoo: [string, Envio] | null = null
const daSituacao = new Set<Ouvinte>()
interface Envio { caminho: string; metodo: 'PUT' | 'DELETE'; corpo: () => string | Blob | undefined }
const pendentes = new Map<string, Envio>()
let relogioGravar = 0, gravando = false
export const cabecalho = () => ({ 'x-notas': sessao })
export const useSituacao = () => useSyncExternalStore(assinar(daSituacao), () => situacao)
function mudarSituacao(s: Situacao) { if (s !== situacao && situacao !== 'outra-janela') { situacao = s; avisar(daSituacao) } }

const enviar = (e: Envio, naSaida = false) => fetch(e.caminho, { method: e.metodo, headers: cabecalho(), body: e.corpo(), keepalive: naSaida })
let prazo = Infinity
/** Grava depois de uma pausa curta, mas nunca mais tarde que o primeiro prazo pedido. Quem digita sem parar também é salvo. */
function agendar(chave: string, envio: Envio, espera = 900) {
  pendentes.set(chave, envio)
  // Outra janela assumiu: o que ainda terminar aqui, como uma gravação, vai direto para o resgate.
  if (situacao === 'outra-janela') { clearTimeout(relogioGravar); relogioGravar = window.setTimeout(resgatar, 400); return }
  if (situacao === 'salvo') mudarSituacao('salvando')
  const quando = Date.now() + espera
  if (quando >= prazo) return
  prazo = quando
  clearTimeout(relogioGravar)
  relogioGravar = window.setTimeout(gravarTudo, espera)
}
/** O arquivo recém-criado já pode ser usado daqui, sem esperar chegar ao disco. */
const locais = new Map<string, Blob>(), enderecos = new Map<string, string>()
export const midiaLocal = (nome: string) => locais.get(nome)
export function enderecoDe(nome: string): string {
  const b = locais.get(nome)
  if (!b) return `/api/midia/${nome}`
  if (!enderecos.has(nome)) enderecos.set(nome, URL.createObjectURL(b))
  return enderecos.get(nome)!
}
/** Acrescenta um pedaço ao arquivo que está sendo gravado. Se não der certo, o arquivo inteiro vai no fim de qualquer jeito. */
export const continuarMidia = (nome: string, pedaco: Blob, desde: number) => fetch(`/api/midia/${nome}?desde=${desde}`, { method: 'PUT', headers: cabecalho(), body: pedaco }).then((r) => r.ok, () => false)
export function enviarMidia(nome: string, dados: Blob) {
  locais.set(nome, dados)
  agendar(`m:${nome}`, { caminho: `/api/midia/${nome}`, metodo: 'PUT', corpo: () => dados }, 0)
}
export async function gravarTudo() {
  if (situacao === 'outra-janela') return
  // Já há uma gravação a caminho. Quando ela acabar, grava o que chegou depois.
  if (gravando) { clearTimeout(relogioGravar); prazo = Infinity; return }
  gravando = true
  clearTimeout(relogioGravar)
  prazo = Infinity
  // Uma falha não segura os outros: tenta todos e volta aos que não foram.
  let falhou = false
  for (const chave of [...pendentes.keys()]) {
    const envio = pendentes.get(chave)
    if (!envio) continue
    pendentes.delete(chave)
    emVoo = [chave, envio]
    try {
      const r = await enviar(envio)
      if (r.status === 409) { if (!pendentes.has(chave)) pendentes.set(chave, envio); gravando = false; mudarSituacao('outra-janela'); return resgatar() }
      if (!r.ok) throw new Error(String(r.status))
    } catch {
      if (!pendentes.has(chave)) pendentes.set(chave, envio)
      falhou = true
    }
  }
  gravando = false
  emVoo = null
  if (falhou) mudarSituacao('falha'); else if (!pendentes.size) mudarSituacao('salvo'); else if (situacao === 'falha') mudarSituacao('salvando')
  if (pendentes.size && prazo === Infinity) { prazo = Date.now() + (falhou ? 3000 : 300); relogioGravar = window.setTimeout(gravarTudo, falhou ? 3000 : 300) }
}
/** O que esta janela ainda não tinha gravado vai para uma pasta à parte, sem sobrescrever a versão mais nova. */
function resgatar() {
  for (const envio of pendentes.values()) {
    const corpo = envio.corpo()
    if (corpo instanceof Blob) enviar(envio).catch(() => {}) // áudio e imagem têm nome próprio e nunca se sobrepõem
    else if (envio.metodo === 'PUT' && typeof corpo === 'string') fetch(envio.caminho.replace(/^\/api\/\w+/, '/api/resgate'), { method: 'PUT', headers: cabecalho(), body: corpo }).catch(() => {})
  }
  pendentes.clear()
}

/** O editor acumula digitação por instantes; estas funções a entregam antes de gravar. */
export const antesDeGravar = new Set<() => void>()
const entregar = () => antesDeGravar.forEach((f) => f())
/** Envia o que falta de um jeito que sobrevive ao fechamento da página. Devolve o que não coube. */
function despedir(): number {
  // Se o servidor não está respondendo, sair agora perderia tudo que falta.
  if (situacao === 'falha') return pendentes.size
  let sobra = 0, usado = 0
  // O que está a caminho seria interrompido pela saída, então vai de novo.
  for (const [chave, envio] of [...pendentes, ...(emVoo && !pendentes.has(emVoo[0]) ? [emVoo] : [])]) {
    const tamanho = new Blob([envio.corpo() ?? '']).size
    if (usado + tamanho > 60_000) { sobra++; continue } // limite dos navegadores para envios na saída
    usado += tamanho
    pendentes.delete(chave)
    enviar(envio, true).then((r) => { if (!r.ok) throw new Error() }).catch(() => { if (!pendentes.has(chave)) agendar(chave, envio) })
  }
  if (!pendentes.size && !gravando) mudarSituacao('salvo')
  return sobra
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { entregar(); gravarTudo() } })
addEventListener('beforeunload', (e) => {
  if (situacao === 'outra-janela') return
  // Um texto solto ou um nome ainda em edição se conclui ao perder o foco.
  const campo = document.activeElement
  if (campo instanceof HTMLElement && campo.matches('textarea, input')) campo.blur()
  entregar()
  if (despedir()) { gravarTudo(); e.preventDefault() }
})

const envioDoItem = (id: string): Envio => ({ caminho: `/api/itens/${id}`, metodo: 'PUT', corpo: () => JSON.stringify(itens.get(id)) })
const envioDosEstudos: Envio = { caminho: '/api/estudos', metodo: 'PUT', corpo: () => JSON.stringify(estudos) }

// ---------- itens ----------
export const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => (n % 36).toString(36)).join('')

export function criar(tipo: Tipo, titulo: string, conteudo: any): Item {
  const agora = new Date().toISOString()
  const item = { id: novoId(), tipo, titulo, criado: agora, alterado: agora, conteudo }
  itens.set(item.id, item)
  agendar(`i:${item.id}`, envioDoItem(item.id), 50)
  avisarLista(); avisarTexto()
  return item
}
export function alterar(id: string, mudanca: Partial<Pick<Item, 'titulo' | 'conteudo'>>) {
  const antes = itens.get(id)
  if (!antes) return
  itens.set(id, { ...antes, ...mudanca, alterado: new Date().toISOString() })
  agendar(`i:${id}`, envioDoItem(id))
  avisar(porItem.get(id))
  if (mudanca.titulo !== undefined && mudanca.titulo !== antes.titulo) avisarLista()
  avisarTexto()
}
/** Tira do acervo e devolve uma função que traz de volta. No disco, o arquivo vai para a lixeira. */
export function excluir(id: string) {
  entregar()
  const item = itens.get(id)
  if (!item) return () => {}
  itens.delete(id)
  agendar(`i:${id}`, { caminho: `/api/itens/${id}`, metodo: 'DELETE', corpo: () => undefined }, 50)
  avisarLista(); avisar(porItem.get(id)); avisarTexto()
  return () => {
    // Já pode ter voltado por outro caminho, e ter mudado desde então.
    if (itens.has(id)) return
    itens.set(id, item)
    agendar(`i:${id}`, envioDoItem(id), 50)
    avisarLista(); avisar(porItem.get(id)); avisarTexto()
  }
}
const EXT_AUDIO = /\.(wav|mp3|flac|ogg|opus|m4a|webm)$/i, EXT_IMAGEM = /\.(png|jpe?g|webp|gif|avif)$/i
const EXT_DO_TIPO: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mpeg': 'mp3', 'audio/flac': 'flac', 'audio/ogg': 'ogg' }
export function importarArquivo(arquivo: File): Item | null {
  const ext = (EXT_AUDIO.exec(arquivo.name) ?? EXT_IMAGEM.exec(arquivo.name))?.[1].toLowerCase() ?? EXT_DO_TIPO[arquivo.type]
  if (!ext) return null
  const nome = `${novoId()}.${ext}`
  enviarMidia(nome, arquivo)
  const titulo = arquivo.name.replace(/\.[^.]+$/, '')
  return criar(EXT_AUDIO.test(`.${ext}`) ? 'audio' : 'imagem', /^image$/i.test(titulo) ? 'Imagem colada' : titulo, { arquivo: nome })
}

// ---------- estudos ----------
export function mudarEstudo(mudanca: Partial<Estudo>, calado = false) {
  const i = estudos.findIndex((e) => e.id === atualId)
  if (i < 0) return
  estudos = estudos.with(i, { ...estudos[i], ...mudanca, alterado: new Date().toISOString() })
  agendar('estudos', envioDosEstudos, 1500)
  if (!calado) avisarEstudo()
}
export function trocarEstudo(id: string) {
  atualId = id
  localStorage.setItem('notas:estudo', id)
  lembrarRetomada()
  avisarEstudo()
}
export const notaVazia = (titulo = '') => ({ type: 'doc', content: [titulo ? { type: 'titulo', content: [{ type: 'text', text: titulo }] } : { type: 'titulo' }, { type: 'paragraph' }] })
export function criarEstudo(nome: string) {
  const nota = criar('nota', nome, notaVazia(nome))
  const novo: Estudo = { id: novoId(), nome, proximo: '', alterado: new Date().toISOString(), abertas: [nota.id], ativa: 0, rolagem: {} }
  estudos = [novo, ...estudos]
  agendar('estudos', envioDosEstudos, 50)
  trocarEstudo(novo.id)
}
/** Onde se parou da última vez, se já faz algum tempo. Vale até a nota aparecer na tela, quando a marca passa a ficar no trecho. */
export let retomada: Parada | undefined
function lembrarRetomada() { const p = estudo().parada; retomada = p && Date.now() - Date.parse(p.quando) > 5 * 60000 ? p : undefined }
export function encerrarRetomada() { if (retomada) { retomada = undefined; avisarEstudo() } }

export let ilegiveis: string[] = []
export async function carregar() {
  const r = await fetch('/api/acervo')
  if (!r.ok) throw new Error('o servidor local não respondeu')
  const dados = await r.json()
  sessao = String(dados.sessao)
  for (const i of dados.itens) itens.set(i.id, i)
  ilegiveis = dados.ilegiveis
  estudos = dados.estudos
  const ultimo = localStorage.getItem('notas:estudo')
  atualId = estudos.some((e) => e.id === ultimo) ? ultimo! : estudos.toSorted((a, b) => b.alterado.localeCompare(a.alterado))[0].id
  lembrarRetomada()
}

// ---------- texto, relações e busca ----------
export const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** "pos" é a posição do bloco no documento. */
export interface Trecho { texto: string; secao: string; pos: number }

const FOLHAS = new Set(['material', 'espaco', 'vinculo', 'regua', 'quebra'])
export function trechosDaNota(conteudo: any): Trecho[] {
  const saida: Trecho[] = []
  let secao = ''
  const escrito = (tracos: any[] | null | undefined, pos: number) => {
    for (const e of tracos ?? []) if (e.type === 'text' && e.text?.trim()) saida.push({ texto: e.originalText ?? e.text, secao: 'escrito no desenho', pos })
  }
  const andar = (no: any, pos: number): number => {
    if (no.type === 'text') return no.text.length
    if (FOLHAS.has(no.type)) { escrito(no.attrs?.tracos, pos); return 1 }
    if (['titulo', 'paragraph', 'heading', 'code_block'].includes(no.type)) {
      const texto = (no.content ?? []).map((f: any) => f.text ?? (f.type === 'vinculo' ? itens.get(f.attrs.id)?.titulo ?? '' : ' ')).join('')
      if (no.type === 'heading') secao = texto
      if (texto.trim() && no.type !== 'titulo') saida.push({ texto, secao: no.type === 'heading' ? '' : secao, pos })
      const vistos = new Set<string>()
      for (const f of no.content ?? []) for (const m of f.marks ?? []) if (m.type === 'risco' && !vistos.has(m.attrs.id)) { vistos.add(m.attrs.id); escrito(m.attrs.tracos, pos) }
    }
    let dentro = pos + 1
    for (const f of no.content ?? []) dentro += andar(f, dentro)
    return dentro + 1 - pos
  }
  let pos = 0
  for (const f of conteudo?.content ?? []) pos += andar(f, pos)
  return saida
}
export const trechos = (item: Item): Trecho[] => (item.tipo === 'nota' ? trechosDaNota(item.conteudo) : [])

/** Itens que aparecem dentro deste, por incorporação ou vínculo. */
export function referencias(item: Item): string[] {
  const ids = new Set<string>()
  if (item.tipo === 'nota') {
    const andar = (no: any) => {
      if (no.type === 'material' || no.type === 'vinculo') ids.add(no.attrs.id)
      // Uma ligação com um áudio também é uso, mesmo que ele não apareça nesta nota.
      for (const m of no.attrs?.momentos ?? []) ids.add(m.audio)
      const riscos = [no.attrs?.tracos, ...(no.marks ?? []).filter((m: any) => m.type === 'risco').map((m: any) => m.attrs.tracos)]
      for (const e of riscos.flatMap((r) => r ?? [])) if (e.customData?.momento) ids.add(e.customData.momento.audio)
      for (const m of no.marks ?? []) if (m.type === 'momento') ids.add(m.attrs.audio)
      no.content?.forEach(andar)
    }
    andar(item.conteudo)
  }
  return [...ids]
}
export const usadoEm = (id: string) => [...itens.values()].filter((i) => i.id !== id && referencias(i).includes(id))

export interface Achado { item: Item; trechos: Trecho[]; pontos: number }
export function buscar(consulta: string): Achado[] {
  const termos = normalizar(consulta).split(/\s+/).filter(Boolean)
  if (!termos.length) return []
  const achados: Achado[] = []
  for (const item of itens.values()) {
    const titulo = normalizar(item.titulo), todos = trechos(item)
    const completo = titulo + '\n' + todos.map((x) => normalizar(x.texto)).join('\n')
    if (!termos.every((x) => completo.includes(x))) continue
    const bons = todos.map((x) => ({ x, n: termos.filter((k) => normalizar(x.texto).includes(k)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)
    const pontos = termos.filter((x) => titulo.includes(x)).length * 10 + (titulo.startsWith(termos[0]) ? 5 : 0) + Math.min(bons.length, 6) + (item.tipo === 'nota' ? 1 : 0)
    achados.push({ item, trechos: bons.slice(0, 3).map((b) => b.x), pontos })
  }
  return achados.sort((a, b) => b.pontos - a.pontos || a.item.titulo.localeCompare(b.item.titulo, 'pt-BR'))
}
export const NOME_TIPO: Record<Tipo, string> = { nota: 'Nota', audio: 'Áudio', imagem: 'Imagem' }
