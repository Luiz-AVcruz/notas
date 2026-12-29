// O que o Ctrl+K sabe fazer além de buscar.
import { t } from './idiomas'
import { acoes, avisarUsuario } from './acoes'
import { abasDe, abrirAba, fecharAba, irParaInicio, podeReabrir, reabrirAba } from './abas'
import { estudo, estudosEmOrdem, itens, lugares, trocarEstudo } from './acervo'
import { alternarFerramentas } from './barras'
import { acharNaLateral, criarPasta, novaNota } from './biblioteca'
import { favoritar } from './pastas'
import { blocoDoCursor, porLadoALado } from './blocos'
import { criarDobra, virarTudo } from './dobras'
import { copiarLink, copiarMarkdown } from './exportar'
import { duplicar } from './extrair'
import type { EditorVivo } from './editor'
import { abrirEspaco } from './espacos'
import { escolherArquivos, gravarAqui } from './interface'
import { abrirLocalizar } from './localizar'
import { alternarBiblioteca, alternarDetalhes, alternarFoco, aparencia, darZoom, PALETAS, pegar, preferencias, preferir, telaCheia, trocarTema } from './loja'
import { menus } from './menus'
import { foco } from './pagina'
import { abrirOficina } from './oficina'
import { som } from './som'
import { passoNovo } from './vivas'

