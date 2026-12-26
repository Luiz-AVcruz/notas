import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { acoes, avisarUsuario, definirAvisador, irPara, type Destino } from './acoes'
import { estudo, gravarTudo, itens, mudarEstudo, usadoEm, useEstudo, useLista, useSituacao } from './acervo'
import { abrirAba, andar, andarNasAbas, abasDe, fecharAba } from './abas'
import { Biblioteca, Estudos, MenuDaLista } from './biblioteca'
import { Busca } from './busca'
import { Detalhes } from './detalhes'
import type { EditorVivo } from './editor'
import { Faixa, Vazio } from './faixa'
import { BarrinhaDaSelecao, MenuDoTexto } from './formatos'
import { Icone } from './icones'
import { Barra, gravarAqui, MenuDoBloco, Sugestoes } from './interface'
import { alternarBiblioteca, alternarDetalhes, aparencia, mao, pegar, trocarTema, type Ferramenta } from './loja'
import { menus } from './menus'
import { foco, paginas } from './pagina'
import { Painel } from './painel'
import { alternar, alternarTomada, largarSom, pararGravacao, posicao, prepararSom, recuar, som, tiques } from './som'
import { CORES, corNaTela } from './tinta'
import { ondeAparece, vistasDe, voltar } from './vivas'

/** Espera a letra da página ficar disponível também para o canvas do Excalidraw. */
const Quadro = lazy(async () => { const [m] = await Promise.all([import('./quadro'), document.fonts.load('17px Helvetica').catch(() => [])]); return m })

