// A nota como texto em Markdown, no jeito que o Obsidian escreve.
import { t } from "./idiomas";
import { avisarUsuario } from "./acoes";
import { itens, type Valor } from "./acervo";
import { listaEmMarkdown } from "./consulta";
import { nomeDoArquivo } from "./arquivos";
import type { Traco } from "./esquema";
import { gravarAlteradas } from "./documentos";

const MARCAS_DO_MARKDOWN: Record<string, string> = {
  strong: "**",
  em: "*",
  tachado: "~~",
  realce: "==",
};
/** O Obsidian dá a cor pelo tipo do callout. */
const TIPO_DO_DESTAQUE: Record<string, string> = {
  "#1864ab": "note",
  "#2b8a3e": "tip",
  "#f2b705": "warning",
  "#c92a2a": "danger",
  "#1e1e1e": "quote",
};
const nome = (id: string) => itens.get(id)?.titulo ?? t("sem título");
let emTarefa = false;
function linha(partes: any[] = []): string {
  return partes
    .map((f) => {
      if (f.type === "quebra") return "\n";
      if (f.type === "vinculo")
        return `[[${nome(f.attrs.id)}${f.attrs.texto ? `|${f.attrs.texto}` : ""}]]`;
      // Numa tarefa, o jeito do Obsidian de dizer o prazo.
      if (f.type === "data")
        return emTarefa ? `📅 ${f.attrs.dia}` : f.attrs.dia;
      if (f.type === "formula") return `$${f.attrs.tex}$`;
      if (f.type !== "text") return "";
      const marcas = new Map<string, any>(
        (f.marks ?? []).map((m: any) => [m.type, m.attrs]),
      );
      if (marcas.has("code")) return `\`${f.text}\``;
      // O espaço das pontas fica fora dos sinais. Dentro, o Markdown não reconhece a marca.
      const [, a, meio, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(f.text)!;
      if (!meio) return f.text;
      const sinais = Object.keys(MARCAS_DO_MARKDOWN)
        .filter((m) => marcas.has(m))
        .map((m) => MARCAS_DO_MARKDOWN[m]);
      const dito = sinais.join("") + meio + sinais.toReversed().join(""),
        href = marcas.get("link")?.href;
      return a + (href ? `[${dito}](${href})` : dito) + b;
    })
    .join("");
}
const recuar = (texto: string, primeiro: string, resto: string) =>
  texto
    .split("\n")
    .map((l, i) => (i ? (l ? resto + l : resto.trimEnd()) : primeiro + l))
    .join("\n");
/** As listas que se atualizam dependem da nota em que estão. */
let notaExportada = "";
function bloco(no: any): string {
  const dentro = (junta = "\n\n") =>
    (no.content ?? [])
      .map(bloco)
      .filter((x: string) => x !== "")
      .join(junta);
  switch (no.type) {
    case "titulo":
      return `# ${linha(no.content)}`;
    case "heading":
      return `${"#".repeat(no.attrs.level + 1)} ${linha(no.content)}`;
    case "paragraph":
      return linha(no.content);
    case "citacao":
      return recuar(
        `${no.attrs?.cor ? `[!${TIPO_DO_DESTAQUE[no.attrs.cor] ?? "note"}]\n` : ""}${dentro()}`,
        "> ",
        "> ",
      );
    case "code_block":
      return `\`\`\`${no.attrs?.linguagem ?? ""}\n${(no.content ?? []).map((f: any) => f.text).join("")}\n\`\`\``;
    case "interativo":
      return no.attrs.codigo
        ? `\`\`\`\`html\n${no.attrs.codigo}\n\`\`\`\``
        : "";
    case "equacao":
      return `$$\n${no.attrs.tex}\n$$`;
    case "kanban":
      return no.attrs.colunas
        .map((c: any) =>
          [
            `## ${c.nome}`,
            "",
            ...c.cartoes.map(
              (x: any) =>
                `- [ ] ${x.nota ? `[[${nome(x.nota)}]]` : x.texto.replace(/\n/g, "\n      ")}`,
            ),
          ].join("\n"),
        )
        .join("\n\n");
    case "regua":
      return "---";
    case "bullet_list":
    case "ordered_list":
      return no.content
        .map((i: any, k: number) => {
          const sinal =
              no.type === "ordered_list"
                ? `${(no.attrs?.order ?? 1) + k}. `
                : "- ",
            feito = i.attrs?.feito,
            caixa = feito === true ? "[x] " : feito === false ? "[ ] " : "";
          emTarefa = typeof feito === "boolean";
          const dito = i.content
            .map((b: any, j: number) => {
              const s = bloco(b);
              if (!j) emTarefa = false;
              return s;
            })
            .filter((x: string) => x !== "")
            .join("\n");
          return recuar(dito, sinal + caixa, " ".repeat(sinal.length));
        })
        .join("\n");
    case "dobra":
      return `<details${no.attrs.aberta ? " open" : ""}>\n<summary>${linha(no.content[0].content)}</summary>\n\n${no.content
        .slice(1)
        .map(bloco)
        .filter((x: string) => x !== "")
        .join("\n\n")}\n\n</details>`;
    case "tabela":
      return tabela(no);
    case "material": {
      const { youtube, caminho } = itens.get(no.attrs.id)?.conteudo ?? {};
      return youtube
        ? `![${nome(no.attrs.id)}](https://www.youtube.com/watch?v=${youtube})`
        : `![[${caminho ? nomeDoArquivo(caminho) : nome(no.attrs.id)}]]`;
    }
    case "consulta":
      return listaEmMarkdown(no.attrs, notaExportada);
    case "espaco":
      return (no.attrs.tracos ?? [])
        .filter((e: Traco) => e.type === "text")
        .map((e: Traco) => e.text)
        .join("\n");
    default:
      return dentro();
  }
}
/** O Markdown só tem tabela com cabeçalho e uma linha de texto por célula. Sem cabeçalho, ele sai em branco. */
function tabela(no: any): string {
  const grade: string[][] = [],
    lados: string[] = [];
  no.content.forEach((l: any, i: number) => {
    let c = 0;
    for (const cel of l.content ?? []) {
      while (grade[i]?.[c] !== undefined) c++;
      const { colspan = 1, rowspan = 1, alinhar } = cel.attrs ?? {};
      for (let a = 0; a < rowspan; a++)
        for (let b = 0; b < colspan; b++)
          (grade[i + a] ??= [])[c + b] =
            a || b
              ? ""
              : cel.content
                  .map(bloco)
                  .filter((x: string) => x !== "")
                  .join("\n")
                  .trim()
                  .replace(/\n+/g, "<br>")
                  .replace(/\|/g, "\\|");
      if (!i)
        for (let b = 0; b < colspan; b++)
          lados.push(
            alinhar === "center" ? ":-:" : alinhar === "right" ? "--:" : "---",
          );
      c += colspan;
    }
  });
  const semCabecalho = no.content[0].content?.some(
    (c: any) => c.type !== "cabecalho",
  );
  return [...(semCabecalho ? [lados.map(() => "")] : []), ...grade]
    .toSpliced(1, 0, lados)
    .map((l) => `| ${Array.from(l, (x) => x ?? "").join(" | ")} |`)
    .join("\n");
}
const campo = (v: Valor) =>
  Array.isArray(v)
    ? `\n${v.map((x) => `  - ${escapar(x)}`).join("\n")}`
    : ` ${typeof v === "string" ? escapar(v) : v}`;
const escapar = (x: string) =>
  /^[\s\-?:,[\]{}#&*!|>'"%@`]|: | #|^(true|false|null|yes|no|\d[\d.]*)$|\s$|^$/i.test(
    x,
  )
    ? JSON.stringify(x)
    : x;
const propriedadesDe = (nota: string) => {
  const p = Object.entries(itens.get(nota)?.propriedades ?? {});
  return p.length
    ? `---\n${p.map(([k, v]) => `${k}:${campo(v)}`).join("\n")}\n---\n`
    : "";
};
export const paraMarkdown = (conteudo: any, nota = "") => (
  (notaExportada = nota),
  `${propriedadesDe(nota)}${conteudo.content
    .map(bloco)
    .filter((x: string) => x !== "")
    .join("\n\n")}\n`
);

const semMarcas = (x: string) =>
  x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
/** Colado numa nota, é um link para esta. Colado em outro programa, é o título dela. */
export async function copiarLink(id: string) {
  const titulo = itens.get(id)?.titulo || t("Sem título"),
    parte = (tipo: string, x: string) => ({
      [tipo]: new Blob([x], { type: tipo }),
    });
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        ...parte("text/plain", titulo),
        ...parte(
          "text/html",
          `<span data-vinculo="${semMarcas(id)}">${semMarcas(titulo)}</span>`,
        ),
      }),
    ]);
    avisarUsuario(t("Link copiado. Cole em outra nota."));
  } catch {
    avisarUsuario(t("Não foi possível copiar o link."));
  }
}
export async function copiarMarkdown(id: string) {
  gravarAlteradas();
  try {
    await navigator.clipboard.writeText(
      paraMarkdown(itens.get(id)!.conteudo, id),
    );
    avisarUsuario(t("Nota copiada como Markdown."));
  } catch {
    avisarUsuario(t("Não foi possível copiar a nota."));
  }
}
