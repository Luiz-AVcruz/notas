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
    literal = (escrito, tipo = "endereço") => {
      literais.push({ escrito, tipo });
      return escrito;
    },
    // O que o Markdown lê de outro jeito no começo da linha. Dentro de uma fórmula ou de um código, é só texto.
    sinal = () =>
      um([
        "",
        ...["> ", ">", ">= ", ">> ", "> > ", "- ", "+ ", "* ", "# ", "1. "],
        ...["1) ", "[ ] ", "= ", "~", "&gt; ", "< "],
      ]),
    url = () =>
      literal(
        `https://ex.org/${um([m, m, m, () => `${m()}?a=${m()}&b=${m()}`, () => `Jo%C3%A3o/${m()}`, () => `${m()}#${m()}`, () => `a-b.c/${m()}`, () => `~${m()}/${m()}`, () => `${m()}_${m()}_${m()}`, () => `${m()}*${m()}`])()}`,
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
          `${a} &amp; ${b}`,
          `${a} @hoje`,
          `${sinal()}${a}`,
        ]),
        "código",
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
          () => {
            const riscado = trecho(n + 1);
            // "~~~~" no começo da linha abriria um bloco de código.
            return riscado.startsWith("~") ? riscado : `~~${riscado}~~`;
          },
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
          () => "@hoje",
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
          () => ` $${literal(`${m()}_{a} @hoje \\\\ ${m()}`, "código")}$ `,
          () => ` $$${literal(`${m()}_{b} \\\\ ${m()}`, "código")}$$ `,
          () => ` $${literal(`${sinal()}${m()}`, "código")}$ `,
          () => ` $$${literal(`${sinal()}${m()}`, "código")}$$ `,
          () =>
            ` $$${literal(`${sinal()}${m()}`, "código")}\n${literal(`${sinal()}${m()}`, "código")}$$ `,
          () => ` [[${literal(`${m()} @hoje`, "código")}]]`,
          () => `<${url()}>`,
          () => url(),
          () => `${m()}[^1]`,
          () => `\\*${m()}\\*`,
          () => `~${m()}`,
          () =>
            ` \`${literal(m(), "código")}\n${literal(`${sinal()}${m()}`, "código")}\` `,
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
      // O Obsidian recua com Tab.
      recuo = um(["   ", "\t"]);
    // Um item também pode começar pelo bloco.
    if (n < 2 && !azar(8)) {
      const [primeira, ...resto] = cercado().split("\n");
      return [`${sinal} ${primeira}`, ...resto.map((l) => recuo + l)].join(
        "\n",
      );
    }
    const dentro = n < 2 && !azar(3) ? `\n${recuar(bloco(n + 1), recuo)}` : "";
    return `${sinal} ${tarefa}${linha().replaceAll("\n", "\n  ")}${dentro}`;
  };
  /** Um bloco de código, com o que costuma confundir a leitura. */
  const cercado = () => {
    const cerca = um(["```", "~~~", "~~~~", "````"]),
      meio = um([
        `    <br>${m()} = \\${m()}`,
        `${m()} &amp;`,
        "",
        "\n",
        `  @hoje ${m()}`,
        "</details>",
        `\t${m()}\t${m()}`,
        cerca.length > 3 ? cerca.slice(1) : "x",
        `${sinal()}${m()}\n${sinal()}${m()}`,
      ]);
    return `${cerca}\n${literal(`${m()}:\n${meio}\n${m()}`, "bloco")}\n${cerca}`;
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
      cercado,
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
      () =>
        `$$\n${literal(`${sinal()}${m()} &= @hoje \\\\\n${um(["", "<br>"])}\n${m()}`, "bloco")}\n$$`,
      () => "---",
      () => `${palavras()}\n===`,
      () => {
        const nome = trecho(2),
          corpo = n < 2 ? bloco(n + 1) : linha();
        return `<details${um(["", " open"])}>\n<summary>${nome}</summary>\n\n${corpo}\n\n</details>`;
      },
      // Sem linha em branco, o leitor entrega tudo de uma vez.
      () =>
        `${um(["", `${trecho()} `])}<details${um(["", " open"])}>${um(["", "\n"])}${um(["", `<summary>${trecho()}</summary>`])}${(n < 2 ? bloco(n + 1) : linha()).replace(azar(2) ? /\n+/g : /$^/, "\n").replace(/^/, (_, __, corpo) => (/^m\d/.test(corpo) ? um(["", "\n"]) : "\n"))}\n</details>${um(["", ` ${trecho()}`])}`,
      () => `<div>\n${linha()}\n</div>`,
      () => `    ${m()}`,
      // Abaixo de uma lista ou de um parágrafo, quatro espaços ainda são texto. Um título encerra os dois.
      () =>
        `##### ${m()}\n\n${recuar(literal(`${sinal()}${m()} @hoje\n${um(["", "  <br>", "x &amp; y", "> x"])}\n${m()}`, "recuado"), "    ")}\n`,
      () => `%%${m()}%%`,
    ])();
  /** Um bloco com as mesmas letras de algo já escrito. Se aquilo sair diferente, este não pode passar por ele. */
  const parecido = () => {
    const de = azar(literais.length),
      igual =
        literais
          .slice(de, de + 1 + azar(2))
          .map(({ escrito }) => escrito)
          .join("\n") + um(["", "0", ` ${m()}`]);
    const blocos = [`\`\`\`\`\`\n${igual}\n\`\`\`\`\``, `$$\n${igual}\n$$`];
    // Uma linha vazia ou uma cerca encerram a frase.
    if (/^\s*(?:$|```|~~~)/m.test(igual)) return um(blocos);
    return um([...blocos, `${m()} $$${igual}$$`, `${m()} \`${igual}\``]);
  };
  const textos = (quantos, n = 0) => {
    const blocos = Array.from({ length: quantos }, () => bloco(n)).join(
      um(["\n\n", "\n"]),
    );
    if (n || !literais.length || azar(3)) return blocos;
    return azar(2)
      ? `${blocos}\n\n${parecido()}`
      : `${parecido()}\n\n${blocos}`;
  };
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
const vezes = (onde, x) => onde.split(x).length - 1;
const folhas = (x) =>
  typeof x === "string"
    ? [x]
    : x && typeof x === "object"
      ? Object.values(x).flatMap(folhas)
      : [];
