// A faixa em cima das páginas: voltar, avançar, abas e o botão do painel da direita.
import { abasDe, abrirAba, andar, anotarPasso, fecharAba, irParaAba, podeAndar } from './abas'
import { itens, useEstudo, useLista, useVersaoTexto } from './acervo'
import { corDaNota, coresDe } from './cores'
import { Icone } from './icones'
import { alternarDetalhes, aparencia } from './loja'

export function Faixa() {
  const e = useEstudo(), { detalhes } = aparencia.usar(), { lista, atual } = abasDe(e), cores = coresDe()
  useLista(); useVersaoTexto()
  anotarPasso()
  const nome = (abertas: string[]) => abertas.flatMap((id) => (itens.has(id) ? [itens.get(id)!.titulo || 'Sem título'] : [])).join(' + ') || 'Início'
  return (
    <div className="faixa">
      <button type="button" aria-label="Voltar" title="Voltar à nota anterior (Alt+←)" disabled={!podeAndar(true)} onClick={() => andar(true)}><Icone nome="voltar" tamanho={18} /></button>
      <button type="button" aria-label="Avançar" title="Avançar (Alt+→)" disabled={!podeAndar(false)} onClick={() => andar(false)}><Icone nome="avancar" tamanho={18} /></button>
      <div className="abas" role="tablist" aria-label="Abas">
        {lista.map((a, i) => (
          <div key={a.id} data-pasta={corDaNota(a.abertas[a.ativa], cores)} className={`aba${i === atual ? ' atual' : ''}`} onMouseDown={(ev) => { if (ev.button === 1) ev.preventDefault() }} onAuxClick={(ev) => { if (ev.button === 1) fecharAba(i) }}>
            <button type="button" role="tab" aria-selected={i === atual} title={nome(a.abertas)} onClick={() => irParaAba(i)}><Icone nome={a.abertas.some((id) => itens.has(id)) ? 'nota' : 'inicio'} tamanho={16} /><span>{nome(a.abertas)}</span></button>
            {lista.length > 1 && <button type="button" className="fechar-aba" aria-label={`Fechar aba “${nome(a.abertas)}”`} title="Fechar aba (Ctrl+W)" onClick={() => fecharAba(i)}><Icone nome="fechar" tamanho={13} /></button>}
          </div>
        ))}
      </div>
      <button type="button" aria-label="Nova aba" title="Nova aba (Ctrl+T)" onClick={() => abrirAba()}><Icone nome="arquivo" tamanho={17} /></button>
      <button type="button" className="painel-direito" aria-label="Painel direito" aria-pressed={detalhes} title="Mostrar ou ocultar o painel direito (Alt+P)" onClick={alternarDetalhes}><Icone nome="painelDireito" tamanho={18} /></button>
    </div>
  )
}
