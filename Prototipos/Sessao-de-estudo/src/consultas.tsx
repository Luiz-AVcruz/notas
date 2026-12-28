// As listas que se atualizam sozinhas dentro de uma página: notas, favoritos, tarefas, gravações e o próximo passo.
import { t } from './idiomas'
import { useEffect, useRef, useState } from 'react'
import { acoes, arrastado, arrastar, levados, levar } from './acoes'
import { criar, estudo, estudosEmOrdem, itens, lugares, mudarEstudo, nomeDaPasta, notaVazia, paiDaPasta, partesDe, porExtenso, quando, usadoEm, useEstudo, useItem, useLista, useVersaoTexto, type Consulta, type Estudo, type Item } from './acervo'
import { comoNova } from './biblioteca'
import { distancia } from './blocos'
import { chaveDaTarefa, fonteDe, gravacoesDe, notasDe, pendentesDe, tituloDe, type Fonte } from './consulta'
import { coresDe } from './cores'
import type { EditorVivo } from './editor'
import { SimboloDoEspaco } from './espacos'
import { pousarEm } from './figura'
import { Icone } from './icones'
import { menus } from './menus'
import { Miniatura, Ondinha } from './miniatura'
import { Deslizar } from './movimento'
import { foco } from './pagina'
import { levarAosFavoritos, levarNotas } from './pastas'
import { alternar, duracaoDe, relogio, som } from './som'
import { marcarTarefa, ondeAparece, passoNovo } from './vivas'

/** O próximo passo aparece na barra lateral e nas páginas. Um acompanha o outro sem interromper quem digita. */
export function Proximo({ grande, de }: { grande?: boolean; de?: Estudo }) {
  const atual = useEstudo(), e = de ?? atual, campo = useRef<HTMLTextAreaElement>(null)
  const crescer = () => { const c = campo.current; if (c) { c.style.height = '0'; c.style.height = `${c.scrollHeight}px` } }
  useEffect(() => { const c = campo.current!; if (document.activeElement !== c && c.value !== e.proximo) c.value = e.proximo; crescer() }, [e.id, e.proximo])
  useEffect(() => { const o = new ResizeObserver(crescer); o.observe(campo.current!.parentElement!); return () => o.disconnect() }, [])
  return (
    <label className={`proximo${grande ? ' grande' : ''}`}><span>{t('Próximo passo')}</span>
      <textarea key={e.id} ref={campo} rows={1} defaultValue={e.proximo} placeholder={t('Adicionar')} spellCheck={false} onChange={(ev) => { crescer(); mudarEstudo({ proximo: ev.target.value.replace(/\n/g, ' ') }, true, e.id) }} onBlur={() => mudarEstudo({}, false, e.id)}
        onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === 'Escape') { ev.preventDefault(); ev.currentTarget.blur(); foco.ler().editor?.vista.focus() } }} />
    </label>
  )
}

const semFoco = (ev: React.MouseEvent) => ev.preventDefault()
/** O painel onde está o que se clicou. O que abre toma o lugar dele, e não o do painel ao lado. */
const painelDe = (el: Element) => el.closest<HTMLElement>('[data-painel]')?.dataset.painel
const abrir = (ev: React.MouseEvent, id: string, pos?: number) => acoes.abrir(id, { como: ev.ctrlKey ? 'aba' : ev.altKey ? 'espiar' : ev.shiftKey ? 'lado' : 'aqui', origem: painelDe(ev.currentTarget), pos })
const abrirMenu = (o: { id: string } | { parte: string }) => (ev: React.MouseEvent) => { if (ev.shiftKey) return; ev.preventDefault(); ev.stopPropagation(); menus.mudar({ lista: { ...o, x: ev.clientX, y: ev.clientY } }) }
/** O que uma nota numa lista aceita: clicar, abrir ao lado ou em outra aba, arrastar e o botão direito. */
const deNota = (i: Item, de: string, aoLevar?: (id: string | null) => void) => ({
  draggable: true, onDragStart: (ev: React.DragEvent) => { levar(ev, { tipo: 'item', id: i.id, de }, i.titulo || t('Sem título')); aoLevar?.(i.id) }, onDragEnd: () => { arrastar(null); aoLevar?.(null) },
  onClick: (ev: React.MouseEvent) => abrir(ev, i.id), onMouseDown: (ev: React.MouseEvent) => { if (ev.button === 1) ev.preventDefault() }, onAuxClick: (ev: React.MouseEvent) => { if (ev.button === 1) acoes.abrir(i.id, { como: 'aba' }) },
  onContextMenu: abrirMenu({ id: i.id }),
})

