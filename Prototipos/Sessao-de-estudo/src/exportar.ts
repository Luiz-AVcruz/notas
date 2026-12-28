// A nota como texto em Markdown, no jeito que o Obsidian escreve.
import { t } from './idiomas'
import { avisarUsuario } from './acoes'
import { itens } from './acervo'
import { listaEmMarkdown } from './consulta'
import type { Traco } from './esquema'
import { descarregar } from './vivas'

const DE_FORA: Record<string, string> = { strong: '**', em: '*', tachado: '~~', realce: '==' }
const nome = (id: string) => itens.get(id)?.titulo ?? t('sem título')
function linha(partes: any[] = []): string {
  return partes.map((f) => {
    if (f.type === 'quebra') return '\n'
    if (f.type === 'vinculo') return `[[${nome(f.attrs.id)}${f.attrs.texto ? `|${f.attrs.texto}` : ''}]]`
    if (f.type !== 'text') return ''
    const marcas = new Map<string, any>((f.marks ?? []).map((m: any) => [m.type, m.attrs]))
    if (marcas.has('code')) return `\`${f.text}\``
    // O espaço das pontas fica fora dos sinais. Dentro, o Markdown não reconhece a marca.
    const [, a, meio, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(f.text)!
    if (!meio) return f.text
    const sinais = Object.keys(DE_FORA).filter((m) => marcas.has(m)).map((m) => DE_FORA[m])
    const dito = sinais.join('') + meio + sinais.toReversed().join(''), href = marcas.get('link')?.href
    return a + (href ? `[${dito}](${href})` : dito) + b
  }).join('')
}
const recuar = (texto: string, primeiro: string, resto: string) => texto.split('\n').map((l, i) => (i ? (l ? resto + l : resto.trimEnd()) : primeiro + l)).join('\n')
/** As listas que se atualizam dependem da nota em que estão. */
let daNota = ''
function bloco(no: any): string {
  const dentro = (junta = '\n\n') => (no.content ?? []).map(bloco).filter((x: string) => x !== '').join(junta)
  switch (no.type) {
    case 'titulo': return `# ${linha(no.content)}`
    case 'heading': return `${'#'.repeat(no.attrs.level + 1)} ${linha(no.content)}`
    case 'paragraph': return linha(no.content)
    case 'citacao': return recuar(dentro(), '> ', '> ')
    case 'code_block': return `\`\`\`\n${(no.content ?? []).map((f: any) => f.text).join('')}\n\`\`\``
    case 'regua': return '---'
    case 'bullet_list': case 'ordered_list': return no.content.map((i: any, k: number) => {
      const sinal = no.type === 'ordered_list' ? `${(no.attrs?.order ?? 1) + k}. ` : '- ', feito = i.attrs?.feito, caixa = feito === true ? '[x] ' : feito === false ? '[ ] ' : ''
      return recuar(i.content.map(bloco).filter((x: string) => x !== '').join('\n'), sinal + caixa, ' '.repeat(sinal.length))
    }).join('\n')
    case 'dobra': return `<details${no.attrs.aberta ? ' open' : ''}>\n<summary>${linha(no.content[0].content)}</summary>\n\n${no.content.slice(1).map(bloco).filter((x: string) => x !== '').join('\n\n')}\n\n</details>`
    case 'material': return `![[${nome(no.attrs.id)}]]`
    case 'consulta': return listaEmMarkdown(no.attrs, daNota)
    case 'espaco': return (no.attrs.tracos ?? []).filter((e: Traco) => e.type === 'text').map((e: Traco) => e.text).join('\n')
    default: return dentro()
  }
}
export const paraMarkdown = (conteudo: any, nota = '') => (daNota = nota, `${conteudo.content.map(bloco).filter((x: string) => x !== '').join('\n\n')}\n`)

export async function copiarMarkdown(id: string) {
  descarregar()
  try { await navigator.clipboard.writeText(paraMarkdown(itens.get(id)!.conteudo, id)); avisarUsuario(t('Nota copiada como Markdown.')) } catch { avisarUsuario(t('Não foi possível copiar a nota.')) }
}
