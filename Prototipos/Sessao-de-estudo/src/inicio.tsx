// A tela de início do estudo: o próximo passo, as notas em miniatura e as gravações.
import { useEffect, useRef, useState } from 'react'
import { acoes, arrastar, levar } from './acoes'
import { doEstudo, estaNaPasta, estudo, lugares, mudarEstudo, nomeDaPasta, paiDaPasta, partesDe, quando, usadoEm, useEstudo, useLista, useVersaoTexto, type Item } from './acervo'
import { novaNota } from './biblioteca'
import { corDaNota, coresDe } from './cores'
import { Icone } from './icones'
import { Miniatura, Ondinha } from './miniatura'
import { menus } from './menus'
import { foco } from './pagina'
import { alternar, duracaoDe, relogio, som } from './som'
import { ondeAparece } from './vivas'

/** O próximo passo aparece na barra lateral e no início. Um acompanha o outro sem interromper quem digita. */
export function Proximo({ grande }: { grande?: boolean }) {
  const e = useEstudo(), campo = useRef<HTMLTextAreaElement>(null)
  const crescer = () => { const c = campo.current; if (c) { c.style.height = '0'; c.style.height = `${c.scrollHeight}px` } }
  useEffect(() => { const c = campo.current!; if (document.activeElement !== c && c.value !== e.proximo) c.value = e.proximo; crescer() }, [e.id, e.proximo])
  useEffect(() => { const o = new ResizeObserver(crescer); o.observe(campo.current!.parentElement!); return () => o.disconnect() }, [])
  return (
    <label className={`proximo${grande ? ' grande' : ''}`}><span>Próximo passo</span>
      <textarea key={e.id} ref={campo} rows={1} defaultValue={e.proximo} placeholder="Adicionar" spellCheck={false} onChange={(ev) => { crescer(); mudarEstudo({ proximo: ev.target.value.replace(/\n/g, ' ') }, true) }} onBlur={() => mudarEstudo({})}
        onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === 'Escape') { ev.preventDefault(); ev.currentTarget.blur(); foco.ler().editor?.vista.focus() } }} />
    </label>
  )
}

const RECENTES = 9
export function Inicio() {
  const e = useEstudo(); useLista(); useVersaoTexto()
  const [pasta, setPasta] = useState<string | null>(null), { notas, materiais } = doEstudo(e.id), cores = coresDe(), pastas = partesDe(e.id).filter((p) => !paiDaPasta(p)), escolhida = pasta !== null && pastas.includes(pasta) ? pasta : null
  const novas = (a: Item, b: Item) => b.alterado.localeCompare(a.alterado)
  const visiveis = (escolhida === null ? notas : notas.filter((n) => estaNaPasta(lugares(n)[e.id], escolhida))).toSorted(novas), cartoes = escolhida === null ? visiveis.slice(0, RECENTES) : visiveis
  const audios = materiais.filter((i) => i.tipo === 'audio').toSorted((a, b) => b.criado.localeCompare(a.criado)).slice(0, 8)
  const quantas = (p: string) => notas.filter((n) => estaNaPasta(lugares(n)[e.id], p)).length
  const abrirMenu = (o: { id: string } | { parte: string } | { vazio: 'inicio' }) => (ev: React.MouseEvent) => { if (ev.defaultPrevented || ev.shiftKey || (ev.target as HTMLElement).matches('textarea')) return; ev.preventDefault(); menus.mudar({ lista: { ...o, x: ev.clientX, y: ev.clientY } }) }
  return (
    <div className="comeco" onContextMenu={abrirMenu({ vazio: 'inicio' })}>
      <header>
        <h1>{e.nome}</h1>
        <button type="button" className="principal" onClick={() => novaNota(escolhida ?? undefined)}><Icone nome="notaNova" tamanho={18} />Nova nota</button>
      </header>
      <Proximo grande />
      {pastas.length > 0 && <div className="filtros" role="group" aria-label="Pastas">
        <button type="button" aria-pressed={escolhida === null} onClick={() => setPasta(null)}>Recentes</button>
        {pastas.map((p) => <button key={p} type="button" data-pasta={cores.get(p)} aria-pressed={escolhida === p} onClick={() => setPasta(p)} onContextMenu={abrirMenu({ parte: p })}><Icone nome="pasta" tamanho={17} />{p}<small>{quantas(p)}</small></button>)}
      </div>}
      {cartoes.length > 0 ? <ul className={`cartoes${escolhida === null && cartoes.length > 4 ? ' com-destaque' : ''}`}>{cartoes.map((i) => (
        <li key={i.id} data-pasta={corDaNota(i.id, cores)} onContextMenu={abrirMenu({ id: i.id })}>
          <button type="button" draggable onDragStart={(ev) => levar(ev, { tipo: 'item', id: i.id }, i.titulo || 'Sem título')} onDragEnd={() => arrastar(null)} onClick={(ev) => acoes.abrir(i.id, { como: ev.ctrlKey ? 'aba' : ev.altKey ? 'espiar' : 'aqui' })} onMouseDown={(ev) => { if (ev.button === 1) ev.preventDefault() }} onAuxClick={(ev) => { if (ev.button === 1) acoes.abrir(i.id, { como: 'aba' }) }}>
            <Miniatura conteudo={i.conteudo} />
            <span className="legenda"><strong>{i.titulo || 'Sem título'}</strong><small>{lugares(i)[e.id] && <em>{nomeDaPasta(lugares(i)[e.id])}</em>}{quando(i.alterado)}</small></span>
          </button>
        </li>
      ))}</ul> : <p className="nada">Este estudo ainda não tem notas.</p>}
      {audios.length > 0 && escolhida === null && <section><h2>Gravações</h2><ul className="gravacoes">{audios.map((a) => <Gravacao key={a.id} a={a} cor={corDaNota(a.id, cores)} aoMenu={abrirMenu({ id: a.id })} />)}</ul></section>}
    </div>
  )
}
function Gravacao({ a, cor, aoMenu }: { a: Item; cor: string; aoMenu: (ev: React.MouseEvent) => void }) {
  const s = som.usar(), toca = s.tocando && s.audio === a.id, nota = usadoEm(a.id).find((n) => estudo().id in lugares(n))
  return (
    <li data-pasta={cor} className={toca ? 'tocando' : ''} onContextMenu={aoMenu}>
      <button type="button" className="redondo" aria-label={`${toca ? 'Pausar' : 'Reproduzir'} “${a.titulo}”`} title={toca ? 'Pausar' : 'Reproduzir'} onClick={() => void alternar(a.id)}><Icone nome={toca ? 'pausar' : 'tocar'} tamanho={16} /></button>
      <button type="button" className="qual" title={nota ? `Ir para “${nota.titulo}”` : undefined} onClick={() => nota && acoes.abrir(nota.id, { como: 'aqui', pos: ondeAparece(nota.id, a.id) })}><strong>{a.titulo}</strong><small>{nota?.titulo}</small></button>
      <Ondinha id={a.id} barras={54} />
      <small>{relogio(duracaoDe(a.id))}</small>
    </li>
  )
}
