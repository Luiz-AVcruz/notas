// A janela de configurações: seções à esquerda, uma opção por linha à direita.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ajustarEstudo, estudos, normalizar, useEstudo } from './acervo'
import { alternarParte, aparece, BARRAS, type Parte } from './barras'
import { CORES_DE_PASTA } from './cores'
import { Icone } from './icones'
import { aparencia, darZoom, escolherModo, PALETAS, preferencias, preferir, type Modo, type Preferencias } from './loja'
import { menus, type Secao } from './menus'
import { foco, LARGA, MENOR_TEXTO, TEXTO } from './pagina'

const SECOES: [Secao, string, string][] = [['geral', 'Geral', 'ajustes'], ['aparencia', 'Aparência', 'paleta'], ['barras', 'Interface', 'monitor'], ['editor', 'Editor', 'caneta'], ['atalhos', 'Atalhos de teclado', 'teclado']]
const ATALHOS: [string, [string, string][]][] = [
  ['Notas', [['Ctrl+N ou Alt+N', 'Nova nota'], ['Ctrl+K', 'Buscar notas e comandos'], ['Ctrl+F', 'Localizar na nota'], ['Ctrl+H', 'Localizar e substituir'], ['Alt+Enter ou Alt+clique', 'Pré-visualizar a nota'], ['Ctrl+clique na lista', 'Abrir ao lado'], ['Botão do meio na lista', 'Abrir em nova aba'], ['F2 na lista', 'Renomear'], ['Delete na lista', 'Excluir'], ['Ctrl+P', 'Imprimir ou salvar em PDF']]],
  ['Janela', [['Ctrl+T', 'Nova aba'], ['Ctrl+W', 'Fechar aba'], ['Ctrl+Shift+T', 'Reabrir aba fechada'], ['Ctrl+Tab e Ctrl+Shift+Tab', 'Próxima aba e aba anterior'], ['Ctrl+1 a Ctrl+9', 'Ir para a aba'], ['Alt+← e Alt+→', 'Voltar e avançar'], ['Alt+1 a Alt+9', 'Ir para o espaço'], ['Ctrl+\\', 'Barra lateral'], ['Alt+P', 'Painel direito'], ['Alt+F', 'Modo foco'], ['F11', 'Tela cheia'], ['Ctrl+= e Ctrl+−', 'Aumentar e diminuir a nota'], ['Ctrl+0', 'Tamanho normal'], ['Ctrl+,', 'Configurações'], ['Ctrl+/', 'Atalhos de teclado']]],
  ['Texto', [['/', 'Inserir'], ['[[', 'Link para nota'], ['![[', 'Incorporar nota'], ['Ctrl+B, Ctrl+I, Ctrl+E', 'Negrito, itálico, código'], ['Ctrl+Shift+H', 'Realce'], ['Ctrl+Shift+X', 'Tachado'], ['Ctrl+Shift+K', 'Link da web'], ['Ctrl+Alt+1, 2 ou 3', 'Título, subtítulo e título menor'], ['Ctrl+Enter', 'Marcar tarefa'], ['>> e espaço', 'Bloco recolhível'], ['Alt+↑ e Alt+↓', 'Mover o bloco'], ['Ctrl+Z e Ctrl+Shift+Z', 'Desfazer e refazer'], ['Ctrl+Shift+V', 'Colar sem formatação'], ['Shift+botão direito', 'Menu do sistema']]],
  ['Desenho', [['Alt+C', 'Caneta'], ['Alt+M', 'Marca-texto'], ['Alt+S', 'Seta'], ['Alt+X', 'Caixa de texto'], ['Alt+B', 'Borracha'], ['Alt+arrastar', 'Desenhar sem trocar de ferramenta'], ['Esc ou digitar', 'Voltar para o texto']]],
  ['Áudio', [['Alt+G', 'Iniciar ou parar a gravação'], ['Alt+T', 'Reproduzir ou pausar'], ['Alt+R', 'Voltar 3 segundos'], ['Alt+A', 'Próxima gravação da nota'], ['Ctrl+J', 'Marcar o tempo do áudio na seleção'], ['Arrastar na onda', 'Repetir o trecho']]],
]

