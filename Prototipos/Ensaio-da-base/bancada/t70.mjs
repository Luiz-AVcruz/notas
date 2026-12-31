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
    // O que tem de sair letra por letra, esteja onde estiver.
    literais = [],
    literal = (escrito) => {
      literais.push(escrito);
      return escrito;
    },
    url = () =>
      literal(
        `https://ex.org/${um([m, m, m, () => `${m()}?a=${m()}&b=${m()}`, () => `Jo%C3%A3o/${m()}`, () => `${m()}#${m()}`, () => `a-b.c/${m()}`])()}`,
      ),
    codigo = () => {
      const [a, b] = [m(), m()];
      // Sem o espaço, um endereço antes dele o levaria junto.
      return ` \`${literal(
        um([
          a,
          `${a} ${b}`,
          `${a}<br>${b}`,
          `<br />${a}`,
          `<b>${a}</b>`,
          `${a}<!-- ${b} -->`,
          `${a}  ${b}`,
          `${a}\\${b}`,
          `**${a}**${b}`,
          `[[${a}]]`,
          `&lt;${a}`,
          `100%${a}%20`,
          `</details>${a}`,
          `</summary>${a}`,
          `https://ex.org/${a}_${b}_`,
        ]),
      )}\``;
    },
    semNome = () => um(["", " ", "  ", "<br>", "**", "&nbsp;"]),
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
          codigo,
          codigo,
          () => `[${trecho(n + 1)}](${url()})`,
          () => `[${trecho(n + 1)}](${url()} "${palavras()}")`,
          () => `[${trecho(n + 1)}](${m()}.md)`,
          () => `[${semNome()}](${url()})`,
          () => `![${semNome()}](${url()})`,
          () => `${um(["", "!"])}[${semNome()}][${um(nomes)}]`,
          () => `${um(["", "!"])}[[Nota ${m()}]]`,
          () => `[[Nota ${m()}|${trecho(9)}]]`,
          () => `[[Nota ${m()}#${m()}|${m()}]]`,
          () => `![[Som ${m()}${um(["", "|300", "|legenda", "#t=5"])}]]`,
          () => `[![[Som ${m()}]]](${url()})`,
          () => `[[[Nota ${m()}]]][${um(nomes)}]`,
          () => `\\<details>${m()}`,
          () => `\\\`${m()}`,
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
      () => {
        const cerca = um(["```", "~~~"]);
        return `${cerca}\n${m()}:\n${literal(`    <br>${m()} = \\${m()}`)}\n${cerca}`;
      },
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
      // Sem linha em branco, o leitor entrega tudo de uma vez.
      () =>
        `${um(["", `${trecho()} `])}<details${um(["", " open"])}>${um(["", "\n"])}${um(["", `<summary>${trecho()}</summary>`])}${(n < 2 ? bloco(n + 1) : linha()).replace(/\n+/g, "\n").replace(/^(```|~~~|>)?/, (cerca = "") => (cerca ? "\n" : um(["", "\n"])) + cerca)}\n</details>${um(["", ` ${trecho()}`])}`,
      () => `<div>\n${linha()}\n</div>`,
      () => `    ${m()}`,
      () => `%%${m()}%%`,
    ])();
  const textos = (quantos, n = 0) =>
    Array.from({ length: quantos }, () => bloco(n)).join(um(["\n\n", "\n"]));
  return { textos, azar, literais };
}

const achar = (soLink) => (alvo) =>
  /^existe$/i.test(alvo)
    ? { nota: "aula", titulo: "Existe", ...(soLink ? { soLink } : {}) }
    : alvo === "Som"
      ? { material: "lfo" }
      : /^nota m\d+q\d+z$/i.test(alvo)
        ? { nota: alvo.slice(5), titulo: alvo, ...(soLink ? { soLink } : {}) }
        : /^som m\d+q\d+z$/i.test(alvo) && !soLink
          ? { material: alvo.slice(4) }
          : null;
/** As letras de um endereço ou de um código, no mesmo jeito dos dois lados. */
const normal = (s) => {
  const t = s
    .replaceAll("&lt;", "<")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&");
  return t.replace(/(?:%[0-9a-f]{2})+/gi, (x) => {
    try {
      return decodeURIComponent(x);
    } catch {
      return x;
    }
  });
};
const folhas = (x) =>
  typeof x === "string"
    ? [x]
    : x && typeof x === "object"
      ? Object.values(x).flatMap(folhas)
      : [];
/** Um texto em três é uma importação, um é colado na nota e um vem da nota rápida. */
function caso(fonte, literais, jeito) {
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
    // Palavras soltas não bastam: endereço e código têm de continuar inteiros.
    escrito = normal(folhas(conteudo).join("")),
    partidos = literais.filter((x) => !escrito.includes(normal(x)));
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
        const { textos, azar, literais } = gerador(semente),
          casos = Array.from({ length: DOCS }, (_, k) => {
            literais.length = 0;
            const fonte = textos(1 + azar(4));
            return caso(
              fonte,
              literais.filter((x) => fonte.includes(x)),
              k % 3,
            );
          });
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
