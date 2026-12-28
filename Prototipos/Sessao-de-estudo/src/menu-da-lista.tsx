// O menu do botão direito de uma nota, um áudio, uma pasta ou uma aba, e do vazio em volta deles.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { abasDe, abrirAba, fecharAba, fecharOutras, podeReabrir, reabrirAba } from './abas'
import { acoes } from './acoes'
import { eInicio, estaNaPasta, estudo, estudos, inicioProprio, itens, lugares, marcarModelo, mudarEstudo, normalizar, ondeFica, paiDaPasta, partesDe, porExtenso } from './acervo'
import { criarPasta, nomear, novaNota } from './biblioteca'
import { alternarFerramentas, alternarParte, aparece, BARRAS, type Lugar } from './barras'
import { CORES_DE_PASTA, coresDe, pintarPasta } from './cores'
import { copiarMarkdown } from './exportar'
import { duplicar } from './extrair'
import { Icone, IconeDaOpcao } from './icones'
import { preferencias, preferir } from './loja'
import { menus } from './menus'
import { modelos, restaurarInicio, usarComoInicio, usarModelo } from './modelos'
import { apagar, eFavorito, excluirPasta, favoritar, mover, moverPasta, ORDENS, pastaVazia, removerPasta } from './pastas'
import { alternar, som } from './som'
import { eLarga, porLargura } from './vivas'