/** O texto como se lê na página, uma linha para cada parágrafo. */
const linhasDe = (x) => {
  const inline = (p) =>
    p.type === "text"
      ? p.text
      : p.type === "formula"
        ? `\n${p.attrs.tex}\n`
        : p.type === "quebra"
          ? "\n"
          : "";
  if (x?.type === "equacao") return x.attrs.tex.split("\n");
  if (!x?.content) return [""];
  return x.content.some((p) => p.type === "text" || p.type === "formula")
    ? x.content.map(inline).join("").split("\n")
    : x.content.flatMap(linhasDe);
};
/** Um bloco de código que voltou a ser texto pode ter antes de cada linha os sinais da citação ou da lista, e mais nada. */
const temBloco = (linhas, bloco) => {
  const partes = bloco.split("\n");
  return linhas.some((_, i) =>
    partes.every((p, k) => {
      const l = linhas[i + k];
      return l?.endsWith(p) && /^[\s>]*$/.test(l.slice(0, l.length - p.length));
    }),
  );
};
/** Se o que foi escrito ainda está no texto. Numa lista ou citação, cada linha ganha os sinais dela, e alguns blocos mudam o que recebem. Perto de HTML ou de uma lista numerada, quatro espaços podem não ser código. */
const continuaEm = (fonte) => {
  const linhas = fonte.split("\n"),
    duvida = /^[ \t>]*(<\/?[a-z]|\d+[.)] )|<details/im.test(fonte);
  return ({ escrito, tipo }) =>
    tipo === "recuado"
      ? !duvida && temBloco(linhas, escrito)
      : tipo === "bloco"
        ? temBloco(linhas, escrito)
        : fonte.includes(escrito);
};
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
      dia: jeito === 2 ? (x) => x === "hoje" && "2026-01-01" : undefined,
      avisar: (...x) => avisos.push(x),
      achar: achar(jeito === 2),
    });
  } catch (e) {
    erro = String(e);
  }
  const saiu = JSON.stringify(conteudo ?? ""),
    sumiu = [...fonte.matchAll(/m\d+q\d+z/g)]
      .map(([x]) => x)
      .filter((x) => !saiu.includes(x))
      // O sinal que guarda os Tabs durante a leitura não pode ficar na nota.
      .concat(saiu.includes("\uFDD0") ? "sinal de Tab" : []),
    // Palavras soltas não bastam: endereço e código têm de continuar inteiros.
    cru = folhas(conteudo).join(""),
    escrito = normal(cru),
    linhas = linhasDe(conteudo),
    partidos = literais
      .filter(({ escrito: x, tipo }) =>
        tipo === "bloco" || tipo === "recuado"
          ? !temBloco(linhas, x)
          : tipo === "código"
            ? vezes(cru, x) < vezes(fonte, x)
            : vezes(escrito, normal(x)) < vezes(normal(fonte), normal(x)),
      )
      .map((x) => x.escrito);
  return {
    fonte,
    tudo,
    conteudo,
    erro,
    sumiu: [...sumiu, ...partidos].filter(
      (x) =>
        tudo ||
        !avisos.some(
          ([tipo, x2 = ""]) =>
            x2.includes(x) ||
            temBloco(x2.split("\n"), x) ||
            // Um código partido, que já foi avisado, pode abrir uma citação, e o ">" que vem depois é dela.
            (x.startsWith(">") && tipo.endsWith("saiu diferente")),
        ),
    ),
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
            return caso(fonte, literais.filter(continuaEm(fonte)), k % 3);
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
          perdidos = casos.filter((c) => c.sumiu.length);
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
