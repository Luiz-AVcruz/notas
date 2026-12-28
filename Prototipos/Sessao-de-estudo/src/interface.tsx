// O que aparece por cima da página: sugestões ao digitar, opções de um bloco e a barra de ferramentas.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { wrapIn } from 'prosemirror-commands'
import { wrapInList } from 'prosemirror-schema-list'
import { NodeSelection, Selection, TextSelection, type Command, type Transaction } from 'prosemirror-state'
import { acoes, avisarUsuario } from './acoes'
import { useAparece } from './barras'
import { criar, estudo, itens, lugares, NOME_TIPO, normalizar, notaVazia, novoId, ondeFica, useLista, type Consulta, type Item } from './acervo'
import { blocoDoCursor, faixaDaSecao, porLadoALado, retirar } from './blocos'
import { criarDobra, desfazerDobra, dobrarBloco, recolherSecao } from './dobras'
import { alternarRealce, pintar } from './desenhar'
import { OpcoesDaConsulta } from './consultas'
import type { EditorVivo } from './editor'
import { esquema, renovarTracos } from './esquema'
import { ligadosNaSelecao, mudarTipo } from './extensoes'
import { extrair, trocarPorVinculo } from './extrair'
import { Icone, IconeDaOpcao } from './icones'
import { mao, pegar, preferencias, type Ferramenta } from './loja'
import { menuDaBarra, menus } from './menus'
import { mascaraDaOnda } from './miniatura'
import { foco } from './pagina'
import { SelecaoDeTracos } from './selecao'
import { alternar, alternarTomada, duracaoDe, instante, instanteDe, irAoInstante, pararGravacao, posicao, recuar, relogio, som, tiques } from './som'
import { comNovosIds, corNaTela, CORES } from './tinta'
import { passoNovo } from './vivas'

const n = esquema.nodes
const nada = (e: React.MouseEvent) => e.preventDefault()

export function escolherArquivos(aoEscolher: (f: File[]) => void) {
  const campo = document.createElement('input')
  campo.type = 'file'
  campo.multiple = true
  campo.accept = 'audio/*,image/*,.flac,.opus'
  campo.onchange = () => { if (campo.files?.length) aoEscolher([...campo.files]) }
  campo.click()
}

// ---------- sugestões ----------
/** Tira o "/texto" digitado e aplica o comando no mesmo passo de desfazer. */
function trocarGatilho(ed: EditorVivo, de: number, ate: number, comando: Command) {
  const tr = ed.vista.state.tr.delete(de, ate)
  comando(ed.vista.state.apply(tr), (t) => {
    for (const p of t.steps) tr.step(p)
    tr.setSelection(Selection.fromJSON(tr.doc, t.selection.toJSON()))
  })
  ed.vista.dispatch(passoNovo(tr).scrollIntoView())
  ed.vista.focus()
}
export const tarefas: Command = (estado, enviar) => {
  const faixa = estado.selection.$from.blockRange()
  if (!faixa || estado.selection.$from.node(-1).type === n.list_item) return false
  enviar?.(estado.tr.wrap(faixa, [{ type: n.bullet_list }, { type: n.list_item, attrs: { feito: false } }]))
  return true
}
const divisoria: Command = (estado, enviar) => {
  const { $from } = estado.selection
  enviar?.(estado.tr.insert($from.before(), n.regua.create()))
  return true
}
/** Listas que se atualizam sozinhas. Depois de postas, o menu do bloco muda o que elas mostram. */
const LISTAS: [nome: string, attrs: Partial<Consulta>, outros: string][] = [
  ['Notas recentes', { mostra: 'notas' }, 'lista ultimas'],
  ['Notas em cartões', { mostra: 'notas', forma: 'cartoes', quantas: 9, filtros: true }, 'galeria lista'],
  ['Notas da pasta', { mostra: 'notas', pasta: '.', ordem: 'nome', quantas: 0 }, 'lista indice'],
  ['Favoritos', { mostra: 'favoritos', quantas: 0 }, 'lista estrela'],
  ['Tarefas pendentes', { mostra: 'tarefas', quantas: 12 }, 'lista afazer'],
  ['Gravações', { mostra: 'gravacoes' }, 'lista audios som'],
  ['Próximo passo', { mostra: 'proximo' }, 'lembrete'],
]
interface Opcao { chave: string; nome: string; dica?: string; fazer: () => void }

