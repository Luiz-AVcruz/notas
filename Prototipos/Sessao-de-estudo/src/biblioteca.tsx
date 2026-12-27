// A barra lateral do estudo. Mostra só o que é dele: pastas, notas e, recolhidos, os áudios e as imagens que elas usam.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { irParaAbaDe } from './abas'
import { acoes, arrastado, arrastar, avisarUsuario, levar } from './acoes'
import { criar, criarEstudo, doEstudo, estaNaPasta, estudo, estudos, ilegiveis, itens, lugares, mudarEstudo, nomeDaPasta, normalizar, notaVazia, ondeFica, paiDaPasta, podeSair, quando, referencias, renomearEstudo, retomada, tirarEstudo, trocarEstudo, useEstudo, useLista, useVersaoTexto, type Item } from './acervo'
import { coresDe } from './cores'
import { Icone } from './icones'
import { alternarBiblioteca, aparencia, preferencias } from './loja'
import { menus } from './menus'
import { apagar, arvore, chaveDaPasta, excluirPasta, levarAosFavoritos, levarNota, moverPasta, mudarTitulo, novaPasta, pastaVazia, removerPasta, renomearPasta } from './pastas'
import { alternar } from './som'
import { registrarAcao } from './vivas'

/** Até este tanto de notas, as pastas começam abertas. Acima disso, só a pasta em que se está. */
const CABEM = 40
/** Os dois-pontos evitam confusão com uma pasta de mesmo nome. */
const SEM_PASTA = 'sem parte:', FAVORITOS = 'favoritos:', AUDIOS = 'áudios:', IMAGENS = 'imagens:'

export const novaNota = (pasta?: string) => { const n = criar('nota', 'Sem título', notaVazia(), pasta === undefined ? undefined : { [estudo().id]: pasta }); acoes.abrir(n.id, { como: preferencias.ler().notaNova }) }

const abrirPasta = (chave: string, aberta: boolean) => mudarEstudo({ desdobradas: { ...estudo().desdobradas, [chave]: aberta } })
/** Abre esta pasta e as que estão em volta dela. */
const abrirAte = (pasta: string) => { const abrir: Record<string, boolean> = { [SEM_PASTA]: true }; for (let p = pasta; p; p = paiDaPasta(p)) abrir[p] = true; mudarEstudo({ desdobradas: { ...estudo().desdobradas, ...abrir } }) }
/** Troca o nome na barra lateral, de onde quer que se tenha pedido. */
export function nomear(o: { id: string } | { pasta: string }) {
  if (!aparencia.ler().biblioteca) alternarBiblioteca()
  if ('pasta' in o) { abrirAte(paiDaPasta(o.pasta)); return menus.mudar({ nomeando: `p:${o.pasta}` }) }
  const i = itens.get(o.id)!
  if (i.tipo === 'nota') abrirAte(lugares(i)[estudo().id] ?? ''); else abrirPasta(i.tipo === 'audio' ? AUDIOS : IMAGENS, true)
  menus.mudar({ nomeando: `n:${o.id}` })
}
export const criarPasta = (pai = '') => nomear({ pasta: novaPasta(pai) })

/** Campo que aparece no lugar do nome. Enter ou clicar fora guarda, Esc desiste. Pelo teclado, o foco volta para o nome. */
function Nome({ valor, rotulo, aoGuardar, aoFim }: { valor: string; rotulo: string; aoGuardar: (nome: string) => void; aoFim: () => void }) {
  return <input autoFocus defaultValue={valor} aria-label={rotulo} spellCheck={false} onFocus={(ev) => { ev.target.select(); ev.target.scrollIntoView({ block: 'nearest' }) }} onBlur={(ev) => { const nome = ev.target.value.trim(); if (nome && nome !== valor) aoGuardar(nome); aoFim() }}
    onKeyDown={(ev) => {
      if (ev.key !== 'Enter' && ev.key !== 'Escape') return
      const campo = ev.currentTarget, lugar = campo.parentElement
      ev.stopPropagation()
      if (ev.key === 'Escape') campo.value = valor
      campo.blur()
      requestAnimationFrame(() => lugar?.querySelector('button')?.focus())
    }} />
}