export function VistaDaConsulta({ c, editor, aoOpcoes, aoOrdenar }: { c: Consulta; editor: EditorVivo; aoOpcoes: (b: HTMLElement) => void; aoOrdenar: (sequencia: string[]) => void }) {
  useEstudo(); useLista(); useVersaoTexto(); useItem(editor.id)
  const [escolhida, escolher] = useState<string | null>(null), [recebe, setRecebe] = useState<string | null>(null), f = fonteDe(c, editor.id)
  if (!f) return <p className="ausente">{t('O espaço desta lista foi excluído.')}</p>
  const { e } = f, cores = coresDe(e.id), corDe = (i: Item) => cores.get(lugares(i)[e.id] ?? '') ?? ''
  const opcoes = <button type="button" className="opcoes clicavel" tabIndex={-1} aria-label={t('Opções da lista')} title={t('Opções')} onMouseDown={semFoco} onClick={(ev) => aoOpcoes(ev.currentTarget)}><Icone nome="ajustes" tamanho={16} /></button>
  if (c.mostra === 'proximo') return <div className="dentro">{opcoes}<Proximo grande de={e} /></div>
  const pastas = c.mostra === 'notas' && c.filtros ? partesDe(e.id).filter((p) => p !== f.pasta && paiDaPasta(p) === (f.pasta ?? '')) : [], pasta = escolhida !== null && pastas.includes(escolhida) ? escolhida : null
  const alvo: Fonte = pasta === null ? f : { e, pasta }, titulo = tituloDe(c, editor.id)
  /** Soltar uma nota num filtro a leva para a pasta dele. */
  const deSoltar = (p: string) => {
    const vao = () => (e.id === estudo().id ? levados(arrastado()).filter((id) => { const i = itens.get(id); return i?.tipo === 'nota' && lugares(i)[e.id] !== p }) : [])
    return {
      'data-recebe': '',
      onDragOver: (ev: React.DragEvent) => { if (!vao().length) return; ev.preventDefault(); ev.stopPropagation(); ev.dataTransfer.dropEffect = 'move'; setRecebe(p) },
      onDragLeave: (ev: React.DragEvent) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setRecebe(null) },
      onDrop: (ev: React.DragEvent) => { const ids = vao(), b = ev.currentTarget; setRecebe(null); if (!ids.length) return; ev.preventDefault(); ev.stopPropagation(); arrastar(null); levarNotas(ids, p); pousarEm(() => b) },
    }
  }
  /** Uma nota mudou de lugar entre as que se veem. As outras da lista guardam a ordem em que estavam. */
  const ordenar = (id: string, vizinha: string, depois: boolean) => {
    if (c.mostra === 'favoritos') return levarAosFavoritos([id], { de: vizinha, depois })
    const ordem = notasDe(c, editor.id, f).map((i) => i.id).filter((x) => x !== id)
    aoOrdenar(ordem.toSpliced(ordem.indexOf(vizinha) + (depois ? 1 : 0), 0, id))
  }
  const nova = () => { const n = criar('nota', t('Sem título'), notaVazia(), { [e.id]: alvo.pasta ?? '' }); acoes.abrir(n.id, { como: comoNova() }) }
  return <>
    <header>
      {pastas.length ? <div className="filtros" role="group" aria-label={t('Pastas')}>
        <button type="button" className="clicavel" tabIndex={-1} aria-pressed={pasta === null} onMouseDown={semFoco} onClick={() => escolher(null)}>{titulo}</button>
        {pastas.map((p) => <button key={p} type="button" className={`clicavel${recebe === p ? ' recebe' : ''}`} tabIndex={-1} {...deSoltar(p)} data-pasta={cores.get(p)} aria-pressed={pasta === p} onMouseDown={semFoco} onClick={() => escolher(p)} onContextMenu={e.id === estudo().id ? abrirMenu({ parte: p }) : undefined}><Icone nome="pastaCheia" tamanho={15} />{nomeDaPasta(p)}<small>{notasDe({ ...c, mostra: 'notas' }, editor.id, { e, pasta: p }).length}</small></button>)}
      </div> : <h2>{titulo}</h2>}
      {c.espaco !== null && <span className="de-espaco"><SimboloDoEspaco e={e} tamanho={20} />{e.nome}</span>}
      <span className="vao" />
      {opcoes}
      {c.mostra === 'notas' && <button type="button" className="nova clicavel" tabIndex={-1} onMouseDown={semFoco} onClick={nova}><Icone nome="notaNova" tamanho={16} />{t('Nova nota')}</button>}
    </header>
    {c.mostra === 'tarefas' ? <Tarefas c={c} f={alvo} nota={editor.id} corDe={corDe} /> : c.mostra === 'gravacoes' ? <Gravacoes c={c} f={alvo} nota={editor.id} /> : <Notas c={c} f={alvo} nota={editor.id} corDe={corDe} tudo={pasta !== null} aoOrdenar={c.mostra === 'favoritos' && e.id !== estudo().id ? undefined : ordenar} />}
  </>
}

