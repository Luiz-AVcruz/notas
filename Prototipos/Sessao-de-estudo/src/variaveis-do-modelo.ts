// O que se escreve entre chaves num modelo e vira texto quando ele vira nota: {{data}}, {{hora}}, {{titulo}}, {{pasta}} e {{pergunta:Artista}}.
import { regiao, t } from "./idiomas";
import { formatar } from "./datas";

export interface Pergunta {
  nome: string;
  opcoes: string[];
}
export interface Situacao {
  titulo: string;
  pasta: string;
  respostas: Record<string, string>;
  agora?: Date;
}
/** Para completar enquanto se escreve o modelo. */
export const VARIAVEIS: [escrito: string, nome: string][] = [
  ["data", t("Data de hoje")],
  ["data:DD/MM/AAAA", t("Data formatada")],
  ["hora", t("Hora atual")],
  ["titulo", t("Título da nota")],
  ["pasta", t("Pasta da nota")],
  ["pergunta:", t("Pergunta ao criar a nota")],
  ["pergunta:|a, b", t("Pergunta com opções")],
];
const MARCADOR = /\{\{\s*([\p{L}]+)\s*(?::([^{}]*))?\}\}/gu;
const semAcentos = (x: string) =>
  x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Os nomes em inglês são os que o Obsidian usa. */
const NOMES_DAS_VARIAVEIS: Record<string, string> = {
  data: "data",
  date: "data",
  hora: "hora",
  time: "hora",
  titulo: "titulo",
  title: "titulo",
  pasta: "pasta",
  folder: "pasta",
  pergunta: "pergunta",
  ask: "pergunta",
  prompt: "pergunta",
};
const lerPergunta = (x = ""): Pergunta => {
  const [nome, ...opcoes] = x.split("|");
  return {
    nome: nome.trim() || t("Resposta"),
    opcoes: opcoes
      .join("|")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
  };
};
export function preencherTexto(texto: string, s: Situacao): string {
  const d = s.agora ?? new Date();
  return texto.replace(MARCADOR, (inteiro, nome: string, resto?: string) => {
    switch (NOMES_DAS_VARIAVEIS[semAcentos(nome)]) {
      case "data":
        return resto?.trim()
          ? formatar(d, resto.trim())
          : d.toLocaleDateString(regiao, {
              day: "numeric",
              month: "long",
              year: "numeric",
            });
      case "hora":
        return formatar(d, resto?.trim() || "HH:mm");
      case "titulo":
        return s.titulo;
      case "pasta":
        return s.pasta.split("/").at(-1) ?? "";
      case "pergunta":
        return s.respostas[lerPergunta(resto).nome] ?? "";
      default:
        return inteiro;
    }
  });
}
/** Os textos de uma nota guardada, com a troca feita em cada um. Um texto que fica vazio sai, porque o documento não aceita. */
export function preencher(no: any, s: Situacao): any {
  if (typeof no === "string") return preencherTexto(no, s);
  if (Array.isArray(no)) return no.map((x) => preencher(x, s));
  if (!no || typeof no !== "object") return no;
  const novo = {
    ...no,
    ...(no.type === "text" ? { text: preencherTexto(no.text, s) } : {}),
  };
  if (no.type === "kanban")
    novo.attrs = { ...no.attrs, colunas: preencher(no.attrs.colunas, s) };
  if (no.type === "dobra" || no.content) {
    const dentro = no.content
      ?.map((x: any) => preencher(x, s))
      .filter((x: any) => x.type !== "text" || x.text);
    if (dentro?.length) novo.content = dentro;
    else delete novo.content;
  } else if (!no.type)
    for (const [k, v] of Object.entries(no)) novo[k] = preencher(v, s);
  return novo;
}
/** Tudo que há entre chaves, para saber o que perguntar. O mesmo nome é perguntado uma vez só. */
export function perguntasEm(...partes: unknown[]): {
  perguntas: Pergunta[];
  usaTitulo: boolean;
} {
  const perguntas = new Map<string, Pergunta>();
  let usaTitulo = false;
  // As letras de uma variável podem estar divididas entre partes com marcas diferentes, mas aí ela também não seria trocada.
  const percorrer = (x: any) => {
    if (typeof x === "string") {
      for (const m of x.matchAll(MARCADOR)) {
        const q = NOMES_DAS_VARIAVEIS[semAcentos(m[1])];
        if (q === "titulo") usaTitulo = true;
        if (q === "pergunta") {
          const p = lerPergunta(m[2]);
          if (!perguntas.get(p.nome)?.opcoes.length) perguntas.set(p.nome, p);
        }
      }
    } else if (Array.isArray(x)) x.forEach(percorrer);
    else if (x && typeof x === "object") Object.values(x).forEach(percorrer);
  };
  partes.forEach(percorrer);
  return { perguntas: [...perguntas.values()], usaTitulo };
}