/** Onde cairia o que se arrasta. "marca" é o que se vê: "dentro:pasta", ou "antes:" e "depois:" de uma linha. */
interface Alvo { marca: string; pasta?: string; soltar: () => string | undefined }

export function Biblioteca({ ativa }: { ativa?: string }) {
  useLista()
  useVersaoTexto()
  const { ondeParou, mostrarAudios, mostrarImagens } = preferencias.usar(), { nomeando } = menus.usar()
  const e = useEstudo(), [filtro, setFiltro] = useState(''), listas = useRef<HTMLDivElement>(null)
  const [levada, setLevada] = useState<string | null>(null), [sobre, setSobre] = useState<string | null>(null), [chegou, setChegou] = useState<string | null>(null)
  const { notas, materiais } = doEstudo(e.id), tudo = arvore(), q = normalizar(filtro.trim()), bate = (i: Item) => !q || normalizar(i.titulo).includes(q)
  const pastaDe = (id?: string) => { const i = id === undefined ? undefined : itens.get(id); return i && lugares(i)[e.id] }
  const minha = pastaDe(ativa), soltas = tudo.get('')!.notas.filter(bate), temPastas = tudo.size > 1
  const deFora = e.abertas.map((id) => itens.get(id)).filter((i) => i !== undefined && !(e.id in lugares(i)) && bate(i)) as Item[]
  const audios = materiais.filter((i) => i.tipo === 'audio' && bate(i)), imagens = materiais.filter((i) => i.tipo === 'imagem' && bate(i))
  const favoritos = (e.favoritos ?? []).map((id) => itens.get(id)).filter((i) => i !== undefined && bate(i)) as Item[]
  const muitas = notas.length > CABEM, padrao = (chave: string) => (chave === AUDIOS || chave === IMAGENS ? false : chave === FAVORITOS || !muitas || (minha !== undefined && (chave === SEM_PASTA ? !minha : estaNaPasta(minha, chave))))
  const estaAberta = (chave: string) => !!q || (e.desdobradas?.[chave] ?? padrao(chave))
  /** Contando as pastas de dentro. */
  const quantas = (p: string): number => { const c = tudo.get(p)!; return c.notas.filter(bate).length + c.pastas.reduce((t, f) => t + quantas(f), 0) }
  const algumaAberta = [...tudo.keys()].some((p) => p && estaAberta(p))
  const recolherTudo = () => mudarEstudo({ desdobradas: { ...e.desdobradas, ...Object.fromEntries([...tudo.keys()].filter(Boolean).map((p) => [p, !algumaAberta])), [FAVORITOS]: !algumaAberta, ...(algumaAberta ? { [AUDIOS]: false, [IMAGENS]: false } : {}) } })

  // Ao ir para uma nota, a lista mostra onde ela está, mesmo que a pasta estivesse recolhida.
  const antes = useRef({ ativa, estudo: e.id })
  useEffect(() => {
    if (antes.current.estudo === e.id && antes.current.ativa !== ativa && minha !== undefined) {
      const fechada = !minha ? muitas && !estaAberta(SEM_PASTA) : [...tudo.keys()].some((p) => p && estaNaPasta(minha, p) && !estaAberta(p))
      if (fechada) abrirAte(minha)
    }
    antes.current = { ativa, estudo: e.id }
    requestAnimationFrame(() => {
      const l = listas.current, r = l?.querySelector('li.ativa')?.getBoundingClientRect(), a = l?.getBoundingClientRect()
      if (l && r && a && (r.top < a.top || r.bottom > a.bottom)) l.scrollTop += (r.top + r.bottom - a.top - a.bottom) / 2
    })
  }, [ativa, e.id])
  // O filtro esconderia a linha que está ganhando nome.
  useEffect(() => { if (nomeando) setFiltro('') }, [nomeando])

  // ---------- arrastar ----------
  /** No meio de uma pasta, entra nela. Na beirada, fica antes ou depois. Entre notas, muda a ordem. No vazio, sai de todas as pastas. */
  const alvo = (ev: React.DragEvent): Alvo | null => {
    const a = arrastado(), nota = a?.tipo === 'item' && itens.get(a.id)?.tipo === 'nota' ? a.id : undefined, pasta = a?.tipo === 'pasta' ? a.pasta : undefined
    if (nota === undefined && pasta === undefined) return null
    const perto = () => [...listas.current!.querySelectorAll<HTMLElement>('[data-linha]')].find((l) => { const r = l.getBoundingClientRect(); return ev.clientY >= r.top - 5 && ev.clientY <= r.bottom + 5 })
    const linha = (ev.target as HTMLElement).closest<HTMLElement>('[data-linha]') ?? perto(), secao = (linha ?? (ev.target as HTMLElement)).closest<HTMLElement>('section')
    const r = linha?.getBoundingClientRect(), altura = r ? (ev.clientY - r.top) / r.height : 0, tipo = linha?.dataset.linha![0], qual = linha?.dataset.linha!.slice(2) ?? ''
    if (secao?.dataset.chave === FAVORITOS) {
      if (nota === undefined || qual === nota) return null
      return { marca: tipo === 'f' ? `${altura > 0.5 ? 'depois' : 'antes'}:f:${qual}` : `dentro:${FAVORITOS}`, soltar: () => { levarAosFavoritos(nota, tipo === 'f' ? { de: qual, depois: altura > 0.5 } : undefined); return `f:${nota}` } }
    }
    const dentro = (p: string): Alvo | null => {
      if (nota !== undefined) return pastaDe(nota) === p ? null : { marca: `dentro:${p}`, pasta: p, soltar: () => { levarNota(nota, p); return `n:${nota}` } }
      if (paiDaPasta(pasta!) === p || estaNaPasta(p, pasta!)) return null
      return { marca: `dentro:${p}`, pasta: p, soltar: () => { const c = moverPasta(pasta!, p); return c && `p:${c}` } }
    }
    const entre = (p: string, outra: string, depois: boolean): Alvo | null => {
      const c = tudo.get(p)!, lista = nota !== undefined ? c.notas.map((n) => n.id) : c.pastas, eu = nota ?? pasta!, para = lista.indexOf(outra) + (depois ? 1 : 0), de = lista.indexOf(eu)
      // Ao lado de onde já está, nada mudaria.
      if (de >= 0 && (para === de || para === de + 1)) return null
      const junto = { de: nota !== undefined ? outra : chaveDaPasta(outra), depois }
      return { marca: `${depois ? 'depois' : 'antes'}:${nota !== undefined ? 'n' : 'p'}:${outra}`, pasta: p, soltar: () => { if (nota !== undefined) { levarNota(nota, p, junto); return `n:${nota}` } const c = moverPasta(pasta!, p, junto); return c && `p:${c}` } }
    }
    if (tipo === 'p') {
      if (pasta !== undefined && !q && !estaNaPasta(qual, pasta)) {
        const aberta = estaAberta(qual) && !pastaVazia(qual)
        if (altura < 0.28) return entre(paiDaPasta(qual), qual, false)
        if (altura > 0.72 && !aberta) return entre(paiDaPasta(qual), qual, true)
      }
      return dentro(qual)
    }
    const onde = secao ? secao.dataset.parte : ''
    if (onde === undefined) return null
    // Entre as notas de outra pasta só há um ponto a escolher se a ordem é manual. Senão, a nota vai para o lugar dela na ordem.
    if (tipo === 'n' && nota !== undefined && !q && (pastaDe(nota) === onde || e.manual)) return entre(onde, qual, altura > 0.5)
    if (secao || q) return dentro(onde)
    // No vazio da lista, o que já está fora de todas as pastas vai para o fim.
    const { pastas, notas: aqui } = tudo.get('')!
    return dentro('') ?? (nota !== undefined ? entre('', aqui.at(-1)!.id, true) : pastas.length ? entre('', pastas.at(-1)!, true) : null)
  }
  const espera = useRef({ pasta: '', relogio: 0, abertas: [] as string[] })
  const parar = () => { clearTimeout(espera.current.relogio); espera.current.pasta = '' }
  const passar = (a: Alvo | null) => {
    setSobre(a?.marca ?? null)
    // Parar em cima de uma pasta fechada abre a pasta.
    const p = a?.marca.startsWith('dentro:') && a.pasta && !estaAberta(a.pasta) ? a.pasta : ''
    if (p === espera.current.pasta) return
    parar()
    if (p) { espera.current.pasta = p; espera.current.relogio = window.setTimeout(() => { abrirPasta(p, true); espera.current.abertas.push(p) }, 500) }
  }
  const comecar = (chave: string) => { espera.current.abertas = []; setLevada(chave) }
  /** As pastas abertas só de passagem se fecham, menos aquela em que se soltou. */
  const terminar = (onde?: string) => {
    parar(); arrastar(null); setLevada(null); setSobre(null)
    const fechar = espera.current.abertas.filter((p) => onde === undefined || !estaNaPasta(onde, p))
    espera.current.abertas = []
    if (fechar.length) mudarEstudo({ desdobradas: { ...estudo().desdobradas, ...Object.fromEntries(fechar.map((p) => [p, false])) } })
  }
  const piscar = (chave?: string) => {
    if (!chave) return
    setChegou(chave)
    requestAnimationFrame(() => listas.current?.querySelector('.chegou')?.scrollIntoView({ block: 'nearest' }))
    setTimeout(() => setChegou((c) => (c === chave ? null : c)), 900)
  }
  const sinais = (chave: string) => `${levada === chave ? ' levada' : ''}${chegou === chave ? ' chegou' : ''}${sobre === `antes:${chave}` ? ' antes' : sobre === `depois:${chave}` ? ' depois' : ''}`

  // ---------- linhas ----------
  const cores = coresDe(), aoNomear = (chave: string | null) => menus.mudar({ nomeando: chave })
  const linha = (i: Item, grupo: 'n' | 'f' = 'n') => { const chave = `${grupo}:${i.id}`; return <Linha key={i.id} i={i} chave={chave} sinais={sinais(chave)} ativa={ativa === i.id} aberta={e.abertas.includes(i.id)} nomeando={nomeando === chave} aoNomear={(sim) => aoNomear(sim ? chave : null)} aoLevar={() => comecar(chave)} aoLargar={() => terminar()}
    // Nos favoritos, cada nota continua com a cor da pasta dela.
    cor={grupo === 'f' ? cores.get(lugares(i)[e.id] ?? '') ?? '' : undefined} /> }
  const Seta = <svg className="seta" viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.500" /></svg>
  const grupo = (chave: string, nome: string, icone: string, lista: Item[], parte?: string) => {
    const aberta = estaAberta(chave)
    return <section key={chave} data-chave={chave} data-parte={parte} data-pasta="" className={`${aberta ? '' : 'recolhida'}${sobre === `dentro:${parte ?? chave}` ? ' recebe' : ''}`}>
      <h2 className={!aberta && ondeParou && lista.some((i) => i.id === retomada?.item) ? 'parada' : ''}><button type="button" aria-expanded={aberta} onClick={() => { if (!q) abrirPasta(chave, !aberta) }}>{Seta}<Icone nome={icone} tamanho={18} /><span>{nome}</span>{!aberta && <small>{lista.length}</small>}</button></h2>
      {aberta && <div className="dentro"><ul>{lista.map((i) => linha(i, chave === FAVORITOS ? 'f' : 'n'))}</ul></div>}
    </section>
  }
  const pasta = (p: string): ReactNode => {
    const { pastas, notas: aqui } = tudo.get(p)!, aberta = estaAberta(p), nome = nomeDaPasta(p), chave = `p:${p}`, total = quantas(p), mudando = nomeando === chave
    if (q && !total) return null
    const opcoes = (x: number, y: number) => menus.mudar({ lista: { parte: p, x, y } })
    return <section key={p} data-chave={p} data-parte={p} data-pasta={cores.get(p) ?? ''} className={`${aberta ? '' : 'recolhida'}${sobre === `dentro:${p}` ? ' recebe' : ''}`}>
      <h2 data-linha={chave} className={`${!aberta && ondeParou && retomada && pastaDe(retomada.item) !== undefined && estaNaPasta(pastaDe(retomada.item)!, p) ? 'parada' : ''}${sinais(chave)}`} onContextMenu={(ev) => { if (mudando) return; ev.preventDefault(); opcoes(ev.clientX, ev.clientY) }}>
        {mudando ? <Nome valor={nome} rotulo="Novo nome da pasta" aoGuardar={(novo) => renomearPasta(p, novo)} aoFim={() => aoNomear(null)} />
          : <button type="button" draggable aria-expanded={aberta} title={nome} onDragStart={(ev) => { levar(ev, { tipo: 'pasta', pasta: p }, nome); comecar(chave) }} onDragEnd={() => terminar()} onClick={() => { if (!q) abrirPasta(p, !aberta) }}
              onKeyDown={(ev) => { if (ev.key === 'F2') aoNomear(chave); if (ev.key === 'Delete') { if (pastaVazia(p)) removerPasta(p); else excluirPasta(p) } }}>{Seta}<Icone nome="pasta" tamanho={18} /><span>{nome}</span>{!aberta && <small>{total}</small>}</button>}
        {!mudando && <button type="button" className="lateral" aria-label={`Opções da pasta “${nome}”`} title="Opções" onClick={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); opcoes(r.left, r.bottom + 4) }}><Icone nome="mais" tamanho={15} /></button>}
      </h2>
      {aberta && <div className="dentro">{pastas.map(pasta)}<ul>{aqui.filter(bate).map((i) => linha(i))}</ul></div>}
    </section>
  }
  const menuDaLista = (x: number, y: number, secao?: 'mostrarAudios' | 'mostrarImagens') => menus.mudar({ lista: { vazio: 'lista', secao, recolher: temPastas ? { nome: algumaAberta ? 'Recolher tudo' : 'Expandir tudo', fazer: recolherTudo } : undefined, x, y } })
  const teclas = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    const aqui = ev.target as HTMLElement
    if (!/^Arrow/.test(ev.key) || ev.altKey || aqui.matches('input')) return
    const bs = [...ev.currentTarget.querySelectorAll<HTMLButtonElement>('h2 > button:first-child, li > button:first-child')], b = aqui.closest('h2, li')?.querySelector('button') as HTMLButtonElement, i = bs.indexOf(b), aberta = b.getAttribute('aria-expanded')
    ev.preventDefault()
    if (ev.key === 'ArrowDown') bs[i + 1]?.focus()
    else if (ev.key === 'ArrowUp') bs[i - 1]?.focus()
    // Para a direita, abre e depois entra. Para a esquerda, fecha e depois sai para a pasta de cima.
    else if (ev.key === 'ArrowRight') { if (aberta === 'false') b.click(); else if (aberta === 'true' && b.closest('section')!.contains(bs[i + 1] ?? null)) bs[i + 1].focus() }
    else if (aberta === 'true') b.click()
    else (aberta === null ? b.closest('section') : b.closest('section')!.parentElement!.closest('section'))?.querySelector<HTMLButtonElement>('h2 > button')?.focus()
  }
  return (
    <nav className="biblioteca" aria-label="Notas" onContextMenu={(ev) => { if (ev.defaultPrevented || ev.shiftKey || (ev.target as HTMLElement).matches('input')) return; ev.preventDefault(); const s = (ev.target as HTMLElement).closest('section')?.dataset.chave; menuDaLista(ev.clientX, ev.clientY, s === AUDIOS ? 'mostrarAudios' : s === IMAGENS ? 'mostrarImagens' : undefined) }}>
      <div className="cabeca"><label><Icone nome="buscar" tamanho={16} /><input value={filtro} onChange={(ev) => setFiltro(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Escape') setFiltro('') }} placeholder="Filtrar" aria-label="Filtrar notas" spellCheck={false} /></label><button type="button" aria-label="Nova nota" title="Nova nota (Ctrl+N ou Alt+N)" onClick={() => novaNota()}><Icone nome="notaNova" tamanho={19} /></button><button type="button" aria-label="Nova pasta" title="Nova pasta" onClick={() => criarPasta()}><Icone nome="pastaNova" tamanho={19} /></button><button type="button" className="estreito" aria-label="Opções da lista" title="Opções da lista" onClick={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); menuDaLista(r.right - 230, r.bottom + 4) }}><Icone nome="mais" tamanho={17} /></button></div>
      <div ref={listas} className={`listas${sobre === 'dentro:' ? ' recebe' : ''}`} onKeyDown={teclas}
        onDragOver={(ev) => { const a = alvo(ev); if (a) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move' } passar(a) }} onDragLeave={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) passar(null) }}
        onDrop={(ev) => { const a = alvo(ev); if (!a) return terminar(); ev.preventDefault(); terminar(a.pasta); piscar(a.soltar()) }}>
        {favoritos.length > 0 && grupo(FAVORITOS, 'Favoritos', 'estrela', favoritos)}
        {deFora.length > 0 && <section data-chave="fora:"><h2><span>De outro estudo</span></h2><ul>{deFora.map((i) => linha(i))}</ul></section>}
        {tudo.get('')!.pastas.map(pasta)}
        {/* Com poucas notas, as que não têm pasta ficam à vista, sem título. */}
        {soltas.length > 0 && (muitas && temPastas ? grupo(SEM_PASTA, 'Sem pasta', 'nota', soltas, '') : <section data-parte=""><ul>{soltas.map((i) => linha(i))}</ul></section>)}
        {/* Ao filtrar, o que está oculto também aparece. */}
        {audios.length > 0 && (mostrarAudios || !!q) && grupo(AUDIOS, 'Áudios', 'onda', audios)}{imagens.length > 0 && (mostrarImagens || !!q) && grupo(IMAGENS, 'Imagens', 'imagem', imagens)}
        {!notas.length && !q && <p className="nada">Este estudo ainda não tem notas.</p>}
        {!!q && !deFora.length && !notas.some(bate) && !materiais.some(bate) && <p className="nada">Nenhum título com “{filtro.trim()}” neste estudo.<button type="button" onClick={() => menus.mudar({ busca: filtro.trim() })}>Buscar em todas as notas</button></p>}
        {!!ilegiveis.length && <p className="nada">{ilegiveis.length} {ilegiveis.length === 1 ? 'arquivo não pôde ser lido' : 'arquivos não puderam ser lidos'} em dados: {ilegiveis.join(', ')}</p>}
      </div>
    </nav>
  )
}

interface DaLinha { i: Item; chave: string; sinais: string; ativa: boolean; aberta: boolean; nomeando: boolean; cor?: number | ''; aoNomear: (sim: boolean) => void; aoLevar: () => void; aoLargar: () => void }
function Linha({ i, chave, sinais, ativa, aberta, nomeando, cor, aoNomear, aoLevar, aoLargar }: DaLinha) {
  const nota = i.tipo === 'nota', parou = !aberta && preferencias.ler().ondeParou && retomada?.item === i.id ? retomada : undefined, daqui = estudo().id in lugares(i)
  const abrir = (ev: { altKey: boolean; ctrlKey: boolean }) => { const como = ev.altKey ? 'espiar' : ev.ctrlKey ? 'lado' : nota ? preferencias.ler().aoClicar : 'aqui'; if (como !== 'aba' || !irParaAbaDe(i.id)) acoes.abrir(i.id, { como }) }
  const opcoes = (x: number, y: number) => menus.mudar({ lista: { id: i.id, x, y } })
  const dica = `${parou ? `Você parou aqui (${quando(parou.quando)}). ` : ''}${nota ? `${daqui ? '' : `Fica em ${ondeFica(i)}. `}Ctrl+clique abre ao lado. Alt+clique pré-visualiza.` : `${i.titulo}. O clique leva até a nota onde está.`} Arraste para pôr numa página${nota ? ' ou em outra pasta' : ''}.`
  return (
    <li data-linha={nota ? chave : undefined} data-pasta={cor} className={`${aberta ? 'aberta' : ''}${ativa ? ' ativa' : ''}${parou ? ' parada' : ''}${sinais}`} onContextMenu={(ev) => { if (nomeando) return; ev.preventDefault(); opcoes(ev.clientX, ev.clientY) }}>
      {nomeando ? <Nome valor={i.titulo} rotulo="Novo nome" aoGuardar={(t) => mudarTitulo(i, t)} aoFim={() => aoNomear(false)} />
        : <button type="button" draggable title={dica} onDragStart={(ev) => { levar(ev, { tipo: 'item', id: i.id }, i.titulo || 'Sem título'); aoLevar() }} onDragEnd={aoLargar} onMouseDown={(ev) => { if (ev.button === 1) ev.preventDefault() }} onAuxClick={(ev) => { if (ev.button === 1) acoes.abrir(i.id, { como: nota ? 'aba' : 'aqui' }) }} onClick={abrir}
            onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); abrir(ev) } if (ev.key === 'F2') aoNomear(true); if (ev.key === 'Delete') apagar(i) }}><Icone nome={nota ? 'nota' : i.tipo === 'audio' ? 'onda' : 'imagem'} tamanho={16} /><span>{i.titulo}</span></button>}
      {!nomeando && nota && referencias(i).some((x) => itens.get(x)?.tipo === 'audio') && <span className="tem-audio" title="Tem gravação"><Icone nome="onda" tamanho={14} /></span>}
      {!nomeando && <span className="laterais">
        {nota ? <button type="button" className="lateral" aria-label={`Abrir “${i.titulo}” ao lado`} title="Abrir ao lado" onClick={() => acoes.abrir(i.id, { como: 'lado' })}><Icone nome="lado" tamanho={15} /></button>
          : i.tipo === 'audio' && <button type="button" className="lateral" aria-label={`Reproduzir “${i.titulo}”`} title="Reproduzir" onClick={() => alternar(i.id)}><Icone nome="tocar" tamanho={15} /></button>}
        <button type="button" className="lateral" aria-label={`Opções de “${i.titulo}”`} title="Opções" onClick={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); opcoes(r.left, r.bottom + 4) }}><Icone nome="mais" tamanho={15} /></button>
      </span>}
    </li>
  )
}

