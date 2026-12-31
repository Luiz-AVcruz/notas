// O que cada lista que se atualiza sozinha encontra. O resultado depende da página em que ela está.
import { t } from "./idiomas";
import {
  interpretarBusca,
  atendeABusca,
  valorEscrito,
} from "./filtros-da-busca";
import {
  ehPagina,
  doEstudo,
  espacoDe,
  estaNaPasta,
  estudos,
  itens,
  lugares,
  nomeDaPasta,
  tarefasDe,
  type Consulta,
  type Estudo,
  type Item,
  type Tarefa,
} from "./acervo";

export interface Fonte {
  e: Estudo;
  /** Nula é o espaço inteiro. */ pasta: string | null;
}
export function fonteDe(c: Consulta, nota: string): Fonte | null {
  const e =
    c.espaco === null ? espacoDe(nota) : estudos.find((x) => x.id === c.espaco);
  if (!e) return null;
  if (c.pasta !== ".") return { e, pasta: c.pasta };
  const i = itens.get(nota);
  return { e, pasta: (i && lugares(i)[e.id]) || null };
}
const NOMES = {
  notas: t("Notas"),
  favoritos: t("Favoritos"),
  tarefas: t("Tarefas"),
  gravacoes: t("Gravações"),
  proximo: t("Próximo passo"),
} as const;
export function tituloDe(c: Consulta, nota: string): string {
  if (c.titulo) return c.titulo;
  const pasta = fonteDe(c, nota)?.pasta;
  if (c.mostra === "notas")
    return pasta
      ? nomeDaPasta(pasta)
      : c.ordem === "alterada"
        ? t("Recentes")
        : c.ordem === "criada"
          ? t("Novas")
          : t("Notas");
  return pasta && c.mostra !== "proximo"
    ? `${NOMES[c.mostra]} · ${nomeDaPasta(pasta)}`
    : NOMES[c.mostra];
}
const comparadorDeNomes = new Intl.Collator("pt-BR", { numeric: true });
/** Quantas aparecem. Zero é sem limite. */
export const limiteDe = (c: Consulta) =>
  c.mostra === "notas" && c.so ? 0 : c.quantas;
/** Todas as que servem, sem o limite de quantidade. A própria página nunca aparece na lista dela. */
export function notasDe(
  c: Consulta,
  nota: string,
  { e, pasta }: Fonte,
): Item[] {
  const porCampo = (lista: Item[]) => {
    if (c.forma !== "tabela" || c.mostra !== "notas" || !c.porCampo)
      return lista;
    const { campo, desce } = c.porCampo,
      com = lista.filter((i) => i.propriedades?.[campo] !== undefined),
      v = (i: Item) => i.propriedades![campo];
    com.sort(
      (a, b) =>
        (typeof v(a) === "number" && typeof v(b) === "number"
          ? (v(a) as number) - (v(b) as number)
          : comparadorDeNomes.compare(valorEscrito(v(a)), valorEscrito(v(b)))) *
        (desce ? -1 : 1),
    );
    return [
      ...com,
      ...lista.filter((i) => i.propriedades?.[campo] === undefined),
    ];
  };
  return porCampo(ordenarNotas(c, nota, { e, pasta }));
}
function ordenarNotas(c: Consulta, nota: string, { e, pasta }: Fonte): Item[] {
  if (c.mostra === "notas" && c.so)
    return (c.sequencia ?? []).flatMap((id) => {
      const i = itens.get(id);
      return ehPagina(i) && id !== nota ? [i] : [];
    });
  // Um modelo tem tarefas e propriedades de mentira, que só valem na nota feita dele.
  const grupos = c.onde ? interpretarBusca(c.onde) : [],
    daqui = doEstudo(e.id).notas.filter(
      (i) =>
        i.id !== nota &&
        !(i.modelo && (c.mostra === "tarefas" || c.forma === "tabela")) &&
        atendeABusca(i, grupos) &&
        !c.fora?.includes(i.id) &&
        (pasta === null || estaNaPasta(lugares(i)[e.id], pasta)),
    );
  if (c.mostra === "favoritos")
    return (e.favoritos ?? [])
      .map((id) => daqui.find((i) => i.id === id))
      .filter((i) => i !== undefined);
  if (c.mostra === "notas" && c.ordem === "manual") {
    // O que ainda não foi posto em ordem fica no começo, para uma nota nova não se esconder no fim.
    const lugar = new Map(c.sequencia?.map((id, i) => [id, i])),
      de = (i: Item) => lugar.get(i.id) ?? -1;
    return daqui.sort(
      (a, b) => de(a) - de(b) || b.criado.localeCompare(a.criado),
    );
  }
  return daqui.sort(
    c.mostra === "tarefas" || c.ordem === "alterada"
      ? (a, b) => b.alterado.localeCompare(a.alterado)
      : c.ordem === "criada"
        ? (a, b) => b.criado.localeCompare(a.criado)
        : (a, b) => comparadorDeNomes.compare(a.titulo, b.titulo),
  );
}
/** As colunas da tabela. Sem escolha, as propriedades que mais notas dali têm. */
export function camposDe(c: Consulta, notas: Item[]): string[] {
  if (c.campos) return c.campos;
  const quantas = new Map<string, number>();
  for (const i of notas)
    for (const k of Object.keys(i.propriedades ?? {}))
      quantas.set(k, (quantas.get(k) ?? 0) + 1);
  return [...quantas]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k);
}
export const chaveDaTarefa = (i: Item, t: Tarefa) =>
  `${i.id}:${t.vez}:${t.letras}`;
