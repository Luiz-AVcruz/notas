// Notas feitas a partir de um modelo, e a nota que serve de início de cada espaço.
import { Node } from 'prosemirror-model'
import { acoes, avisarUsuario } from './acoes'
import { ajustarEstudo, criar, estudo, estudos, excluir, garantirInicio, inicioProprio, itens, lugares, modeloDeInicio, modeloDePasta, nomeDaPasta, porEm } from './acervo'
import { comoNova } from './biblioteca'
import { copiaDe } from './extrair'
import { esquema } from './esquema'
import { registrarAcao, trocarConteudo } from './vivas'

export interface Modelo { nome: string; fazer: (pasta: string) => string | null }
const criarDe = (conteudo: any, titulo: string, pasta: string) => copiaDe(conteudo, titulo, { [estudo().id]: pasta })
/** Os dois que vêm prontos e as notas marcadas como modelo. */
export function modelos(daPasta: boolean): Modelo[] {
  const minhas = [...itens.values()].filter((i) => i.tipo === 'nota' && i.modelo).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'))
  return [
    ...(daPasta ? [{ nome: 'Página da pasta', fazer: (p: string) => criarDe(modeloDePasta(), nomeDaPasta(p), p) }] : []),
    ...minhas.map((i) => ({ nome: i.titulo || 'Sem título', fazer: (p: string) => criarDe(itens.get(i.id)!.conteudo, '', p) })),
    { nome: 'Página de início', fazer: (p: string) => criarDe(modeloDeInicio(), p ? nomeDaPasta(p) : '', p) },
  ]
}
export function usarModelo(m: Modelo, pasta: string) { const id = m.fazer(pasta); if (id) acoes.abrir(id, { como: comoNova() }) }

const semMudanca = (id: string, nome: string) => { try { const novo = Node.fromJSON(esquema, modeloDeInicio(nome)); return Node.fromJSON(esquema, itens.get(id)!.conteudo).eq(novo) } catch { return false } }
/** Troca a nota que serve de início. O início anterior, se não estava em pasta nenhuma, vira uma nota comum, ou some se nunca foi mexido. */
export function usarComoInicio(id: string | undefined) {
  const e = estudo(), antes = e.inicio !== undefined ? itens.get(e.inicio) : undefined
  let trazer = () => {}
  const por = () => {
    trazer = () => {}
    if (antes && antes.id !== id && inicioProprio(antes)) { if (semMudanca(antes.id, e.nome)) trazer = excluir(antes.id); else { porEm(antes.id, { [e.id]: '' }); trazer = () => porEm(antes.id, {}) } }
    ajustarEstudo(e.id, { inicio: id })
  }
  por()
  registrarAcao(() => { const agora = estudos.find((x) => x.id === e.id)?.inicio, i = agora !== undefined && itens.get(agora); trazer(); ajustarEstudo(e.id, { inicio: antes?.id }); if (i && i.id !== id && i.id !== antes?.id && !Object.keys(lugares(i)).length) excluir(i.id) }, por)
}
export function restaurarInicio() {
  const e = estudo()
  trocarConteudo(garantirInicio(), modeloDeInicio(e.nome))
  avisarUsuario('O início voltou ao modelo original. Ctrl+Z desfaz.')
}