// ---------- estudos ----------
export function Estudos() {
  useLista()
  const e = useEstudo(), [aberto, setAberto] = useState(false), [nome, setNome] = useState(''), [nomeando, setNomeando] = useState<string | null>(null), caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (ev: PointerEvent) => { if (!caixa.current?.contains(ev.target as Node)) setAberto(false) }
    addEventListener('pointerdown', fora, true)
    return () => removeEventListener('pointerdown', fora, true)
  }, [aberto])
  const tirar = (id: string, n: string) => { const trazer = tirarEstudo(id); if (!trazer) return; let volta = trazer; avisarUsuario(`O estudo “${n}” foi excluído.`, registrarAcao(() => volta(), () => { volta = tirarEstudo(id) ?? volta })) }
  return (
    <div className="estudos" ref={caixa} onKeyDown={(ev) => { if (ev.key === 'Escape') setAberto(false) }}>
      <button type="button" aria-expanded={aberto} data-inicial={[...e.nome][0]?.toUpperCase()} onClick={() => setAberto(!aberto)} onContextMenu={(ev) => { ev.preventDefault(); setAberto(true) }}><span>{e.nome}</span><svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.500" /></svg></button>
      {aberto && (
        <div className="flutuante menu">
          {estudos.toSorted((a, b) => b.alterado.localeCompare(a.alterado)).map((x) => (
            <div key={x.id} className="um-estudo">
              {nomeando === x.id ? <Nome valor={x.nome} rotulo="Novo nome do estudo" aoGuardar={(n) => renomearEstudo(x.id, n)} aoFim={() => setNomeando(null)} />
                : <button type="button" aria-current={x.id === e.id} onClick={() => { setAberto(false); if (x.id !== e.id) trocarEstudo(x.id) }}><strong>{x.nome}</strong><small>{quando(x.alterado)}{x.proximo && ` · ${x.proximo}`}</small></button>}
              <button type="button" className="lateral" aria-label={`Renomear “${x.nome}”`} title="Renomear" onClick={() => setNomeando(x.id)}><Icone nome="caneta" tamanho={14} /></button>
              {podeSair(x.id) && <button type="button" className="lateral" aria-label={`Excluir o estudo “${x.nome}”`} title="Excluir estudo vazio" onClick={() => tirar(x.id, x.nome)}><Icone nome="fechar" tamanho={13} /></button>}
            </div>
          ))}
          <form onSubmit={(ev) => { ev.preventDefault(); const n = nome.trim(); if (!n) return; setNome(''); setAberto(false); criarEstudo(n) }}>
            <input value={nome} onChange={(ev) => setNome(ev.target.value)} placeholder="Novo estudo" aria-label="Nome do novo estudo" spellCheck={false} />
            <button type="submit" disabled={!nome.trim()}>Criar</button>
          </form>
        </div>
      )}
    </div>
  )
}