export function Sugestoes() {
  const { sugestao } = menus.usar(), lista = useRef<HTMLDivElement>(null), [atual, setAtual] = useState(0)
  useLista()
  const g = sugestao?.gatilho, ed = sugestao?.editor
  const opcoes = useMemo<Opcao[]>(() => {
    if (!g || !ed) return []
    const { de, ate } = g, q = normalizar(g.consulta), tirar = (tr: Transaction) => { tr.delete(de, ate) }
    if (g.tipo === 'inserir') {
      const como = (comando: Command) => () => trocarGatilho(ed, de, ate, comando)
      const reescrever = (texto: string) => () => { ed.vista.dispatch(ed.vista.state.tr.insertText(texto, de, ate)); ed.vista.focus() }
      const todas: (Opcao & { outros?: string })[] = [
        { chave: 'gravar', nome: 'Gravar áudio', dica: 'Alt+G', outros: 'som voz microfone', fazer: () => void ed.gravar(tirar) },
        { chave: 'desenhar', nome: 'Desenhar', dica: 'Alt+C', outros: 'espaco caneta excalidraw', fazer: () => { ed.vista.dispatch(ed.vista.state.tr.delete(de, ate)); ed.vista.focus(); pegar('caneta') } },
        { chave: 'arquivo', nome: 'Inserir áudio ou imagem', outros: 'arquivo foto musica', fazer: () => escolherArquivos((f) => ed.inserirArquivos(f, tirar)) },
        { chave: 'colunas', nome: 'Duas colunas', outros: 'lado', fazer: () => { const { tr } = ed.vista.state; tirar(tr); ed.vista.dispatch(tr); const pos = blocoDoCursor(ed.vista.state); if (pos !== null) porLadoALado(ed.vista, pos) } },
        { chave: 'h1', nome: 'Título', dica: '#', fazer: como(mudarTipo(n.heading, { level: 1 })) },
        { chave: 'h2', nome: 'Subtítulo', dica: '##', outros: 'titulo', fazer: como(mudarTipo(n.heading, { level: 2 })) },
        { chave: 'lista', nome: 'Lista', dica: '-', fazer: como(wrapInList(n.bullet_list)) },
        { chave: 'numerada', nome: 'Lista numerada', dica: '1.', fazer: como(wrapInList(n.ordered_list)) },
        { chave: 'tarefas', nome: 'Tarefas', dica: '[]', outros: 'lista afazer', fazer: como(tarefas) },
        { chave: 'citacao', nome: 'Citação', dica: '>', fazer: como(wrapIn(n.citacao)) },
        { chave: 'dobra', nome: 'Bloco recolhível', dica: '>>', outros: 'recolher dobrar esconder detalhes', fazer: como(criarDobra) },
        { chave: 'codigo', nome: 'Código', dica: '```', fazer: como(mudarTipo(n.code_block)) },
        { chave: 'regua', nome: 'Linha divisória', dica: '---', fazer: como(divisoria) },
        ...LISTAS.map(([nome, attrs, outros]) => ({ chave: nome, nome, outros, fazer: () => ed.inserirBloco(n.consulta.create(attrs), { preparar: tirar }) })),
        { chave: 'vinculo', nome: 'Link para nota', dica: '[[', outros: 'link', fazer: reescrever('[[') },
        { chave: 'incorporar', nome: 'Incorporar nota', dica: '![[', outros: 'incorporar reaproveitar', fazer: reescrever('![[') },
      ]
      return todas.filter((o) => !q || normalizar(`${o.nome} ${o.outros ?? ''}`).split(/\s+/).some((p) => p.startsWith(q)) || normalizar(o.nome).includes(q))
    }
    const incorporar = g.tipo === 'incorporar', permitida = (i: Item) => (incorporar ? !(i.tipo === 'nota' && (i.id === ed.id || ed.caminho.includes(i.id))) : i.tipo === 'nota' && i.id !== ed.id)
    const pontos = (i: Item) => { const t = normalizar(i.titulo); return t === q ? 3 : t.startsWith(q) ? 2 : t.includes(q) ? 1 : 0 }
    const usar = (id: string) => () => {
      if (incorporar) return ed.inserirBloco(n.material.create({ id }), { preparar: tirar })
      const { tr } = ed.vista.state
      tr.replaceWith(de, ate, [n.vinculo.create({ id }, null, ed.vista.state.doc.resolve(ate).marks()), esquema.text(' ')])
      ed.vista.dispatch(passoNovo(tr.setSelection(TextSelection.create(tr.doc, de + 2))))
      ed.vista.focus()
    }
    const achadas: Opcao[] = [...itens.values()].filter((i) => permitida(i) && (!q || pontos(i))).sort((a, b) => (q ? pontos(b) - pontos(a) : 0) || b.alterado.localeCompare(a.alterado)).slice(0, 8).map((i) => ({ chave: i.id, nome: i.titulo, dica: i.tipo !== 'nota' ? NOME_TIPO[i.tipo] : estudo().id in lugares(i) ? undefined : ondeFica(i), fazer: usar(i.id) }))
    if (q && ![...itens.values()].some((i) => i.tipo === 'nota' && normalizar(i.titulo) === q)) achadas.push({ chave: 'nova', nome: `Criar a nota “${g.consulta.trim()}”`, fazer: () => usar(criar('nota', g.consulta.trim(), notaVazia(g.consulta.trim())).id)() })
    return achadas
  }, [g, ed])

  useEffect(() => setAtual(0), [g?.tipo, g?.consulta])
  const executar = (o?: Opcao) => { menus.mudar({ sugestao: null }); o?.fazer() }
  if (sugestao) sugestao.tecla = (e) => {
    if (!opcoes.length) return false
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { setAtual((i) => (i + (e.key === 'ArrowDown' ? 1 : opcoes.length - 1)) % opcoes.length); return true }
    if (e.key === 'Enter' || e.key === 'Tab') { executar(opcoes[Math.min(atual, opcoes.length - 1)]); return true }
    return false
  }
  useLayoutEffect(() => { lista.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [atual])
  if (!g || !ed || !opcoes.length || ed.vista.isDestroyed || g.de > ed.vista.state.doc.content.size) return null
  const c = ed.vista.coordsAtPos(g.de), alto = Math.min(320, opcoes.length * 32 + 10), acima = c.bottom + alto + 12 > innerHeight
  return (
    <div className="flutuante sugestoes" ref={lista} role="listbox" aria-label="Sugestões" style={{ left: Math.min(c.left, innerWidth - 330), ...(acima ? { bottom: innerHeight - c.top + 6 } : { top: c.bottom + 6 }) }} onMouseDown={nada}>
      {opcoes.map((o, i) => (
        <div key={o.chave} role="option" aria-selected={i === atual} onMouseMove={() => setAtual(i)} onClick={() => executar(o)}><span className="com-icone"><IconeDaOpcao nome={o.nome} />{o.nome}</span>{o.dica && <kbd>{o.dica}</kbd>}</div>
      ))}
    </div>
  )
}

// ---------- opções de um bloco ----------
export function MenuDoBloco() {
  const { bloco } = menus.usar(), caixa = useRef<HTMLDivElement>(null)
  // O menu fica inteiro na tela, qualquer que seja o tamanho dele.
  useLayoutEffect(() => { const c = caixa.current; if (bloco && c) Object.assign(c.style, { left: `${Math.max(8, Math.min(bloco.x, innerWidth - c.offsetWidth - 8))}px`, top: `${Math.max(8, Math.min(bloco.y, innerHeight - c.offsetHeight - 8))}px` }) }, [bloco])
  useEffect(() => {
    if (!bloco) return
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('.alca')) menus.mudar({ bloco: null }) }
    const sair = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); menus.mudar({ bloco: null }); bloco.editor.vista.focus() } }
    addEventListener('pointerdown', fora, true)
    addEventListener('keydown', sair, true)
    caixa.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
    return () => { removeEventListener('pointerdown', fora, true); removeEventListener('keydown', sair, true) }
  }, [bloco])
  if (!bloco || bloco.editor.vista.isDestroyed) return null
  const { editor: ed, pos } = bloco, no = ed.vista.state.doc.nodeAt(pos)
  if (!no) return null
  const item = no.type === n.material ? itens.get(no.attrs.id) : undefined, titulo = no.type === n.heading, m = instante()
  // Com vários blocos escolhidos, e este entre eles, o trecho leva todos.
  const { selection: s } = ed.vista.state, varios = !(s instanceof NodeSelection) && s.from < pos + no.nodeSize && s.to > pos && !s.$from.sameParent(s.$to)
  const fazer = (f: () => void) => () => { menus.mudar({ bloco: null }); f(); if (!ed.vista.isDestroyed) ed.vista.focus() }
  const ligarEste = () => {
    const { doc, tr } = ed.vista.state
    // Numa lista, citação ou coluna, vale todo o texto que há dentro.
    ed.vista.dispatch(tr.setSelection(no.isAtom ? NodeSelection.create(doc, pos) : no.isTextblock ? TextSelection.create(doc, pos + 1) : TextSelection.between(doc.resolve(pos + 1), doc.resolve(pos + no.nodeSize - 1))))
    ed.ligarAgora()
    const { selection } = ed.vista.state
    // Não deixa o trecho escolhido, para a próxima letra não substituir tudo.
    if (selection instanceof TextSelection && !selection.empty) ed.vista.dispatch(ed.vista.state.tr.setSelection(TextSelection.create(ed.vista.state.doc, selection.to)))
  }
  const mover = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const bs = [...caixa.current!.querySelectorAll<HTMLElement>('[role=menuitem]')], i = bs.indexOf(document.activeElement as HTMLElement)
    bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus()
  }
  return (
    <div className="flutuante menu" role="menu" ref={caixa} style={{ left: bloco.x, top: bloco.y }} onKeyDown={mover}>
      {no.type === n.consulta && <OpcoesDaConsulta key={pos} ed={ed} pos={pos} />}
      {item?.tipo === 'nota' && <>
        <button role="menuitem" onClick={fazer(() => acoes.abrir(item.id, { como: 'lado', origem: ed.pagina.raiz?.id }))}><IconeDaOpcao nome="Abrir ao lado" />Abrir ao lado</button>
        <button role="menuitem" onClick={fazer(() => trocarPorVinculo(ed, pos))}><IconeDaOpcao nome="Converter em link" />Converter em link</button>
      </>}
      {no.type === n.espaco && <button role="menuitem" onClick={fazer(() => menus.mudar({ quadro: { editor: ed, pos } }))}><IconeDaOpcao nome="Abrir no Excalidraw" />Abrir no Excalidraw</button>}
      {item?.tipo !== 'nota' && no.type !== n.consulta && <button role="menuitem" onClick={fazer(() => extrair(ed, pos))}><IconeDaOpcao nome={titulo ? 'Extrair seção para nova nota' : 'Extrair para nova nota'} />{titulo ? 'Extrair seção para nova nota' : 'Extrair para nova nota'}</button>}
      {m && item?.id !== m.audio && item?.tipo !== 'nota' && <button role="menuitem" onClick={fazer(ligarEste)}><IconeDaOpcao nome="Marcar tempo" />Marcar tempo {instanteDe(m.t)}</button>}
      {no.type === n.dobra ? <button role="menuitem" onClick={fazer(() => ed.vista.dispatch(desfazerDobra(ed.vista.state.tr, pos)))}><IconeDaOpcao nome="Remover bloco recolhível" />Remover bloco recolhível</button>
        : <button role="menuitem" onClick={fazer(() => { const { tr } = ed.vista.state; if (titulo && !varios) { const { de, ate } = faixaDaSecao(ed.vista.state, pos); ed.vista.dispatch(recolherSecao(tr, de, ate)) } else if (varios) criarDobra(ed.vista.state, ed.vista.dispatch); else ed.vista.dispatch(dobrarBloco(tr, pos)) })}><IconeDaOpcao nome={titulo && !varios ? 'Recolher a seção' : 'Transformar em bloco recolhível'} />{titulo && !varios ? 'Recolher a seção' : 'Transformar em bloco recolhível'}</button>}
      <button role="menuitem" onClick={fazer(() => porLadoALado(ed.vista, pos))}><IconeDaOpcao nome="Adicionar coluna" />Adicionar coluna</button>
      <button role="menuitem" onClick={fazer(() => { const copia = renovarTracos(ed.fatiaDe(no), comNovosIds, novoId).content; ed.vista.dispatch(passoNovo(ed.vista.state.tr.insert(pos + no.nodeSize, copia))) })}><IconeDaOpcao nome="Duplicar" />Duplicar</button>
      <button role="menuitem" onClick={fazer(() => ed.vista.dispatch(passoNovo(retirar(ed.vista.state.tr, pos))))}><IconeDaOpcao nome="Excluir" />Excluir</button>
    </div>
  )
}

