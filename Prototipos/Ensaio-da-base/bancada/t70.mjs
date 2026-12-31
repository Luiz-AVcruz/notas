// Markdown montado ao acaso: toda nota que sai do conversor tem de abrir no editor, e tudo o que se escreveu tem de continuar nela.
//   SEMENTES=5,6  as sequências; sem isso, 1 a 4
//   DOCS=500      quantos textos em cada uma
import { afirmar, rodar } from "./comum.mjs";
import { converter } from "../../Sessao-de-estudo/trazer/markdown.mjs";

const DOCS = Number(process.env.DOCS ?? 500),
  SEMENTES = (process.env.SEMENTES ?? "1,2,3,4").split(",").map(Number);

function gerador(semente) {
  let s = semente * 2654435761;
  const azar = (n) => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) % n;
    },
    um = (l) => l[azar(l.length)];
  let conta = 0;
  const m = () => `m${semente}q${++conta}z`,
    url = () => `https://ex.org/${m()}`,
    nomes = ["obra", "Aula 1", "x"];
  const palavras = () => Array.from({ length: 1 + azar(2) }, m).join(" ");
  const trecho = (n = 0) =>
    n > 3 || !azar(3)
      ? palavras()
      : um([
          () => `**${trecho(n + 1)}**`,
          () => `__${trecho(n + 1)}__`,
          () => `*${trecho(n + 1)}*`,
          () => `_${trecho(n + 1)}_`,
          () => `~~${trecho(n + 1)}~~`,
          () => `==${trecho(n + 1)}==`,
          () => `\`${palavras()}\``,
          () => `[${trecho(n + 1)}](${url()})`,
          () => `[${trecho(n + 1)}](${url()} "${palavras()}")`,
          () => `[${trecho(n + 1)}](${m()}.md)`,
          () => `[${um(["", " ", "**", "<br>"])}](${url()})`,
          () => `![](${url()})`,
          () => {
            const nome = `${m()}.mp3`;
            return `[${nome}](${um(["", "https://ex.org/"])}${m()}/${nome})`;
          },
          () => `![${palavras()}](${url()})`,
          () => `![${palavras()}](pasta/${m()}.png)`,
          () => `[[${m()}]]`,
          () => `[[${m()}#${palavras()}]]`,
          () => `[[${m()}#${palavras()}|${palavras()}]]`,
          () => `[[Existe]]`,
          () => `[[Existe#${m()}]]`,
          () => `[[Existe#${m()}|${m()}]]`,
          () => `![[${m()}|${m()}]]`,
          () => `![[Existe#${m()}]]`,
          () => `[[Som|${m()}]]`,
          () => "![[Som]]",
          () => `📅 2026-01-0${1 + azar(9)}`,
          () => `[${palavras()}][${um(nomes)}]`,
          () => `[${um(nomes)}]`,
          () => `[${um(nomes)}][]`,
          () => `![${palavras()}][${um(nomes)}]`,
          () => `[${m()}]{${trecho(n + 1)}}`,
          () => `<u>${trecho(n + 1)}</u>`,
          () => `\`<${um(["details", "summary", "br"])}> ${m()}\``,
          () => `<${um(["", "br", "b", "a-"])}${m()}>`,
          () => `<!-- ${m()} -->`,
          () => `$${m()}$`,
          () => `<${url()}>`,
          () => url(),
          () => `${m()}[^1]`,
          () => `\\*${m()}\\*`,
          () => `&lt;${m()}&gt;`,
        ])();
  const linha = () =>
    Array.from({ length: 1 + azar(3) }, () => trecho()).join(
      um([" ", "", " - ", "\n", "  \n"]),
    );
  const recuar = (s, c) =>
    s
      .split("\n")
      .map((l) => c + l)
      .join("\n");
  const celula = () => trecho(2).replaceAll("\n", " ").replaceAll("|", "\\|");
  const itemDaLista = (k, n) => {
    const sinal = um(["-", "*", `${k + 1}.`, `${k + 3})`]),
      tarefa = um(["", "", "[ ] ", "[x] "]),
      dentro = n < 2 && !azar(3) ? `\n${recuar(bloco(n + 1), "   ")}` : "";
    return `${sinal} ${tarefa}${linha().replaceAll("\n", "\n  ")}${dentro}`;
  };
  const bloco = (n = 0) =>
    um([
      linha,
      linha,
      () => `${"#".repeat(1 + azar(6))} ${linha()}`,
      () =>
        Array.from({ length: 1 + azar(3) }, (_, k) => itemDaLista(k, n)).join(
          "\n",
        ),
      () => recuar(n < 2 ? textos(1 + azar(2), n + 1) : linha(), "> "),
      () => {
        const tipo = um(["info", "tip", "quote"]),
          nome = linha().replaceAll("\n", " ");
        return `> [!${tipo}]${um(["", "-", "+"])} ${nome}\n${recuar(n < 2 ? bloco(n + 1) : linha(), "> ")}`;
      },
      () => `\`\`\`${um(["", "js", "python"])}\n${palavras()}\n\`\`\``,
      () =>
        [
          `| ${celula()} | ${celula()} |`,
          "|---|:-:|",
          `| ${celula()} | ${celula()} |${um(["", ` ${m()} |`])}`,
          `| ${celula()} |`,
        ].join("\n"),
      () => `[${um(nomes)}]: ${um([url, m])()}${um(["", ` "${m()}"`])}`,
      () => `[^1]: ${linha()}`,
      () => `$$\n${m()}\n$$`,
      () => "---",
      () => `${palavras()}\n===`,
      () => {
        const nome = trecho(2),
          corpo = n < 2 ? bloco(n + 1) : linha();
        return `<details${um(["", " open"])}>\n<summary>${nome}</summary>\n\n${corpo}\n\n</details>`;
      },
      () => `<div>\n${linha()}\n</div>`,
      () => `    ${m()}`,
      () => `%%${m()}%%`,
    ])();
  const textos = (quantos, n = 0) =>
    Array.from({ length: quantos }, () => bloco(n)).join(um(["\n\n", "\n"]));
  return { textos, azar };
}