interface Destino { nome: string; detalhe?: string; fundo?: boolean; usar: () => void }
export function MenuDaLista() {
  const prefs = preferencias.usar(), { lista: m } = menus.usar(), caixa = useRef<HTMLDivElement>(null), [passo, setPasso] = useState<'opcoes' | 'mover' | 'tambem' | 'modelo'>('opcoes')
  useEffect(() => {
    if (!m) return
    setPasso(m.modelo ? 'modelo' : 'opcoes')
    const fora = (ev: PointerEvent) => { if (!caixa.current?.contains(ev.target as Node)) menus.mudar({ lista: null }) }
    const sair = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); menus.mudar({ lista: null }) } }
    addEventListener('pointerdown', fora, true)
    addEventListener('keydown', sair, true)
    caixa.current?.querySelector<HTMLElement>('[role^=menuitem]')?.focus()
    return () => { removeEventListener('pointerdown', fora, true); removeEventListener('keydown', sair, true) }
  }, [m])
  // O menu fica inteiro na tela, qualquer que seja o tamanho dele.
  useLayoutEffect(() => {
    if (!m || !caixa.current) return
    const { offsetWidth: l, offsetHeight: a } = caixa.current
    Object.assign(caixa.current.style, { left: `${Math.max(8, Math.min(m.x, innerWidth - l - 8))}px`, top: `${Math.max(8, Math.min(m.y, innerHeight - a - 8))}px` })
  }, [m, passo])
  const i = m?.id === undefined ? undefined : itens.get(m.id)
  if (!m || (!i && m.parte === undefined && m.aba === undefined && !m.vazio && !m.barra)) return null
  const aqui = estudo(), fechar = () => menus.mudar({ lista: null }), fazer = (f: () => void) => () => { fechar(); f() }
  const andar = (ev: React.KeyboardEvent) => {
    if (passo !== 'opcoes' || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return
    ev.preventDefault()
    const bs = [...caixa.current!.querySelectorAll<HTMLButtonElement>('button')], n = bs.indexOf(document.activeElement as HTMLButtonElement)
    bs[(n + (ev.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus()
  }
  const abas = abasDe(aqui).lista, { ordem, mostrarAudios, mostrarImagens } = prefs
  type Opcao = { nome: string; fazer: () => void; atalho?: string; fica?: boolean; marcada?: boolean; solta?: boolean; icone?: string } | string | null
  const op = (nome: string, fazer: () => void, atalho?: string): Opcao => ({ nome, fazer, atalho }), se = (vale: boolean, ...o: Opcao[]) => (vale ? o : [])
  const passar = (nome: string, para: 'mover' | 'tambem' | 'modelo'): Opcao => ({ nome, fazer: () => setPasso(para), fica: true })
  const daAba = (n: number) => [
    ...se(abas.length > 1, op('Fechar aba', () => fecharAba(n), 'Ctrl+W'), op('Fechar outras abas', () => fecharOutras(n))),
    ...se(n < abas.length - 1, op('Fechar abas à direita', () => fecharOutras(n, true))),
    ...se(abas.length > 1, null),
  ]
  const larga = (id: string): Opcao => ({ nome: 'Página larga', fazer: () => porLargura(id, !eLarga(id)), marcada: eLarga(id), solta: true })
  const comoModelo = (id: string): Opcao => ({ nome: 'Usar como modelo', fazer: () => marcarModelo(id, !itens.get(id)?.modelo), marcada: !!itens.get(id)?.modelo, solta: true })
  const daNota = (id: string) => {
    const nota = itens.get(id)!, daqui = aqui.id in lugares(nota)
    // O início que nasceu com o espaço não tem pasta para onde ir, e não faz sentido sem ele.
    if (inicioProprio(nota)) return [
      ...se(!eInicio(id), op('Abrir ao lado', () => acoes.abrir(id, { como: 'lado' }), 'Ctrl+clique'), null),
      larga(id), comoModelo(id),
      null,
      op('Duplicar', () => { const nova = duplicar(id); if (nova) acoes.abrir(nova, { como: 'aqui' }) }),
      op('Copiar como Markdown', () => void copiarMarkdown(id)),
      ...se(eInicio(id), null, op('Restaurar modelo original', restaurarInicio)),
    ]
    return [
      op('Abrir ao lado', () => acoes.abrir(id, { como: 'lado' }), 'Ctrl+clique'),
      op('Abrir em nova aba', () => acoes.abrir(id, { como: 'aba' }), 'Clique do meio'),
      null,
      op('Renomear', () => nomear({ id }), 'F2'),
      op('Duplicar', () => { const nova = duplicar(id); if (nova) acoes.abrir(nova, { como: 'aqui' }) }),
      op(eFavorito(id) ? 'Remover dos favoritos' : 'Adicionar aos favoritos', () => favoritar(id)),
      op('Copiar como Markdown', () => void copiarMarkdown(id)),
      null,
      larga(id),
      { nome: 'Usar como início', fazer: () => usarComoInicio(eInicio(id) ? undefined : id), marcada: eInicio(id), solta: true } as Opcao, comoModelo(id),
      null,
      daqui ? passar('Mover para…', 'mover') : op('Adicionar a este espaço', () => mover(id, { ...lugares(nota), [aqui.id]: '' })),
      ...se(daqui && estudos.some((e) => !(e.id in lugares(nota))), passar('Adicionar a outro espaço…', 'tambem')),
      ...se(daqui && Object.keys(lugares(nota)).length > 1, op('Remover deste espaço', () => { const { [aqui.id]: _, ...resto } = lugares(nota); mover(id, resto, `“${nota.titulo}” foi removida deste espaço e continua em ${ondeFica({ ...nota, em: resto })}.`) })),
      null,
      op('Excluir', () => apagar(nota), 'Del'),
    ]
  }
  const tocando = som.ler().tocando && som.ler().audio === i?.id
  // Continua aberto, para mudar mais de uma coisa de uma vez.
  const partes = (lugar: Lugar): Opcao[] => ['Mostrar', ...BARRAS.find(([l]) => l === lugar)![2].map(([id, nome, icone]): Opcao => ({ nome, icone, fazer: () => alternarParte(id), marcada: aparece(id, prefs), solta: true, fica: true }))]
  const opcoes: Opcao[] = m.barra ? [...partes(m.barra), null, ...se(m.barra === 'ferramentas', op('Ocultar barra de ferramentas', alternarFerramentas)), op('Personalizar barras', () => menus.mudar({ config: 'barras' }))] : m.secao ? [op(m.secao === 'mostrarAudios' ? 'Ocultar áudios' : 'Ocultar imagens', () => preferir({ [m.secao!]: false }))] : m.vazio ? [
    ...(m.vazio === 'abas' ? [op('Nova aba', () => abrirAba(), 'Ctrl+T'), ...se(podeReabrir(), op('Reabrir aba fechada', reabrirAba, 'Ctrl+Shift+T')), null, ...partes('abas')]
      : [op('Nova nota', () => novaNota(), 'Ctrl+N'), passar('Nova nota de modelo…', 'modelo'), op('Nova pasta', () => criarPasta())]),
    ...se(m.vazio === 'lista',
      null, 'Ordenar por',
      ...ORDENS.map(([o, nome]): Opcao => ({ nome, fazer: () => { preferir({ ordem: o }); if (aqui.manual) mudarEstudo({ manual: false }) }, marcada: !aqui.manual && ordem === o })),
      { nome: 'Manual', fazer: () => mudarEstudo({ manual: true }), marcada: !!aqui.manual },
      null, 'Mostrar',
      { nome: 'Áudios', fazer: () => preferir({ mostrarAudios: !mostrarAudios }), marcada: mostrarAudios, solta: true },
      { nome: 'Imagens', fazer: () => preferir({ mostrarImagens: !mostrarImagens }), marcada: mostrarImagens, solta: true },
      ...se(!!m.recolher, null, op(m.recolher?.nome ?? '', () => m.recolher?.fazer())),
    ),
  ] : m.aba !== undefined ? [...daAba(m.aba), op('Nova aba', () => abrirAba(), 'Ctrl+T'), ...se(podeReabrir(), op('Reabrir aba fechada', reabrirAba, 'Ctrl+Shift+T'))]
  : m.parte !== undefined ? [
    op('Nova nota', () => novaNota(m.parte!)), passar('Nova nota de modelo…', 'modelo'), op('Nova pasta', () => criarPasta(m.parte!)),
    null,
    op('Renomear', () => nomear({ pasta: m.parte! }), 'F2'), passar('Mover para…', 'mover'),
    null,
    ...(pastaVazia(m.parte) ? [op('Excluir pasta', () => void removerPasta(m.parte!), 'Del')] : [op('Excluir só a pasta', () => void removerPasta(m.parte!)), op('Excluir pasta e notas', () => excluirPasta(m.parte!), 'Del')]),
  ] : i!.tipo === 'nota' ? daNota(i!.id) : [
    ...se(i!.tipo === 'audio', op(tocando ? 'Pausar' : 'Reproduzir', () => void alternar(i!.id))),
    op('Ir para a nota', () => acoes.abrir(i!.id, { como: 'aqui' })), null, op('Renomear', () => nomear({ id: i!.id }), 'F2'), null, op('Excluir', () => apagar(i!), 'Del'),
  ]

  const levar = (id: string, parte: string) => () => {
    const em = { ...lugares(i!), [id]: parte }
    if (passo === 'mover' && id !== aqui.id) delete em[aqui.id]
    mover(i!.id, em, id === aqui.id ? undefined : `“${i!.titulo}” ${passo === 'mover' ? 'agora fica' : 'aparece também'} em ${ondeFica({ ...i!, em: { [id]: parte } })}.`)
  }
  const destinos: Destino[] = passo === 'opcoes' ? [] : passo === 'modelo' ? modelos(!!m.parte).map((x) => ({ nome: x.nome, usar: () => usarModelo(x, m.parte ?? '') })) : !i ? [
    ...partesDe(aqui.id).filter((p) => !estaNaPasta(p, m.parte!) && p !== paiDaPasta(m.parte!)).map((p) => ({ nome: porExtenso(p), usar: () => void moverPasta(m.parte!, p) })),
    ...(paiDaPasta(m.parte!) ? [{ nome: 'Fora de outras pastas', usar: () => void moverPasta(m.parte!, '') }] : []),
  ] : [
    ...(passo === 'mover' ? [...partesDe(aqui.id).filter((p) => p !== lugares(i)[aqui.id]).map((p) => ({ nome: porExtenso(p), usar: levar(aqui.id, p) })), ...(lugares(i)[aqui.id] ? [{ nome: 'Sem pasta', usar: levar(aqui.id, '') }] : [])] : []),
    ...estudos.filter((e) => e.id !== aqui.id && (passo === 'mover' || !(e.id in lugares(i)))).flatMap((e) => [{ nome: e.nome, detalhe: 'espaço', usar: levar(e.id, '') }, ...partesDe(e.id).map((p) => ({ nome: `${e.nome} · ${porExtenso(p)}`, detalhe: 'espaço', fundo: true, usar: levar(e.id, p) }))]),
  ]
  const criarAqui = (nome: string) => { const pasta = nome.split(/\s*\/\s*/).filter(Boolean).join('/'); if (!pasta) return; if (i) levar(aqui.id, pasta)(); else moverPasta(m.parte!, pasta) }
  return (
    <div className="flutuante menu" role="menu" ref={caixa} style={{ left: m.x, top: m.y }} onKeyDown={andar} onContextMenu={(ev) => ev.preventDefault()}>
      {passo === 'opcoes' && m.parte !== undefined && <div className="cores-da-pasta" role="group" aria-label="Cor da pasta">{CORES_DE_PASTA.map((nome, c) => <button key={nome} type="button" className="amostra" data-pasta={c} aria-label={nome} title={nome} aria-pressed={coresDe().get(m.parte!) === c} onClick={fazer(() => pintarPasta(m.parte!, c))} />)}</div>}
      {passo === 'opcoes' ? opcoes.map((o, k) => {
        if (!o) return <hr key={k} />
        if (typeof o === 'string') return <p key={k} className="titulo-do-menu">{o}</p>
        return <button key={o.nome} type="button" role={o.marcada === undefined ? 'menuitem' : o.solta ? 'menuitemcheckbox' : 'menuitemradio'} aria-checked={o.marcada} data-atalho={o.atalho} onClick={o.fica ? o.fazer : fazer(o.fazer)}>{o.icone ? <Icone nome={o.icone} tamanho={17} /> : <IconeDaOpcao nome={o.nome} />}{o.nome}{o.marcada && <Icone nome="feito" tamanho={16} />}</button>
      }) : <Escolher key={passo} dica={passo === 'modelo' ? 'Escolha o modelo' : passo === 'mover' ? 'Escolha ou crie uma pasta' : 'Escolha o espaço'} destinos={destinos} criar={passo === 'mover' ? criarAqui : undefined} aoFim={fechar} />}
    </div>
  )
}
/** Um campo que filtra os lugares e, se o nome não existe, cria a parte. */
function Escolher({ dica, destinos, criar: novo, aoFim }: { dica: string; destinos: Destino[]; criar?: (nome: string) => void; aoFim: () => void }) {
  const [texto, setTexto] = useState(''), [atual, setAtual] = useState(0), q = normalizar(texto.trim())
  const boas = destinos.filter((d) => (q ? normalizar(d.nome).includes(q) : !d.fundo)).slice(0, 8), nome = texto.trim()
  const linhas: Destino[] = novo && nome && !destinos.some((d) => !d.detalhe && normalizar(d.nome) === q) ? [...boas, { nome: `Criar a pasta “${nome}”`, usar: () => novo(nome) }] : boas
  const usar = (d?: Destino) => { if (d) { aoFim(); d.usar() } }
  return (
    <div className="escolher">
      <input autoFocus value={texto} placeholder={dica} aria-label={dica} spellCheck={false} onChange={(ev) => { setTexto(ev.target.value); setAtual(0) }} onKeyDown={(ev) => {
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (linhas.length) setAtual((n) => (n + (ev.key === 'ArrowDown' ? 1 : linhas.length - 1)) % linhas.length) }
        if (ev.key === 'Enter') { ev.preventDefault(); usar(linhas[atual]) }
      }} />
      <div role="listbox">{linhas.map((d, n) => <div key={d.nome} role="option" aria-selected={n === atual} onMouseMove={() => setAtual(n)} onClick={() => usar(d)}><span>{d.nome}</span>{d.detalhe && <small>{d.detalhe}</small>}</div>)}</div>
      {!linhas.length && <p className="nada">{novo ? 'Digite o nome da pasta.' : 'Nada com esse nome.'}</p>}
    </div>
  )
}