// ---------- barra ----------
export const FERRAMENTAS: { nome: Ferramenta; texto: string; atalho?: string }[] = [
  { nome: 'escrever', texto: 'Selecionar', atalho: 'Esc' }, { nome: 'caneta', texto: 'Caneta', atalho: 'Alt+C' }, { nome: 'marca', texto: 'Marca-texto', atalho: 'Alt+M' },
  { nome: 'linha', texto: 'Linha' }, { nome: 'seta', texto: 'Seta', atalho: 'Alt+S' }, { nome: 'retangulo', texto: 'Retângulo' }, { nome: 'elipse', texto: 'Elipse' },
  { nome: 'texto', texto: 'Caixa de texto', atalho: 'Alt+X' }, { nome: 'borracha', texto: 'Borracha', atalho: 'Alt+B' },
]
export const gravarAqui = () => {
  if (som.ler().gravando) return pararGravacao()
  const { editor } = foco.ler()
  if (editor && !editor.vista.isDestroyed) void editor.gravar(); else avisarUsuario('Clique antes no ponto da nota em que quer gravar.')
}
export function Barra() {
  const { ferramenta, cor, corMarca } = mao.usar(), { editor } = foco.usar(), s = som.usar(), { quadro } = menus.usar()
  const ha = useAparece(), { ferramentas } = preferencias.usar()
  const selecao = editor && !editor.vista.isDestroyed ? editor.vista.state.selection : null
  // As cores mostram a do que está escolhido; sem escolha, a da ferramenta.
  const doTraco = ferramenta === 'escrever' && selecao instanceof SelecaoDeTracos ? selecao.tracos()[0]?.strokeColor : null, corAtual = doTraco ?? (ferramenta === 'marca' ? corMarca : cor)
  const usar = (f: Ferramenta) => {
    if (f === 'marca' && editor && selecao instanceof TextSelection && !selecao.empty) return alternarRealce(editor, selecao.from, selecao.to, corMarca)
    pegar(ferramenta === f ? 'escrever' : f)
  }
  // Na tela cheia do Excalidraw ficam só os controles do som, para dar para parar uma gravação.
  if (quadro) return s.audio && itens.has(s.audio) ? <div className="barras no-quadro" onMouseDown={nada}><Tocador audio={s.audio} editor={editor} semLigar /></div> : null
  // Sem nenhuma ferramenta de desenho, o botão de selecionar não teria o que desligar.
  const desenho = FERRAMENTAS.filter((f) => f.nome === 'escrever' || ha(f.nome)), arquivos = ha('gravar') || ha('inserir'), temBarra = ferramentas && (desenho.length > 1 || ha('cores') || arquivos), temSom = !!s.audio && itens.has(s.audio)
  if (!temBarra && !temSom) return null
  return (
    <div className="barras" onMouseDown={nada} onContextMenu={menuDaBarra('ferramentas')}>
      {temBarra && <div className="barra" role="toolbar" aria-label="Ferramentas da página">
        {desenho.length > 1 && <div className="grupo">
          {desenho.map((f) => (
            <button key={f.nome} type="button" aria-pressed={ferramenta === f.nome} aria-label={f.texto} title={f.atalho ? `${f.texto} (${f.atalho})` : f.texto} onClick={() => usar(f.nome)}><Icone nome={f.nome} /></button>
          ))}
        </div>}
        {ha('cores') && <div className="grupo cores">
          {CORES.map((c) => <button key={c.hex} type="button" aria-pressed={corAtual === c.hex} aria-label={c.nome} title={c.nome} onClick={() => pintar(editor, c.hex)}><span style={{ background: corNaTela(c.hex) }} /></button>)}
        </div>}
        {arquivos && <div className="grupo">
          {ha('gravar') && <button type="button" className={`gravar${s.gravando ? ' ligado' : ''}`} aria-pressed={s.gravando} aria-label={s.gravando ? 'Parar gravação' : 'Gravar áudio'} title={s.gravando ? 'Parar gravação (Alt+G)' : 'Gravar áudio (Alt+G)'} onClick={gravarAqui}><Icone nome={s.gravando ? 'parar' : 'gravar'} /></button>}
          {ha('inserir') && <button type="button" aria-label="Inserir áudio ou imagem" title="Inserir áudio ou imagem" onClick={() => { if (editor) escolherArquivos((f) => editor.inserirArquivos(f)); else avisarUsuario('Clique antes no ponto da nota em que quer inserir o arquivo.') }}><Icone nome="arquivo" /></button>}
        </div>}
      </div>}
      {s.audio && itens.has(s.audio) && <Tocador audio={s.audio} editor={editor} />}
    </div>
  )
}