export function App() {
  const e = useEstudo(), { biblioteca, detalhes } = aparencia.usar(), { quadro } = menus.usar(), [espiando, setEspiando] = useState<string | null>(null), voltarPara = useRef<EditorVivo | null>(null)
  useLista()
  const abertas = e.abertas.filter((id) => itens.has(id)), ativa = Math.min(e.ativa, Math.max(0, abertas.length - 1))

  useEffect(() => {
    acoes.abrir = (id: string, { como = 'lado', origem, pos }: Destino = {}) => {
      const item = itens.get(id)
      if (!item) return
      if (item.tipo !== 'nota') {
        // Um áudio ou uma imagem abre onde está, de preferência numa página que já esteja na tela.
        const usos = usadoEm(id).map((nota) => ({ id: nota.id, pos: ondeAparece(nota.id, id) })), aparece = usos.filter((x) => x.pos !== undefined)
        const dona = aparece.find((x) => estudo().abertas.includes(x.id)) ?? aparece[0] ?? usos[0]
        if (dona) acoes.abrir(dona.id, { como, origem, pos: dona.pos }); else avisarUsuario(`“${item.titulo}” ainda não está em nenhuma nota. Arraste da biblioteca para uma página.`)
        return
      }
      if (pos !== undefined) irPara.set(id, pos)
      if (como === 'espiar') { voltarPara.current = foco.ler().editor; setEspiando(id); return }
      setEspiando(null)
      if (como === 'aba') { abrirAba([id]); return }
      const atual = estudo(), lista = atual.abertas.filter((x) => itens.has(x)), onde = lista.indexOf(id)
      if (onde >= 0) { mudarEstudo({ abertas: lista, ativa: onde }); requestAnimationFrame(() => { const v = vistasDe(id).find((x) => !x.caminho.length); v?.vista.focus(); v?.el.closest('.painel')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); dispatchEvent(new Event('notas:ir')) }); return }
      const base = origem && lista.includes(origem) ? lista.indexOf(origem) : Math.min(atual.ativa, lista.length - 1)
      const nova = como === 'aqui' && lista.length ? lista.with(Math.max(0, base), id) : lista.toSpliced(base + 1, 0, id)
      mudarEstudo({ abertas: nova, ativa: nova.indexOf(id) })
    }
  }, [])

  useAtalhos()
  useCursor()
  const titulo = itens.get(abertas[ativa])?.titulo
  useEffect(() => { document.title = titulo ? `${titulo} · Notas` : 'Notas' }, [titulo])
  useEffect(() => { largarSom(); const ouvido = e.parada?.som; if (ouvido) prepararSom(ouvido.audio, ouvido.t) }, [e.id])
  // Acende, em todas as páginas, o que está ligado ao trecho que se ouve.
  useEffect(() => {
    let ultimo = 0
    const f = () => { const s = som.ler(), agora = performance.now(); if (s.tocando && agora - ultimo < 90) return; ultimo = agora; for (const p of paginas) p.acender(s.tocando ? s.audio : null, s.audio ? posicao(s.audio) : 0) }
    tiques.add(f)
    return () => { tiques.delete(f) }
  }, [])

  const fechar = (id: string) => { const onde = abertas.indexOf(id), lista = abertas.toSpliced(onde, 1); mudarEstudo({ abertas: lista, ativa: Math.max(0, Math.min(ativa - (onde < ativa ? 1 : 0), lista.length - 1)) }) }
  /** O lugar da página é visto na hora, porque fechar ou trocar outra muda a ordem. */
  const ativar = (id: string) => { const { abertas, ativa } = estudo(), onde = abertas.filter((x) => itens.has(x)).indexOf(id); if (onde >= 0 && onde !== ativa) mudarEstudo({ ativa: onde }) }
  /** Fecha a espiada e devolve o cursor ao ponto exato onde se estava escrevendo. */
  const largar = () => { setEspiando(null); const ed = voltarPara.current; if (ed && !ed.vista.isDestroyed) ed.vista.focus() }
  return (
    <>
      <Topo />
      <div className="corpo">
        {biblioteca && <Biblioteca ativa={abertas[ativa]} />}
        <main>
          <Faixa />
          <div className="meio">
          <div className="paginas" key={`paginas:${e.id}:${abasDe(e).lista[abasDe(e).atual].id}`}>
            {abertas.map((id, i) => <Painel key={id} id={id} focar={i === ativa} aoAtivar={() => ativar(id)} aoFechar={abertas.length > 1 ? () => fechar(id) : undefined} />)}
            {!abertas.length && <Vazio />}
          </div>
          {detalhes && <Detalhes id={abertas[ativa]} />}
          </div>
          <Barra />
          {quadro && <Suspense fallback={<div className="quadro carregando">Abrindo o Excalidraw…</div>}><Quadro editor={quadro.editor} pos={quadro.pos} /></Suspense>}
        </main>
      </div>
      {espiando && itens.has(espiando) && (
        <div className="cortina espiando" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) largar() }} onKeyDown={(ev) => { if (ev.key === 'Escape') largar() }}>
          <div className="espiada" role="dialog" aria-label={`Espiando ${itens.get(espiando)!.titulo}`}>
            <header><span>Espiando</span><button type="button" onClick={() => acoes.abrir(espiando, { como: 'lado' })}><Icone nome="lado" tamanho={16} />Manter aberta ao lado</button><button type="button" aria-label="Fechar" title="Fechar (Esc)" onClick={largar}><Icone nome="fechar" tamanho={16} /></button></header>
            <Painel key={espiando} id={espiando} focar />
          </div>
        </div>
      )}
      <Sugestoes />
      <MenuDoBloco />
      <MenuDoTexto />
      <BarrinhaDaSelecao />
      <MenuDaLista />
      <Busca />
      <Ajuda />
      <Avisos />
      <OutraJanela />
    </>
  )
}

