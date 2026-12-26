// A biblioteca do estudo. Mostra só o que é dele: notas, em partes ou soltas, e, recolhidos, os áudios e as imagens que elas usam.
import { useEffect, useRef, useState } from 'react'
import { acoes, arrastado, arrastar, avisarUsuario } from './acoes'
import { alterar, criar, criarEstudo, doEstudo, estudo, estudos, excluir, ilegiveis, itens, lugares, mudarEstudo, normalizar, notaVazia, ondeFica, partesDe, podeSair, porEm, quando, renomearEstudo, retomada, tirarEstudo, trocarEstudo, usadoEm, useEstudo, useLista, useVersaoTexto, type Item } from './acervo'
import { Icone } from './icones'
import { aparencia, trocarVisual, VISUAIS, type Visual } from './loja'
import { menus } from './menus'
import { alternar, largarSom, som } from './som'
import { registrarAcao } from './vivas'

/** Até este tanto de notas, as partes começam abertas. Acima disso, só a parte em que se está. */
const CABEM = 40
/** Os dois-pontos evitam confusão com uma parte de mesmo nome. */
const SEM_PARTE = 'sem parte:'

export const novaNota = (parte?: string) => { const n = criar('nota', 'Sem título', notaVazia(), parte === undefined ? undefined : { [estudo().id]: parte }); acoes.abrir(n.id, { como: 'lado' }) }

/** Leva a nota para outro lugar. Se ela sair da vista, um aviso diz para onde foi. */
function mover(id: string, em: Record<string, string>, aviso?: string) {
  const antes = lugares(itens.get(id)!)
  porEm(id, em)
  const desfazer = registrarAcao(() => porEm(id, antes), () => porEm(id, em))
  if (aviso) avisarUsuario(aviso, desfazer)
}
function renomearParte(de: string, para: string) {
  const { id } = estudo(), antes = doEstudo(id).notas.map((n) => [n.id, lugares(n)] as const).filter(([, em]) => em[id] === de), { desdobradas } = estudo()
  const por = (nome: string) => { for (const [nota, em] of antes) porEm(nota, { ...em, [id]: nome }) }
  if (para === de) return
  if (desdobradas?.[de] !== undefined && para) mudarEstudo({ desdobradas: { ...desdobradas, [para]: desdobradas[de] } })
  por(para)
  registrarAcao(() => por(de), () => por(para))
}
function apagar(i: Item) {
  if (som.ler().gravando && som.ler().audio === i.id) return avisarUsuario('Pare a gravação antes de tirá-la do acervo.')
  const usos = usadoEm(i.id).length
  const tirar = () => { largarSom(i.id); return excluir(i.id) }
  let trazer = tirar()
  const desfazer = registrarAcao(() => trazer(), () => { trazer = tirar() })
  avisarUsuario(`“${i.titulo}” saiu do acervo${usos ? ` e deixou de aparecer em ${usos} ${usos === 1 ? 'nota' : 'notas'}` : ''}. Ctrl+Z traz de volta.`, desfazer)
}
function mudarTitulo(i: Item, titulo: string) {
  const t = titulo.trim(), antes = i.titulo
  if (!t || t === antes) return
  alterar(i.id, { titulo: t })
  registrarAcao(() => alterar(i.id, { titulo: antes }), () => alterar(i.id, { titulo: t }))
}

/** Campo que aparece no lugar do nome. Enter ou clicar fora guarda, Esc desiste. Pelo teclado, o foco volta para o nome. */
function Nome({ valor, rotulo, aoGuardar, aoFim }: { valor: string; rotulo: string; aoGuardar: (nome: string) => void; aoFim: () => void }) {
  return <input autoFocus defaultValue={valor} aria-label={rotulo} spellCheck={false} onFocus={(ev) => ev.target.select()} onBlur={(ev) => { const nome = ev.target.value.trim(); if (nome && nome !== valor) aoGuardar(nome); aoFim() }}
    onKeyDown={(ev) => {
      if (ev.key !== 'Enter' && ev.key !== 'Escape') return
      const campo = ev.currentTarget, lugar = campo.parentElement
      ev.stopPropagation()
      if (ev.key === 'Escape') campo.value = valor
      campo.blur()
      requestAnimationFrame(() => lugar?.querySelector('button')?.focus())
    }} />
}

