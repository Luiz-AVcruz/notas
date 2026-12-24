import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { acoes, arrastar, avisarUsuario, definirAvisador, irPara, type Destino } from './acoes'
import { alterar, criar, criarEstudo, encerrarRetomada, estudos, excluir, gravarTudo, ilegiveis, itens, mudarEstudo, normalizar, notaVazia, retomada, trocarEstudo, usadoEm, useEstudo, useLista, useSituacao, useVersaoTexto, type Item } from './acervo'
import { Busca } from './busca'
import type { EditorVivo } from './editor'
import { Icone } from './icones'
import { Barra, gravarAqui, MenuDoBloco, Sugestoes } from './interface'
import { alternarBiblioteca, aparencia, mao, pegar, trocarTema, type Ferramenta } from './loja'
import { menus } from './menus'
import { foco, paginas } from './pagina'
import { Painel } from './painel'
import { alternar, alternarTomada, largarSom, pararGravacao, posicao, prepararSom, recuar, relogio, som, tiques } from './som'
import { CORES, corNaTela } from './tinta'
import { registrarAcao, vistasDe, voltar } from './vivas'

/** Espera a letra da página ficar disponível também para o canvas do Excalidraw. */
const Quadro = lazy(async () => { const [m] = await Promise.all([import('./quadro'), document.fonts.load('17px Helvetica').catch(() => [])]); return m })

export function quando(iso: string): string {
  const d = new Date(iso), minutos = Math.round((Date.now() - d.getTime()) / 60000), hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (minutos < 1) return 'agora há pouco'
  if (minutos < 60) return `há ${minutos} min`
  const dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86400000)
  if (dias === 0) return `hoje, às ${hora}`
  if (dias === 1) return `ontem, às ${hora}`
  return dias < 7 ? `${d.toLocaleDateString('pt-BR', { weekday: 'long' })}, às ${hora}` : d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
}

export function App() {
  const e = useEstudo(), { biblioteca } = aparencia.usar(), { quadro } = menus.usar(), [espiando, setEspiando] = useState<string | null>(null), voltarPara = useRef<EditorVivo | null>(null)
  useLista()
  const abertas = e.abertas.filter((id) => itens.has(id)), ativa = Math.min(e.ativa, Math.max(0, abertas.length - 1))

  useEffect(() => {
    acoes.abrir = (id: string, { como = 'lado', origem, pos }: Destino = {}) => {
      const item = itens.get(id)
      if (!item) return
      if (item.tipo !== 'nota') {
        const dona = usadoEm(id)[0]
        if (dona) acoes.abrir(dona.id, { como, origem }); else avisarUsuario(`“${item.titulo}” ainda não está em nenhuma nota. Arraste da biblioteca para uma página.`)
        return
      }
      if (pos !== undefined) irPara.set(id, pos)
      if (como === 'espiar') { voltarPara.current = foco.ler().editor; setEspiando(id); return }
      setEspiando(null)
      const atual = estudoAtual(), lista = atual.abertas.filter((x) => itens.has(x)), onde = lista.indexOf(id)
      if (onde >= 0) { mudarEstudo({ abertas: lista, ativa: onde }); requestAnimationFrame(() => { const v = vistasDe(id).find((x) => !x.caminho.length); v?.vista.focus(); v?.el.closest('.painel')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); dispatchEvent(new Event('notas:ir')) }); return }
      const base = origem && lista.includes(origem) ? lista.indexOf(origem) : Math.min(atual.ativa, lista.length - 1)
      const nova = como === 'aqui' && lista.length ? lista.with(Math.max(0, base), id) : lista.toSpliced(base + 1, 0, id)
      mudarEstudo({ abertas: nova, ativa: nova.indexOf(id) })
    }
  }, [])
  const estudoAtual = () => estudos.find((x) => x.id === e.id) ?? e
  const estudoRef = useRef(estudoAtual)
  estudoRef.current = estudoAtual

  useAtalhos()
  useCursor()
  const titulo = itens.get(abertas[ativa])?.titulo
  useEffect(() => { document.title = titulo ? `${titulo} · Notas` : 'Notas' }, [titulo])
  useEffect(() => { largarSom(); if (retomada?.som) prepararSom(retomada.som.audio, retomada.som.t) }, [e.id])
  // Acende, em todas as páginas, o que está ligado ao trecho que se ouve.
  useEffect(() => {
    let ultimo = 0
    const f = () => { const s = som.ler(), agora = performance.now(); if (s.tocando && agora - ultimo < 90) return; ultimo = agora; for (const p of paginas) p.acender(s.tocando ? s.audio : null, s.audio ? posicao(s.audio) : 0) }
    tiques.add(f)
    return () => { tiques.delete(f) }
  }, [])

  const fechar = (id: string) => { const lista = abertas.filter((x) => x !== id); mudarEstudo({ abertas: lista, ativa: Math.max(0, Math.min(ativa, lista.length - 1)) }) }
  /** Fecha a espiada e devolve o cursor ao ponto exato onde se estava escrevendo. */
  const largar = () => { setEspiando(null); const ed = voltarPara.current; if (ed && !ed.vista.isDestroyed) ed.vista.focus() }
  return (
    <>
      <Topo />
      <div className="corpo">
        {biblioteca && <Biblioteca ativa={abertas[ativa]} />}
        <main>
          <Retomada key={`retomada:${e.id}`} ativa={abertas[ativa]} />
          <div className="paginas" key={`paginas:${e.id}`}>
            {abertas.map((id, i) => <Painel key={id} id={id} focar={i === ativa} aoAtivar={() => { if (estudoRef.current().ativa !== i) mudarEstudo({ ativa: i }, true) }} aoFechar={abertas.length > 1 ? () => fechar(id) : undefined} />)}
            {!abertas.length && <Vazio />}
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
      <Busca />
      <Ajuda />
      <Avisos />
      <OutraJanela />
    </>
  )
}

