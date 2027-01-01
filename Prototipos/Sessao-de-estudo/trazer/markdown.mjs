// Converte notas do Obsidian em notas do Notas. Não corrige nem reescreve nada: o que não tem lugar aqui vira texto, e "avisos" conta o quê.
import { Marked } from "marked";

const LARGURA = 632; // a coluna de texto da página
export const novoId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) =>
    (n % 36).toString(36),
  ).join("");

// ---------- o que só o Obsidian escreve ----------
/** O nível escrito no Markdown. A nota só tem três, e dois títulos de níveis diferentes podem ficar no mesmo. Não vai para o arquivo. */
export const NIVEL = Symbol("nível");
/** Acha um título pelo caminho dele, como em [[Nota#Unidade#Resumo]]: cada parte fica dentro da anterior. Devolve a posição na lista, ou -1. */
export function acharPorCaminho(titulos, partes) {
  const procurar = (de, ate, k, acima) => {
    for (let i = de; i < ate; i++) {
      const { nivel, texto } = titulos[i];
      if (texto !== partes[k] || nivel <= acima) continue;
      if (k === partes.length - 1) return i;
      let fim = i + 1;
      while (fim < ate && titulos[fim].nivel > nivel) fim++;
      const achado = procurar(i + 1, fim, k + 1, nivel);
      if (achado >= 0) return achado;
    }
    return -1;
  };
  return partes.length ? procurar(0, titulos.length, 0, 0) : -1;
}
/** O que pode vir antes de um bloco: recuo, citação, item de lista e caixa de tarefa. */
const PREFIXO = /(?:[ \t>]|(?:[-*+]|\d{1,9}[.)])[ \t]|\[[ xX]\][ \t])*/.source;
const CERCA = new RegExp(`^(${PREFIXO})(\`{3,}(?=[^\`]*$)|~{3,}|\\$\\$)`);
const fechaCerca = (l, cerca) =>
  cerca === "$$"
    ? l.includes(cerca)
    : new RegExp(`^[ \\t>]*${cerca}[\`~]*[ \\t]*$`).test(l);