/** O áudio em uso, ao alcance mesmo quando o bloco dele está fora da vista. */
function Tocador({ audio, editor, semLigar = false }: { audio: string; editor: EditorVivo | null; semLigar?: boolean }) {
  const s = som.usar(), trilho = useRef<HTMLDivElement>(null), ponto = useRef<HTMLDivElement>(null), tempo = useRef<HTMLSpanElement>(null), [alvo, setAlvo] = useState<string | null>(null)
  foco.usar()
  useEffect(() => {
    const mover = () => {
      const d = duracaoDe(audio), t = posicao(audio), m = instante()
      if (ponto.current) ponto.current.style.width = som.ler().gravando ? '100%' : `${d ? (t / d) * 100 : 0}%`
      if (tempo.current) tempo.current.textContent = relogio(t)
      setAlvo(m ? (m.fim ? `${instanteDe(m.t)}–${instanteDe(m.fim)}` : instanteDe(m.t)) : null)
    }
    mover()
    tiques.add(mover)
    return () => { tiques.delete(mover) }
  }, [audio, s.laco, s.tocando, s.gravando])
  const ir = (x: number) => { const r = trilho.current!.getBoundingClientRect(); irAoInstante(audio, Math.max(0, Math.min(1, (x - r.left) / r.width)) * duracaoDe(audio)) }
  const baixar = (e: React.PointerEvent) => {
    if (s.gravando) return
    e.preventDefault()
    ir(e.clientX)
    const mover = (m: PointerEvent) => ir(m.clientX), soltar = () => { removeEventListener('pointermove', mover); removeEventListener('pointerup', soltar) }
    addEventListener('pointermove', mover)
    addEventListener('pointerup', soltar)
  }
  const vivo = editor && !editor.vista.isDestroyed ? editor : null, outros = vivo?.pagina.audios() ?? [], m = instante(), alvoAtual = m && vivo?.alvoDaLigacao()
  const ligado = !!m && !!alvoAtual && ligadosNaSelecao(alvoAtual.estado).some((x) => x.audio === m.audio && Math.abs(x.t - m.t) < 0.06 && x.fim === m.fim)
  const mascara = s.gravando ? undefined : mascaraDaOnda(itens.get(audio)?.conteudo.picos, 72)
  return (
    <div className="barra tocador" role="toolbar" aria-label="Áudio">
      {s.gravando && <button type="button" className="gravar ligado" aria-label="Parar gravação" title="Parar gravação (Alt+G)" onClick={pararGravacao}><Icone nome="parar" /></button>}
      {!s.gravando && <>
        <button type="button" className="recuar" aria-label="Voltar 3 segundos" title="Voltar 3 segundos (Alt+R)" onClick={() => recuar(3)}>−3s</button>
        <button type="button" aria-label={s.tocando ? 'Pausar' : 'Reproduzir'} title={`${s.tocando ? 'Pausar' : 'Reproduzir'} (Alt+T)`} onClick={() => alternar(audio)}><Icone nome={s.tocando ? 'pausar' : 'tocar'} /></button>
      </>}
      {outros.length > 1 && !s.gravando && <button type="button" aria-label="Próxima gravação da nota" title="Próxima gravação da nota (Alt+A)" onClick={() => alternarTomada(outros)}><Icone nome="trocar" tamanho={18} /></button>}
      <div className="trilho" ref={trilho} onPointerDown={baixar} title={itens.get(audio)?.titulo} style={{ maskImage: mascara, WebkitMaskImage: mascara }}><div ref={ponto} /></div>
      <span className="tempo" ref={tempo} />
      {!s.gravando && !semLigar && !outros.includes(audio) && <span className="de-fora" title={itens.get(audio)?.titulo}>{itens.get(audio)?.titulo}</span>}
      {!semLigar && <button type="button" className="ligar" disabled={!alvo} aria-pressed={ligado} title="Marcar este tempo do áudio na seleção (Ctrl+J)" onClick={() => editor?.ligarAgora()}><Icone nome="ligar" tamanho={18} />{ligado ? 'Desmarcar' : alvo ? `Marcar ${alvo}` : 'Marcar tempo'}</button>}
    </div>
  )
}