// ---------- topo ----------
function Topo() {
  const e = useEstudo(), { tema, biblioteca } = aparencia.usar(), situacao = useSituacao()
  return (
    <header className="topo">
      <button type="button" aria-label="Biblioteca" aria-pressed={biblioteca} title="Mostrar ou esconder a biblioteca" onClick={alternarBiblioteca}><Icone nome="lista" /></button>
      <Estudos />
      <label className="proximo"><span>Próximo passo</span><input key={e.id} defaultValue={e.proximo} placeholder="o que fazer quando voltar" spellCheck={false} onChange={(ev) => mudarEstudo({ proximo: ev.target.value }, true)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === 'Escape') { ev.currentTarget.blur(); foco.ler().editor?.vista.focus() } }} /></label>
      <button type="button" className="ir-buscar" onClick={() => menus.mudar({ busca: true })}><Icone nome="buscar" tamanho={16} /><span>Buscar</span><kbd>Ctrl+K</kbd></button>
      <button type="button" aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'} title={tema === 'escuro' ? 'Tema claro' : 'Tema escuro'} onClick={trocarTema}><Icone nome={tema === 'escuro' ? 'claro' : 'escuro'} tamanho={18} /></button>
      <button type="button" aria-label="Gestos e atalhos" title="Gestos e atalhos" onClick={() => menus.mudar({ ajuda: true })}><Icone nome="ajuda" tamanho={18} /></button>
      <span className={`situacao ${situacao}`} role="status">{situacao === 'falha' ? <button type="button" onClick={() => void gravarTudo()}>Não consegui salvar. Tentar de novo</button> : situacao === 'salvando' ? 'salvando' : situacao === 'outra-janela' ? 'parada' : 'salvo'}</span>
    </header>
  )
}

// ---------- ajuda ----------
const GESTOS: [string, [string, string][]][] = [
  ['Desenhar', [['Alt+C', 'caneta; de novo, volta a escrever'], ['Alt+M', 'marca-texto, que gruda nas palavras'], ['Alt+S', 'seta'], ['Alt+X', 'texto solto em qualquer ponto'], ['Alt+B', 'borracha'], ['Alt + arrastar', 'risca sem trocar de ferramenta'], ['Começar a digitar', 'larga a caneta e continua de onde o cursor ficou'], ['Clicar num traço', 'escolhe; arrastar move, até para a página ao lado; Delete apaga']]],
  ['Som', [['Alt+G', 'grava onde está o cursor; de novo, para'], ['Alt+T', 'toca ou pausa sem sair do texto'], ['Alt+R', 'volta 3 segundos'], ['Alt+A', 'passa para a próxima gravação da página'], ['Arrastar na onda', 'repete aquele trecho'], ['Ctrl+J', 'liga o que está escolhido a este ponto; de novo, solta'], ['Riscar em cima da onda', 'aponta para aquele trecho']]],
  ['Página', [['Selecionar um texto', 'mostra as opções de formatar'], ['Botão direito', 'opções daquele ponto; com Shift, o menu do sistema'], ['/', 'inserir'], ['[[', 'vincular uma nota'], ['![[', 'mostrar outra nota ali dentro'], ['>> e espaço', 'trecho que abre e fecha; Ctrl+Enter no nome abre ou fecha'], ['Arrastar a alça', 'move; na beirada direita, põe lado a lado'], ['Alt+↑ ou Alt+↓', 'move o bloco'], ['Ctrl+Z', 'desfaz a última coisa, seja texto, traço ou som']]],
  ['Navegar', [['Ctrl+K', 'buscar uma nota ou um comando'], ['Alt+← e Alt+→', 'volta e avança entre as notas'], ['Botão do meio na biblioteca', 'abre em nova aba'], ['Ctrl+T, Ctrl+W, Ctrl+Tab', 'nova aba, fechar, passar para a próxima (na janela própria)'], ['Alt+P', 'painel com as partes, os áudios e quem cita a nota'], ['Alt+Enter ou Alt+clique', 'espiar sem sair daqui'], ['Clique na biblioteca', 'abre no lugar desta página'], ['Ctrl+clique na biblioteca', 'abre ao lado'], ['Botão direito na biblioteca', 'move para uma parte, mostra em outro estudo, tira do acervo'], ['Arrastar uma nota até uma parte', 'muda ela de lugar']]],
]
function Ajuda() {
  const { ajuda } = menus.usar(), caixa = useRef<HTMLDivElement>(null)
  useEffect(() => { if (ajuda) caixa.current?.focus() }, [ajuda])
  if (!ajuda) return null
  const fechar = () => { menus.mudar({ ajuda: false }); const { editor } = foco.ler(); if (editor && !editor.vista.isDestroyed) editor.vista.focus() }
  return (
    <div className="cortina" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) fechar() }}>
      <div className="ajuda" role="dialog" aria-label="Gestos e atalhos" tabIndex={-1} ref={caixa} onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fechar() } }}>
        {GESTOS.map(([nome, linhas]) => <section key={nome}><h2>{nome}</h2><dl>{linhas.map(([g, o]) => <div key={g}><dt>{g}</dt><dd>{o}</dd></div>)}</dl></section>)}
        <button type="button" aria-label="Fechar" title="Fechar (Esc)" onClick={fechar}><Icone nome="fechar" tamanho={16} /></button>
      </div>
    </div>
  )
}