/** Quantas letras de recuo um começo de linha ocupa. O leitor conta quatro para cada Tab. */
const largura = (s) => s.replaceAll("\t", "    ").length;
/** O recuo do que há num bloco que começa depois disto. A caixa de uma tarefa já é parte do que há no item. */
const recuoDoBloco = (antes) => largura(antes.replace(/\[[ xX]\][ \t]/g, ""));
/** Separa o que é recuo ou citação, até esta largura, do que é do bloco. */
function partirRecuo(l, dentro) {
  let k = 0;
  for (let largo = 0; largo < dentro && /[ \t>]/.test(l[k] ?? ""); k++)
    largo += largura(l[k]);
  return [l.slice(0, k), l.slice(k)];
}
/** Tira de uma linha só o que é das listas e das citações em que o bloco começou, que é o que há antes dele. Um ">" a mais é do bloco, como em "> 90". */
function semRecipiente(l, antes) {
  const partes = antes.replace(/\[[ xX]\][ \t]/g, "").split(">");
  for (const [k, s] of partes.entries()) {
    // Depois de um ">", o primeiro espaço é dele.
    const dentro = Math.max(k && 1, largura(s));
    for (let largo = 0; largo < dentro && /^[ \t]/.test(l); l = l.slice(1))
      largo += largura(l[0]);
    if (k === partes.length - 1) break;
    const sinal = /^[ \t]*>/.exec(l)?.[0];
    if (!sinal) break;
    l = l.slice(sinal.length);
  }
  return l;
}
/** Dentro de uma lista, o leitor troca cada Tab por quatro espaços. Os do código são guardados com este sinal, que não aparece em texto nenhum, e voltam depois da leitura. */
const TAB = "\uFDD0";
const comTabs = (s) => s.replaceAll(TAB, "\t");
/** Faz isso em tudo que o leitor separou. */
function devolverTabs(x) {
  for (const [k, v] of Object.entries(x))
    if (typeof v === "string") x[k] = comTabs(v);
    else if (v && typeof v === "object") devolverTabs(v);
}
/** Uma fórmula na frase, com um ou dois sinais. Uma crase no meio é de um código ali perto, como em "$a e `$b`". */
const FORMULA =
  /\$\$(?:[^$\n`]|\$(?!\$)|\n(?![ \t]*\n))+\$\$|\$[^$\s`](?:[^$\n`]*[^$\s`])?\$(?!\d)/;
/** O que há nela, sem o recuo de cada linha. "antes" é o que vem antes dela na primeira, se ela ainda está dentro de uma lista ou citação. */
const texDe = (m, antes = "") => {
  const sinais = m.startsWith("$$") ? 2 : 1;
  return m
    .slice(sinais, -sinais)
    .split("\n")
    .map((l, i) => (i ? semRecipiente(l, antes) : l).trimStart())
    .join("\n")
    .trim();
};
/** Uma equação em bloco acaba no primeiro "$$", e nada vem depois dele na linha. */
const EQUACAO = /^( {0,3})\$\$((?:[^$]|\$(?!\$))+)\$\$[ \t]*(?:\n|$)/;
/** Um endereço solto na frase. Os sinais do fim podem ser da frase ou da formatação. */
const SOLTO = /https?:\/\/[^\s<]*[^\s<*_~.,;:!?)\]'"]/;
const obsidian = new Marked({
  gfm: true,
  breaks: true,
  hooks: {
    // Um "_" ou "*" dentro de uma fórmula ou de um endereço não abre nem fecha itálico.
    emStrongMask: (s) =>
      s.replace(new RegExp(`${FORMULA.source}|${SOLTO.source}`, "g"), (m) =>
        "a".repeat(m.length),
      ),
  },
  tokenizer: {
    // Só "~~" risca, como no resto do Notas. Um "~" é de "~5 min", de "~/Música" ou de um endereço.
    del: (s) => (s.startsWith("~~") ? false : undefined),
    // Um HTML vai até a primeira linha vazia. Se ela estiver dentro de um bloco de código ou de uma equação, o HTML acaba antes dele, para não o partir.
    html(s) {
      const inteiro = this.rules.block.html.exec(s)?.[0];
      let abriu = "",
        onde = 0,
        lido = 0;
      for (const l of inteiro?.split("\n") ?? []) {
        const cerca = CERCA.exec(l)?.[2],
          // Uma equação também pode começar no meio da linha.
          equacao = l.split("$$").length % 2 ? -1 : l.lastIndexOf("$$");
        if (abriu) abriu = fechaCerca(l, abriu) ? "" : abriu;
        else if (equacao >= 0) [abriu, onde] = ["$$", lido + equacao];
        else if (cerca && cerca !== "$$") [abriu, onde] = [cerca, lido];
        lido += l.length + 1;
      }
      if (!abriu || !onde) return false;
      const raw = inteiro.slice(0, onde);
      return { type: "html", block: true, pre: false, raw, text: raw };
    },
  },
  extensions: [
    {
      name: "ligacao",
      level: "inline",
      start: (s) => s.search(/!?\[\[/),
      tokenizer(s) {
        const m =
          /^(!?)\[\[([^\]|#\n]*)(#[^\]|\n]*)?(?:\|([^\]\n]*))?\]\]/.exec(s);
        return m
          ? {
              type: "ligacao",
              raw: m[0],
              mostrar: !!m[1],
              alvo: m[2].trim(),
              ponto: m[3],
              texto: m[4]?.trim(),
            }
          : undefined;
      },
    },
    {
      name: "realce",
      level: "inline",
      start: (s) => s.indexOf("=="),
      tokenizer(s) {
        const m = /^==(?=\S)([\s\S]*?\S)==/.exec(s);
        return m
          ? { type: "realce", raw: m[0], tokens: this.lexer.inlineTokens(m[1]) }
          : undefined;
      },
    },
    {
      name: "formula",
      level: "inline",
      start: (s) => s.indexOf("$"),
      tokenizer(s) {
        const m = new RegExp(`^(?:${FORMULA.source})`).exec(s)?.[0];
        return m ? { type: "formula", raw: m, tex: texDe(m) } : undefined;
      },
    },
    {
      name: "equacao",
      level: "block",
      tokenizer(s) {
        const m = EQUACAO.exec(s);
        if (!m) return undefined;
        const tex = m[2].replace(new RegExp(`^ {0,${m[1].length}}`, "gm"), "");
        return { type: "equacao", raw: m[0], tex: tex.trim() };
      },
    },
    // O prazo de uma tarefa, como o plugin Tasks escreve.
    {
      name: "prazo",
      level: "inline",
      start: (s) => s.indexOf("📅"),
      tokenizer(s) {
        const m = /^📅\uFE0F?\s*(\d{4}-\d{2}-\d{2})/u.exec(s);
        return m ? { type: "prazo", raw: m[0], dia: m[1] } : undefined;
      },
    },
    // Só a primeira definição de um nome vale, e o leitor joga as outras fora sem avisar.
    {
      name: "definicaoRepetida",
      level: "block",
      tokenizer(s) {
        const m = /^ {0,3}\[((?:\\.|[^[\]\\])+)\]:[^\n]*(?:\n|$)/.exec(s),
          nome = m?.[1].toLowerCase().replace(/\s+/g, " ");
        if (!m || !Object.hasOwn(this.lexer.tokens.links, nome)) return;
        // Num trecho lido à parte, a definição escrita nele vale mais que a do resto da nota.
        if (this.lexer.deFora.delete(nome))
          return void delete this.lexer.tokens.links[nome];
        return { type: "definicaoRepetida", raw: m[0] };
      },
    },
    // [palavra]{explicação}, do plugin que mostra a explicação ao passar o mouse
    {
      name: "explicacao",
      level: "inline",
      start: (s) => s.search(/\[[^\]\n]+\]\{/),
      tokenizer(s) {
        const m = /^\[([^\]\n]+)\]\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(s);
        return m
          ? {
              type: "explicacao",
              raw: m[0],
              palavra: this.lexer.inlineTokens(m[1]),
              tokens: this.lexer.inlineTokens(m[2]),
            }
          : undefined;
      },
    },
  ],
});
const texto = (t, marcas = []) =>
  t
    ? [{ type: "text", text: t, ...(marcas.length ? { marks: marcas } : {}) }]
    : [];
const paragrafo = (partes) => ({
  type: "paragraph",
  ...(partes.length ? { content: partes } : {}),
});
const soTexto = (tokens) =>
  (tokens ?? [])
    .map((t) =>
      t.tokens
        ? soTexto(t.tokens)
        : t.type === "br"
          ? " "
          : t.type === "ligacao"
            ? (t.texto ?? nomeDe(t.alvo))
            : (t.text ?? ""),
    )
    .join("");
export const nomeDe = (alvo) =>
  alvo
    .split("/")
    .at(-1)
    .replace(/\.(excalidraw\.)?md$/i, "")
    .replace(/\.excalidraw$/i, "");

/** Um valor escrito numa linha só. */
function valorSolto(x, emLista = false) {
  const s = x.trim(),
    aspas = /^(["'])([\s\S]*)\1$/.exec(s);
  if (aspas?.[1] === '"')
    try {
      return JSON.parse(s.replace(/\n/g, "\\n"));
    } catch {
      return aspas[2].replace(/\\"/g, '"');
    }
  if (aspas) return aspas[2].replace(/''/g, "'");
  const limpo = s.replace(/(^|\s)#.*$/, "").trim();
  if (emLista) return limpo;
  if (/^(true|false)$/.test(limpo)) return limpo === "true";
  // Um número com zeros à esquerda, ou grande demais, é um código, e não uma conta.
  return /^-?(0|[1-9]\d*)(\.\d+)?$/.test(limpo) &&
    limpo.replace(/\D/g, "").length < 16
    ? Number(limpo)
    : limpo;
}
/** Separa nas vírgulas que estão fora de aspas e de colchetes. */
function separarLista(s) {
  const partes = [];
  let atual = "",
    aspa = "",
    dentro = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (aspa) {
      if (c === "\\" && aspa === '"') atual += s[i++];
      else if (c === aspa) aspa = "";
    } else if ((c === '"' || c === "'") && !atual.trim()) aspa = c;
    else if (c === "[" || c === "{") dentro++;
    else if (c === "]" || c === "}") dentro--;
    else if (c === "," && !dentro) {
      partes.push(atual);
      atual = "";
      continue;
    }
    atual += s[i] ?? "";
  }
  return [...partes, atual].filter((x) => x.trim());
}
const semRecuo = (linhas) => {
  const recuo = Math.min(
    ...linhas.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)[0].length),
  );
  return linhas.map((l) => l.slice(recuo));
};
/** Um texto de várias linhas: "|" guarda as quebras, e ">" junta as linhas de cada parágrafo. */
function textoDeVariasLinhas(sinal, linhas) {
  const s = semRecuo(linhas).join("\n").trimEnd();
  return sinal[0] === "|"
    ? s
    : s.replace(/([^\n])\n(?!\n)(?=\S)/g, "$1 ").replace(/\n\n/g, "\n");
}
const CAMPO =
  /^("(?:[^"\\]|\\.)*"|'[^']*'|[^\s#:-][^:]*|-[^\s:][^:]*):(?:\s+(.*))?$/;
/** Cada linha é um campo, a continuação do anterior ou um comentário. */
const saoPropriedades = (fonte) => {
  let temCampo = false;
  return fonte.split("\n").every((l) => {
    if (!l.trim() || /^\s*#/.test(l)) return true;
    if (CAMPO.test(l)) return (temCampo = true);
    return temCampo && /^(\s|-(\s|$)|[\]}])/.test(l);
  });
};
/** O que há entre os --- do começo. Lê o que o Obsidian escreve: textos, números, listas, sim ou não. */
export function lerPropriedades(fonte, avisar = () => {}) {
  const saida = {},
    linhas = fonte.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < linhas.length;) {
    const par = CAMPO.exec(linhas[i++]);
    if (!par) {
      const solta = linhas[i - 1];
      if (solta.trim() && !/^\s*#/.test(solta))
        avisar("propriedade que não reconheci, e que não veio", solta);
      continue;
    }
    const campo = String(valorSolto(par[1], true)),
      v = (par[2] ?? "").trim(),
      dentro = [];
    // O valor segue nas linhas recuadas. Os itens de uma lista podem vir sem recuo.
    while (
      i < linhas.length &&
      (/^\s/.test(linhas[i]) ||
        !linhas[i] ||
        (!v && /^-(\s|$)/.test(linhas[i])))
    )
      dentro.push(linhas[i++]);
    const cheias = dentro.filter((l) => l.trim() && !/^\s*#/.test(l));
    if (/^[|>][+-]?\d?[+-]?(\s+#.*)?$/.test(v))
      saida[campo] = cheias.length ? textoDeVariasLinhas(v, dentro) : "";
    else if (/^\[(?!\[)/.test(v)) {
      const tudo = [v, ...cheias].join(" ").replace(/\]\s+#.*$/, "]"),
        fechada = /^\[([\s\S]*)\]$/.exec(tudo.trim());
      saida[campo] = fechada
        ? separarLista(fechada[1])
            .map((x) => String(valorSolto(x, true)))
            .filter(Boolean)
        : tudo;
      if (!fechada)
        avisar("propriedade que não reconheci, e virou texto", tudo);
    } else if (v || !cheias.length)
      saida[campo] = valorSolto(
        [v, ...cheias.map((l) => l.trim())].join(" ").trim(),
      );
    else {
      const recuo = /^\s*/.exec(cheias[0])[0].length,
        doItem = (l) => l.slice(0, recuo + 1).trim() === "-";
      if (/^\s*-(\s|$)/.test(cheias[0])) {
        // Um item também pode seguir nas linhas de baixo.
        const itens = [];
        for (const l of cheias)
          if (doItem(l)) itens.push(l.slice(recuo + 1).trim());
          else itens[itens.length - 1] += ` ${l.trim()}`;
        if (itens.some((x) => /^[^\s"'[{][^:"']*:(\s|$)/.test(x)))
          avisar("propriedade com partes dentro, que virou texto", campo);
        saida[campo] = itens
          .map((x) => String(valorSolto(x, true)))
          .filter(Boolean);
      } else if (cheias.some((l) => /^[^:]+:(\s|$)/.test(l))) {
        avisar("propriedade com partes dentro, que virou texto", campo);
        saida[campo] = semRecuo(cheias).join("\n");
      } else saida[campo] = valorSolto(cheias.map((l) => l.trim()).join(" "));
    }
  }
  return saida;
}
/** O texto como o resto do conversor espera: sem a marca do começo do arquivo e com um jeito só de quebrar a linha. */
const limparFonte = (fonte) =>
  fonte.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
/** Fora destas, "<G7>" é o que a pessoa escreveu, e não HTML. */
const DO_HTML = new Set(
  "a abbr address article aside audio b base bdi bdo big blockquote body br button canvas caption center cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure font footer form frame frameset h1 h2 h3 h4 h5 h6 head header hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noframes noscript object ol optgroup option output p param picture pre progress q rp rt ruby s samp script search section select slot small source span strike strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track tt u ul var video wbr".split(
    " ",
  ),
);
/** Uma marca de cada tipo: "**a __b__**" é negrito uma vez só, e o editor recusa a nota em que ele se repete. */
const comMarca = (marcas, nova) => [
  ...marcas.filter((m) => m.type !== nova.type),
  nova,
];
/** Percorre os trechos, os itens e as células que um pedaço do Markdown tem dentro. */
function percorrerPedacos(x, fazer) {
  if (Array.isArray(x)) return x.forEach((y) => percorrerPedacos(y, fazer));
  if (!x || typeof x !== "object") return;
  if (typeof x.type === "string" && typeof x.raw === "string") fazer(x);
  for (const v of Object.values(x))
    if (Array.isArray(v)) percorrerPedacos(v, fazer);
}
const ENDERECO = /^https?:/i;
/** Um <details> inteiro. */
const TRECHO =
  /<details[^>]*>\s*(?:<summary[^>]*>([\s\S]*?)<\/summary>)?([\s\S]*?)<\/details>/dgi;
/** Código entre crases, em linha ou em bloco, fórmula e um sinal depois de uma barra. O que há neles é só texto. */
const CODIGO = new RegExp(
  [
    new RegExp(
      `^${PREFIXO}(?<cerca>\`{3,}|~{3,})[^\\n\`]*\\n(?:[\\s\\S]*?\\n)??[ \\t>]*\\k<cerca>[\`~]*[ \\t]*$`,
    ),
    /\\[\s\S]/,
    /(?<equacao>\$\$[ \t]*\n[\s\S]*?\$\$)/,
    new RegExp(`(?<formula>${FORMULA.source})`),
    // Um código na frase não passa de uma linha vazia. Se passa por uma linha que começa lista ou título, só conta se as crases do resto dela fecham: uma crase solta não é um código.
    /(?<!`)(?<crases>`+)(?!`)(?:(?:(?!\n[ \t>]*(?:\n|(?:[-+*]|\d+[.)]|#{1,6})[ \t]))[\s\S])*?[^`]\k<crases>(?!`)|(?:(?!\n[ \t>]*\n|(?<!`)\k<crases>(?!`))[\s\S])*\k<crases>(?!`)(?=(?:[^`\\\n]|\\.|`+[^`\n]+`+)*$|[\s.,;:!?)\]*_~|]))/,
  ]
    .map((x) => x.source)
    .join("|"),
  "gm",
);
/** O que há dentro de cada um, sem o que é da lista ou da citação em volta. */
const codigosDe = (fonte) =>
  [...fonte.matchAll(CODIGO)].map(({ 0: m, index, groups: g }) => {
    // Só as linhas de baixo repetem o que é da lista ou da citação.
    const linha = m.includes("\n")
        ? fonte.slice(fonte.lastIndexOf("\n", index - 1) + 1, index)
        : "",
      antes = new RegExp(`^${PREFIXO}`).exec(linha)[0];
    // O nome de uma definição, como em "[`x`]: endereço", não vai para a página.
    if ((g.crases || g.formula) && fonte.startsWith("]:", index + m.length))
      return {};
    const semFora = (fora, daqui) =>
        m
          .split("\n")
          .map((l, i) => (i < daqui ? l : semRecipiente(l, fora)))
          .join("\n"),
      // Como fica na página se o leitor não o reconhece: com ou sem o que é da lista ou da citação.
      crus = [m, semFora(antes, 1)];
    if (g.equacao)
      return { crus, bloco: texDe(m, antes).split("\n"), equacao: true };
    if (g.formula) return { crus, formula: texDe(m, antes) };
    if (g.crases)
      return { crus, crases: crus[1].slice(g.crases.length, -g.crases.length) };
    if (!g.cerca) return {};
    const [abre, ...linhas] = m.split("\n").slice(0, -1),
      fora = CERCA.exec(abre)?.[1] ?? "";
    return {
      crus: [m, semFora(fora, 0)],
      bloco: linhas.map((l) => semRecipiente(l, fora)),
    };
  });
/** Os que há num texto. Uma tag só citada, como código ou depois de uma barra, não abre nem fecha nada. */
const trechosEm = (cru) => [
  ...cru.replace(CODIGO, (m) => "_".repeat(m.length)).matchAll(TRECHO),
];
function temTrecho(t) {
  let tem = false;
  percorrerPedacos(t, (x) => {
    tem ||= x.type === "html" && /^<details/i.test(x.raw);
  });
  return tem && trechosEm(t.raw).length > 0;
}
/** Quantas vezes cada palavra aparece. Os sinais ficam de fora, porque são eles que viram formatação. */
function contarPalavras(textos, conta = new Map()) {
  for (const t of textos)
    for (const [p] of t
      .toLowerCase()
      .matchAll(/[\p{L}\p{N}\p{M}]+|\p{Extended_Pictographic}/gu))
      conta.set(p, (conta.get(p) ?? 0) + 1);
  return conta;
}
/** As letras no lugar de códigos como "%C3%A3". Um "%" solto fica como está. */
const semCodigos = (escrito) =>
  escrito.replace(/(?:%[0-9a-f]{2})+/gi, (m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });
/** O que os blocos guardam e não se lê. */
const NAO_SE_LE = new Set([
  "type",
  "id",
  "trecho",
  "cor",
  "alinhar",
  "mostrado",
]);
/** O que saiu do texto porque virou esta parte da nota, como o nome de quem um link procura. Fica na própria parte: se ela sair no caminho, isto sai junto. Não vai para o arquivo. */
const VIROU = Symbol("virou");
/** As definições de endereço de que esta parte se serviu. */
const USOU = Symbol("usou");
const anotar = (parte, qual, ...ditos) => {
  parte[qual] = [...(parte[qual] ?? []), ...ditos.filter(Boolean)];
  return parte;
};
/** Tudo o que se lê numa parte da nota, com os endereços. O de um link que já o mostra conta uma vez só. */
function dizeres(x, saida = []) {
  if (typeof x === "string") saida.push(semCodigos(x));
  else if (Array.isArray(x)) x.forEach((y) => dizeres(y, saida));
  else if (x && typeof x === "object") {
    saida.push(...(x[VIROU] ?? []).map(semCodigos));
    // O de um [[link]] é o que foi escrito nele, já anotado por inteiro.
    if (x.type === "vinculo") return saida;
    for (const [k, v] of Object.entries(x))
      if (!NAO_SE_LE.has(k) && !(k === "href" && v === x.mostrado))
        dizeres(
          k === "marks" ? v.map((m) => ({ ...m.attrs, mostrado: x.text })) : v,
          saida,
        );
  }
  return saida;
}
/** Se alguma palavra do que foi escrito não está no que saiu. */
function perdeuPalavra(fonte, saida) {
  const tem = contarPalavras(saida);
  return [...contarPalavras([semCodigos(fonte)])].some(
    ([p, vezes]) => (tem.get(p) ?? 0) < vezes,
  );
}
/** Os endereços inteiros que há num texto. Os sinais do fim podem ser da frase ou da formatação. */
const enderecosEm = (escrito) =>
  [
    ...semCodigos(escrito.replaceAll("&amp;", "&")).matchAll(
      /https?:\/\/[^\s<>()[\]{}"'`|\\]+/gi,
    ),
  ].map(([x]) => x.replace(/[.,;:!?=$*_~]+$/, ""));
/** Os que não saíram letra por letra. Cada um que saiu vale por um só dos que foram escritos. */
function enderecosPerdidos(fonte, saida) {
  const tem = new Map();
  for (const x of enderecosEm(saida.join("\n")))
    tem.set(x, (tem.get(x) ?? 0) + 1);
  return enderecosEm(fonte).filter((x) => {
    const vezes = tem.get(x) ?? 0;
    tem.set(x, vezes - 1);
    return vezes < 1;
  });
}
/** O que há entre crases e nas fórmulas, como o leitor o devolve. Um HTML ele não lê por dentro, e os blocos de código são achados de novo, linha a linha. */
function codigosEm(fonte, pedacos) {
  const codigos = [];
  for (const { bloco, formula } of codigosDe(fonte))
    // Numa fórmula em itálico, o leitor pode tomar um "_" dela pelo fim do itálico.
    if (formula) codigos.push(formula);
    else if (bloco) codigos.push(...bloco.map((l) => l.trimStart()));
  percorrerPedacos(pedacos, (t) => {
    if (t.type === "codespan" || t.type === "code") codigos.push(t.text);
    if (t.type === "formula" || t.type === "equacao") codigos.push(t.tex);
    if (t.type !== "html") return;
    for (const { crases } of codigosDe(t.raw))
      if (crases)
        codigos.push(
          crases.replace(/\n/g, " ").replace(/^ (.*[^ ].*) $/, "$1"),
        );
  });
  return codigos;
}
/** Endereço e código têm de sair letra por letra: neles, um sinal a menos já é outra coisa. */
function mudouLiteral(fonte, pedacos, saida) {
  const tudo = saida.join("\n");
  return (
    enderecosPerdidos(fonte, saida).length > 0 ||
    codigosEm(fonte, pedacos).some((x) => !tudo.includes(semCodigos(x)))
  );
}
/** O que a nota guarda, na ordem da página: cada código e cada fórmula à parte, e o texto que há entre eles. */
function lugaresDe(x, lugares = []) {
  const dizer = (s) => {
    const ultimo = lugares.at(-1);
    if (ultimo?.tipo === "texto") ultimo.texto += s;
    else lugares.push({ tipo: "texto", texto: s });
  };
  if (Array.isArray(x)) {
    for (const y of x) lugaresDe(y, lugares);
    return lugares;
  }
  for (const s of x[VIROU] ?? []) dizer(`\n${s}\n`);
  if (x.type === "text") {
    if (x.marks?.some((m) => m.type === "code"))
      lugares.push({ tipo: "codigo", texto: x.text });
    else dizer(x.text);
    for (const { attrs } of x.marks ?? [])
      if (attrs?.href && attrs.href !== x.text) dizer(`\n${attrs.href}\n`);
  } else if (x.type === "formula" || x.type === "equacao")
    lugares.push({ tipo: "formula", texto: x.attrs.tex });
  else if (x.type === "code_block")
    lugares.push({
      tipo: "codigo",
      emBloco: true,
      texto: (x.content ?? []).map((t) => t.text).join(""),
    });
  else {
    if (x.type !== "vinculo")
      for (const s of dizeres(x.attrs ?? {})) dizer(`\n${s}\n`);
    lugaresDe(x.content ?? [], lugares);
    dizer("\n");
  }
  return lugares;
}
/** As linhas de um bloco, sem as vazias do fim. */
const linhasDe = (x) => x.trimEnd().split("\n");
/** O código como o leitor o entrega: sem espaços nas pontas e numa linha só. */
const numaLinha = (x) => x.trim().replace(/\s*\n\s*/g, " ");
/** Como este código ou esta fórmula tem de estar num lugar da página. */
function comoFica({ bloco, equacao, formula, crases }) {
  if (bloco) {
    const linhas = linhasDe(bloco.join("\n"));
    // O leitor pode tirar o recuo que era da lista, e nada mais.
    return (l) =>
      l.tipo === (equacao ? "formula" : "codigo") &&
      l.linhas.length === linhas.length &&
      linhas.every(
        (x, k) =>
          l.linhas[k].trim() === x.trim() &&
          l.linhas[k].trimEnd().endsWith(x.trimEnd()),
      );
  }
  if (formula !== undefined)
    return (l) => l.tipo === "formula" && l.texto === formula;
  // Numa tabela, a barra que há antes de "|" não é do código.
  const escrito = numaLinha(crases),
    naTabela = escrito.replaceAll("\\|", "|");
  return (l) =>
    l.tipo === "codigo" &&
    (l.numaLinha === escrito || l.numaLinha === naTabela);
}
/** Os códigos e as fórmulas que não saíram exatos e no lugar em que foram escritos. O Markdown separa as linhas antes de ler a frase, e pode tomar o começo de uma delas por lista, título ou citação. */
function literaisPerdidos(fonte, saida, soUm) {
  let junto = "";
  const lugares = lugaresDe(saida).map((l) => {
    const inicio = junto.length;
    junto += `${l.tipo === "formula" ? "" : l.texto}\uFDD1`;
    return {
      ...l,
      inicio,
      fim: junto.length,
      linhas: l.tipo === "texto" ? [] : linhasDe(l.texto),
      numaLinha: l.tipo === "codigo" ? numaLinha(l.texto) : "",
    };
  });
  /** O primeiro lugar que começa daqui em diante. */
  const lugarEm = (daqui) => {
    let a = 0,
      b = lugares.length;
    while (a < b) {
      const meio = (a + b) >> 1;
      if (lugares[meio].inicio < daqui) a = meio + 1;
      else b = meio;
    }
    return a;
  };
  /** Onde acaba o primeiro lugar em que ele está, ou -1. Se "igual", um código da frase não vale por um bloco, nem o contrário. */
  const fimDe = (c, daqui, igual) => {
    // Uma equação vazia é o fim de uma fórmula com o começo de outra, e o que vem depois dela foi lido ao contrário.
    if (ehVazio(c)) return -1;
    const fica = comoFica(c);
    let fim = -1;
    for (let k = lugarEm(daqui); k < lugares.length && fim < 0; k++) {
      const l = lugares[k];
      if (
        fica(l) &&
        !(igual && l.tipo === "codigo" && !!l.emBloco !== !!c.bloco)
      )
        fim = l.fim;
    }
    // O leitor também pode ter deixado tudo como texto, com os sinais.
    for (const cru of c.crus.map((x) => x.replace(/^[ \t]+$/gm, ""))) {
      const inicio = junto.indexOf(cru, daqui);
      if (inicio >= 0 && (fim < 0 || inicio + cru.length < fim))
        fim = inicio + cru.length;
    }
    return fim;
  };
  const ehVazio = (c) => c.bloco?.every((l) => !l.trim()),
    todos = codigosDe(fonte).filter(
      (c) => c.crus && (!ehVazio(c) || c.equacao),
    ),
    perdidos = [];
  // Cada busca começa onde a anterior parou. Assim, um trecho parecido mais abaixo não passa por este.
  let daqui = 0;
  for (const c of todos) {
    const fim = fimDe(c, daqui);
    if (fim >= 0) daqui = fim;
    else {
      perdidos.push(c);
      if (soUm) return perdidos;
    }
  }
  return quaisSePerderam(todos, perdidos, fimDe);
}
/** Um código que se perdeu pode ter tomado o lugar de um igual mais abaixo, e aí quem parece perdido é o outro. Entre os modos de dar um lugar a cada um, fica o que perde menos. */
function quaisSePerderam(todos, perdidos, fimDe) {
  const n = perdidos.length;
  // Com perdas demais, a conta demoraria, e a nota precisa ser vista inteira de qualquer jeito.
  if (!n || n * todos.length > 5000) return perdidos;
  // Para cada número de perdas, o modo que acaba mais cedo na página.
  let modos = [{ fim: 0, perdeu: null }];
  for (const c of todos) {
    const novos = [];
    for (let k = 0; k <= n; k++) {
      const fim = modos[k] ? fimDe(c, modos[k].fim, true) : -1,
        antes = modos[k - 1];
      if (fim >= 0) novos[k] = { fim, perdeu: modos[k].perdeu };
      if (antes && !(novos[k]?.fim <= antes.fim))
        novos[k] = { fim: antes.fim, perdeu: { c, antes: antes.perdeu } };
    }
    modos = novos;
  }
  const melhor = modos.find(Boolean);
  if (!melhor) return perdidos;
  const saida = [];
  for (let x = melhor.perdeu; x; x = x.antes) saida.unshift(x.c);
  return saida;
}
/** O nome que um [link][nome] procura, ou nada, se o endereço dele está escrito ali mesmo. */
function nomeDaReferencia({ type, raw }) {
  if ((type !== "link" && type !== "image") || !raw.endsWith("]")) return "";
  const s = raw.replace(/^!/, "");
  // Um endereço solto também pode acabar em "[nome]".
  if (!s.startsWith("[")) return "";
  return (/\]\[([^\]]+)\]$/.exec(s)?.[1] ?? s.replace(/\[\]$/, "").slice(1, -1))
    .toLowerCase()
    .replace(/\s+/g, " ");
}
/** Uma citação logo abaixo de um item encerra a lista. O leitor a parte em duas, com a primeira linha dentro do item, então ela ganha uma linha em branco antes. Uma equação abaixo de uma lista ou de uma citação também, porque ele a leria como texto. */
function separarCitacoes(fonte) {
  const { html: blocoHtml, paragraph: paragrafo } =
    obsidian.Lexer.rules.block.gfm;
  let cerca = "",
    // Quantas letras há antes do código, em cada linha dele.
    dentro = 0,
    // Quantas letras de recuo tem o que é do item.
    lista = 0,
    // Onde começa o HTML que ainda não acabou.
    html = -1,
    // Se uma fórmula da frase continua na próxima linha.
    formula = false,
    citava = false;
  const saida = [],
    linhas = fonte.split("\n"),
    /** As linhas da equação que esta abre, até a que a fecha. */
    equacaoDe = (i) => {
      let ate = i + 1;
      while (ate < linhas.length && !linhas[ate].includes("$$")) ate++;
      return linhas.slice(i + 1, ate + 1);
    };
  for (const [i, l] of linhas.entries()) {
    const [, antes = "", sinais] = CERCA.exec(l) ?? [],
      vazia = !l.trim(),
      inicio = l.search(/[^ \t]|$/),
      recuo = largura(l.slice(0, inicio)),
      citacao = recuo < Math.min(lista, 4) && l[inicio] === ">",
      seguida = saida.length > 0 && saida.at(-1).trim() !== "";
    if (cerca) {
      const fechou = fechaCerca(l, cerca),
        [recuado, codigo] = partirRecuo(l, dentro);
      saida.push(
        fechou || cerca === "$$" ? l : recuado + codigo.replaceAll("\t", TAB),
      );
      if (fechou) cerca = "";
      citava = citacao;
      continue;
    }
    // Com um número ímpar de "$$", o último abre uma equação ou fecha a fórmula que veio da linha anterior.
    const impar = l.replace(/(`+)[^`]*\1/g, "").split("$$").length % 2 === 0,
      resto = impar && !formula && !vazia ? equacaoDe(i) : [],
      fecha = /^(?:[^$]|\$(?!\$))*\$\$[ \t]*$/.test(resto.at(-1) ?? ""),
      // Se há mais texto depois dela, é parte da frase.
      equacao =
        !formula && sinais === "$$" && (impar ? fecha : /\$\$[ \t]*$/.test(l)),
      // Um HTML acaba na primeira linha vazia, mesmo que ela seja da equação.
      solta = html < 0 || resto.some((x) => !x.trim());
    if (
      seguida &&
      ((citacao && !citava && html < 0) ||
        (equacao && !antes.trim() && recuo < (lista || 4) && solta))
    )
      saida.push("");
    // Dentro de uma citação, a linha em branco também leva o sinal dela.
    else if (
      equacao &&
      /^[ \t>]*>[ \t>]*$/.test(antes) &&
      /[^ \t>]/.test(saida.at(-1) ?? "")
    )
      saida.push(antes.slice(0, antes.lastIndexOf(">") + 1));
    const [, sinal, espaco] =
      /^([-*+]|\d{1,9}[.)])([ \t]+|$)/.exec(l.slice(inicio)) ?? [];
    if (vazia || (sinal && recuo < html)) html = -1;
    // Logo abaixo de um item, é parte dele. Uma etiqueta com texto depois dela é só um parágrafo, e no meio de um deles nem toda etiqueta sozinha o encerra.
    else if (
      html < 0 &&
      blocoHtml.test(l) &&
      !(seguida && (lista || paragrafo.exec(`a\n${l}`)[0].length > 2))
    )
      html = recuo;
    if (sinal && recuo < (lista || 4)) {
      const depois = espaco.replaceAll("\t", "   ").length;
      lista = recuo + sinal.length + (depois > 4 ? 1 : depois);
    }
    citava = citacao;
    // Uma equação pode abrir no fim de uma frase. Ela passa para a linha de baixo, com o mesmo recuo.
    const frase = /^(.*\S)[ \t]*\$\$[ \t]*$/.exec(l)?.[1];
    if (frase && !sinais && fecha && html < 0) {
      const margem = new RegExp(`^${PREFIXO}`)
        .exec(l)[0]
        .replace(/\[[ xX]\][ \t]/g, "")
        .replace(/[^>\t]/g, " ");
      saida.push(
        frase,
        margem.slice(0, margem.lastIndexOf(">") + 1),
        `${margem}$$`,
      );
      cerca = "$$";
      continue;
    }
    saida.push(l);
    if (sinais && sinais !== "$$") cerca = sinais;
    else if (impar && !formula && sinais && resto.length) cerca = "$$";
    dentro = recuoDoBloco(antes);
    formula = !vazia && !cerca && formula !== impar;
  }
  return saida.join("\n");
}
/** Lê o Markdown e marca as definições de endereço que algum link usa. Das outras, o texto tem de ficar. "definicoes" são as do resto da nota, que valem num trecho lido à parte, e recebe as daqui. */
function lerMarkdown(fonte, definicoes) {
  const leitor = new obsidian.Lexer(obsidian.defaults),
    usados = new Set();
  Object.assign(leitor.tokens.links, definicoes);
  leitor.deFora = new Set(Object.keys(definicoes));
  const pedacos = leitor.lex(separarCitacoes(fonte));
  if (fonte.includes("\t")) devolverTabs(pedacos);
  for (const [nome, d] of Object.entries(leitor.tokens.links))
    definicoes[nome] ??= d;
  percorrerPedacos(pedacos, (t) => {
    if (ENDERECO.test(t.href ?? "")) usados.add(nomeDaReferencia(t));
  });
  percorrerPedacos(pedacos, (t) => {
    if (t.type === "def") t.usada = usados.has(t.tag);
  });
  return pedacos;
}
/** "dia" lê o que vem depois de um "@", como em "@hoje", e devolve a data ou nada. "tudo" é para o que se escreve ou cola aqui: o que não vira formatação continua como texto. "achar" recebe o alvo de um [[ ]], e o ponto dele depois do "#", e diz o que ele é: { nota, titulo, trecho, soLink }, { material } ou nada. */
export function converter(
  fonte,
  {
    titulo,
    achar,
    avisar,
    propriedades = undefined,
    semPropriedades = false,
    tudo = false,
    dia = /** @type {((escrito: string) => string | null) | undefined} */ (
      undefined
    ),
  },
) {
  /** O que sai do texto sem ficar em parte nenhuma: uma quebra de linha em HTML, ou uma definição, que volta no fim se ninguém a usou. */
  let virou = [],
    todosViraram = [],
    definicoes = [];
  const vistas = {},
    ler = (fonte) => lerMarkdown(fonte, vistas),
    qualDefinicao = (nome, href) => `${nome}\n${href}`,
    /** Lê só o que cabe numa linha, como o nome de um trecho. "1. Início" não é uma lista ali. */
    lerLinha = (fonte) => {
      const leitor = new obsidian.Lexer(obsidian.defaults);
      Object.assign(leitor.tokens.links, vistas);
      return leitor.inlineTokens(fonte);
    },
    /** Anota a definição na parte que ficou com o endereço dela. */
    comDefinicao = (t, partes) => {
      const nome = nomeDaReferencia(t),
        dona =
          nome &&
          partes.find(
            (p) =>
              p.text?.trim() !== "" &&
              (p.text?.includes(t.href) ||
                p.marks?.some((m) => m.attrs?.href === t.href)),
          );
      if (!dona) return partes;
      anotar(dona, USOU, qualDefinicao(nome, t.href));
      // Em [obra], o nome é o próprio texto.
      if (/\]\[[^\]]+\]$/.test(t.raw)) anotar(dona, VIROU, nome);
      return partes;
    },
    /** Uma linha vazia no meio também é do texto: num código, ela conta. */
    comoEscrito = (cru) =>
      cru
        .replace(/^(?:[ \t]*\n)+|\n\s*$/g, "")
        .split("\n")
        .map((l) => paragrafo(texto(l.trim() && l))),
    /** "@hoje" vira data. Só chega aqui o que é texto: código, endereço e fórmula são lidos antes. */
    comDatas = (escrito, marcas, depoisDeEspaco) => {
      const partes = [];
      let fim = 0;
      for (const m of escrito.matchAll(/(?<=^|\s)@([\p{L}\d/+.-]+)/gu)) {
        const d = (m.index || depoisDeEspaco) && dia(m[1]);
        if (!d) continue;
        partes.push(
          ...texto(escrito.slice(fim, m.index), marcas),
          anotar(
            {
              type: "data",
              attrs: { dia: d },
              ...(marcas.length ? { marks: marcas } : {}),
            },
            VIROU,
            m[1],
          ),
        );
        fim = m.index + m[0].length;
      }
      return [...partes, ...texto(escrito.slice(fim), marcas)];
    };
  const ehHtml = (m) =>
    !tudo && DO_HTML.has(/^<\/?([a-z][\w-]*)/i.exec(m)?.[1].toLowerCase());
  /** Partes de uma linha. Áudio e imagem são blocos na página, então saem marcados para dividir o parágrafo. */
  const linha = (tokens, marcas = []) =>
    (tokens ?? []).flatMap((t, i) => {
      const com = (tipo, attrs) =>
        linha(
          t.tokens ?? [{ type: "text", text: t.text }],
          comMarca(marcas, { type: tipo, ...(attrs ? { attrs } : {}) }),
        );
      const comMarcas = marcas.length ? { marks: marcas } : {},
        // Um bloco não fica dentro de um link. O endereço vai logo depois.
        mostrar = (id) => [
          { bloco: { type: "material", attrs: { id } } },
          ...marcas
            .filter((m) => m.type === "link")
            .flatMap((m) => texto(m.attrs.href, marcas)),
        ];
      /** Um link não cabe dentro de outro, como na imagem que leva a uma página. O endereço de dentro fica escrito ao lado. */
      const dentroDeLink = (href) =>
          marcas.some((m) => m.type === "link" && m.attrs.href !== href),
        aoLado = (partes, href) => [
          ...partes,
          ...texto(partes.length ? ` (${href})` : href, marcas),
        ];
      /** O título de um link só aparece ao passar o mouse, e aqui não há onde guardá-lo. */
      const comTitulo = (partes) => {
        if (!t.title) return partes;
        avisar(
          "título de um link, que virou texto entre parênteses",
          soTexto(t.tokens) || t.text,
        );
        return [...partes, ...texto(` (${t.title})`, marcas)];
      };
      switch (t.type) {
        case "text":
          if (t.tokens) return linha(t.tokens, marcas);
          return dia
            ? comDatas(t.text, marcas, !i || /\s$/.test(tokens[i - 1].raw))
            : texto(t.text, marcas);
        case "escape":
          // Em "\\servidor", as duas barras são do texto.
          return texto(tudo && t.text === "\\" ? t.raw : t.text, marcas);
        case "br":
          return [{ type: "quebra" }];
        case "formula":
          return [{ type: "formula", attrs: { tex: t.tex }, ...comMarcas }];
        case "prazo":
          return [
            anotar(
              { type: "data", attrs: { dia: t.dia }, ...comMarcas },
              VIROU,
              "📅",
            ),
          ];
        case "strong":
        case "em":
          return com(t.type);
        case "del":
          return com("tachado");
        case "realce":
          return com("realce");
        case "codespan":
          return texto(t.text, comMarca(marcas, { type: "code" }));
        case "link":
          if (ENDERECO.test(t.href)) {
            if (dentroDeLink(t.href))
              return comTitulo(
                comDefinicao(t, aoLado(linha(t.tokens, marcas), t.href)),
              );
            const partes = com("link", { href: t.href });
            // Em "[endereço](endereço)", ele foi escrito duas vezes e aparece uma. Com a imagem que leva a ela mesma é igual.
            if (
              partes[0] &&
              t.raw.startsWith("[") &&
              (partes[0].text === t.href ||
                t.tokens.some((x) => x.type === "image" && x.href === t.href))
            )
              anotar(partes[0], VIROU, t.href);
            // Sem nome que apareça, o endereço é o que há para mostrar.
            return comTitulo(
              comDefinicao(
                t,
                partes.some((p) => p.type !== "quebra" && p.text?.trim() !== "")
                  ? partes
                  : texto(
                      t.href,
                      comMarca(marcas, {
                        type: "link",
                        attrs: { href: t.href },
                      }),
                    ),
              ),
            );
          }
          avisar("link que não abre daqui", t.raw);
          // Num endereço escrito sozinho, como o de um e-mail, o texto já diz tudo.
          return tudo && t.raw !== t.text && t.raw !== `<${t.text}>`
            ? texto(t.raw, marcas)
            : linha(t.tokens, marcas);
        case "explicacao":
          avisar(
            "explicação ao passar o mouse, que virou texto entre parênteses",
            soTexto(t.palavra),
          );
          return [
            ...linha(t.palavra, marcas),
            ...texto(" (", marcas),
            ...linha(t.tokens, marcas),
            ...texto(")", marcas),
          ];
        case "ligacao": {
          const a = achar(t.alvo, t.ponto?.slice(1)),
            dito = t.texto || nomeDe(t.alvo);
          // Do que se escreve aqui não há outra cópia, então o que não virou link fica como estava.
          if (
            tudo &&
            (!a || a.outro || (a.material && (!t.mostrar || t.ponto)))
          )
            return texto(t.raw, marcas);
          /** Um trecho que a nota não tem, ou de que só uma parte serve, fica escrito no link. */
          const semTrecho =
            tudo &&
            t.ponto &&
            (!a.trecho || a.sobra) &&
            `${nomeDe(t.alvo)}${t.ponto}`;
          if (t.ponto && ((t.mostrar && !a?.soLink) || !a?.trecho))
            avisar(
              "link para um ponto da nota, que agora leva só à nota",
              t.raw,
            );
          // Em ![[foto.png|300]] é a largura. Outro texto fica embaixo do que se mostra.
          const largura = /^\d+(x\d+)?$/.test(t.texto ?? ""),
            legenda = tudo && t.texto && !largura ? texto(t.texto, marcas) : [],
            mostrado = (id) => {
              const partes = mostrar(id);
              anotar(partes[0].bloco, VIROU, t.alvo, largura && t.texto);
              return partes;
            };
          if (a?.nota)
            return t.mostrar && !a.soLink && !(tudo && t.ponto)
              ? [...mostrado(a.nota), ...legenda]
              : [
                  anotar(
                    {
                      type: "vinculo",
                      attrs: {
                        id: a.nota,
                        // O que o link já mostraria sozinho não fica preso como texto.
                        texto: semTrecho
                          ? t.texto
                            ? `${t.texto} (${semTrecho})`
                            : semTrecho
                          : !dito || dito === a.titulo || dito === a.rotulo
                            ? null
                            : dito,
                        ...(a.trecho ? { trecho: a.trecho } : {}),
                      },
                      ...comMarcas,
                    },
                    VIROU,
                    t.raw,
                  ),
                ];
          if (a?.material)
            return t.mostrar
              ? [...mostrado(a.material), ...legenda]
              : texto(dito, marcas);
          avisar("link para algo que não veio, que virou texto", t.raw);
          return texto(dito || t.raw, marcas);
        }
        case "image":
          if (!ENDERECO.test(t.href)) {
            avisar("imagem que não veio, e que ficou como estava", t.raw);
            return texto(t.raw, marcas);
          }
          avisar("imagem da internet, que virou link", t.href);
          return comTitulo(
            comDefinicao(
              t,
              dentroDeLink(t.href)
                ? aoLado(texto(t.text.trim(), marcas), t.href)
                : texto(
                    t.text.trim() || t.href,
                    comMarca(marcas, { type: "link", attrs: { href: t.href } }),
                  ),
            ),
          );
        case "html":
          if (/^<br(\s[^>]*)?\/?>/i.test(t.raw)) {
            virou.push("br");
            return [{ type: "quebra" }];
          }
          if (!ehHtml(t.raw) && (tudo || !t.raw.startsWith("<!--")))
            return texto(t.raw, marcas);
          avisar("HTML, do qual ficou só o texto", t.raw);
          return [];
        default:
          avisar("trecho que não reconheci e ficou como estava", t.raw);
          return texto(t.raw, marcas);
      }
    });
  /** Junta letras vizinhas com as mesmas marcas, e tira quebras das pontas e espaços em volta delas. */
  const arrumar = (partes) => {
    const s = [],
      linhas = partes
        .map((p, i) =>
          p.type !== "text"
            ? p
            : {
                ...p,
                text: (partes[i - 1]?.type === "quebra"
                  ? p.text.trimStart()
                  : p.text
                ).replace(partes[i + 1]?.type === "quebra" ? /\s+$/ : /$^/, ""),
              },
        )
        .filter((p) => p.type !== "text" || p.text);
    for (const p of linhas) {
      const u = s.at(-1);
      if (
        p.type === "text" &&
        u?.type === "text" &&
        JSON.stringify(u.marks) === JSON.stringify(p.marks)
      )
        s[s.length - 1] = anotar(
          anotar(
            { ...u, text: u.text + p.text },
            VIROU,
            ...(p[VIROU] ?? []),
            // Em "a**b**", as duas palavras podem se juntar numa só.
            /[\p{L}\p{N}\p{M}]+$/u.exec(u.text)?.[0],
            /^[\p{L}\p{N}\p{M}]+/u.exec(p.text)?.[0],
          ),
          USOU,
          ...(p[USOU] ?? []),
        );
      else s.push(p);
    }
    while (s[0]?.type === "quebra") s.shift();
    while (s.at(-1)?.type === "quebra") s.pop();
    if (s[0]?.type === "text") {
      s[0] = { ...s[0], text: s[0].text.trimStart() };
      if (!s[0].text) s.shift();
    }
    if (s.at(-1)?.type === "text") {
      s[s.length - 1] = { ...s.at(-1), text: s.at(-1).text.trimEnd() };
      if (!s.at(-1).text) s.pop();
    }
    return s;
  };
  const comBlocos = (partes, fazer = paragrafo) => {
    const saida = [];
    let atual = [];
    const fechar = () => {
      const a = arrumar(atual);
      if (a.length) saida.push(fazer(a));
      atual = [];
    };
    for (const p of partes)
      if (p.bloco) {
        fechar();
        saida.push(p.bloco);
      } else atual.push(p);
    fechar();
    return saida;
  };
  /** <details> e <summary> viram um trecho que abre e fecha, no estado em que estavam. */
  const html = (cru) => {
    const saida = [],
      limpar = (l) =>
        semRecuo(l.replace(/^\s*\n/, "").split("\n"))
          .join("\n")
          .trimEnd();
    let fim = 0;
    const semComentario = (m) => {
      avisar("comentário em HTML, que não veio", m);
      return "";
    };
    const fora = (s) => {
      const texto = limpar(
        s.replace(
          // O que fica é lido de novo como Markdown, e a barra diz que o sinal é uma letra.
          new RegExp(
            `${CODIGO.source}|<!--[\\s\\S]*?-->|</?[a-z][^>]*>|<(?=[a-z/!?])`,
            "gim",
          ),
          (m) => {
            if (m[0] !== "<") return m;
            if (m.startsWith("<!--")) return tudo ? `\\${m}` : semComentario(m);
            if (/^<br\s*\/?>$/i.test(m)) {
              virou.push("br");
              return "\n";
            }
            if (!ehHtml(m)) return `\\${m}`;
            avisar("HTML, do qual ficou só o texto", m);
            return "";
          },
        ),
      );
      if (texto) saida.push(...blocos(ler(texto)));
    };
    for (const m of trechosEm(cru)) {
      const parte = (k) => m.indices[k] && cru.slice(...m.indices[k]);
      fora(cru.slice(fim, m.index));
      fim = m.index + m[0].length;
      const noNome = linha(lerLinha(parte(1)?.trim() ?? "")),
        nome = arrumar(noNome.filter((p) => !p.bloco)),
        corpo = [
          // Um bloco não cabe no nome, e fica logo abaixo dele.
          ...noNome.filter((p) => p.bloco).map((p) => p.bloco),
          ...blocos(ler(limpar(parte(2)))),
        ];
      saida.push(
        anotar(
          {
            type: "dobra",
            attrs: { aberta: /^<details[^>]*\sopen/i.test(m[0]) },
            content: [
              { type: "resumo", ...(nome.length ? { content: nome } : {}) },
              ...(corpo.length ? corpo : [paragrafo([])]),
            ],
          },
          VIROU,
          "details details",
          m.indices[1] && "summary summary",
          /^<details\s+open\s*>/i.test(m[0]) && "open",
        ),
      );
    }
    fora(cru.slice(fim));
    return saida;
  };
  const item = (i) => {
    const b = blocos(i.tokens);
    return anotar(
      {
        type: "list_item",
        ...(i.task ? { attrs: { feito: !!i.checked } } : {}),
        content: b[0]?.type === "paragraph" ? b : [paragrafo([]), ...b],
      },
      VIROU,
      i.task && i.checked && "x",
    );
  };
  /** As colunas ganham largura conforme o que há nelas. Um cabeçalho em branco é só exigência do Markdown, e não vem. */
  const tabela = (t) => {
    // Uma linha com mais células que o cabeçalho perderia as que sobram.
    const celulas = (l) =>
      l
        .replace(/\\\|/g, "")
        .replace(/^\s*\||\|\s*$/g, "")
        .split("|").length;
    if (
      t.raw
        .trimEnd()
        .split("\n")
        .some((l) => celulas(l) > t.header.length)
    ) {
      avisar("tabela com células a mais, que ficou como texto", t.raw);
      return t.raw
        .trimEnd()
        .split("\n")
        .map((l) => paragrafo(texto(l)));
    }
    const cheia = t.header.some((c) => c.text.trim()),
      linhas = [...(cheia ? [t.header] : []), ...t.rows];
    if (!linhas.length) return [];
    const letras = t.header.map((_, k) =>
        Math.max(
          6,
          Math.min(
            48,
            ...[Math.max(...linhas.map((l) => soTexto(l[k]?.tokens).length))],
          ),
        ),
      ),
      soma = letras.reduce((x, y) => x + y, 0);
    const celula = (c, k, type) => {
      const b = comBlocos(linha(c?.tokens));
      return {
        type,
        attrs: {
          colwidth: [Math.round((letras[k] / soma) * LARGURA)],
          alinhar:
            t.align[k] === "center" || t.align[k] === "right"
              ? t.align[k]
              : null,
        },
        content: b.length ? b : [paragrafo([])],
      };
    };
    return [
      {
        type: "tabela",
        content: linhas.map((l, i) => ({
          type: "linha",
          content: t.header.map((_, k) =>
            celula(l[k], k, cheia && !i ? "cabecalho" : "celula"),
          ),
        })),
      },
    ];
  };
  const blocos = (tokens) =>
    (tokens ?? []).flatMap((t) => {
      switch (t.type) {
        case "space":
        case "checkbox":
          return [];
        // O endereço de um [link][nome] já está nele. Sem quem o use, é só o que a pessoa escreveu.
        case "def":
          if (t.usada) {
            virou.push(t.raw);
            definicoes.push(t);
          }
          return t.usada ? [] : blocos(ler(`\\${t.raw.trim()}`));
        case "definicaoRepetida":
          return [paragrafo(texto(t.raw.trim()))];
        case "heading": {
          // Em "## Escala de Fá #", o último sinal é do texto. Em "## Escala ##", ele só fecha o título.
          const [fim, sinais] = /[ \t](#+)[ \t]*$/.exec(t.raw.trimEnd()) ?? [],
            doTexto =
              tudo &&
              /^ {0,3}#/.test(t.raw) &&
              fim &&
              (t.depth === 1 || sinais.length !== t.depth);
          return comBlocos(
            [...linha(t.tokens), ...(doTexto ? texto(` ${sinais}`) : [])],
            (content) => ({
              type: "heading",
              attrs: { level: Math.min(3, t.depth) },
              [NIVEL]: t.depth,
              content,
            }),
          );
        }
        case "paragraph":
        case "text":
          return temTrecho(t) ? html(t.raw) : comBlocos(linha(t.tokens ?? [t]));
        case "list": {
          // A lista conta sozinha a partir do primeiro. Escrever 1 em todos também vale.
          const numeros = t.items.map((i) => /^\s*(\d+)[.)]/.exec(i.raw)?.[1]),
            seguidos =
              numeros.every((x, k) => Number(x) === Number(numeros[0]) + k) ||
              numeros.every((x) => x === numeros[0]);
          return [
            anotar(
              {
                type: t.ordered ? "ordered_list" : "bullet_list",
                ...(t.ordered
                  ? { attrs: { order: Number(t.start) || 1 } }
                  : {}),
                content: t.items.map(item),
              },
              VIROU,
              seguidos && numeros.join(" "),
            ),
          ];
        }
        case "blockquote": {
          // Numa citação dentro de outra, o leitor pode errar o texto, mas não os pedaços.
          const [primeiro, ...outros] = t.tokens ?? [],
            inteiro = primeiro?.type === "paragraph" ? primeiro.raw : t.text,
            c = /^\[!([\w-]+)\][+-]?[ \t]*([^\n]*)\n?/.exec(inteiro ?? "");
          if (!c) {
            const b = blocos(t.tokens);
            return b.length ? [{ type: "citacao", content: b }] : [];
          }
          const conhecido =
            COR_DO_CALLOUT[c[1].toLowerCase()] || AZUIS.has(c[1].toLowerCase());
          // O nome do callout vira a primeira linha, em negrito.
          const dentro = [
            ...(c[2].trim()
              ? comBlocos(linha(lerLinha(c[2].trim()), [{ type: "strong" }]))
              : []),
            ...blocos(ler(inteiro.slice(c[0].length))),
            ...(primeiro?.type === "paragraph" ? blocos(outros) : []),
          ];
          return [
            anotar(
              {
                type: "citacao",
                attrs: { cor: COR_DO_CALLOUT[c[1].toLowerCase()] ?? "#1864ab" },
                content: dentro.length ? dentro : [paragrafo([])],
              },
              VIROU,
              conhecido && c[1],
            ),
          ];
        }
        case "code": {
          const [, linguagem, resto] = /^(\S*)\s*([\s\S]*)$/.exec(
            (t.lang ?? "").trim(),
          );
          if (resto)
            avisar(
              "nome de um bloco de código, que foi para a linha de cima",
              resto,
            );
          return [
            ...(resto ? [paragrafo(texto(resto))] : []),
            {
              type: "code_block",
              ...(linguagem
                ? { attrs: { linguagem: linguagem.toLowerCase() } }
                : {}),
              content: texto(t.text),
            },
          ];
        }
        case "equacao":
          return [{ type: "equacao", attrs: { tex: t.tex } }];
        case "hr":
          return [{ type: "regua" }];
        case "table":
          return tabela(t);
        case "html":
          return html(t.raw);
        default:
          avisar("trecho que não reconheci e ficou como estava", t.raw);
          return [paragrafo(texto(t.raw))];
      }
    });
  const inteira = limparFonte(fonte),
    achadas =
      !semPropriedades &&
      /^---[ \t]*\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/.exec(inteira),
    // Duas réguas com texto no meio têm a mesma cara. Só são propriedades se todas as linhas puderem ser.
    m = achadas && saoPropriedades(achadas[1] ?? "") ? achadas : null,
    dasPropriedades = m?.[1] ?? "",
    original = m ? inteira.slice(m[0].length) : inteira,
    corpo = comTabs(separarCitacoes(original)),
    saida = [];
  if (m && propriedades) propriedades(lerPropriedades(dasPropriedades, avisar));
  else if (m) {
    const p = dasPropriedades
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (p.length) {
      avisar("propriedades, que viraram a primeira linha", p.join(" · "));
      saida.push(paragrafo(texto(p.join(" · "))));
    }
  }
  /** Do que se escreve aqui não há outra cópia. O bloco em que algo sumiria fica como foi escrito. */
  const conferir = (pedacos, escrito) => {
    const antes = definicoes;
    virou = [];
    definicoes = [...definicoes];
    const b = blocos(pedacos);
    if (!tudo) return b;
    const ficou = [...dizeres(b), ...virou.map(semCodigos)];
    if (
      !perdeuPalavra(escrito, ficou) &&
      !mudouLiteral(escrito, pedacos, ficou)
    ) {
      todosViraram.push(...virou);
      return b;
    }
    definicoes = antes;
    return comoEscrito(escrito);
  };
  const pedacos = ler(corpo);
  // Em algumas citações, o leitor não devolve cada pedaço como estava, e só dá para conferir o texto inteiro.
  saida.push(
    ...(pedacos.map((t) => t.raw).join("") === corpo
      ? pedacos.flatMap((t) => conferir([t], t.raw))
      : conferir(pedacos, corpo)),
  );
  // Uma definição só pode sair se o endereço dela ficou em algum link que a chama pelo nome.
  const usadas = new Set(),
    procurar = (x) => {
      if (!x || typeof x !== "object") return;
      x[USOU]?.forEach((d) => usadas.add(d));
      Object.values(x).forEach(procurar);
    };
  procurar(saida);
  for (const d of definicoes)
    if (!usadas.has(qualDefinicao(d.tag, d.href)))
      saida.push(...comoEscrito(d.raw));
  // O leitor pode partir um código ou uma equação em vários blocos, e cada um sozinho parece certo. Aqui vale o que foi escrito, sem as linhas que "corpo" ganhou.
  const ficou = [...dizeres(saida), ...todosViraram.map(semCodigos)],
    literais = literaisPerdidos(original, saida, tudo),
    // Do que some com uma tag de HTML, a importação já avisa.
    enderecos = enderecosPerdidos(
      tudo
        ? original
        : original.replace(/<\/?[a-z][\w-]*(?=[\s/>])[^<>]*>/gi, " "),
      ficou,
    );
  if (tudo) {
    if (literais.length || enderecos.length || perdeuPalavra(original, ficou))
      return documento(titulo, comoEscrito(inteira));
  } else {
    for (const { bloco, formula, crases, crus } of literais)
      if (bloco)
        avisar(
          "bloco de código ou equação que saiu diferente",
          bloco.join("\n").trim() ? bloco.join("\n") : crus[0],
        );
      else if (formula) avisar("fórmula que saiu diferente", formula);
      else avisar("código que saiu diferente", crases);
    for (const x of enderecos) avisar("endereço que saiu diferente", x);
  }
  return documento(titulo, saida);
}
const AZUIS = new Set(
  "note abstract summary tldr info todo example".split(" "),
);
/** Sem os tipos daqui, fica azul, como no Obsidian. */
const COR_DO_CALLOUT = Object.fromEntries(
  [
    ["#2b8a3e", "tip hint important success check done"],
    ["#f2b705", "warning caution attention question help faq"],
    ["#c92a2a", "danger error bug failure fail missing"],
    ["#1e1e1e", "quote cite"],
  ].flatMap(([cor, nomes]) => nomes.split(" ").map((n) => [n, cor])),
);
export const documento = (titulo, corpo) => ({
  type: "doc",
  content: [
    { type: "titulo", content: texto(titulo) },
    ...corpo,
    ...(corpo.at(-1)?.type === "paragraph" ? [] : [{ type: "paragraph" }]),
  ],
});

// ---------- desenhos do Excalidraw ----------
const BASE =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
/** Um desenho estragado pode crescer sem parar. */
const MAIOR_DESENHO = 200e6;
/** O plugin guarda o desenho compactado (LZ-String, em base64). */
export function descompactar(guardado) {
  const e = guardado.replace(/\s+/g, ""),
    valor = (i) => BASE.indexOf(e[i]);
  let pos = 32,
    i = 1,
    val = valor(0);
  const bits = (n) => {
    let r = 0;
    for (let p = 0; p < n; p++) {
      if (val & pos) r |= 1 << p;
      pos >>= 1;
      if (!pos) {
        pos = 32;
        // A marca do fim pode estar nos últimos bits, e o que vem depois dela não é mais desenho.
        if (i > e.length) throw Error("desenho cortado no meio");
        val = i < e.length ? valor(i) : 0;
        i++;
      }
    }
    return r;
  };
  const dic = [0, 1, 2],
    tipo = bits(2);
  if (tipo === 2) return "";
  let largura = 3,
    falta = 4,
    w = String.fromCharCode(bits(tipo ? 16 : 8));
  dic.push(w);
  const saida = [w];
  let tamanho = 1;
  for (;;) {
    let c = bits(largura);
    if (c < 2) {
      dic.push(String.fromCharCode(bits(c ? 16 : 8)));
      c = dic.length - 1;
      falta--;
    } else if (c === 2) return saida.join("");
    if (!falta) falta = 2 ** largura++;
    const x = dic[c] ?? (c === dic.length ? w + w[0] : null);
    if (x === null) throw Error("desenho com compactação inválida");
    saida.push(x);
    tamanho += x.length;
    if (tamanho > MAIOR_DESENHO) throw Error("desenho grande demais");
    dic.push(w + x[0]);
    falta--;
    w = x;
    if (!falta) falta = 2 ** largura++;
  }
}
/** Uma imagem do desenho vira uma imagem na página, com o que foi escrito em cima dela. O que sobra vira um desenho comum.
 * Os textos passam para a letra da página (fontFamily 2), como tudo o que se escreve nela. */
export function converterDesenho(escrito, { titulo, achar, avisar }) {
  const fonte = limparFonte(escrito);
  const m = /```(compressed-json|json)\n([\s\S]*?)\n```/.exec(fonte);
  if (!m) throw Error("não achei o desenho");
  const vivos = JSON.parse(
      m[1] === "json" ? m[2] : descompactar(m[2]),
    ).elements.filter((e) => !e.isDeleted),
    anexos = Object.fromEntries(
      [...fonte.matchAll(/^([0-9a-f]{40}): \[\[([^\]|]+)/gm)].map((x) => [
        x[1],
        x[2],
      ]),
    );
  const imagens = vivos.filter((e) => e.type === "image"),
    tracos = vivos.filter((e) => e.type !== "image" && e.type !== "frame"),
    corpo = [];
  const mudar = (e, x, y, k) => ({
    ...e,
    id: novoId(),
    x: (e.x - x) * k,
    y: (e.y - y) * k,
    width: e.width * k,
    height: e.height * k,
    ...(e.points ? { points: e.points.map(([a, b]) => [a * k, b * k]) } : {}),
    ...(e.fontSize ? { fontSize: e.fontSize * k, fontFamily: 2 } : {}),
    strokeWidth: e.strokeWidth * k,
    index: null,
    groupIds: [],
    locked: false,
    frameId: null,
    boundElements: null,
    containerId: null,
    link: null,
    ...(e.type === "arrow" ? { startBinding: null, endBinding: null } : {}),
  });
  const usados = new Set();
  for (const im of imagens) {
    const a = achar(anexos[im.fileId] ?? "");
    if (!a?.material) {
      avisar("imagem do desenho que não achei", anexos[im.fileId] ?? im.fileId);
      continue;
    }
    const largura = Math.min(LARGURA, im.width),
      k = largura / im.width,
      dentro = tracos.filter((e) => {
        const x = e.x + e.width / 2,
          y = e.y + e.height / 2;
        return (
          !usados.has(e) &&
          x >= im.x &&
          x <= im.x + im.width &&
          y >= im.y &&
          y <= im.y + im.height
        );
      });
    dentro.forEach((e) => usados.add(e));
    corpo.push({
      type: "material",
      attrs: {
        id: a.material,
        largura: Math.round(largura),
        tracos: dentro.length
          ? dentro.map((e) => mudar(e, im.x, im.y, k))
          : null,
      },
    });
  }
  const soltos = tracos.filter((e) => !usados.has(e));
  if (soltos.length) {
    const x = Math.min(...soltos.map((e) => e.x)),
      y = Math.min(...soltos.map((e) => e.y)),
      fim = Math.max(...soltos.map((e) => e.y + e.height)),
      k = Math.min(
        1,
        LARGURA / (Math.max(...soltos.map((e) => e.x + e.width)) - x),
      );
    corpo.push({
      type: "espaco",
      attrs: {
        altura: Math.max(60, Math.ceil((fim - y) * k + 14)),
        tracos: soltos.map((e) => mudar(e, x, y, k)),
      },
    });
  }
  if (vivos.some((e) => e.locked))
    avisar("desenho travado, que aqui pode ser editado", titulo);
  return documento(titulo, corpo);
}