export interface Comando { nome: string; dica?: string; outros?: string; /** Só aparece quando se procura por ele. */ raro?: boolean; fazer: () => void }
const naPagina = (f: (ed: EditorVivo) => void) => () => {
  const { editor } = foco.ler()
  if (editor && !editor.vista.isDestroyed) { editor.vista.focus(); f(editor) } else avisarUsuario(t('Clique antes no ponto da nota.'))
}
export function comandos(): Comando[] {
  const { tema, biblioteca, detalhes, foco: soANota } = aparencia.ler(), e = estudo(), nota = e.abertas.filter((id) => itens.has(id))[e.ativa]
  return [
    { nome: t('Nova nota'), dica: 'Ctrl+N', outros: t('criar'), fazer: () => novaNota() },
    { nome: t('Nova nota de modelo…'), outros: t('criar template'), fazer: () => menus.mudar({ lista: { vazio: 'lista', modelo: true, x: innerWidth / 2 - 130, y: 120 } }) },
    { nome: t('Nova pasta'), dica: '', outros: t('criar'), fazer: () => criarPasta() },
    { nome: som.ler().gravando ? t('Parar gravação') : t('Gravar áudio'), dica: 'Alt+G', outros: t('gravacao microfone voz som'), fazer: gravarAqui },
    { nome: t('Inserir áudio ou imagem'), outros: t('arquivo foto musica importar'), fazer: naPagina((ed) => escolherArquivos((f) => ed.inserirArquivos(f))) },
    { nome: t('Desenhar'), dica: 'Alt+C', outros: t('caneta riscar'), fazer: () => pegar('caneta') },
    { nome: t('Adicionar coluna'), outros: t('duas colunas'), fazer: naPagina((ed) => { const pos = blocoDoCursor(ed.vista.state); if (pos !== null) porLadoALado(ed.vista, pos) }) },
    { nome: t('Bloco interativo'), outros: t('html simulador animacao llm visual codigo'), fazer: naPagina((ed) => abrirOficina(ed)) },
    { nome: t('Bloco recolhível'), dica: '>>', outros: t('recolher dobrar esconder'), fazer: naPagina((ed) => { criarDobra(ed.vista.state, (t) => ed.vista.dispatch(passoNovo(t))) }) },
    ...(nota ? [
      { nome: t('Recolher títulos e listas'), outros: t('recolher dobrar fechar tudo secoes'), fazer: naPagina((ed) => ed.vista.dispatch(virarTudo(ed.vista.state.tr, false))) },
      { nome: t('Expandir títulos e listas'), outros: t('expandir abrir tudo secoes'), fazer: naPagina((ed) => ed.vista.dispatch(virarTudo(ed.vista.state.tr, true))) },
      { nome: t('Localizar na nota'), dica: 'Ctrl+F', outros: t('procurar buscar texto'), fazer: () => abrirLocalizar() },
      { nome: t('Substituir na nota'), dica: 'Ctrl+H', outros: t('trocar localizar'), fazer: () => abrirLocalizar(true) },
      { nome: t('Duplicar nota'), outros: t('copia clonar'), fazer: () => { const nova = duplicar(nota); if (nova) acoes.abrir(nova, { como: 'aqui' }) } },
      { nome: e.favoritos?.includes(nota) ? t('Remover dos favoritos') : t('Adicionar aos favoritos'), outros: t('fixar estrela'), fazer: () => favoritar(nota) },
      { nome: t('Copiar link da nota'), outros: t('vinculo endereco'), fazer: () => void copiarLink(nota) },
      ...(e.id in lugares(itens.get(nota)!) ? [{ nome: t('Mostrar na barra lateral'), outros: t('localizar pasta revelar onde esta'), fazer: () => acharNaLateral(nota) }] : []),
      { nome: t('Copiar como Markdown'), outros: t('exportar texto'), fazer: () => void copiarMarkdown(nota) },
      { nome: t('Imprimir ou salvar em PDF'), dica: 'Ctrl+P', outros: t('exportar papel'), fazer: () => print() },
    ] : []),
    { nome: t('Início'), outros: t('recentes gravacoes'), fazer: irParaInicio },
    { nome: t('Novo espaço'), outros: t('criar'), fazer: () => abrirEspaco() },
    { nome: t('Editar espaço'), outros: t('renomear icone cor tema'), fazer: () => abrirEspaco(e.id) },
    { nome: t('Nova aba'), dica: 'Ctrl+T', fazer: () => abrirAba() },
    ...(abasDe(estudo()).lista.length > 1 ? [{ nome: t('Fechar aba'), dica: 'Ctrl+W', fazer: () => fecharAba() }] : []),
    ...(podeReabrir() ? [{ nome: t('Reabrir aba fechada'), dica: 'Ctrl+Shift+T', fazer: reabrirAba }] : []),
    { nome: biblioteca ? t('Ocultar barra lateral') : t('Mostrar barra lateral'), dica: 'Ctrl+\\', outros: t('lista esquerda'), fazer: alternarBiblioteca },
    { nome: detalhes ? t('Ocultar painel direito') : t('Mostrar painel direito'), dica: 'Alt+P', outros: t('sumario direita audios citada'), fazer: alternarDetalhes },
    { nome: tema === 'escuro' ? t('Usar tema claro') : t('Usar tema escuro'), outros: t('aparencia cor'), fazer: trocarTema },
    { nome: soANota ? t('Sair do modo foco') : t('Modo foco'), dica: 'Alt+F', outros: t('zen so nota esconder'), fazer: alternarFoco },
    { nome: t('Tela cheia'), dica: 'F11', fazer: telaCheia },
    { nome: t('Aumentar a nota'), dica: 'Ctrl+=', outros: t('zoom tamanho letra fonte'), fazer: () => darZoom(1) },
    { nome: t('Diminuir a nota'), dica: 'Ctrl+−', outros: t('zoom tamanho letra fonte'), fazer: () => darZoom(-1) },
    { nome: preferencias.ler().ferramentas ? t('Ocultar barra de ferramentas') : t('Mostrar barra de ferramentas'), outros: t('desenho gravar embaixo'), fazer: alternarFerramentas },
    { nome: t('Personalizar barras'), outros: t('botoes ocultar mostrar'), fazer: () => menus.mudar({ config: 'barras' }) },
    { nome: t('Mudar fonte'), outros: t('letra tipografia'), fazer: () => menus.mudar({ config: 'aparencia' }) },
    { nome: t('Mudar tema'), outros: t('aparencia cor paleta'), fazer: () => menus.mudar({ config: 'aparencia' }) },
    { nome: t('Configurações'), dica: 'Ctrl+,', outros: t('preferencias opcoes ajustes'), fazer: () => menus.mudar({ config: 'geral' }) },
    { nome: t('Lixeira'), outros: t('excluidas apagadas restaurar recuperar'), fazer: () => menus.mudar({ lixeira: true }) },
    { nome: t('Atalhos de teclado'), dica: 'Ctrl+/', outros: t('ajuda'), fazer: () => menus.mudar({ config: 'atalhos' }) },
    ...PALETAS.filter(([id]) => id !== preferencias.ler().paleta).map(([paleta, nome]) => ({ nome: t('Tema: {0}', nome), outros: t('cor aparencia'), raro: true, fazer: () => preferir({ paleta }) })),
    ...estudosEmOrdem().filter((e) => e.id !== estudo().id).map((e) => ({ nome: t('Ir para o espaço {0}', e.nome), outros: t('trocar abrir'), fazer: () => trocarEstudo(e.id) })),
  ]
}