// ---------- avisos ----------
function Avisos() {
  const [lista, setLista] = useState<{ id: number; texto: string; desfazer?: () => void }[]>([]), conta = useRef(0)
  useEffect(() => definirAvisador((texto, desfazer) => {
    const id = ++conta.current
    setLista((l) => [...l.filter((x) => x.texto !== texto).slice(-2), { id, texto, desfazer }])
    setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), desfazer ? 9000 : 5500)
  }), [])
  return (
    <div className="avisos" aria-live="polite">
      {lista.map((a) => <div key={a.id}><span>{a.texto}</span>{a.desfazer && <button type="button" onClick={() => { a.desfazer!(); setLista((l) => l.filter((x) => x.id !== a.id)) }}>Trazer de volta</button>}</div>)}
    </div>
  )
}
function OutraJanela() {
  const antiga = useSituacao() === 'outra-janela', caixa = useRef<HTMLDivElement>(null)
  // O foco vai para a caixa, e não para o botão. Senão, a barra de espaço de quem está digitando recarregaria a página.
  useEffect(() => { if (!antiga) return; caixa.current?.focus(); if (som.ler().gravando) void pararGravacao() }, [antiga])
  if (!antiga) return null
  return <div className="cortina"><div className="janela-antiga" role="alertdialog" aria-label="O Notas foi aberto em outra janela" tabIndex={-1} ref={caixa}><p>O Notas foi aberto em outra janela, e só a mais recente grava. O que faltava salvar daqui foi guardado à parte, em <code>dados/resgate</code>.</p><button type="button" onClick={() => location.reload()}>Continuar nesta janela</button></div></div>
}

