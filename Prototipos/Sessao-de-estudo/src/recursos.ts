// O que se pode desligar por inteiro. Desligado, some dos menus, dos painéis e do que se digita. O que já foi escrito continua na nota.
import { t } from './idiomas'
import { preferencias, preferir } from './loja'

export type Recurso = 'etiquetas' | 'propriedades' | 'datas' | 'kanban' | 'formulas' | 'diagramas' | 'grafo' | 'recentes' | 'mencoes' | 'previa' | 'captura' | 'layouts' | 'versoes'
export const RECURSOS: [id: Recurso, nome: string, texto: string, icone: string][] = [
  ['etiquetas', t('Etiquetas'), t('Escreva # e uma palavra. O painel mostra todas.'), 'etiqueta'],
  ['propriedades', t('Propriedades'), t('Campos da nota, como artista, situação e prazo. Servem para filtrar listas.'), 'ajustes'],
  ['datas', t('Datas'), t('Escreva @ e o dia: @amanhã, @sexta, @30/12.'), 'calendario'],
  ['kanban', t('Quadro kanban'), t('Colunas e cartões que se arrastam.'), 'kanban'],
  ['formulas', t('Fórmulas'), t('LaTeX entre cifrões, como $x^2$, ou pelo /.'), 'formula'],
  ['diagramas', t('Diagramas'), t('Um bloco de código em Mermaid mostra o desenho.'), 'diagrama'],
  ['grafo', t('Grafo'), t('As notas e os links entre elas.'), 'grafo'],
  ['recentes', t('Notas recentes'), t('Painel com as últimas notas abertas.'), 'relogio'],
  ['mencoes', t('Menções sem link'), t('Notas que citam o título desta sem link.'), 'buscar'],
  ['previa', t('Pré-visualização de links'), t('Pare o mouse num link para ver a nota.'), 'olho'],
  ['captura', t('Captura rápida'), t('Anota algo sem sair da nota em que se está.'), 'raio'],
  ['layouts', t('Layouts salvos'), t('Guarda abas e painéis para abrir depois.'), 'cartoes'],
  ['versoes', t('Versões anteriores'), t('Cópias de cada nota para voltar atrás.'), 'relogio'],
]
export const ligado = (id: Recurso, p = preferencias.ler()) => !p.desligados.includes(id)
export function useLigado() { const p = preferencias.usar(); return (id: Recurso) => ligado(id, p) }
export function alternarRecurso(id: Recurso) { const { desligados } = preferencias.ler(); preferir({ desligados: desligados.includes(id) ? desligados.filter((x) => x !== id) : [...desligados, id] }) }
