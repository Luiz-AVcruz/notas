// O que o Ctrl+K sabe fazer além de buscar.
import { acoes, avisarUsuario } from './acoes'
import { abasDe, abrirAba, fecharAba, irParaInicio, podeReabrir, reabrirAba } from './abas'
import { estudo, estudosEmOrdem, itens, trocarEstudo } from './acervo'
import { alternarFerramentas } from './barras'
import { criarPasta, novaNota } from './biblioteca'
import { favoritar } from './pastas'
import { blocoDoCursor, porLadoALado } from './blocos'
import { criarDobra } from './dobras'
import { copiarMarkdown } from './exportar'
import { duplicar } from './extrair'
import type { EditorVivo } from './editor'
import { abrirEspaco } from './espacos'
import { escolherArquivos, gravarAqui } from './interface'
import { abrirLocalizar } from './localizar'
import { alternarBiblioteca, alternarDetalhes, alternarFoco, aparencia, darZoom, PALETAS, pegar, preferencias, preferir, telaCheia, trocarTema } from './loja'
import { menus } from './menus'
import { foco } from './pagina'
import { som } from './som'
import { passoNovo } from './vivas'

export interface Comando { nome: string; dica?: string; outros?: string; /** Só aparece quando se procura por ele. */ raro?: boolean; fazer: () => void }
const naPagina = (f: (ed: EditorVivo) => void) => () => {
  const { editor } = foco.ler()
  if (editor && !editor.vista.isDestroyed) { editor.vista.focus(); f(editor) } else avisarUsuario('Clique antes no ponto da nota.')
}
export function comandos(): Comando[] {
  const { tema, biblioteca, detalhes, foco: soANota } = aparencia.ler(), e = estudo(), nota = e.abertas.filter((id) => itens.has(id))[e.ativa]
  return [
    { nome: 'Nova nota', dica: 'Ctrl+N', outros: 'criar', fazer: () => novaNota() },
    { nome: 'Nova nota de modelo…', outros: 'criar template', fazer: () => menus.mudar({ lista: { vazio: 'lista', modelo: true, x: innerWidth / 2 - 130, y: 120 } }) },
    { nome: 'Nova pasta', dica: '', outros: 'criar', fazer: () => criarPasta() },
    { nome: som.ler().gravando ? 'Parar gravação' : 'Gravar áudio', dica: 'Alt+G', outros: 'gravacao microfone voz som', fazer: gravarAqui },
    { nome: 'Inserir áudio ou imagem', outros: 'arquivo foto musica importar', fazer: naPagina((ed) => escolherArquivos((f) => ed.inserirArquivos(f))) },
    { nome: 'Desenhar', dica: 'Alt+C', outros: 'caneta riscar', fazer: () => pegar('caneta') },
    { nome: 'Adicionar coluna', outros: 'duas colunas', fazer: naPagina((ed) => { const pos = blocoDoCursor(ed.vista.state); if (pos !== null) porLadoALado(ed.vista, pos) }) },
    { nome: 'Bloco recolhível', dica: '>>', outros: 'recolher dobrar esconder', fazer: naPagina((ed) => { criarDobra(ed.vista.state, (t) => ed.vista.dispatch(passoNovo(t))) }) },
    ...(nota ? [
      { nome: 'Localizar na nota', dica: 'Ctrl+F', outros: 'procurar buscar texto', fazer: () => abrirLocalizar() },
      { nome: 'Substituir na nota', dica: 'Ctrl+H', outros: 'trocar localizar', fazer: () => abrirLocalizar(true) },
      { nome: 'Duplicar nota', outros: 'copia clonar', fazer: () => { const nova = duplicar(nota); if (nova) acoes.abrir(nova, { como: 'aqui' }) } },
      { nome: e.favoritos?.includes(nota) ? 'Remover dos favoritos' : 'Adicionar aos favoritos', outros: 'fixar estrela', fazer: () => favoritar(nota) },
      { nome: 'Copiar como Markdown', outros: 'exportar texto', fazer: () => void copiarMarkdown(nota) },
      { nome: 'Imprimir ou salvar em PDF', dica: 'Ctrl+P', outros: 'exportar papel', fazer: () => print() },
    ] : []),
    { nome: 'Início', outros: 'recentes gravacoes', fazer: irParaInicio },
    { nome: 'Novo espaço', outros: 'criar', fazer: () => abrirEspaco() },
    { nome: 'Editar espaço', outros: 'renomear icone cor tema', fazer: () => abrirEspaco(e.id) },
    { nome: 'Nova aba', dica: 'Ctrl+T', fazer: () => abrirAba() },
    ...(abasDe(estudo()).lista.length > 1 ? [{ nome: 'Fechar aba', dica: 'Ctrl+W', fazer: () => fecharAba() }] : []),
    ...(podeReabrir() ? [{ nome: 'Reabrir aba fechada', dica: 'Ctrl+Shift+T', fazer: reabrirAba }] : []),
    { nome: biblioteca ? 'Ocultar barra lateral' : 'Mostrar barra lateral', dica: 'Ctrl+\\', outros: 'lista esquerda', fazer: alternarBiblioteca },
    { nome: detalhes ? 'Ocultar painel direito' : 'Mostrar painel direito', dica: 'Alt+P', outros: 'sumario direita audios citada', fazer: alternarDetalhes },
    { nome: tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro', outros: 'aparencia cor', fazer: trocarTema },
    { nome: soANota ? 'Sair do modo foco' : 'Modo foco', dica: 'Alt+F', outros: 'zen so nota esconder', fazer: alternarFoco },
    { nome: 'Tela cheia', dica: 'F11', fazer: telaCheia },
    { nome: 'Aumentar a nota', dica: 'Ctrl+=', outros: 'zoom tamanho letra fonte', fazer: () => darZoom(1) },
    { nome: 'Diminuir a nota', dica: 'Ctrl+−', outros: 'zoom tamanho letra fonte', fazer: () => darZoom(-1) },
    { nome: preferencias.ler().ferramentas ? 'Ocultar barra de ferramentas' : 'Mostrar barra de ferramentas', outros: 'desenho gravar embaixo', fazer: alternarFerramentas },
    { nome: 'Personalizar barras', outros: 'botoes ocultar mostrar', fazer: () => menus.mudar({ config: 'barras' }) },
    { nome: 'Mudar fonte', outros: 'letra tipografia', fazer: () => menus.mudar({ config: 'aparencia' }) },
    { nome: 'Mudar tema', outros: 'aparencia cor paleta', fazer: () => menus.mudar({ config: 'aparencia' }) },
    { nome: 'Configurações', dica: 'Ctrl+,', outros: 'preferencias opcoes ajustes', fazer: () => menus.mudar({ config: 'geral' }) },
    { nome: 'Lixeira', outros: 'excluidas apagadas restaurar recuperar', fazer: () => menus.mudar({ lixeira: true }) },
    { nome: 'Atalhos de teclado', dica: 'Ctrl+/', outros: 'ajuda', fazer: () => menus.mudar({ config: 'atalhos' }) },
    ...PALETAS.filter(([id]) => id !== preferencias.ler().paleta).map(([paleta, nome]) => ({ nome: `Tema: ${nome}`, outros: 'cor aparencia', raro: true, fazer: () => preferir({ paleta }) })),
    ...estudosEmOrdem().filter((e) => e.id !== estudo().id).map((e) => ({ nome: `Ir para o espaço ${e.nome}`, outros: 'trocar abrir', fazer: () => trocarEstudo(e.id) })),
  ]
}
