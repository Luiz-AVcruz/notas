// O painel da direita: as partes da nota em que se está, os áudios dela e quem a cita.
import { useEffect, useRef, useState } from 'react'
import { acoes } from './acoes'
import { itens, useItem, useLista, usadoEm, useVersaoTexto } from './acervo'
import { esquema } from './esquema'
import { Icone } from './icones'
import { foco } from './pagina'
import { alternar, duracaoDe, relogio, som } from './som'
import { ondeAparece, vistasDe, viva } from './vivas'

const n = esquema.nodes
function secoesDe(id: string): { pos: number; nivel: number; nome: string }[] {
  const saida: { pos: number; nivel: number; nome: string }[] = []
  try { viva(id).mestre.doc.descendants((no, pos) => { if (no.type === n.heading && no.textContent.trim()) saida.push({ pos, nivel: no.attrs.level, nome: no.textContent }); return !no.isTextblock }) } catch { /* nota ilegível: a página já avisa */ }
  return saida
}
export function Detalhes({ id }: { id?: string }) {
  const item = useItem(id ?? '')
  return <aside className="detalhes" aria-label="Sobre esta nota">{id && item ? <DaNota key={id} id={id} /> : <p className="nada">Abra uma nota para ver as partes dela aqui.</p>}</aside>
}
function DaNota({ id }: { id: string }) {
  useVersaoTexto(); useLista(); foco.usar()
  const s = som.usar(), secoes = secoesDe(id), [aqui, setAqui] = useState(-1), lista = useRef(secoes)
  lista.current = secoes
  const raiz = () => vistasDe(id).find((x) => !x.caminho.length)
  // Marca a seção que está na tela.
  useEffect(() => {
    let quadro = 0
    const ver = () => {
      quadro = 0
      const ed = raiz(); if (!ed) return
      const teto = ed.pagina.area.getBoundingClientRect().top + 90
      let ultima = -1
      for (const x of lista.current) { const d = ed.vista.nodeDOM(x.pos); if (d instanceof HTMLElement && d.offsetParent && d.getBoundingClientRect().top <= teto) ultima = x.pos }
      setAqui(ultima)
    }
    const rolar = () => { quadro ||= requestAnimationFrame(ver) }
    addEventListener('scroll', rolar, true)
    const r = setTimeout(ver, 300)
    return () => { removeEventListener('scroll', rolar, true); cancelAnimationFrame(quadro); clearTimeout(r) }
  }, [id])
  const audios: string[] = []
  try { viva(id).mestre.doc.descendants((no) => { if (no.type === n.material && itens.get(no.attrs.id)?.tipo === 'audio' && !audios.includes(no.attrs.id)) audios.push(no.attrs.id); return !no.isTextblock }) } catch { /* idem */ }
  const citam = usadoEm(id).filter((i) => i.tipo === 'nota'), menor = Math.min(...secoes.map((x) => x.nivel))
  /** Põe o título no alto da página, para o que vem depois dele ficar à vista. */
  const ir = (pos: number) => {
    const ed = raiz(); if (!ed) return
    ed.vista.focus(); ed.porCursorEm(pos + 1); ed.mostrar(pos + 1, false)
    const d = ed.vista.nodeDOM(pos), { area } = ed.pagina
    if (d instanceof HTMLElement) area.scrollTop += d.getBoundingClientRect().top - area.getBoundingClientRect().top - 40
  }
  return <>
    {secoes.length > 0 && <section><h2>Nesta nota</h2><ul>{secoes.map((x) => <li key={x.pos} className={x.pos === aqui ? 'aqui' : ''}><button type="button" className={`nome n${x.nivel - menor + 1}`} onClick={() => ir(x.pos)}>{x.nome}</button></li>)}</ul></section>}
    {audios.length > 0 && <section><h2>Áudios</h2><ul>{audios.map((a) => {
      const toca = s.tocando && s.audio === a, titulo = itens.get(a)!.titulo
      return <li key={a} className={toca ? 'tocando' : ''}>
        <button type="button" className="ouvir" aria-label={`${toca ? 'Pausar' : 'Ouvir'} “${titulo}”`} title={toca ? 'Pausar' : 'Ouvir'} onClick={() => void alternar(a)}><Icone nome={toca ? 'pausar' : 'tocar'} tamanho={16} /></button>
        <button type="button" className="nome" title="Ir até ele na nota" onClick={() => { const pos = ondeAparece(id, a); if (pos !== undefined) acoes.abrir(id, { como: 'aqui', pos }) }}>{titulo}</button>
        <small>{duracaoDe(a) ? relogio(duracaoDe(a)) : ''}</small>
      </li>
    })}</ul></section>}
    {citam.length > 0 && <section><h2>Citada em</h2><ul>{citam.map((i) => <li key={i.id}><button type="button" className="nome" title="Abrir (Ctrl abre ao lado)" onClick={(e) => acoes.abrir(i.id, { como: e.ctrlKey ? 'lado' : 'aqui', pos: ondeAparece(i.id, id) })}>{i.titulo}</button></li>)}</ul></section>}
    {!secoes.length && !audios.length && !citam.length && <p className="nada">Títulos, áudios e notas que citam esta aparecem aqui.</p>}
  </>
}
