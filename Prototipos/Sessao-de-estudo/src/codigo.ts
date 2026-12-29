// Código com cores, fórmulas e diagramas. O KaTeX e o Mermaid só são lidos quando uma nota precisa deles, e vêm junto com o Excalidraw.
import { t } from "./idiomas";

/** O nome que se guarda, o que aparece e o que mais se costuma escrever depois de ```. */
export const LINGUAGENS: [id: string, nome: string, outros: string][] = [
  ["bash", "Bash", "sh shell zsh fish console"],
  ["c", "C", "h"],
  ["cpp", "C++", "c++ cc hpp"],
  ["csharp", "C#", "cs c#"],
  ["css", "CSS", "scss less"],
  ["go", "Go", "golang"],
  ["html", "HTML", "xml svg vue"],
  ["java", "Java", "kotlin kt"],
  ["javascript", "JavaScript", "js jsx mjs node"],
  ["json", "JSON", "jsonc"],
  ["lua", "Lua", ""],
  ["mermaid", "Mermaid", "diagrama"],
  ["php", "PHP", ""],
  ["python", "Python", "py"],
  ["ruby", "Ruby", "rb"],
  ["rust", "Rust", "rs"],
  ["sql", "SQL", "postgres mysql sqlite"],
  ["typescript", "TypeScript", "ts tsx"],
  ["yaml", "YAML", "yml toml ini"],
];
/** A linguagem pelo nome ou por um apelido dela. Uma que não está na lista fica como foi escrita. */
export function linguagemDe(escrito: string | null | undefined): string | null {
  const q = escrito?.trim().toLowerCase();
  if (!q) return null;
  return (
    LINGUAGENS.find(
      ([id, , outros]) => id === q || outros.split(" ").includes(q),
    )?.[0] ?? null
  );
}

type Cor = "palavra" | "texto" | "numero" | "comentario" | "nome" | "marca";
export type Pedaco = [de: number, ate: number, cor: Cor];
const lista = (x: string) => new Set(x.split(" "));
const COMUNS =
  "if else for while do switch case default break continue return try catch finally throw new class static public private protected void true false null this super extends implements import package interface enum const int long short float double char boolean byte";