/** O que se busca nas configurações, já sem acentos. Vazio, aparece tudo. */
const Procura = createContext('')
const tem = (q: string, ...onde: (string | undefined)[]) => { const tudo = normalizar(onde.join(' ')); return q.split(/\s+/).every((p) => tudo.includes(p)) }
/** Um grupo com título. Quando a busca acha o título, o grupo aparece inteiro. */
function Grupo({ titulo, outros, nivel: H = 'h3', children }: { titulo: string; outros?: string; nivel?: 'h2' | 'h3'; children: ReactNode }) {
  const q = useContext(Procura)
  return <section><H>{titulo}</H><Procura.Provider value={q && tem(q, titulo, outros) ? '' : q}>{children}</Procura.Provider></section>
}
function Linha({ nome, texto, outros, emPe, children }: { nome: string; texto?: string; /** Outras palavras pelas quais se procura. */ outros?: string; emPe?: boolean; children: ReactNode }) {
  const q = useContext(Procura)
  if (q && !tem(q, nome, texto, outros)) return null
  if (emPe) return <div className="ajuste em-pe"><strong>{nome}</strong>{children}</div>
  return <div className="ajuste"><div><strong>{nome}</strong>{texto && <small>{texto}</small>}</div><div className="controle">{children}</div></div>
}
type Chave<T> = { [K in keyof Preferencias]: Preferencias[K] extends T ? K : never }[keyof Preferencias]
function Ligar({ qual, nome, texto }: { qual: Chave<boolean>; nome: string; texto?: string }) {
  const valor = preferencias.usar()[qual]
  return <Linha nome={nome} texto={texto}><button type="button" role="switch" className="interruptor" aria-checked={valor} aria-label={nome} onClick={() => preferir({ [qual]: !valor })} /></Linha>
}
function Escolher<K extends 'ordem' | 'aoClicar' | 'notaNova' | 'aoAbrir'>({ qual, nome, texto, opcoes }: { qual: K; nome: string; texto?: string; opcoes: [Preferencias[K], string][] }) {
  const valor = preferencias.usar()[qual]
  return <Linha nome={nome} texto={texto}><span className="selecionar"><select aria-label={nome} value={valor} onChange={(e) => preferir({ [qual]: e.target.value } as Partial<Preferencias>)}>{opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select><Icone nome="baixo" tamanho={14} /></span></Linha>
}

function Geral() {
  return <>
    <Escolher qual="aoAbrir" nome="Ao abrir o Notas" opcoes={[['ultima', 'Continuar de onde parei'], ['inicio', 'Mostrar o início']]} />
    <Ligar qual="ondeParou" nome="Marcador de onde parei" texto="Barra amarela no último trecho editado, na lista e na margem da nota." />
    <Escolher qual="aoClicar" nome="Ao clicar numa nota da lista" opcoes={[['aqui', 'Abrir na aba atual'], ['aba', 'Abrir em nova aba']]} />
    <Escolher qual="notaNova" nome="Nova nota" opcoes={[['lado', 'Abrir ao lado'], ['aqui', 'Abrir na aba atual'], ['aba', 'Abrir em nova aba']]} />
    <Escolher qual="ordem" nome="Ordenar notas por" opcoes={[['nome', 'Nome'], ['alterada', 'Última alteração'], ['criada', 'Data de criação']]} />
  </>
}
/** As fontes instaladas não mudam enquanto o Notas está aberto. */
let instaladas: Promise<{ todas: string[]; codigo: string[] }> | null = null
const pedirFontes = () => (instaladas ??= fetch('/api/fontes').then((r) => r.json()).catch(() => { instaladas = null; return { todas: [], codigo: [] } }))
function Fontes() {
  const q = useContext(Procura), p = preferencias.usar(), [lista, setLista] = useState<{ todas: string[]; codigo: string[] }>({ todas: [], codigo: [] })
  useEffect(() => { let vale = true; void pedirFontes().then((l) => { if (vale) setLista(l) }); return () => { vale = false } }, [])
  const fonte = (qual: 'fonteDaNota' | 'fonteDaInterface' | 'fonteDoCodigo', nome: string, opcoes: string[], texto?: string) => (
    <Linha nome={nome} texto={texto}><span className="selecionar"><select aria-label={nome} value={p[qual]} onChange={(e) => preferir({ [qual]: e.target.value })}>
      <option value="">Padrão</option>{p[qual] && !opcoes.includes(p[qual]) && <option value={p[qual]}>{p[qual]}</option>}{opcoes.map((f) => <option key={f} value={f}>{f}</option>)}
    </select><Icone nome="baixo" tamanho={14} /></span></Linha>
  )
  return <Grupo titulo="Fonte" outros="letra tipografia">
    {fonte('fonteDaNota', 'Fonte das notas', lista.todas, 'Riscos feitos sobre o texto podem sair do lugar.')}
    {(!q || tem(q, 'Fonte das notas')) && <div className="amostra-da-fonte" aria-hidden="true"><b>Ação e reação</b><p>À noite, o maestro pôs o violão no chão: 440 Hz, <strong>negrito</strong>, <em>itálico</em> e <code>const lá = 440</code>.</p></div>}
    {fonte('fonteDaInterface', 'Fonte da interface', lista.todas)}
    {fonte('fonteDoCodigo', 'Fonte do código', lista.codigo)}
  </Grupo>
}
function Partes({ titulo, partes, parada }: { titulo: string; partes: Parte[]; parada: boolean }) {
  const p = preferencias.usar(), q = useContext(Procura), visiveis = partes.filter(([, nome]) => !q || tem(q, nome))
  if (!visiveis.length) return null
  return <div className="partes" role="group" aria-label={titulo}>{visiveis.map(([id, nome, icone]) => <button key={id} type="button" role="checkbox" aria-checked={aparece(id, p)} disabled={parada} onClick={() => alternarParte(id)}><Icone nome={icone} tamanho={17} />{nome}<Icone nome={aparece(id, p) ? 'olho' : 'olhoFechado'} tamanho={16} /></button>)}</div>
}
function Barras() {
  const p = preferencias.usar()
  return <>{BARRAS.map(([lugar, titulo, partes]) => <Grupo key={lugar} titulo={titulo} outros="barras">
    {lugar === 'ferramentas' && <Ligar qual="ferramentas" nome="Mostrar a barra" />}
    <Partes titulo={titulo} partes={partes} parada={lugar === 'ferramentas' && !p.ferramentas} />
  </Grupo>)}</>
}
function Editor() {
  const { zoom, larguraDoTexto } = preferencias.usar()
  return <>
    <Linha nome="Tamanho da nota" outros="zoom fonte letra" texto="Aumenta texto, desenhos e áudios juntos. Ctrl+= e Ctrl+−, ou Ctrl e a roda do mouse."><div className="passos"><button type="button" aria-label="Diminuir" onClick={() => darZoom(-1)}>−</button><span>{Math.round(zoom * 100)}%</span><button type="button" aria-label="Aumentar" onClick={() => darZoom(1)}>+</button></div></Linha>
    <Linha nome="Largura do texto" outros="coluna margem linha" texto="Vale para todas as notas. Riscos feitos sobre o texto podem sair do lugar."><div className="deslizante">
      {larguraDoTexto !== TEXTO && <button type="button" onClick={() => preferir({ larguraDoTexto: TEXTO })}>Restaurar</button>}
      <input type="range" aria-label="Largura do texto" min={MENOR_TEXTO} max={LARGA} step={4} value={larguraDoTexto} onChange={(e) => preferir({ larguraDoTexto: Number(e.target.value) })} /><span>{Math.round((larguraDoTexto / TEXTO) * 100)}%</span>
    </div></Linha>
    <Ligar qual="barrinha" nome="Barra de formatação" texto="Aparece ao selecionar um texto. O botão direito mostra as mesmas opções." />
    <Ligar qual="marcarTempo" nome="Marcar o tempo do áudio ao digitar" texto="O que se escreve enquanto um áudio toca ou grava fica ligado àquele segundo." />
  </>
}
const MODOS: [Modo, string][] = [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Sistema']]
function Aparencia() {
  const { modo, tema } = aparencia.usar(), geral = preferencias.usar(), e = useEstudo(), so = e.tema !== undefined || e.cor !== undefined
  const paleta = e.tema ?? geral.paleta, destaque = e.cor ?? geral.destaque
  // O que se escolhe vale para onde já vale o que está na tela.
  const porTema = (id: string) => (so ? ajustarEstudo(e.id, { tema: id }) : preferir({ paleta: id })), porCor = (c: number) => (so ? ajustarEstudo(e.id, { cor: c < 0 ? undefined : c }) : preferir({ destaque: c }))
  return <>
    <Linha nome="Modo" outros="tema claro escuro sistema" texto="Cada tema tem a versão clara e a escura."><div className="segmentos" role="radiogroup" aria-label="Modo">{MODOS.map(([m, nome]) => <button key={m} type="button" role="radio" aria-checked={modo === m} onClick={() => escolherModo(m)}>{nome}</button>)}</div></Linha>
    {estudos.length > 1 && <Linha nome="Tema e cor de" texto="Um espaço pode ter tema e cor diferentes dos outros."><div className="segmentos" role="radiogroup" aria-label="Tema e cor de">
      <button type="button" role="radio" aria-checked={!so} onClick={() => ajustarEstudo(e.id, { tema: undefined, cor: undefined })}>Todos os espaços</button><button type="button" role="radio" aria-checked={so} onClick={() => { if (!so) ajustarEstudo(e.id, { tema: geral.paleta }) }}>Só {e.nome}</button>
    </div></Linha>}
    <Linha nome="Tema" outros={`paleta cores ${PALETAS.map(([, n]) => n).join(' ')}`} emPe>
      <div className="temas" role="radiogroup" aria-label="Tema">{PALETAS.map(([id, nome]) => (
        <button key={id} type="button" role="radio" aria-checked={paleta === id} onClick={() => porTema(id)}>
          <span className="previa" data-paleta={id} data-tema={tema} data-pasta="" aria-hidden="true"><span className="previa-lateral">{[0, 3, 5, 6].map((c) => <i key={c} data-pasta={c} className="amostra" />)}</span><span className="previa-nota"><b /><i /><i /><em /><i /></span></span>
          <span>{nome}</span>
        </button>
      ))}</div>
    </Linha>
    <Linha nome="Cor de destaque" texto="Usada onde a nota não tem pasta."><div className="amostras" role="radiogroup" aria-label="Cor de destaque">
      <button type="button" role="radio" className="do-tema" aria-checked={destaque < 0} onClick={() => porCor(-1)}>Do tema</button>
      {CORES_DE_PASTA.map((nome, c) => <button key={nome} type="button" role="radio" className="amostra" data-pasta={c} aria-label={nome} title={nome} aria-checked={destaque === c} onClick={() => porCor(c)} />)}
    </div></Linha>
    <Ligar qual="coresDasPastas" nome="Cores das pastas" texto="A janela usa a cor da pasta da nota aberta. Desligado, tudo usa a cor de destaque." />
    <Fontes />
  </>
}
function Atalhos() {
  const geral = useContext(Procura), [filtro, setFiltro] = useState(''), q = geral || normalizar(filtro.trim())
  const grupos = ATALHOS.map(([nome, l]) => [nome, l.filter((x) => !q || tem(q, ...x))] as const).filter(([, l]) => l.length)
  return <>
    {!geral && <label className="filtrar-atalhos"><Icone nome="buscar" tamanho={16} /><input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar" aria-label="Filtrar atalhos" spellCheck={false} /></label>}
    {grupos.map(([nome, l]) => <section key={nome}><h3>{nome}</h3><dl>{l.map(([t, o]) => <div key={t}><dt>{o}</dt><dd>{t}</dd></div>)}</dl></section>)}
    {!grupos.length && !geral && <p className="nada">Nenhum atalho com “{filtro.trim()}”.</p>}
  </>
}

const TELAS: Record<Secao, () => ReactNode> = { geral: Geral, aparencia: Aparencia, barras: Barras, editor: Editor, atalhos: Atalhos }
export function Configuracoes() {
  const { config } = menus.usar(), campo = useRef<HTMLInputElement>(null), corpo = useRef<HTMLDivElement>(null), aberta = !!config
  const [busca, setBusca] = useState(''), [nada, setNada] = useState(false), q = normalizar(busca.trim())
  useEffect(() => { if (aberta) campo.current?.focus(); else setBusca('') }, [aberta])
  useEffect(() => { setBusca('') }, [config])
  useEffect(() => { corpo.current?.scrollTo(0, 0) }, [config, q])
  useLayoutEffect(() => { setNada(!!q && !corpo.current?.querySelector('.ajuste, .partes, dl')) }, [q, config])
  if (!config) return null
  const fechar = () => { menus.mudar({ config: null }); const { editor } = foco.ler(); if (editor && !editor.vista.isDestroyed) editor.vista.focus() }
  const Tela = TELAS[config]
  return (
    <div className="cortina" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar() }}>
      <div className="configuracoes" role="dialog" aria-label="Configurações" tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); if (busca) { setBusca(''); campo.current?.focus() } else fechar() } }}>
        <nav aria-label="Seções">
          <label className="filtrar-atalhos"><Icone nome="buscar" tamanho={16} /><input ref={campo} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar configurações" aria-label="Buscar configurações" spellCheck={false} /></label>
          <h2>Opções</h2>
          {SECOES.map(([id, nome, icone]) => <button key={id} type="button" aria-current={!q && config === id} onClick={() => { setBusca(''); menus.mudar({ config: id }) }}><Icone nome={icone} tamanho={18} />{nome}</button>)}
        </nav>
        <div className={`secao${q ? ' encontradas' : ''}`} ref={corpo}>
          {q ? <Procura.Provider value={q}>
            {SECOES.map(([id, nome]) => { const T = TELAS[id]; return <Grupo key={id} titulo={nome} nivel="h2"><T /></Grupo> })}
            {nada && <p className="nada">Nenhuma configuração com “{busca.trim()}”.</p>}
          </Procura.Provider> : <><h2>{SECOES.find(([id]) => id === config)![1]}</h2><Tela /></>}
        </div>
        <button type="button" className="fechar-dialogo" aria-label="Fechar" title="Fechar (Esc)" onClick={fechar}><Icone nome="fechar" tamanho={17} /></button>
      </div>
    </div>
  )
}