/** Numa pasta escolhida nos filtros aparecem todas, e não só as primeiras. */
function Notas({ c, f, nota, corDe, tudo, aoOrdenar }: { c: Consulta; f: Fonte; nota: string; corDe: (i: Item) => number | ''; tudo: boolean; aoOrdenar?: (id: string, vizinha: string, depois: boolean) => void }) {
  const caixa = useRef<HTMLUListElement>(null), [levada, setLevada] = useState<{ id: string; para: number | null } | null>(null)
  const certa = notasDe(c, nota, f).slice(0, tudo || !c.quantas ? undefined : c.quantas), onde = (i: Item) => { const p = lugares(i)[f.e.id]; return p && p !== f.pasta ? nomeDaPasta(p) : '' }
  const de = levada ? certa.findIndex((i) => i.id === levada.id) : -1, para = levada?.para ?? null
  // Enquanto se arrasta, a lista já mostra como vai ficar.
  const lista = de >= 0 && para !== null ? certa.toSpliced(de, 1).toSpliced(para, 0, certa[de]) : certa
  const levar = aoOrdenar && ((id: string | null) => setLevada(id ? { id, para: null } : null))
  /** O lugar da lista mais perto do mouse. As medidas são as da grade, e não as do cartão que ainda está deslizando. */
  const vaga = (ev: React.DragEvent) => {
    const ul = caixa.current!, r = ul.getBoundingClientRect(), z = r.width / ul.offsetWidth || 1, x = (ev.clientX - r.left) / z, y = (ev.clientY - r.top) / z
    const longe = (li: HTMLElement) => Math.hypot(distancia(x, li.offsetLeft, li.offsetLeft + li.offsetWidth), distancia(y, li.offsetTop, li.offsetTop + li.offsetHeight))
    return ([...ul.children] as HTMLElement[]).map(longe).reduce((m, d, i, todas) => (d < todas[m] ? i : m), 0)
  }
  const daLista = {
    ref: caixa, 'data-recebe': levada ? '' : undefined,
    onDragOver: (ev: React.DragEvent) => { if (!levada) return; ev.preventDefault(); ev.stopPropagation(); ev.dataTransfer.dropEffect = 'move'; const v = vaga(ev); if (v !== para) setLevada({ id: levada.id, para: v }) },
    onDragLeave: (ev: React.DragEvent) => { if (levada && !ev.currentTarget.contains(ev.relatedTarget as Node | null)) setLevada({ id: levada.id, para: null }) },
    onDrop: (ev: React.DragEvent) => {
      if (!levada) return
      ev.preventDefault(); ev.stopPropagation()
      const { id } = levada
      arrastar(null); setLevada(null)
      if (para !== null && para !== de) aoOrdenar!(id, lista[para ? para - 1 : 1].id, para > 0)
      pousarEm(() => caixa.current?.querySelector(`[data-item="${CSS.escape(id)}"] > button`))
    },
  }
  if (!lista.length) return <p className="nada">{c.mostra === 'favoritos' ? t('Nenhum favorito') : t('Nenhuma nota')}</p>
  if (c.forma === 'lista') return <Deslizar dentro={caixa} itens=":scope > li"><ul className="linhas" {...daLista}>{lista.map((i) => <li key={i.id} data-item={i.id} data-pasta={corDe(i)}><button type="button" className="clicavel" {...deNota(i, nota, levar)}><Icone nome="nota" tamanho={16} /><strong>{i.titulo || t('Sem título')}</strong><em>{onde(i)}</em><small>{quando(c.ordem === 'criada' ? i.criado : i.alterado)}</small></button></li>)}</ul></Deslizar>
  return <Deslizar dentro={caixa} itens=":scope > li" tamanho><ul className={`cartoes${!tudo && lista.length > 4 ? ' com-destaque' : ''}`} {...daLista}>{lista.map((i) => (
    <li key={i.id} data-item={i.id} data-pasta={corDe(i)}><button type="button" className="clicavel" {...deNota(i, nota, levar)}>
      <Miniatura conteudo={i.conteudo} />
      <span className="legenda"><strong>{i.titulo || t('Sem título')}</strong><small>{onde(i) && <em><Icone nome="pastaCheia" tamanho={14} /><span>{onde(i)}</span></em>}{quando(c.ordem === 'criada' ? i.criado : i.alterado)}</small></span>
    </button></li>
  ))}</ul></Deslizar>
}

