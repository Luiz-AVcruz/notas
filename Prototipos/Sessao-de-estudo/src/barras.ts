// O que cada barra e painel pode mostrar ou ocultar. As configurações e o menu do botão direito leem daqui.
import { preferencias, preferir } from './loja'

export type Lugar = 'ferramentas' | 'atividades' | 'abas' | 'lateral' | 'direito'
export type Parte = [id: string, nome: string, icone: string]
/** O que não está aqui fica sempre à vista: a seleção, os espaços, as configurações e a situação do salvamento. */
export const BARRAS: [Lugar, string, Parte[]][] = [
  ['ferramentas', 'Barra de ferramentas', [['caneta', 'Caneta', 'caneta'], ['marca', 'Marca-texto', 'marca'], ['linha', 'Linha', 'linha'], ['seta', 'Seta', 'seta'], ['retangulo', 'Retângulo', 'retangulo'], ['elipse', 'Elipse', 'elipse'], ['texto', 'Caixa de texto', 'texto'], ['borracha', 'Borracha', 'borracha'], ['cores', 'Cores', 'paleta'], ['gravar', 'Gravar áudio', 'gravar'], ['inserir', 'Inserir áudio ou imagem', 'arquivo']]],
  ['atividades', 'Barra de atividades', [['inicio', 'Início', 'inicio'], ['buscar', 'Buscar', 'buscar'], ['tema', 'Tema claro ou escuro', 'claro'], ['lixeira', 'Lixeira', 'lixeira']]],
  ['abas', 'Barra de abas', [['andar', 'Voltar e avançar', 'voltar'], ['novaAba', 'Nova aba', 'arquivo'], ['painelDireito', 'Painel direito', 'painelDireito']]],
  ['lateral', 'Barra lateral', [['proximo', 'Próximo passo', 'proximo'], ['mostrarAudios', 'Áudios', 'onda'], ['mostrarImagens', 'Imagens', 'imagem']]],
  ['direito', 'Painel direito', [['sumario', 'Sumário', 'marcadores'], ['audios', 'Áudios da nota', 'onda'], ['backlinks', 'Backlinks', 'ligar'], ['propriedades', 'Propriedades', 'ajustes']]],
]
const daLista = (id: string): id is 'mostrarAudios' | 'mostrarImagens' => id === 'mostrarAudios' || id === 'mostrarImagens'
export const aparece = (id: string, p = preferencias.ler()) => (daLista(id) ? p[id] : !p.ocultos.includes(id))
export function alternarParte(id: string) {
  const p = preferencias.ler()
  preferir(daLista(id) ? { [id]: !p[id] } : { ocultos: p.ocultos.includes(id) ? p.ocultos.filter((x) => x !== id) : [...p.ocultos, id] })
}
export function useAparece() { const p = preferencias.usar(); return (id: string) => aparece(id, p) }
export const alternarFerramentas = () => preferir({ ferramentas: !preferencias.ler().ferramentas })