// ---------- teclado e cursor ----------
const PORTAS: Record<string, Ferramenta> = { c: 'caneta', m: 'marca', s: 'seta', x: 'texto', b: 'borracha' }
function useAtalhos() {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), comando = e.ctrlKey || e.metaKey, noQuadro = !!menus.ler().quadro
      // Na tela cheia o teclado é do Excalidraw, menos para o som.
      if (noQuadro && !(e.altKey && !comando && (k === 't' || (k === 'g' && som.ler().gravando)))) return
      if (comando && !e.altKey && !e.shiftKey && k === 'k') { e.preventDefault(); e.stopPropagation(); menus.mudar({ busca: !menus.ler().busca, sugestao: null, bloco: null }); return }
      // Num navegador, Ctrl+T e Ctrl+W são dele. Na janela própria chegam aqui.
      if (comando && !e.altKey && !e.shiftKey && (k === 't' || k === 'w')) {
        e.preventDefault(); e.stopPropagation()
        const { abertas, ativa } = estudo()
        if (k === 't') abrirAba(); else if (abertas.length > 1) mudarEstudo({ abertas: abertas.toSpliced(ativa, 1), ativa: Math.max(0, ativa - 1) }); else fecharAba()
        return
      }
      if (comando && !e.altKey && k === 'tab') { e.preventDefault(); e.stopPropagation(); andarNasAbas(e.shiftKey ? -1 : 1); return }
      if (e.altKey && !comando && !e.shiftKey && (k === 'arrowleft' || k === 'arrowright')) { e.preventDefault(); e.stopPropagation(); andar(k === 'arrowleft'); return }
      if (e.altKey && !comando && !e.shiftKey && k === 'p') { e.preventDefault(); e.stopPropagation(); alternarDetalhes(); return }
      const { editor } = foco.ler()
      if (comando && !e.altKey && !e.shiftKey && k === 'j') { e.preventDefault(); e.stopPropagation(); editor?.ligarAgora(); return }
      // Desfazer vale para a página mesmo quando o foco está num botão.
      if (comando && !e.altKey && (k === 'z' || k === 'y') && !(e.target as HTMLElement).closest?.('.ProseMirror, input, textarea')) {
        e.preventDefault()
        // Excluir a nota aberta fecha a página, e desfazer precisa valer mesmo assim.
        const refazer = k === 'y' || e.shiftKey, pagina = editor?.pagina ?? [...paginas][0]
        if (!pagina) voltar([], refazer, () => undefined); else if (refazer) pagina.refazer(); else pagina.desfazer()
        return
      }
      if (e.altKey && !comando && !e.shiftKey) {
        const acao = PORTAS[k] ? () => pegar(mao.ler().ferramenta === PORTAS[k] ? 'escrever' : PORTAS[k]) : k === 'g' ? gravarAqui : k === 't' ? () => {
          // O que toca é pausado de qualquer lugar. Parado, vale um áudio da página em que se está.
          const { audio, tocando } = som.ler(), daqui = editor?.pagina.audios() ?? [], id = audio && (tocando || daqui.includes(audio) || !daqui.length) ? audio : daqui[0]
          if (id) void alternar(id); else avisarUsuario('Não há áudio nesta página.')
        }
          : k === 'r' ? () => recuar(3) : k === 'a' ? () => alternarTomada(editor?.pagina.audios() ?? []) : null
        if (acao) { e.preventDefault(); e.stopPropagation(); acao() }
      }
      if (e.key === 'Escape' && mao.ler().ferramenta !== 'escrever' && !(e.target as HTMLElement).closest?.('.ProseMirror')) pegar('escrever')
    }
    // Os botões laterais do mouse voltam e avançam entre as notas, e não na página do navegador.
    const lateral = (e: MouseEvent) => { if (e.button !== 3 && e.button !== 4) return; e.preventDefault(); if (e.type === 'mouseup' && !menus.ler().quadro) andar(e.button === 3) }
    addEventListener('keydown', tecla, true)
    addEventListener('mousedown', lateral, true)
    addEventListener('mouseup', lateral, true)
    return () => { removeEventListener('keydown', tecla, true); removeEventListener('mousedown', lateral, true); removeEventListener('mouseup', lateral, true) }
  }, [])
}
/** O cursor mostra a cor e a espessura do que está na mão, porque é para ele que se olha ao desenhar. */
function useCursor() {
  const { ferramenta, cor, corMarca } = mao.usar(), { tema } = aparencia.usar()
  const valor = useMemo(() => {
    if (ferramenta === 'escrever') return ''
    if (ferramenta === 'texto') return 'text'
    const hex = ferramenta === 'marca' ? corMarca : cor, variavel = CORES.find((c) => c.hex === hex)?.variavel, c = variavel ? getComputedStyle(document.documentElement).getPropertyValue(variavel).trim() || corNaTela(hex) : hex
    const r = ferramenta === 'borracha' ? 8 : ferramenta === 'marca' ? 8 : 2.6, figura = ferramenta === 'borracha' ? `<circle cx="12" cy="12" r="${r}" fill="white" fill-opacity=".6" stroke="black" stroke-width="1.200"/>` : `<circle cx="12" cy="12" r="${r}" fill="${c}" fill-opacity="${ferramenta === 'marca' ? 0.55 : 1}" stroke="white" stroke-width="1"/>`
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">${figura}</svg>`)}") 12 12, crosshair`
  }, [ferramenta, cor, corMarca, tema])
  useEffect(() => { document.body.dataset.ferramenta = ferramenta; document.body.style.setProperty('--cursor', valor || 'auto') }, [ferramenta, valor])
}