function Tarefas({ c, f, nota, corDe }: { c: Consulta; f: Fonte; nota: string; corDe: (i: Item) => number | '' }) {
  const caixa = useRef<HTMLDivElement>(null), [recentes, setRecentes] = useState<ReadonlySet<string>>(new Set()), [todas, setTodas] = useState(false), relogios = useRef<number[]>([])
  useEffect(() => () => relogios.current.forEach(clearTimeout), [])
  const grupos = pendentesDe(c, nota, f, recentes), total = grupos.reduce((t, g) => t + g.tarefas.length, 0), limite = todas || !c.quantas ? Infinity : c.quantas
  if (!total) return <p className="nada">{t('Nenhuma tarefa pendente')}</p>
  const marcar = (i: Item, t: (typeof grupos)[number]['tarefas'][number]) => {
    const chave = chaveDaTarefa(i, t), sem = (s: ReadonlySet<string>) => new Set([...s].filter((x) => x !== chave))
    if (!t.feita) { setRecentes((s) => new Set([...s, chave])); relogios.current.push(window.setTimeout(() => setRecentes(sem), 2500)) } else setRecentes(sem)
    marcarTarefa(i.id, t, !t.feita)
  }
  let resta = limite
  return <>
    <Deslizar dentro={caixa} itens="li, .da-nota"><div ref={caixa} className="tarefas">{grupos.map(({ i, tarefas }) => {
      const aqui = tarefas.slice(0, Math.max(0, resta))
      resta -= aqui.length
      return aqui.length > 0 && <section key={i.id} data-pasta={corDe(i)}>
        <button type="button" className="da-nota clicavel" data-chave={i.id} {...deNota(i, nota)}>{i.titulo || t('Sem título')}</button>
        <ul>{aqui.map((t) => <li key={chaveDaTarefa(i, t)} data-chave={chaveDaTarefa(i, t)} className={t.feita ? 'feita' : ''}><button type="button" role="checkbox" className="caixinha clicavel" aria-checked={t.feita} aria-label={t.texto} onMouseDown={semFoco} onClick={() => marcar(i, t)}>{t.feita && <Icone nome="feito" tamanho={13} />}</button><button type="button" className="clicavel" onMouseDown={semFoco} onClick={(ev) => abrir(ev, i.id, t.pos)}>{t.texto}</button></li>)}</ul>
      </section>
    })}</div></Deslizar>
    {total > limite && <button type="button" className="mostrar-mais clicavel" onMouseDown={semFoco} onClick={() => setTodas(true)}>{t('Mostrar todas ({0})', total)}</button>}
  </>
}