export function Biblioteca({ ativa }: { ativa?: string }) {
  useLista()
  useVersaoTexto()
  const e = useEstudo(), [filtro, setFiltro] = useState(''), [nomeando, setNomeando] = useState<string | null>(null), [sobre, setSobre] = useState<string | null>(null), listas = useRef<HTMLDivElement>(null)
  const { notas, materiais } = doEstudo(e.id), q = normalizar(filtro.trim()), bate = (i: Item) => !q || normalizar(i.titulo).includes(q)
  const parteDe = (id?: string) => { const i = id === undefined ? undefined : itens.get(id); return i && lugares(i)[e.id] }
  const partes = new Map<string, Item[]>(partesDe(e.id).map((p) => [p, []])), soltas: Item[] = [], minha = parteDe(ativa)
  for (const n of notas) if (bate(n)) (partes.get(lugares(n)[e.id]) ?? soltas).push(n)
  const deFora = e.abertas.map((id) => itens.get(id)).filter((i) => i !== undefined && !(e.id in lugares(i)) && bate(i)) as Item[]
  const audios = materiais.filter((i) => i.tipo === 'audio' && bate(i)), imagens = materiais.filter((i) => i.tipo === 'imagem' && bate(i))
  const estaAberta = (chave: string, padrao: boolean) => !!q || (e.desdobradas?.[chave] ?? padrao), abrirParte = (chave: string, aberta: boolean) => mudarEstudo({ desdobradas: { ...estudo().desdobradas, [chave]: aberta } })
  const muitas = notas.length > CABEM, padrao = (parte: string) => !muitas || parte === minha

  // Ao ir para uma nota, a biblioteca mostra onde ela está, mesmo que a parte estivesse recolhida.
  const antes = useRef({ ativa, estudo: e.id })
  useEffect(() => {
    if (antes.current.estudo === e.id && antes.current.ativa !== ativa && minha !== undefined && !estaAberta(minha || SEM_PARTE, padrao(minha))) abrirParte(minha || SEM_PARTE, true)
    antes.current = { ativa, estudo: e.id }
    requestAnimationFrame(() => {
      const l = listas.current, r = l?.querySelector('li.ativa')?.getBoundingClientRect(), a = l?.getBoundingClientRect()
      if (l && r && a && (r.top < a.top || r.bottom > a.bottom)) l.scrollTop += (r.top + r.bottom - a.top - a.bottom) / 2
    })
  }, [ativa, e.id])

  // Soltar uma nota sobre uma parte, ou sobre outra nota, muda o lugar dela. No vazio da lista, ela fica sem parte.
  const alvo = (ev: React.DragEvent) => {
    const a = arrastado(), secao = (ev.target as HTMLElement).closest<HTMLElement>('section'), parte = secao ? secao.dataset.parte : ''
    return a?.tipo === 'item' && parte !== undefined && itens.get(a.id)?.tipo === 'nota' && parteDe(a.id) !== parte ? { id: a.id, parte } : null
  }
  const linha = (i: Item) => <Linha key={i.id} i={i} ativa={ativa === i.id} aberta={e.abertas.includes(i.id)} nomeando={nomeando === i.id} aoNomear={(sim) => setNomeando(sim ? i.id : null)} />
  const cabeca = (chave: string, nome: string, lista: Item[], aberta: boolean, menu = false) => (
    <h2 className={!aberta && lista.some((i) => i.id === retomada?.item) ? 'parada' : ''}>
      {nomeando === `parte:${chave}` ? <Nome valor={nome} rotulo="Novo nome da parte" aoGuardar={(novo) => renomearParte(nome, novo)} aoFim={() => setNomeando(null)} />
        : <button type="button" aria-expanded={aberta} onClick={() => { if (!q) abrirParte(chave, !aberta) }} onContextMenu={menu ? (ev) => { ev.preventDefault(); menus.mudar({ lista: { parte: nome, x: ev.clientX, y: ev.clientY, nomear: () => setNomeando(`parte:${chave}`) } }) } : undefined} onKeyDown={(ev) => { if (menu && ev.key === 'F2') setNomeando(`parte:${chave}`) }}><span>{nome}</span>{!aberta && <small>{lista.length}</small>}<svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.500" /></svg></button>}
      {menu && nomeando !== `parte:${chave}` && <button type="button" className="lateral" aria-label={`Opções da parte “${nome}”`} title="Opções" onClick={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); menus.mudar({ lista: { parte: nome, x: r.left, y: r.bottom + 4, nomear: () => setNomeando(`parte:${chave}`) } }) }}><Icone nome="mais" tamanho={15} /></button>}
    </h2>
  )
  const grupo = (chave: string, nome: string, lista: Item[], ela = false, parte?: string, menu = false) => {
    const aberta = estaAberta(chave, ela)
    return <section key={chave} data-parte={parte} className={`${aberta ? '' : 'recolhida'}${parte !== undefined && sobre === parte ? ' recebe' : ''}`}>{cabeca(chave, nome, lista, aberta, menu)}{aberta && <ul>{lista.map(linha)}</ul>}</section>
  }
  return (
    <nav className="biblioteca" aria-label="Biblioteca">
      <div className="cabeca"><input value={filtro} onChange={(ev) => setFiltro(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Escape') setFiltro('') }} placeholder="Filtrar" aria-label="Filtrar a biblioteca" spellCheck={false} /><button type="button" onClick={() => novaNota()}>Nova nota</button></div>
      <div className={`listas${sobre === '' && !soltas.length ? ' recebe' : ''}`} ref={listas} onDragOver={(ev) => { const a = alvo(ev); if (a) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move' } setSobre(a?.parte ?? null) }} onDragLeave={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setSobre(null) }}
        onDrop={(ev) => { const a = alvo(ev); setSobre(null); if (!a) return; ev.preventDefault(); mover(a.id, { ...lugares(itens.get(a.id)!), [e.id]: a.parte }) }}>
        {deFora.length > 0 && <section><h2><span>De outro estudo</span></h2><ul>{deFora.map(linha)}</ul></section>}
        {/* Com poucas notas, as que não têm parte ficam à vista no começo, sem título. */}
        {muitas && partes.size > 0 ? soltas.length > 0 && grupo(SEM_PARTE, 'Sem parte', soltas, minha === '', '') : soltas.length > 0 && <section data-parte="" className={sobre === '' ? 'recebe' : ''}><ul>{soltas.map(linha)}</ul></section>}
        {[...partes].map(([nome, lista]) => lista.length > 0 && grupo(nome, nome, lista, padrao(nome), nome, true))}
        {audios.length > 0 && grupo('áudios:', 'Áudios', audios)}{imagens.length > 0 && grupo('imagens:', 'Imagens', imagens)}
        {!notas.length && !q && <p className="nada">Este estudo ainda não tem notas.</p>}
        {!!q && !deFora.length && !notas.some(bate) && !materiais.some(bate) && <p className="nada">Nenhum título com “{filtro.trim()}” neste estudo.<button type="button" onClick={() => menus.mudar({ busca: filtro.trim() })}>Buscar em todas as notas</button></p>}
        {!!ilegiveis.length && <p className="nada">{ilegiveis.length} {ilegiveis.length === 1 ? 'arquivo não pôde ser lido' : 'arquivos não puderam ser lidos'} em dados: {ilegiveis.join(', ')}</p>}
      </div>
      <EscolherVisual />
    </nav>
  )
}

/** Sai daqui quando uma das aparências for escolhida. */
function EscolherVisual() {
  const { visual } = aparencia.usar()
  return <div className="escolher-visual" role="group" aria-label="Aparência">{(Object.keys(VISUAIS) as Visual[]).map((v) => <button key={v} type="button" aria-pressed={v === visual} onClick={() => trocarVisual(v)}>{VISUAIS[v].nome}</button>)}</div>
}

function Linha({ i, ativa, aberta, nomeando, aoNomear }: { i: Item; ativa: boolean; aberta: boolean; nomeando: boolean; aoNomear: (sim: boolean) => void }) {
  const nota = i.tipo === 'nota', parou = !aberta && retomada?.item === i.id ? retomada : undefined, daqui = estudo().id in lugares(i)
  const abrir = (ev: { altKey: boolean; ctrlKey: boolean }) => acoes.abrir(i.id, { como: ev.altKey ? 'espiar' : ev.ctrlKey ? 'lado' : 'aqui' }), opcoes = (x: number, y: number) => menus.mudar({ lista: { id: i.id, x, y, nomear: () => aoNomear(true) } })
  const dica = `${parou ? `Você parou aqui (${quando(parou.quando)}). ` : ''}${nota ? `${daqui ? '' : `Fica em ${ondeFica(i)}. `}Ctrl+clique abre ao lado. Alt+clique espia.` : `${i.titulo}. O clique leva até a nota onde está.`} Arraste para pôr numa página${nota ? ' ou em outra parte' : ''}.`
  return (
    <li className={`${aberta ? 'aberta' : ''}${ativa ? ' ativa' : ''}${parou ? ' parada' : ''}`} onContextMenu={(ev) => { if (nomeando) return; ev.preventDefault(); opcoes(ev.clientX, ev.clientY) }}>
      {nomeando ? <Nome valor={i.titulo} rotulo="Novo nome" aoGuardar={(t) => mudarTitulo(i, t)} aoFim={() => aoNomear(false)} />
        : <button type="button" draggable title={dica} onDragStart={(ev) => { ev.dataTransfer.setData('text/plain', i.titulo); ev.dataTransfer.effectAllowed = 'copyMove'; arrastar({ tipo: 'item', id: i.id }) }} onDragEnd={() => arrastar(null)} onClick={abrir}
            onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); abrir(ev) } if (ev.key === 'F2' && !nota) aoNomear(true); if (ev.key === 'Delete') apagar(i) }}>{i.titulo}</button>}
      {!nomeando && <span className="laterais">
        {nota ? <button type="button" className="lateral" aria-label={`Abrir “${i.titulo}” ao lado`} title="Abrir ao lado" onClick={() => acoes.abrir(i.id, { como: 'lado' })}><Icone nome="lado" tamanho={15} /></button>
          : i.tipo === 'audio' && <button type="button" className="lateral" aria-label={`Ouvir “${i.titulo}”`} title="Ouvir" onClick={() => alternar(i.id)}><Icone nome="tocar" tamanho={15} /></button>}
        <button type="button" className="lateral" aria-label={`Opções de “${i.titulo}”`} title="Opções" onClick={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); opcoes(r.left, r.bottom + 4) }}><Icone nome="mais" tamanho={15} /></button>
      </span>}
    </li>
  )
}

