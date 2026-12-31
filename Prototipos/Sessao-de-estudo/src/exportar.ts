// A nota como texto em Markdown, no jeito que o Obsidian escreve.
import { t } from "./idiomas";
import { avisarUsuario } from "./acoes";
import {
  acharTrecho,
  ehPagina,
  itens,
  rotuloDoLink,
  type Valor,
} from "./acervo";
import { listaEmMarkdown } from "./consulta";
import { nomeDoArquivo } from "./arquivos";
import type { Traco } from "./esquema";
import { caminhoDoTitulo, gravarAlteradas } from "./documentos";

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
/** O que a nota tem e o Markdown não consegue dizer. */
const perdas = new Set<string>();
/** Um sinal que a pessoa escreveu como letra continua letra quando o texto é lido de volta. Os endereços ficam como estão. */
const literal = (s: string, noComeco = false, emLink = false) =>
  s
    .split(/(https?:\/\/\S+)/)
    .map((x, i) => {
      if (i % 2) return x;
      const y = x
        .replace(
          /\\(?=[!-/:-@[-`{-~]|$)|`|\*(?=\S)|(?<=\S)\*|(?<![\p{L}\p{N}])_(?=\S)|(?<=\S)_(?![\p{L}\p{N}])|~|<(?=[a-z/!?])|&(?=#?\w+;)|\$(?=\S)|\[(?=\[|\^|[^\]\n]*\][({:])/giu,
          "\\$&",
        )
        .replace(/={2,}/g, (m) => "\\=".repeat(m.length));
      return emLink ? y.replace(/(?<!\\)[[\]]/g, "\\$&") : y;
    })
    .join("")
    .replace(noComeco ? /^(\s*)(\d+)(?=[.)](\s|$))/ : /$^/, "$1$2\\")
    .replace(
      noComeco ? /^\s*(?=#{1,6}(\s|$)|[-+](\s|$)|>|-{3,}|\[[ x]\]\s)/i : /$^/,
      "$&\\",
    );
/** O maior trecho seguido de crases que há no texto. */
const crases = (s: string) =>
  Math.max(0, ...(s.match(/`+/g) ?? []).map((x) => x.length));
const cercar = (s: string, linguagem = "", menor = 3) => {
  const cerca = "`".repeat(Math.max(menor, crases(s) + 1));
  return `${cerca}${linguagem}\n${s}\n${cerca}`;
};
function codigoNaLinha(s: string) {
  const cerca = "`".repeat(crases(s) + 1),
    folga = /^`|`$/.test(s) ? " " : "";
  return cerca + folga + s + folga + cerca;
}
/** O Obsidian só acha um trecho pelo título. Os outros levam à nota, com o que o link mostra. */
function link({ id, texto, trecho }: any) {
  if (itens.get(id)?.tipo === "pdf")
    return `[[${nome(id)}.pdf${trecho ? `#page=${trecho}` : ""}|${(texto ?? rotuloDoLink({ id, trecho })).replace(/[|[\]]+/g, " ")}]]`;
  const lugar = trecho ? acharTrecho(id, trecho) : undefined,
    caminho = lugar?.titulo ? caminhoDoTitulo(lugar.nota, lugar.pos) : null,
    secao = caminho?.escrito;
  if (caminho && !caminho.certo)
    perdas.add(t("a diferença entre títulos iguais na mesma seção"));
  const dito = texto ?? (lugar && !secao ? rotuloDoLink({ id, trecho }) : "");
  return `[[${nome(lugar?.nota ?? id)}${secao ? `#${secao}` : ""}${dito ? `|${dito.replace(/[|[\]]+/g, " ")}` : ""}]]`;
}
let emTarefa = false;
function linha(partes: any[] = []): string {
  return partes
    .map((f, k) => {
      if (f.type === "quebra") return "\n";
      if (f.type === "vinculo") return link(f.attrs);
      // Numa tarefa, o jeito do Obsidian de dizer o prazo.
      if (f.type === "data")
        return emTarefa ? `📅 ${f.attrs.dia}` : f.attrs.dia;
      if (f.type === "formula") return `$${f.attrs.tex}$`;
      if (f.type !== "text") return "";
      const marcas = new Map<string, any>(
        (f.marks ?? []).map((m: any) => [m.type, m.attrs]),
      );
      if (marcas.has("cor")) perdas.add(t("a cor do texto"));
      if (marcas.has("risco")) perdas.add(t("os desenhos"));
      if (marcas.has("momento")) perdas.add(t("as ligações com o áudio"));
      // O espaço das pontas fica fora dos sinais. Dentro, o Markdown não reconhece a marca.
      const [, a, meio, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(f.text)!;
      if (!meio) return f.text;
      const sinais = Object.keys(MARCAS_DO_MARKDOWN)
        .filter((m) => marcas.has(m))
        .map((m) => MARCAS_DO_MARKDOWN[m]);
      const href = marcas.get("link")?.href,
        letras = marcas.has("code")
          ? codigoNaLinha(meio)
          : literal(
              meio,
              !sinais.length &&
                !href &&
                (!k || partes[k - 1].type === "quebra"),
              !!href,
            ),
        dito = sinais.join("") + letras + sinais.toReversed().join("");
      return (
        a +
        (href
          ? `[${dito}](${/[\s()<>]/.test(href) ? `<${href.replace(/[<>]/g, encodeURIComponent)}>` : href})`
          : dito) +
        b
      );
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
  if (
    no.attrs?.tracos?.some(
      (e: Traco) => no.type !== "espaco" || e.type !== "text",
    )
  )
    perdas.add(t("os desenhos"));
  if (no.attrs?.momentos?.length) perdas.add(t("as ligações com o áudio"));
  const dentro = (junta = "\n\n") =>
    (no.content ?? [])
      .map(bloco)
      .filter((x: string) => x !== "")
      .join(junta);
  switch (no.type) {
    case "titulo":
      return `# ${linha(no.content).replace(/\n/g, " ")}`;
    case "heading":
      return `${"#".repeat(no.attrs.level + 1)} ${linha(no.content).replace(/\n/g, " ")}`;
    case "paragraph":
      return linha(no.content);
    case "citacao":
      return recuar(
        `${no.attrs?.cor ? `[!${TIPO_DO_DESTAQUE[no.attrs.cor] ?? "note"}]\n` : ""}${dentro()}`,
        "> ",
        "> ",
      );
    case "code_block":
      return cercar(
        (no.content ?? []).map((f: any) => f.text).join(""),
        no.attrs?.linguagem ?? "",
      );
    case "interativo":
      return no.attrs.codigo ? cercar(no.attrs.codigo, "html", 4) : "";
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
                `- [ ] ${x.nota ? `[[${nome(x.nota)}]]` : literal(x.texto).replace(/\n/g, "\n      ")}`,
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
      const item = itens.get(no.attrs.id),
        { youtube, caminho } = item?.conteudo ?? {};
      if (item && !youtube && !ehPagina(item))
        perdas.add(t("os arquivos, dos quais vai só o nome"));
      return youtube
        ? `![${nome(no.attrs.id)}](https://www.youtube.com/watch?v=${youtube})`
        : `![[${caminho ? nomeDoArquivo(caminho) : nome(no.attrs.id)}]]`;
    }
    case "consulta":
      perdas.add(t("a atualização das listas"));
      return listaEmMarkdown(no.attrs, notaExportada);
    case "espaco":
      return (no.attrs.tracos ?? [])
        .filter((e: Traco) => e.type === "text")
        .map((e: Traco) =>
          String(e.text)
            .split("\n")
            .map((l) => literal(l, true))
            .join("\n"),
        )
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
      if (colspan > 1 || rowspan > 1) perdas.add(t("as células mescladas"));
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
                  .replace(/(?<!\\)\|/g, "\\|");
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
/** O que ficou de fora na última vez, para avisar. */
export const perdasDoMarkdown = () => [...perdas];
export const paraMarkdown = (conteudo: any, nota = "") => (
  perdas.clear(),
  (notaExportada = nota),
  `${propriedadesDe(nota)}${conteudo.content
    .map(bloco)
    .filter((x: string) => x !== "")
    .join("\n\n")}\n`
);

const semMarcas = (x: string) =>
  x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const copiar = async (tipos: Record<string, string>, pronto: string) => {
  try {
    await navigator.clipboard.write([
      new ClipboardItem(
        Object.fromEntries(
          Object.entries(tipos).map(([type, x]) => [
            type,
            new Blob([x], { type }),
          ]),
        ),
      ),
    ]);
    avisarUsuario(pronto);
  } catch {
    avisarUsuario(t("Não foi possível copiar o link."));
  }
};
const htmlDoLink = (id: string, trecho?: string) =>
  `<span data-vinculo="${semMarcas(id)}"${trecho ? ` data-trecho="${semMarcas(trecho)}"` : ""}>${semMarcas(rotuloDoLink({ id, trecho }))}</span>`;
/** O que se escolheu num PDF, como citação, com o link da página de onde saiu. */
export const copiarTrechoDoPdf = (
  id: string,
  paragrafos: string[],
  pagina: number,
) =>
  copiar(
    {
      "text/plain": `${paragrafos.join("\n\n")}\n\n${rotuloDoLink({ id, trecho: String(pagina) })}`,
      "text/html": `<blockquote>${paragrafos.map((p) => `<p>${semMarcas(p)}</p>`).join("")}<p>${htmlDoLink(id, String(pagina))}</p></blockquote>`,
    },
    t("Citação copiada. Cole numa nota."),
  );
/** Colado numa nota, é um link para esta ou para um trecho dela. Colado em outro programa, é o que o link mostra. */
export const copiarLink = (id: string, trecho?: string) =>
  copiar(
    {
      "text/plain": rotuloDoLink({ id, trecho }) || t("Sem título"),
      "text/html": htmlDoLink(id, trecho),
    },
    t("Link copiado. Cole em outra nota."),
  );
export async function copiarMarkdown(id: string) {
  gravarAlteradas();
  try {
    await navigator.clipboard.writeText(
      paraMarkdown(itens.get(id)!.conteudo, id),
    );
    avisarUsuario(
      perdas.size
        ? t(
            "Nota copiada como Markdown. O que não vai junto: {0}.",
            [...perdas].join(", "),
          )
        : t("Nota copiada como Markdown."),
    );
  } catch {
    avisarUsuario(t("Não foi possível copiar a nota."));
  }
}