/** As pendentes, e as que acabaram de ser marcadas, para darem tempo de se ver. */
export const pendentesDe = (
  c: Consulta,
  nota: string,
  f: Fonte,
  recentes: ReadonlySet<string> = new Set(),
) =>
  notasDe(c, nota, f).flatMap((i) => {
    const tarefas = tarefasDe(i).filter(
      (t) => !t.feita || recentes.has(chaveDaTarefa(i, t)),
    );
    return tarefas.length ? [{ i, tarefas }] : [];
  });
export function gravacoesDe(
  { e, pasta }: Fonte,
  fora: string[] | null,
): Item[] {
  const { notas, materiais } = doEstudo(e.id),
    audios = materiais
      .filter((i) => i.tipo === "audio" && !fora?.includes(i.id))
      .sort((a, b) => b.criado.localeCompare(a.criado));
  if (pasta === null) return audios;
  const coletarMateriais = (no: any, saida: Set<string>) => {
    if (no.type === "material") saida.add(no.attrs.id);
    no.content?.forEach((f: any) => coletarMateriais(f, saida));
    return saida;
  };
  const usados = new Set<string>();
  for (const n of notas)
    if (estaNaPasta(lugares(n)[e.id], pasta))
      coletarMateriais(n.conteudo, usados);
  return audios.filter((a) => usados.has(a.id));
}
/** O que a lista mostraria agora, em Markdown. */
export function listaEmMarkdown(c: Consulta, nota: string): string {
  const f = fonteDe(c, nota),
    limite = limiteDe(c) || Infinity;
  if (!f) return "";
  if (c.mostra === "proximo") return f.e.proximo;
  const linhas =
    c.mostra === "tarefas"
      ? pendentesDe(c, nota, f).flatMap(({ tarefas }) =>
          tarefas.map((t) => `- [ ] ${t.texto}${t.dia ? ` 📅 ${t.dia}` : ""}`),
        )
      : (c.mostra === "gravacoes"
          ? gravacoesDe(f, c.fora)
          : notasDe(c, nota, f)
        ).map((i) => `- ${c.mostra === "gravacoes" ? "!" : ""}[[${i.titulo}]]`);
  return linhas.length
    ? `**${tituloDe(c, nota)}**\n\n${linhas.slice(0, limite).join("\n")}`
    : "";
}
