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
const obsidian = new Marked({
  gfm: true,
  breaks: true,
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
        const m = /^\$([^$\s](?:[^$\n]*[^$\s])?)\$(?!\d)/.exec(s);
        return m ? { type: "formula", raw: m[0], tex: m[1] } : undefined;
      },
    },
    {
      name: "equacao",
      level: "block",
      start: (s) => s.indexOf("$$"),
      tokenizer(s) {
        const m = /^\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/.exec(s);
        return m ? { type: "equacao", raw: m[0], tex: m[1].trim() } : undefined;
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
        const m = /^\[([^\]\n]+)\]\{([^}]*)\}/.exec(s);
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
/** Os que há num texto. Uma tag só citada, como código ou depois de uma barra, não abre nem fecha nada. */
const trechosEm = (cru) => [
  ...cru
    .replace(/(?<!`)(`+)(?!`)[\s\S]*?[^`]\1(?!`)|\\</g, (m) =>
      " ".repeat(m.length),
    )
    .matchAll(TRECHO),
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
/** Tudo o que se lê numa parte da nota, com os endereços. O de um link que já o mostra conta uma vez só. */
function dizeres(x, saida = []) {
  if (typeof x === "string") saida.push(semCodigos(x));
  else if (Array.isArray(x)) x.forEach((y) => dizeres(y, saida));
  else if (x && typeof x === "object")
    for (const [k, v] of Object.entries(x))
      if (!NAO_SE_LE.has(k) && !(k === "href" && v === x.mostrado))
        dizeres(
          k === "marks" ? v.map((m) => ({ ...m.attrs, mostrado: x.text })) : v,
          saida,
        );
  return saida;
}
/** Se alguma palavra do que foi escrito não está no que saiu. */
function perdeuPalavra(fonte, saida) {
  const tem = contarPalavras(saida);
  return [...contarPalavras([semCodigos(fonte)])].some(
    ([p, vezes]) => (tem.get(p) ?? 0) < vezes,
  );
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
/** Lê o Markdown e marca as definições de endereço que algum link usa. Das outras, o texto tem de ficar. "definicoes" são as do resto da nota, que valem num trecho lido à parte, e recebe as daqui. */
function lerMarkdown(fonte, definicoes) {
  const leitor = new obsidian.Lexer(obsidian.defaults),
    usados = new Set();
  Object.assign(leitor.tokens.links, definicoes);
  leitor.deFora = new Set(Object.keys(definicoes));
  const pedacos = leitor.lex(fonte);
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
/** "tudo" é para o que se escreve ou cola aqui: o que não vira formatação continua como texto. "achar" recebe o alvo de um [[ ]], e o ponto dele depois do "#", e diz o que ele é: { nota, titulo, trecho, soLink }, { material } ou nada. */
export function converter(
  fonte,
  {
    titulo,
    achar,
    avisar,
    propriedades = undefined,
    semPropriedades = false,
    tudo = false,
  },
) {
  /** O que sai do texto porque virou outra coisa, como o nome da nota de um link ou o número de um item. */
  let virou = [];
  /** Os links que ficaram com o endereço de uma definição, e as definições que saíram do texto por isso. */
  let aproveitados = new Set(),
    definicoes = [];
  const vistas = {},
    ler = (fonte) => lerMarkdown(fonte, vistas),
    qualDefinicao = (nome, href) => `${nome}\n${href}`,
    aproveitar = (t) => {
      const nome = nomeDaReferencia(t);
      if (!nome) return;
      aproveitados.add(qualDefinicao(nome, t.href));
      // Em [obra], o nome é o próprio texto.
      if (/\]\[[^\]]+\]$/.test(t.raw)) virou.push(nome);
    },
    comoEscrito = (cru) =>
      cru
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => paragrafo(texto(l)));
  const ehHtml = (m) =>
    !tudo && DO_HTML.has(/^<\/?([a-z][\w-]*)/i.exec(m)?.[1].toLowerCase());
  /** Partes de uma linha. Áudio e imagem são blocos na página, então saem marcados para dividir o parágrafo. */
  const linha = (tokens, marcas = []) =>
    (tokens ?? []).flatMap((t) => {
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
          return t.tokens ? linha(t.tokens, marcas) : texto(t.text, marcas);
        case "escape":
          return texto(t.text, marcas);
        case "br":
          return [{ type: "quebra" }];
        case "formula":
          return [{ type: "formula", attrs: { tex: t.tex }, ...comMarcas }];
        case "prazo":
          virou.push(t.raw);
          return [{ type: "data", attrs: { dia: t.dia }, ...comMarcas }];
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
            aproveitar(t);
            if (dentroDeLink(t.href))
              return comTitulo(aoLado(linha(t.tokens, marcas), t.href));
            const partes = com("link", { href: t.href });
            // Sem nome que apareça, o endereço é o que há para mostrar.
            return comTitulo(
              partes.some((p) => p.type !== "quebra" && p.text?.trim() !== "")
                ? partes
                : texto(
                    t.href,
                    comMarca(marcas, { type: "link", attrs: { href: t.href } }),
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
          if (a) {
            virou.push(t.alvo);
            if (a.trecho && !a.sobra) virou.push(t.ponto ?? "");
            if (dito === a.titulo || dito === a.rotulo) virou.push(dito);
          }
          // Em ![[foto.png|300]] é a largura. Outro texto fica embaixo do que se mostra.
          const largura = /^\d+(x\d+)?$/.test(t.texto ?? ""),
            legenda = tudo && t.texto && !largura ? texto(t.texto, marcas) : [];
          if (t.mostrar && largura) virou.push(t.texto);
          if (a?.nota)
            return t.mostrar && !a.soLink && !(tudo && t.ponto)
              ? [...mostrar(a.nota), ...legenda]
              : [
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
                ];
          if (a?.material)
            return t.mostrar
              ? [...mostrar(a.material), ...legenda]
              : texto(dito, marcas);
          avisar("link para algo que não veio, que virou texto", t.raw);
          return texto(dito || t.raw, marcas);
        }
        case "image":
          if (!ENDERECO.test(t.href)) {
            avisar("imagem que não veio, e que ficou como estava", t.raw);
            return texto(t.raw, marcas);
          }
          aproveitar(t);
          avisar("imagem da internet, que virou link", t.href);
          return comTitulo(
            dentroDeLink(t.href)
              ? aoLado(texto(t.text, marcas), t.href)
              : texto(
                  t.text || t.href,
                  comMarca(marcas, { type: "link", attrs: { href: t.href } }),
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
        s[s.length - 1] = { ...u, text: u.text + p.text };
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
        l
          .split("\n")
          .map((x) => x.trim())
          .join("\n")
          .trim();
    let fim = 0;
    const semComentario = (m) => {
      avisar("comentário em HTML, que não veio", m);
      return "";
    };
    const fora = (s) => {
      const texto = limpar(
        s
          .replace(tudo ? /$^/ : /<!--[\s\S]*?-->/g, semComentario)
          .replace(/<br\s*\/?>/gi, () => {
            virou.push("br");
            return "\n";
          })
          // O que fica é lido de novo como Markdown, e a barra diz que o sinal é uma letra.
          .replace(/(`+)[\s\S]*?\1|<\/?[a-z][^>]*>|<(?=[a-z/!?])/gi, (m) => {
            if (m[0] === "`") return m;
            if (!ehHtml(m)) return `\\${m}`;
            avisar("HTML, do qual ficou só o texto", m);
            return "";
          }),
      );
      if (texto) saida.push(...blocos(ler(texto)));
    };
    for (const m of trechosEm(cru)) {
      const parte = (k) => m.indices[k] && cru.slice(...m.indices[k]);
      fora(cru.slice(fim, m.index));
      fim = m.index + m[0].length;
      virou.push("details details summary summary");
      if (/^<details\s+open\s*>/i.test(m[0])) virou.push("open");
      const nome = parte(1)
          ? arrumar(
              linha(ler(parte(1).trim())[0]?.tokens).filter((p) => !p.bloco),
            )
          : [],
        corpo = blocos(ler(limpar(parte(2))));
      saida.push({
        type: "dobra",
        attrs: { aberta: /^<details[^>]*\sopen/i.test(m[0]) },
        content: [
          { type: "resumo", ...(nome.length ? { content: nome } : {}) },
          ...(corpo.length ? corpo : [paragrafo([])]),
        ],
      });
    }
    fora(cru.slice(fim));
    return saida;
  };
  const item = (i) => {
    if (i.task && i.checked) virou.push("x");
    const b = blocos(i.tokens);
    return {
      type: "list_item",
      ...(i.task ? { attrs: { feito: !!i.checked } } : {}),
      content: b[0]?.type === "paragraph" ? b : [paragrafo([]), ...b],
    };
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
        case "heading":
          return comBlocos(linha(t.tokens), (content) => ({
            type: "heading",
            attrs: { level: Math.min(3, t.depth) },
            [NIVEL]: t.depth,
            content,
          }));
        case "paragraph":
        case "text":
          return temTrecho(t) ? html(t.raw) : comBlocos(linha(t.tokens ?? [t]));
        case "list": {
          // A lista conta sozinha a partir do primeiro. Escrever 1 em todos também vale.
          const numeros = t.items.map((i) => /^\s*(\d+)[.)]/.exec(i.raw)?.[1]);
          if (
            numeros.every((x, k) => Number(x) === Number(numeros[0]) + k) ||
            numeros.every((x) => x === numeros[0])
          )
            virou.push(numeros.join(" "));
          return [
            {
              type: t.ordered ? "ordered_list" : "bullet_list",
              ...(t.ordered ? { attrs: { order: Number(t.start) || 1 } } : {}),
              content: t.items.map(item),
            },
          ];
        }
        case "blockquote": {
          const c = /^\[!([\w-]+)\][+-]?[ \t]*([^\n]*)\n?/.exec(t.text ?? "");
          if (!c) {
            const b = blocos(t.tokens);
            return b.length ? [{ type: "citacao", content: b }] : [];
          }
          if (
            COR_DO_CALLOUT[c[1].toLowerCase()] ||
            AZUIS.has(c[1].toLowerCase())
          )
            virou.push(c[1]);
          // O nome do callout vira a primeira linha, em negrito.
          const dentro = [
            ...(c[2].trim()
              ? comBlocos(linha(ler(`**${c[2].trim()}**`)[0].tokens))
              : []),
            ...blocos(ler(t.text.slice(c[0].length))),
          ];
          return [
            {
              type: "citacao",
              attrs: { cor: COR_DO_CALLOUT[c[1].toLowerCase()] ?? "#1864ab" },
              content: dentro.length ? dentro : [paragrafo([])],
            },
          ];
        }
        case "code": {
          const [linguagem = "", ...resto] = (t.lang ?? "").trim().split(/\s+/);
          if (resto.length)
            avisar(
              "nome de um bloco de código, que foi para a linha de cima",
              resto.join(" "),
            );
          return [
            ...(resto.length ? [paragrafo(texto(resto.join(" ")))] : []),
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
    corpo = m ? inteira.slice(m[0].length) : inteira,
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
  /** Do que se escreve aqui não há outra cópia. O bloco em que uma palavra sumiria fica como foi escrito. */
  const conferir = (pedacos, escrito) => {
    const antes = [aproveitados, definicoes];
    virou = [];
    aproveitados = new Set(aproveitados);
    definicoes = [...definicoes];
    const b = blocos(pedacos);
    if (!tudo || !perdeuPalavra(escrito, [...dizeres(b), ...virou])) return b;
    [aproveitados, definicoes] = antes;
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
  for (const d of definicoes)
    if (!aproveitados.has(qualDefinicao(d.tag, d.href)))
      saida.push(...comoEscrito(d.raw));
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
