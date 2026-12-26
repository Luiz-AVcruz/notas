// A faixa em cima das páginas: voltar, avançar, abas e o botão do painel da direita.
import { acoes } from './acoes'
import { abasDe, abrirAba, andar, anotarPasso, fecharAba, irParaAba, podeAndar } from './abas'
import { doEstudo, itens, lugares, useEstudo, useLista, useVersaoTexto } from './acervo'
import { novaNota } from './biblioteca'
import { Icone } from './icones'
import { alternarDetalhes, aparencia } from './loja'

export function Faixa() {
  const e = useEstudo(), { detalhes } = aparencia.usar(), { lista, atual } = abasDe(e)
  useLista(); useVersaoTexto()
  anotarPasso()
  const nome = (abertas: string[]) => abertas.flatMap((id) => (itens.has(id) ? [itens.get(id)!.titulo || 'Sem título'] : [])).join(' + ') || 'Nova aba'
  return (
    <div className="faixa">
      <button type="button" aria-label="Voltar" title="Voltar à nota anterior (Alt+←)" disabled={!podeAndar(true)} onClick={() => andar(true)}><Icone nome="voltar" tamanho={18} /></button>
      <button type="button" aria-label="Avançar" title="Avançar (Alt+→)" disabled={!podeAndar(false)} onClick={() => andar(false)}><Icone nome="avancar" tamanho={18} /></button>
      <div className="abas" role="tablist" aria-label="Abas">
        {lista.map((a, i) => (
          <div key={a.id} className={`aba${i === atual ? ' atual' : ''}`} onMouseDown={(ev) => { if (ev.button === 1) ev.preventDefault() }} onAuxClick={(ev) => { if (ev.button === 1) fecharAba(i) }}>
            <button type="button" role="tab" aria-selected={i === atual} title={nome(a.abertas)} onClick={() => irParaAba(i)}>{nome(a.abertas)}</button>
            {lista.length > 1 && <button type="button" className="fechar-aba" aria-label={`Fechar a aba “${nome(a.abertas)}”`} title="Fechar a aba (Ctrl+W)" onClick={() => fecharAba(i)}><Icone nome="fechar" tamanho={13} /></button>}
          </div>
        ))}
      </div>
      <button type="button" aria-label="Nova aba" title="Nova aba (Ctrl+T)" onClick={() => abrirAba()}><Icone nome="arquivo" tamanho={17} /></button>
      <button type="button" className="painel-direito" aria-label="Painel da nota" aria-pressed={detalhes} title="Partes, áudios e citações desta nota (Alt+P)" onClick={alternarDetalhes}><Icone nome="lado" tamanho={18} /></button>
    </div>
  )
}

/** Uma aba sem nota mostra por onde seguir. */
export function Vazio() {
  const e = useEstudo(); useLista()
  const notas = doEstudo(e.id).notas.toSorted((a, b) => b.alterado.localeCompare(a.alterado)).slice(0, 7)
  return (
    <div className="vazio comeco">
      {notas.length > 0 && <><h2>Mexidas por último em {e.nome}</h2><ul>{notas.map((i) => <li key={i.id}><button type="button" onClick={() => acoes.abrir(i.id, { como: 'aqui' })}><span>{i.titulo || 'Sem título'}</span><small>{lugares(i)[e.id]}</small></button></li>)}</ul></>}
      <button type="button" onClick={() => novaNota()}>Começar uma nota</button>
    </div>
  )
}