const achar = (soLink) => (alvo) =>
  /^existe$/i.test(alvo)
    ? { nota: "aula", titulo: "Existe", ...(soLink ? { soLink } : {}) }
    : alvo === "Som"
      ? { material: "lfo" }
      : null;
/** Um texto em três é uma importação, um é colado na nota e um vem da nota rápida. */
function caso(fonte, jeito) {
  const avisos = [],
    tudo = jeito > 0;
  let conteudo, erro;
  try {
    conteudo = converter(fonte, {
      titulo: "T",
      tudo,
      semPropriedades: jeito === 2,
      avisar: (o) => avisos.push(o),
      achar: achar(jeito === 2),
    });
  } catch (e) {
    erro = String(e);
  }
  const saiu = JSON.stringify(conteudo ?? ""),
    sumiu = [...fonte.matchAll(/m\d+q\d+z/g)]
      .map(([x]) => x)
      .filter((x) => !saiu.includes(x)),
    // Palavras soltas não bastam: o endereço tem de continuar inteiro.
    partidos = [
      ...fonte.matchAll(/https:\/\/ex\.org\/m\d+q\d+z(?:\/m\d+q\d+z\.mp3)?/g),
    ]
      .map(([x]) => x)
      .filter((x) => !saiu.includes(x));
  return {
    fonte,
    tudo,
    conteudo,
    erro,
    sumiu: [...sumiu, ...partidos],
    avisos,
  };
}
/** Os três menores, que são os mais fáceis de entender. */
const menores = (l) =>
  JSON.stringify(
    l
      .toSorted((a, b) => a.fonte.length - b.fonte.length)
      .slice(0, 3)
      .map(({ fonte, tudo, por, sumiu }) => ({ fonte, tudo, por, sumiu })),
  );

await rodar(
  Object.fromEntries(
    SEMENTES.map((semente) => [
      `textos${semente}`,
      async (n) => {
        const { textos, azar } = gerador(semente),
          casos = Array.from({ length: DOCS }, (_, k) =>
            caso(textos(1 + azar(4)), k % 3),
          );
        const recusas = await n.ev(
          `const nota = [...notas.acervo.itens.values()].find((i) => i.tipo === "nota"),
            { schema } = notas.documentos.notaAberta(nota.id).mestre;
          return ${JSON.stringify(casos.map((c) => c.conteudo ?? null))}.map((c) => {
            try { schema.nodeFromJSON(c).check(); return "" } catch (e) { return String(e) }
          })`,
          20000,
        );
        const naoAbrem = casos
            .map((c, k) => ({ ...c, por: c.erro ?? recusas[k] }))
            .filter((c) => c.por),
          perdidos = casos.filter(
            (c) => c.sumiu.length && (c.tudo || !c.avisos.length),
          );
        afirmar(
          !naoAbrem.length,
          `toda nota convertida abre, em ${DOCS} textos`,
          `${naoAbrem.length}: ${menores(naoAbrem)}`,
        );
        afirmar(
          !perdidos.length,
          `nada do que se escreveu some sem aviso, em ${DOCS} textos`,
          `${perdidos.length}: ${menores(perdidos)}`,
        );
      },
    ]),
  ),
);