const novaNota = () => { const n = criar('nota', 'Sem título', notaVazia()); acoes.abrir(n.id, { como: 'lado' }) }
function Vazio() { return <div className="vazio"><p>Nenhuma página aberta neste estudo.</p><button type="button" onClick={novaNota}>Começar uma nota</button></div> }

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
function Estudos() {
  const e = useEstudo(), [aberto, setAberto] = useState(false), [nome, setNome] = useState(''), caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (ev: PointerEvent) => { if (!caixa.current?.contains(ev.target as Node)) setAberto(false) }
    addEventListener('pointerdown', fora, true)
    return () => removeEventListener('pointerdown', fora, true)
  }, [aberto])
  return (
    <div className="estudos" ref={caixa} onKeyDown={(ev) => { if (ev.key === 'Escape') setAberto(false) }}>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{e.nome}<svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.500" /></svg></button>
      {aberto && (
        <div className="flutuante menu">
          {estudos.toSorted((a, b) => b.alterado.localeCompare(a.alterado)).map((x) => (
            <button key={x.id} type="button" aria-current={x.id === e.id} onClick={() => { setAberto(false); if (x.id !== e.id) trocarEstudo(x.id) }}><strong>{x.nome}</strong><small>{quando(x.alterado)}{x.proximo && ` · ${x.proximo}`}</small></button>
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

// ---------- retomada ----------
function Retomada({ ativa }: { ativa?: string }) {
  const e = useEstudo(), p = retomada, item = p && itens.get(p.item)
  if (!p || !item || Date.now() - new Date(p.quando).getTime() < 5 * 60000) return null
  const ir = () => {
    acoes.abrir(item.id, { como: 'lado' })
    setTimeout(() => { const v = vistasDe(item.id).find((x) => !x.caminho.length); v?.porCursorEm(p.pos); v?.mostrar(p.pos, 'parada'); v?.vista.focus() }, 80)
    encerrarRetomada()
  }
  const s = p.som && itens.get(p.som.audio), limpo = p.trecho.trim().replace(/[.…]+$/, ''), trecho = limpo.length > 90 ? `…${limpo.slice(-88)}` : limpo
  return (
    <aside className="retomada">
      <p>Você parou {quando(p.quando)}, em <strong>{item.titulo}</strong>{trecho && <>, no trecho “{trecho}”</>}.{s && p.som!.t >= 1 && <> O áudio estava em {relogio(p.som!.t)}.</>}{e.proximo && <> Próximo passo: <strong>{e.proximo}</strong>.</>}</p>
      {ativa !== item.id && <button type="button" className="principal" onClick={ir}>Continuar dali</button>}
      <button type="button" aria-label="Dispensar" title="Dispensar" onClick={encerrarRetomada}><Icone nome="fechar" tamanho={14} /></button>
    </aside>
  )
}

// ---------- biblioteca ----------
function Biblioteca({ ativa }: { ativa?: string }) {
  const lista = useLista(), e = useEstudo(), [filtro, setFiltro] = useState(''), [escolhido, setEscolhido] = useState<string | null>(null), [renomeando, setRenomeando] = useState<string | null>(null)
  useVersaoTexto()
  const q = normalizar(filtro.trim()), visiveis = lista.filter((i) => !q || normalizar(i.titulo).includes(q)).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true }))
  const apagar = (i: Item) => {
    if (som.ler().gravando && som.ler().audio === i.id) return avisarUsuario('Pare a gravação antes de tirá-la do acervo.')
    const usos = usadoEm(i.id).length
    const tirar = () => { largarSom(i.id); return excluir(i.id) }
    let trazer = tirar()
    const desfazer = registrarAcao(() => trazer(), () => { trazer = tirar() })
    avisarUsuario(`“${i.titulo}” saiu do acervo${usos ? ` e deixou de aparecer em ${usos} ${usos === 1 ? 'nota' : 'notas'}` : ''}. Ctrl+Z traz de volta.`, desfazer)
  }
  const grupo = (tipo: Item['tipo'], nome: string) => {
    const doTipo = visiveis.filter((i) => i.tipo === tipo)
    if (!doTipo.length) return null
    return (
      <section>
        <h2>{nome}</h2>
        <ul>
          {doTipo.map((i) => (
            <li key={i.id} className={`${escolhido === i.id ? 'escolhido' : ''}${e.abertas.includes(i.id) ? ' aberta' : ''}${ativa === i.id ? ' ativa' : ''}`}>
              {renomeando === i.id ? <input autoFocus defaultValue={i.titulo} aria-label="Novo nome" spellCheck={false} onFocus={(ev) => ev.target.select()} onBlur={(ev) => { const t = ev.target.value.trim(), antes = i.titulo; if (t && t !== antes) { alterar(i.id, { titulo: t }); registrarAcao(() => alterar(i.id, { titulo: antes }), () => alterar(i.id, { titulo: t })) } setRenomeando(null) }}
                onKeyDown={(ev) => { if (ev.key === 'Enter') ev.currentTarget.blur(); if (ev.key === 'Escape') { ev.currentTarget.value = i.titulo; ev.currentTarget.blur() } }} /> : <button type="button" draggable title={tipo === 'nota' ? 'Duplo clique abre. Alt+clique espia. Arraste para pôr numa página.' : `${i.titulo}. Duplo clique abre a nota onde está. Arraste para pôr numa página.`}
                onDragStart={(ev) => { ev.dataTransfer.setData('text/plain', i.titulo); ev.dataTransfer.effectAllowed = 'copy'; arrastar({ tipo: 'item', id: i.id }) }} onDragEnd={() => arrastar(null)}
                onClick={(ev) => { setEscolhido(i.id); if (ev.altKey) acoes.abrir(i.id, { como: 'espiar' }) }} onDoubleClick={(ev) => { if (!ev.altKey) acoes.abrir(i.id, { como: ev.ctrlKey ? 'lado' : 'aqui' }) }}
                onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); acoes.abrir(i.id, { como: ev.altKey ? 'espiar' : ev.ctrlKey ? 'lado' : 'aqui' }) } if (ev.key === 'F2' && tipo !== 'nota') setRenomeando(i.id); if (ev.key === 'Delete') apagar(i) }}>{i.titulo}</button>}
              {tipo === 'nota' ? <button type="button" className="lateral" aria-label={`Abrir “${i.titulo}” ao lado`} title="Abrir ao lado" onClick={() => acoes.abrir(i.id, { como: 'lado' })}><Icone nome="lado" tamanho={15} /></button>
                : tipo === 'audio' && <button type="button" className="lateral" aria-label={`Ouvir “${i.titulo}”`} title="Ouvir" onClick={() => alternar(i.id)}><Icone nome="tocar" tamanho={15} /></button>}
              {tipo !== 'nota' && <button type="button" className="lateral" aria-label={`Mudar o nome de “${i.titulo}”`} title="Mudar o nome (F2)" onClick={() => setRenomeando(i.id)}><Icone nome="caneta" tamanho={14} /></button>}
              <button type="button" className="lateral" aria-label={`Tirar “${i.titulo}” do acervo`} title="Tirar do acervo" onClick={() => apagar(i)}><Icone nome="fechar" tamanho={13} /></button>
            </li>
          ))}
        </ul>
      </section>
    )
  }
  return (
    <nav className="biblioteca" aria-label="Biblioteca">
      <div className="cabeca"><input value={filtro} onChange={(ev) => setFiltro(ev.target.value)} placeholder="Filtrar" aria-label="Filtrar a biblioteca" spellCheck={false} /><button type="button" onClick={novaNota}>Nova nota</button></div>
      <div className="listas">
        {grupo('nota', 'Notas')}{grupo('audio', 'Áudios')}{grupo('imagem', 'Imagens')}
        {!visiveis.length && <p className="nada">Nada com “{filtro}”.</p>}
        {!!ilegiveis.length && <p className="nada">{ilegiveis.length} {ilegiveis.length === 1 ? 'arquivo não pôde ser lido' : 'arquivos não puderam ser lidos'} em dados: {ilegiveis.join(', ')}</p>}
      </div>
    </nav>
  )
}

