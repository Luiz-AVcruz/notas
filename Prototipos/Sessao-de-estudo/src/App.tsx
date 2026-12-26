import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { acoes, avisarUsuario, definirAvisador, irPara, type Destino } from './acoes'
import { estudo, gravarTudo, itens, mudarEstudo, usadoEm, useEstudo, useLista, useSituacao } from './acervo'
import { abrirAba, andar, andarNasAbas, abasDe, fecharAba, irParaInicio } from './abas'
import { Biblioteca, Estudos, MenuDaLista } from './biblioteca'
import { Busca } from './busca'
import { Detalhes } from './detalhes'
import type { EditorVivo } from './editor'
import { corDaNota } from './cores'
import { Faixa } from './faixa'
import { BarrinhaDaSelecao, MenuDoTexto } from './formatos'
import { Icone } from './icones'
import { Inicio, Proximo } from './inicio'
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
        if (dona) acoes.abrir(dona.id, { como, origem, pos: dona.pos }); else avisarUsuario(`“${item.titulo}” não está em nenhuma nota. Arraste para uma nota aberta.`)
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
  const titulo = itens.get(abertas[ativa])?.titulo, cor = corDaNota(abertas[ativa])
  // A cor da pasta em que se está vale para a janela toda.
  useLayoutEffect(() => { document.documentElement.dataset.pasta = cor }, [cor])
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
      <Atividades noInicio={!abertas.length} />
      <div className="corpo">
        {biblioteca && <div className="barra-lateral"><header className="topo"><Estudos /><Proximo /></header><Biblioteca ativa={abertas[ativa]} /></div>}
        <main>
          <Faixa />
          <div className="meio">
          <div className="paginas" key={`paginas:${e.id}:${abasDe(e).lista[abasDe(e).atual].id}`}>
            {abertas.map((id, i) => <Painel key={id} id={id} focar={i === ativa} aoAtivar={() => ativar(id)} aoFechar={abertas.length > 1 ? () => fechar(id) : undefined} />)}
            {!abertas.length && <Inicio />}
          </div>
          {detalhes && abertas.length > 0 && <Detalhes id={abertas[ativa]} />}
          </div>
          <Barra />
          {quadro && <Suspense fallback={<div className="quadro carregando">Abrindo o Excalidraw…</div>}><Quadro editor={quadro.editor} pos={quadro.pos} /></Suspense>}
        </main>
      </div>
      {espiando && itens.has(espiando) && (
        <div className="cortina espiando" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) largar() }} onKeyDown={(ev) => { if (ev.key === 'Escape') largar() }}>
          <div className="espiada" role="dialog" aria-label={`Pré-visualização de ${itens.get(espiando)!.titulo}`}>
            <header><span>Pré-visualização</span><button type="button" onClick={() => acoes.abrir(espiando, { como: 'lado' })}><Icone nome="lado" tamanho={16} />Abrir ao lado</button><button type="button" aria-label="Fechar" title="Fechar (Esc)" onClick={largar}><Icone nome="fechar" tamanho={16} /></button></header>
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

// ---------- barra de atividades ----------
function Atividades({ noInicio }: { noInicio: boolean }) {
  const { tema, biblioteca } = aparencia.usar(), { busca, ajuda } = menus.usar(), situacao = useSituacao()
  const botao = (nome: string, icone: string, dica: string, ligado: boolean, fazer: () => void) => <button type="button" aria-label={nome} aria-pressed={ligado} title={dica} onClick={fazer}><Icone nome={icone} tamanho={21} /></button>
  return (
    <nav className="atividades" aria-label="Barra de atividades">
      {botao('Barra lateral', 'barraLateral', 'Mostrar ou ocultar a barra lateral', biblioteca, alternarBiblioteca)}
      {botao('Início', 'inicio', 'Início', noInicio, irParaInicio)}
      {botao('Buscar', 'buscar', 'Buscar notas e comandos (Ctrl+K)', !!busca, () => menus.mudar({ busca: true }))}
      <span className="vao" />
      {botao(tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro', tema === 'escuro' ? 'claro' : 'escuro', tema === 'escuro' ? 'Tema claro' : 'Tema escuro', false, trocarTema)}
      {botao('Atalhos', 'teclado', 'Atalhos', ajuda, () => menus.mudar({ ajuda: true }))}
      <span className={`situacao ${situacao}`} role="status">{situacao === 'falha' ? <button type="button" onClick={() => void gravarTudo()}>Erro ao salvar. Tentar novamente</button> : situacao === 'salvando' ? 'salvando' : situacao === 'outra-janela' ? 'parada' : 'salvo'}</span>
    </nav>
  )
}

// ---------- ajuda ----------
const GESTOS: [string, [string, string][]][] = [
  ['Desenhar', [['Alt+C', 'caneta'], ['Alt+M', 'marca-texto'], ['Alt+S', 'seta'], ['Alt+X', 'caixa de texto'], ['Alt+B', 'borracha'], ['Alt + arrastar', 'desenha sem trocar de ferramenta'], ['Começar a digitar', 'volta para o texto'], ['Clicar num traço', 'seleciona; arraste para mover, Delete para excluir']]],
  ['Áudio', [['Alt+G', 'inicia ou para a gravação'], ['Alt+T', 'reproduz ou pausa'], ['Alt+R', 'volta 3 segundos'], ['Alt+A', 'próxima gravação da nota'], ['Arrastar na onda', 'repete o trecho'], ['Ctrl+J', 'marca o tempo do áudio na seleção; de novo, desmarca'], ['Desenhar na onda', 'marca o trecho']]],
  ['Nota', [['Selecionar um texto', 'mostra a formatação'], ['Botão direito', 'menu de contexto; com Shift, o do sistema'], ['/', 'inserir'], ['[[', 'link para nota'], ['![[', 'incorporar nota'], ['>> e espaço', 'bloco recolhível; Ctrl+Enter no título abre ou recolhe'], ['Arrastar a alça', 'move o bloco; na borda direita, cria uma coluna'], ['Alt+↑ ou Alt+↓', 'move o bloco'], ['Ctrl+Z', 'desfaz']]],
  ['Navegar', [['Ctrl+K', 'busca notas e comandos'], ['Alt+← e Alt+→', 'volta e avança'], ['Botão do meio na lista', 'abre em nova aba'], ['Ctrl+T, Ctrl+W, Ctrl+Tab', 'nova aba, fechar, passar para a próxima (só no aplicativo)'], ['Alt+P', 'painel direito'], ['Alt+Enter ou Alt+clique', 'pré-visualiza a nota'], ['Clique na lista', 'abre a nota'], ['Ctrl+clique na lista', 'abre ao lado'], ['Botão direito na lista', 'renomear pasta, mover, excluir'], ['Arrastar para uma pasta', 'move a nota']]],
]
function Ajuda() {
  const { ajuda } = menus.usar(), caixa = useRef<HTMLDivElement>(null)
  useEffect(() => { if (ajuda) caixa.current?.focus() }, [ajuda])
  if (!ajuda) return null
  const fechar = () => { menus.mudar({ ajuda: false }); const { editor } = foco.ler(); if (editor && !editor.vista.isDestroyed) editor.vista.focus() }
  return (
    <div className="cortina" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) fechar() }}>
      <div className="ajuda" role="dialog" aria-label="Atalhos" tabIndex={-1} ref={caixa} onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fechar() } }}>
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
      {lista.map((a) => <div key={a.id}><span>{a.texto}</span>{a.desfazer && <button type="button" onClick={() => { a.desfazer!(); setLista((l) => l.filter((x) => x.id !== a.id)) }}>Desfazer</button>}</div>)}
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
