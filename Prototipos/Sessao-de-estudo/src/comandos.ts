// O que o Ctrl+K sabe fazer além de buscar.
import { avisarUsuario } from './acoes'
import { abasDe, abrirAba, fecharAba, irParaInicio } from './abas'
import { estudo, estudos, trocarEstudo } from './acervo'
import { novaNota } from './biblioteca'
import { blocoDoCursor, porLadoALado } from './blocos'
import { criarDobra } from './dobras'
import type { EditorVivo } from './editor'
import { escolherArquivos, gravarAqui } from './interface'
import { alternarBiblioteca, alternarDetalhes, aparencia, pegar, trocarTema } from './loja'
import { menus } from './menus'
import { foco } from './pagina'
import { som } from './som'
import { passoNovo } from './vivas'

export interface Comando { nome: string; dica?: string; outros?: string; fazer: () => void }
const naPagina = (f: (ed: EditorVivo) => void) => () => {
  const { editor } = foco.ler()
  if (editor && !editor.vista.isDestroyed) { editor.vista.focus(); f(editor) } else avisarUsuario('Clique antes no ponto da nota.')
}
export function comandos(): Comando[] {
  const { tema, biblioteca, detalhes } = aparencia.ler()
  return [
    { nome: 'Nova nota', outros: 'criar', fazer: () => novaNota() },
    { nome: som.ler().gravando ? 'Parar gravação' : 'Gravar áudio', dica: 'Alt+G', outros: 'gravacao microfone voz som', fazer: gravarAqui },
    { nome: 'Inserir áudio ou imagem', outros: 'arquivo foto musica importar', fazer: naPagina((ed) => escolherArquivos((f) => ed.inserirArquivos(f))) },
    { nome: 'Desenhar', dica: 'Alt+C', outros: 'caneta riscar', fazer: () => pegar('caneta') },
    { nome: 'Adicionar coluna', outros: 'duas colunas', fazer: naPagina((ed) => { const pos = blocoDoCursor(ed.vista.state); if (pos !== null) porLadoALado(ed.vista, pos) }) },
    { nome: 'Bloco recolhível', dica: '>>', outros: 'recolher dobrar esconder', fazer: naPagina((ed) => { criarDobra(ed.vista.state, (t) => ed.vista.dispatch(passoNovo(t))) }) },
    { nome: 'Início', outros: 'recentes gravacoes', fazer: irParaInicio },
    { nome: 'Nova aba', dica: 'Ctrl+T', fazer: () => abrirAba() },
    ...(abasDe(estudo()).lista.length > 1 ? [{ nome: 'Fechar aba', dica: 'Ctrl+W', fazer: () => fecharAba() }] : []),
    { nome: biblioteca ? 'Ocultar barra lateral' : 'Mostrar barra lateral', outros: 'lista esquerda', fazer: alternarBiblioteca },
    { nome: detalhes ? 'Ocultar painel direito' : 'Mostrar painel direito', dica: 'Alt+P', outros: 'sumario direita audios citada', fazer: alternarDetalhes },
    { nome: tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro', outros: 'aparencia cor', fazer: trocarTema },
    { nome: 'Atalhos', outros: 'ajuda teclado', fazer: () => menus.mudar({ ajuda: true }) },
    ...estudos.filter((e) => e.id !== estudo().id).map((e) => ({ nome: `Ir para o estudo ${e.nome}`, outros: 'trocar abrir', fazer: () => trocarEstudo(e.id) })),
  ]
}