function Gravacoes({ c, f, nota: pagina }: { c: Consulta; f: Fonte; nota: string }) {
  const s = som.usar(), cores = coresDe(f.e.id), lista = gravacoesDe(f).slice(0, c.quantas || undefined)
  if (!lista.length) return <p className="nada">{t('Nenhuma gravação')}</p>
  return <ul className="gravacoes">{lista.map((a) => {
    const toca = s.tocando && s.audio === a.id, nota = usadoEm(a.id).find((n) => f.e.id in lugares(n)) ?? usadoEm(a.id)[0]
    return <li key={a.id} data-pasta={(nota && cores.get(lugares(nota)[f.e.id] ?? '')) ?? ''} className={toca ? 'tocando' : ''} draggable onDragStart={(ev) => levar(ev, { tipo: 'item', id: a.id, de: pagina }, a.titulo)} onDragEnd={() => arrastar(null)} onContextMenu={abrirMenu({ id: a.id })}>
      <button type="button" className="redondo clicavel" aria-label={`${toca ? t('Pausar') : t('Reproduzir')} “${a.titulo}”`} title={toca ? t('Pausar') : t('Reproduzir')} onMouseDown={semFoco} onClick={() => void alternar(a.id)}><Icone nome={toca ? 'pausar' : 'tocar'} tamanho={15} /></button>
      <button type="button" className="qual clicavel" title={nota ? t('Ir para “{0}”', nota.titulo) : undefined} onMouseDown={semFoco} onClick={(ev) => nota && abrir(ev, nota.id, ondeAparece(nota.id, a.id))}><strong>{a.titulo}</strong><small>{nota?.titulo}</small></button>
      <Ondinha id={a.id} barras={54} />
      <small>{relogio(duracaoDe(a.id))}</small>
    </li>
  })}</ul>
}

