// Notas feitas a partir de um modelo, e a nota que serve de início de cada espaço.
import { t } from './idiomas'
import { acoes, avisarUsuario } from './acoes'
import { ajustarEstudo, criar, estudo, estudos, garantirInicio, inicioProprio, itens, lugares, modeloDeInicio, modeloDePasta, nomeDaPasta } from './acervo'
import { comoNova } from './biblioteca'
import { copiaDe } from './extrair'
import { descarregar, dispensarInicio, registrarAcao, trocarConteudo } from './vivas'

export interface Modelo { nome: string; fazer: (pasta: string) => string | null }
const criarDe = (conteudo: any, titulo: string, pasta: string) => copiaDe(conteudo, titulo, { [estudo().id]: pasta })
/** Os dois que vêm prontos e as notas marcadas como modelo. */
export function modelos(daPasta: boolean): Modelo[] {
  const minhas = [...itens.values()].filter((i) => i.tipo === 'nota' && i.modelo).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'))
  return [
    ...(daPasta ? [{ nome: t('Página da pasta'), fazer: (p: string) => criarDe(modeloDePasta(), nomeDaPasta(p), p) }] : []),
    ...minhas.map((i) => ({ nome: i.titulo || t('Sem título'), fazer: (p: string) => {
      descarregar()
      const atual = itens.get(i.id)
      return atual ? criarDe(atual.conteudo, '', p) : null
    } })),
    { nome: t('Página de início'), fazer: (p: string) => criarDe(modeloDeInicio(), p ? nomeDaPasta(p) : '', p) },
  ]
}
export function usarModelo(m: Modelo, pasta: string) { const id = m.fazer(pasta); if (id) acoes.abrir(id, { como: comoNova() }) }

/** Troca a nota que serve de início. O início anterior, se não estava em pasta nenhuma, vira uma nota comum, ou some se nunca foi mexido. */
export function usarComoInicio(id: string | undefined) {
  const e = estudo(), antes = e.inicio !== undefined ? itens.get(e.inicio) : undefined
  let trazer = () => {}
  const por = () => {
    trazer = () => {}
    if (antes && antes.id !== id && inicioProprio(antes)) trazer = dispensarInicio(antes.id, e.id)
    ajustarEstudo(e.id, { inicio: id })
  }
  por()
  /** O início que ocupou o lugar enquanto isso. Refazer o põe de volta. */
  let retomar = () => {}
  registrarAcao(() => {
    const agora = estudos.find((x) => x.id === e.id)?.inicio, i = agora !== undefined && itens.get(agora)
    trazer()
    ajustarEstudo(e.id, { inicio: antes?.id })
    retomar = () => {}
    if (i && i.id !== id && i.id !== antes?.id && !Object.keys(lugares(i)).length) { const volta = dispensarInicio(i.id, e.id); retomar = () => { volta(); ajustarEstudo(e.id, { inicio: i.id }) } }
  }, () => { por(); retomar() })
}
export function restaurarInicio() {
  const e = estudo()
  trocarConteudo(garantirInicio(), modeloDeInicio(e.nome))
  avisarUsuario(t('O início voltou ao modelo original. Ctrl+Z desfaz.'))
}