// ---------- opções de uma nota, de um áudio ou de uma parte ----------
interface Destino { nome: string; detalhe?: string; fundo?: boolean; usar: () => void }
export function MenuDaLista() {
  const { lista: m } = menus.usar(), caixa = useRef<HTMLDivElement>(null), [passo, setPasso] = useState<'opcoes' | 'mover' | 'tambem'>('opcoes')
  useEffect(() => {
    if (!m) return
    setPasso('opcoes')
    const fora = (ev: PointerEvent) => { if (!caixa.current?.contains(ev.target as Node)) menus.mudar({ lista: null }) }
    const sair = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); menus.mudar({ lista: null }) } }
    addEventListener('pointerdown', fora, true)
    addEventListener('keydown', sair, true)
    caixa.current?.querySelector('button')?.focus()
    return () => { removeEventListener('pointerdown', fora, true); removeEventListener('keydown', sair, true) }
  }, [m])
  const i = m?.id === undefined ? undefined : itens.get(m.id)
  if (!m || (!i && m.parte === undefined)) return null
  const aqui = estudo(), fechar = () => menus.mudar({ lista: null }), fazer = (f: () => void) => () => { fechar(); f() }
  const andar = (ev: React.KeyboardEvent) => {
    if (passo !== 'opcoes' || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return
    ev.preventDefault()
    const bs = [...caixa.current!.querySelectorAll('button')], n = bs.indexOf(document.activeElement as HTMLButtonElement)
    bs[(n + (ev.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus()
  }
  const opcoes: [string, () => void, boolean?][] = !i ? [
    ['Nova nota nesta parte', () => novaNota(m.parte!)], ['Mudar o nome', () => m.nomear?.()], ['Desfazer a parte', () => renomearParte(m.parte!, '')],
  ] : i.tipo === 'nota' ? [
    ['Abrir ao lado', () => acoes.abrir(i.id, { como: 'lado' })],
    ...(aqui.id in lugares(i) ? [['Mover para…', () => setPasso('mover'), true] as [string, () => void, boolean]] : [['Mostrar também neste estudo', () => mover(i.id, { ...lugares(i), [aqui.id]: '' })] as [string, () => void]]),
    ...(estudos.some((e) => !(e.id in lugares(i))) && aqui.id in lugares(i) ? [['Mostrar também em…', () => setPasso('tambem'), true] as [string, () => void, boolean]] : []),
    ...(aqui.id in lugares(i) && Object.keys(lugares(i)).length > 1 ? [['Tirar deste estudo', () => { const { [aqui.id]: _, ...resto } = lugares(i); mover(i.id, resto, `“${i.titulo}” saiu deste estudo e continua em ${ondeFica({ ...i, em: resto })}.`) }] as [string, () => void]] : []),
    ['Tirar do acervo', () => apagar(i)],
  ] : [['Ir até a nota onde está', () => acoes.abrir(i.id, { como: 'aqui' })], ['Mudar o nome', () => m.nomear?.()], ['Tirar do acervo', () => apagar(i)]]

  const levar = (id: string, parte: string) => () => {
    const em = { ...lugares(i!), [id]: parte }
    if (passo === 'mover' && id !== aqui.id) delete em[aqui.id]
    mover(i!.id, em, id === aqui.id ? undefined : `“${i!.titulo}” ${passo === 'mover' ? 'agora fica' : 'aparece também'} em ${ondeFica({ ...i!, em: { [id]: parte } })}.`)
  }
  const destinos: Destino[] = i && passo !== 'opcoes' ? [
    ...(passo === 'mover' ? [...partesDe(aqui.id).filter((p) => p !== lugares(i)[aqui.id]).map((p) => ({ nome: p, usar: levar(aqui.id, p) })), ...(lugares(i)[aqui.id] ? [{ nome: 'Sem parte', usar: levar(aqui.id, '') }] : [])] : []),
    ...estudos.filter((e) => e.id !== aqui.id && (passo === 'mover' || !(e.id in lugares(i)))).flatMap((e) => [{ nome: e.nome, detalhe: 'estudo', usar: levar(e.id, '') }, ...partesDe(e.id).map((p) => ({ nome: `${e.nome} · ${p}`, detalhe: 'estudo', fundo: true, usar: levar(e.id, p) }))]),
  ] : []
  const largura = passo === 'opcoes' ? 230 : 270, altura = passo === 'opcoes' ? opcoes.length * 32 + 12 : 300
  return (
    <div className="flutuante menu" role="menu" ref={caixa} style={{ left: Math.max(8, Math.min(m.x, innerWidth - largura - 8)), top: Math.max(8, Math.min(m.y, innerHeight - altura - 8)) }} onKeyDown={andar}>
      {passo === 'opcoes' ? opcoes.map(([nome, f, fica]) => <button key={nome} type="button" role="menuitem" onClick={fica ? f : fazer(f)}>{nome}</button>)
        : <Escolher key={passo} dica={passo === 'mover' ? 'Escolha, ou crie uma parte' : 'Escolha o estudo'} destinos={destinos} criar={passo === 'mover' ? (nome) => levar(aqui.id, nome)() : undefined} aoFim={fechar} />}
    </div>
  )
}
/** Um campo que filtra os lugares e, se o nome não existe, cria a parte. */
function Escolher({ dica, destinos, criar: novo, aoFim }: { dica: string; destinos: Destino[]; criar?: (nome: string) => void; aoFim: () => void }) {
  const [texto, setTexto] = useState(''), [atual, setAtual] = useState(0), q = normalizar(texto.trim())
  const boas = destinos.filter((d) => (q ? normalizar(d.nome).includes(q) : !d.fundo)).slice(0, 8), nome = texto.trim()
  const linhas: Destino[] = novo && nome && !destinos.some((d) => !d.detalhe && normalizar(d.nome) === q) ? [...boas, { nome: `Criar a parte “${nome}”`, usar: () => novo(nome) }] : boas
  const usar = (d?: Destino) => { if (d) { aoFim(); d.usar() } }
  return (
    <div className="escolher">
      <input autoFocus value={texto} placeholder={dica} aria-label={dica} spellCheck={false} onChange={(ev) => { setTexto(ev.target.value); setAtual(0) }} onKeyDown={(ev) => {
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (linhas.length) setAtual((n) => (n + (ev.key === 'ArrowDown' ? 1 : linhas.length - 1)) % linhas.length) }
        if (ev.key === 'Enter') { ev.preventDefault(); usar(linhas[atual]) }
      }} />
      <div role="listbox">{linhas.map((d, n) => <div key={d.nome} role="option" aria-selected={n === atual} onMouseMove={() => setAtual(n)} onClick={() => usar(d)}><span>{d.nome}</span>{d.detalhe && <small>{d.detalhe}</small>}</div>)}</div>
      {!linhas.length && <p className="nada">{novo ? 'Escreva o nome de uma parte.' : 'Nenhum outro estudo.'}</p>}
    </div>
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
  const tirar = (id: string, n: string) => { const trazer = tirarEstudo(id); if (!trazer) return; let volta = trazer; avisarUsuario(`O estudo “${n}” saiu.`, registrarAcao(() => volta(), () => { volta = tirarEstudo(id) ?? volta })) }
  return (
    <div className="estudos" ref={caixa} onKeyDown={(ev) => { if (ev.key === 'Escape') setAberto(false) }}>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{e.nome}<svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.500" /></svg></button>
      {aberto && (
        <div className="flutuante menu">
          {estudos.toSorted((a, b) => b.alterado.localeCompare(a.alterado)).map((x) => (
            <div key={x.id} className="um-estudo">
              {nomeando === x.id ? <Nome valor={x.nome} rotulo="Novo nome do estudo" aoGuardar={(n) => renomearEstudo(x.id, n)} aoFim={() => setNomeando(null)} />
                : <button type="button" aria-current={x.id === e.id} onClick={() => { setAberto(false); if (x.id !== e.id) trocarEstudo(x.id) }}><strong>{x.nome}</strong><small>{quando(x.alterado)}{x.proximo && ` · ${x.proximo}`}</small></button>}
              <button type="button" className="lateral" aria-label={`Mudar o nome de “${x.nome}”`} title="Mudar o nome" onClick={() => setNomeando(x.id)}><Icone nome="caneta" tamanho={14} /></button>
              {podeSair(x.id) && <button type="button" className="lateral" aria-label={`Tirar o estudo “${x.nome}”`} title="Tirar este estudo, que está vazio" onClick={() => tirar(x.id, x.nome)}><Icone nome="fechar" tamanho={13} /></button>}
            </div>
          ))}
          <form onSubmit={(ev) => { ev.preventDefault(); const n = nome.trim(); if (!n) return; setNome(''); setAberto(false); criarEstudo(n) }}>
            <input value={nome} onChange={(ev) => setNome(ev.target.value)} placeholder="Começar outro estudo" aria-label="Nome do novo estudo" spellCheck={false} />
            <button type="submit" disabled={!nome.trim()}>Criar</button>
          </form>
        </div>
      )}
    </div>
  )
}