// ---------- opções ----------
const MOSTRAS: [Consulta['mostra'], string][] = [['notas', t('Notas')], ['favoritos', t('Favoritos')], ['tarefas', t('Tarefas pendentes')], ['gravacoes', t('Gravações')], ['proximo', t('Próximo passo')]]
/** Ficam no menu do bloco e valem na hora, para se ver o resultado enquanto se escolhe. */
export function OpcoesDaConsulta({ ed, pos }: { ed: EditorVivo; pos: number }) {
  foco.usar(); useLista()
  const no = ed.vista.isDestroyed ? null : ed.vista.state.doc.nodeAt(pos)
  if (no?.type.name !== 'consulta') return null
  const c = no.attrs as unknown as Consulta, casa = fonteDe({ ...c, espaco: null }, ed.id)!.e, minha = lugares(itens.get(ed.id)!)[casa.id], outros = estudosEmOrdem().filter((e) => e.id !== casa.id)
  const mudar = (x: Partial<Consulta>) => { const { tr } = ed.vista.state; for (const [k, v] of Object.entries(x)) tr.setNodeAttribute(pos, k, v); ed.vista.dispatch(passoNovo(tr)) }
  const escolha = <T extends string>(nome: string, valor: T, lista: [T, string][], aoMudar: (v: T) => void) => <label><span>{nome}</span><span className="selecionar"><select value={valor} onChange={(ev) => aoMudar(ev.target.value as T)}>{lista.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select><Icone nome="baixo" tamanho={14} /></span></label>
  const deCada = (e: Estudo) => <optgroup key={e.id} label={e.nome}><option value={JSON.stringify([e === casa ? null : e.id, null])}>{t('Todo o espaço')}</option>{partesDe(e.id).map((p) => <option key={p} value={JSON.stringify([e === casa ? null : e.id, p])}>{porExtenso(p)}</option>)}</optgroup>
  return (
    <div className="opcoes-da-consulta" onKeyDown={(ev) => { if (ev.key !== 'Escape') ev.stopPropagation() }}>
      {escolha(t('Mostrar'), c.mostra, MOSTRAS, (mostra) => mudar({ mostra }))}
      {c.mostra === 'proximo' ? outros.length > 0 && escolha(t('De'), c.espaco ?? '', [['', casa.nome], ...outros.map((e): [string, string] => [e.id, e.nome])], (v) => mudar({ espaco: v || null }))
        : <label><span>{t('De')}</span><span className="selecionar"><select value={JSON.stringify([c.espaco, c.pasta])} onChange={(ev) => { const [espaco, pasta] = JSON.parse(ev.target.value); mudar({ espaco, pasta }) }}>
            {(minha || c.pasta === '.') && <option value={JSON.stringify([null, '.'])}>{t('Pasta desta página')}</option>}
            {c.pasta && c.pasta !== '.' && !partesDe(c.espaco ?? casa.id).includes(c.pasta) && <option value={JSON.stringify([c.espaco, c.pasta])}>{t('{0} (não existe)', c.pasta)}</option>}
            {deCada(casa)}{outros.map(deCada)}
          </select><Icone nome="baixo" tamanho={14} /></span></label>}
      {c.mostra === 'notas' && escolha(t('Ordem'), c.ordem, [['alterada', t('Última alteração')], ['criada', t('Data de criação')], ['nome', t('Nome')], ['manual', t('Manual')]], (ordem) => mudar({ ordem }))}
      {(c.mostra === 'notas' || c.mostra === 'favoritos') && <div className="linha-de-opcao"><span>{t('Exibir')}</span><div className="segmentos" role="radiogroup" aria-label={t('Exibir')}>{([['cartoes', t('Cartões')], ['lista', t('Lista')]] as const).map(([v, n]) => <button key={v} type="button" role="radio" aria-checked={c.forma === v} onClick={() => mudar({ forma: v })}>{n}</button>)}</div></div>}
      {c.mostra !== 'proximo' && escolha(t('Quantidade'), String(c.quantas), [...new Set([3, 5, 8, 9, 12, 20, 50, c.quantas])].filter(Boolean).sort((a, b) => a - b).map((n): [string, string] => [String(n), String(n)]).concat([['0', t('Todas')]]), (v) => mudar({ quantas: Number(v) }))}
      {c.mostra === 'notas' && <div className="linha-de-opcao"><span>{t('Filtro por pasta')}</span><button type="button" role="switch" className="interruptor" aria-checked={c.filtros} aria-label={t('Filtro por pasta')} onClick={() => mudar({ filtros: !c.filtros })} /></div>}
      {c.mostra !== 'proximo' && <label><span>{t('Título')}</span><input key={c.mostra} defaultValue={c.titulo ?? ''} placeholder={tituloDe({ ...c, titulo: null }, ed.id)} spellCheck={false} onBlur={(ev) => { const t = ev.target.value.trim() || null; if (t !== c.titulo) mudar({ titulo: t }) }} onKeyDown={(ev) => { if (ev.key === 'Enter') ev.currentTarget.blur() }} /></label>}
      <hr />
    </div>
  )
}