// ---------- ajuda ----------
const GESTOS: [string, [string, string][]][] = [
  ['Desenhar', [['Alt+C', 'caneta; de novo, volta a escrever'], ['Alt+M', 'marca-texto, que gruda nas palavras'], ['Alt+S', 'seta'], ['Alt+X', 'texto solto em qualquer ponto'], ['Alt+B', 'borracha'], ['Alt + arrastar', 'risca sem trocar de ferramenta'], ['Começar a digitar', 'larga a caneta e continua de onde o cursor ficou'], ['Clicar num traço', 'escolhe; arrastar move, até para a página ao lado; Delete apaga']]],
  ['Som', [['Alt+G', 'grava onde está o cursor; de novo, para'], ['Alt+T', 'toca ou pausa sem sair do texto'], ['Alt+R', 'volta 3 segundos'], ['Alt+A', 'passa para a próxima gravação da página'], ['Arrastar na onda', 'repete aquele trecho'], ['Ctrl+J', 'liga o que está escolhido a este ponto; de novo, solta'], ['Riscar em cima da onda', 'aponta para aquele trecho']]],
  ['Página', [['/', 'inserir'], ['[[', 'vincular uma nota'], ['![[', 'mostrar outra nota ali dentro'], ['Arrastar a alça', 'move; na beirada direita, põe lado a lado'], ['Alt+↑ ou Alt+↓', 'move o bloco'], ['Ctrl+Z', 'desfaz a última coisa, seja texto, traço ou som']]],
  ['Navegar', [['Ctrl+K', 'buscar'], ['Alt+Enter ou Alt+clique', 'espiar sem sair daqui'], ['Duplo clique na biblioteca', 'abre no lugar desta página']]],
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
    addEventListener('keydown', tecla, true)
    return () => removeEventListener('keydown', tecla, true)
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