const PALAVRAS: Record<string, Set<string>> = {
  javascript: lista(
    "if else for while do switch case default break continue return try catch finally throw new class static extends import export from as const let var function async await yield of in typeof instanceof delete void true false null undefined this super get set debugger",
  ),
  python: lista(
    "if elif else for while break continue return try except finally raise class def lambda import from as with pass yield async await in is not and or global nonlocal assert del match case True False None self",
  ),
  java: lista(
    `${COMUNS} final abstract synchronized throws instanceof var record sealed fun val when object`,
  ),
  c: lista(
    `${COMUNS} struct union typedef sizeof unsigned signed extern volatile register goto inline auto NULL`,
  ),
  cpp: lista(
    `${COMUNS} struct union typedef sizeof unsigned signed extern volatile auto namespace using template typename virtual override constexpr nullptr operator friend delete noexcept bool`,
  ),
  csharp: lista(
    `${COMUNS} using namespace var string bool object async await get set readonly override virtual abstract sealed foreach in out ref is as record where select from`,
  ),
  go: lista(
    "if else for switch case default break continue return func package import type struct interface map chan go defer select range var const fallthrough goto true false nil string int int64 float64 bool byte rune error",
  ),
  rust: lista(
    "if else for while loop match break continue return fn let mut const static struct enum impl trait use mod pub crate self Self super where async await move ref unsafe dyn as in true false Some None Ok Err",
  ),
  php: lista(
    `${COMUNS} function echo foreach as elseif endif use namespace require include trait fn match array string bool`,
  ),
  ruby: lista(
    "if elsif else unless for while until do end break next return begin rescue ensure raise class module def self yield lambda proc require include attr_accessor true false nil and or not in then case when",
  ),
  lua: lista(
    "if then else elseif end for while repeat until do break return function local true false nil and or not in goto",
  ),
  sql: lista(
    "select from where insert into values update set delete create table alter drop index view join left right inner outer full on as and or not null is in like between group by order having limit offset union all distinct case when then else end primary key foreign references default unique constraint exists begin commit rollback with returning asc desc integer text varchar boolean timestamp",
  ),
  bash: lista(
    "if then else elif fi for while until do done case esac function return in export local readonly source alias unset set echo cd exit sudo",
  ),
};
PALAVRAS.typescript = new Set([
  ...PALAVRAS.javascript,
  ..."type interface enum implements private public protected readonly declare namespace abstract keyof infer is satisfies string number boolean any unknown never".split(
    " ",
  ),
]);
const COM_CERQUILHA = new Set(["python", "ruby", "bash", "yaml", "php"]);
/** Um leitor só, com o que muda de uma linguagem para outra. Serve para ler melhor, e não para conferir o código. */
export function colorir(codigo: string, linguagem: string | null): Pedaco[] {
  if (!linguagem || linguagem === "mermaid" || codigo.length > 60000) return [];
  const saida: Pedaco[] = [],
    pintarTrecho = (
      m: RegExpMatchArray,
      cor: Cor,
      desde = 0,
      letras = m[0].length - desde,
    ) => {
      if (letras > 0)
        saida.push([m.index! + desde, m.index! + desde + letras, cor]);
    };
  if (linguagem === "html") {
    for (const m of codigo.matchAll(
      /<!--[\s\S]*?(?:-->|$)|<\/?([\w:-]+)|([\w:@.-]+)(?==["'{])|"[^"\n]*"|'[^'\n]*'|&\w+;/g,
    ))
      pintarTrecho(
        m,
        m[0].startsWith("<!--")
          ? "comentario"
          : m[1]
            ? "palavra"
            : m[2]
              ? "nome"
              : "texto",
        m[1] ? m[0].length - m[1].length : 0,
      );
    return saida;
  }
  if (linguagem === "css") {
    for (const m of codigo.matchAll(
      /\/\*[\s\S]*?(?:\*\/|$)|"[^"\n]*"|'[^'\n]*'|@[\w-]+|#[0-9a-fA-F]{3,8}\b|(--?[\w-]+|[\w-]+)(?=\s*:[^:{]*[;}\n])|\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|fr|deg)?/g,
    ))
      pintarTrecho(
        m,
        m[0].startsWith("/*")
          ? "comentario"
          : /^["']/.test(m[0])
            ? "texto"
            : m[0][0] === "@"
              ? "palavra"
              : m[1]
                ? "nome"
                : "numero",
      );
    return saida;
  }
  if (linguagem === "yaml") {
    for (const m of codigo.matchAll(
      /(?:^|(?<=\s))#.*|"(?:\\.|[^"\\\n])*"|'[^'\n]*'|^[ \t-]*([\w./-]+)(?=\s*[:=])|^\[.*\]$|\b(?:true|false|null|yes|no)\b|\b\d+(?:\.\d+)?\b/gm,
    ))
      pintarTrecho(
        m,
        /^#/.test(m[0])
          ? "comentario"
          : /^["']/.test(m[0])
            ? "texto"
            : m[1]
              ? "nome"
              : /^\d/.test(m[0])
                ? "numero"
                : "palavra",
        m[1] ? m[0].length - m[1].length : 0,
      );
    return saida;
  }
  const palavras = PALAVRAS[linguagem],
    semCaso = linguagem === "sql",
    cerquilha = COM_CERQUILHA.has(linguagem),
    traco = linguagem === "sql" || linguagem === "lua";
  const comentario = [
    cerquilha ? "(?:^|(?<=\\s))#.*" : "",
    traco ? "--.*" : "",
    (!cerquilha && !traco) || linguagem === "php"
      ? "\\/\\/.*|\\/\\*[\\s\\S]*?(?:\\*\\/|$)"
      : "",
  ]
    .filter(Boolean)
    .join("|");
  const tudo = new RegExp(
    `(${comentario})|("""[\\s\\S]*?(?:"""|$)|\`(?:\\\\[\\s\\S]|[^\`\\\\])*\`?|"(?:\\\\.|[^"\\\\\\n])*"?|'(?:\\\\.|[^'\\\\\\n])*'?)|(\\b\\d[\\w.]*)|([\\p{L}_$][\\p{L}\\p{N}_$]*)(\\s*\\()?`,
    "gmu",
  );
  for (const m of codigo.matchAll(tudo)) {
    if (m[1]) pintarTrecho(m, "comentario");
    else if (m[2])
      pintarTrecho(
        m,
        linguagem === "json" &&
          /^\s*:/.test(
            codigo.slice(m.index + m[0].length, m.index + m[0].length + 8),
          )
          ? "nome"
          : "texto",
      );
    else if (m[3]) pintarTrecho(m, "numero");
    else if (m[4]) {
      if (
        palavras?.has(semCaso ? m[4].toLowerCase() : m[4]) ||
        (linguagem === "json" && /^(true|false|null)$/.test(m[4]))
      )
        pintarTrecho(m, "palavra", 0, m[4].length);
      else if (m[5]) pintarTrecho(m, "marca", 0, m[4].length);
    }
  }
  return saida;
}

// ---------- fórmulas ----------
type Katex = typeof import("katex").default;
let katex: Katex | null = null,
  carregandoKatex: Promise<Katex> | null = null;
const carregarKatex = () =>
  (carregandoKatex ??= Promise.all([
    import("katex"),
    import("katex/dist/katex.min.css"),
  ]).then(([m]) => (katex = m.default)));
/** Desenha já, se der. Na primeira vez, o LaTeX aparece como foi escrito até o KaTeX chegar. */
export function desenharFormula(
  em: HTMLElement,
  tex: string,
  bloco: boolean,
): void {
  em.classList.remove("com-erro");
  em.removeAttribute("title");
  if (!tex.trim()) {
    em.textContent = t("Fórmula vazia");
    return;
  }
  if (!katex) {
    em.textContent = tex;
    em.dataset.espera = tex;
    void carregarKatex().then(
      () => {
        if (em.dataset.espera === tex) desenharFormula(em, tex, bloco);
      },
      () => {},
    );
    return;
  }
  delete em.dataset.espera;
  try {
    katex.render(tex, em, {
      displayMode: bloco,
      throwOnError: true,
      strict: "ignore",
      output: "htmlAndMathml",
    });
  } catch (e) {
    em.textContent = tex;
    em.classList.add("com-erro");
    em.title = String((e as Error).message ?? e).replace(
      /^KaTeX parse error: /,
      "",
    );
  }
}

// ---------- diagramas ----------
let contadorDeDiagramas = 0,
  filaDeDiagramas: Promise<unknown> = Promise.resolve();
/** Um de cada vez: o Mermaid guarda o tema numa configuração só. */
export function desenharDiagrama(
  codigo: string,
  escuro: boolean,
): Promise<string> {
  const pronto = filaDeDiagramas.then(async () => {
    const { default: mermaid } = await import("mermaid");
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      theme: escuro ? "dark" : "neutral",
      fontFamily:
        getComputedStyle(document.documentElement).getPropertyValue("--ui") ||
        "sans-serif",
    });
    return (await mermaid.render(`diagrama-${++contadorDeDiagramas}`, codigo))
      .svg;
  });
  filaDeDiagramas = pronto.catch(() => {});
  return pronto;
}
