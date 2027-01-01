// O documento de uma nota. Texto, desenho, áudio, imagem e outras notas são partes do mesmo fluxo.
import { t } from "./idiomas";
import {
  DOMSerializer,
  Fragment,
  Schema,
  Slice,
  Mark,
  Node,
  type NodeSpec,
} from "prosemirror-model";

export type Traco = any;
/** Traços em espaço de desenho, áudio e imagem moram no bloco. Traços sobre texto moram nas palavras, pela marca "risco". */
const tracos = { default: null };
/** Ligações do bloco com pontos de um áudio, como as que o texto tem pela marca "momento". */
const momentos = { default: null };
const TIPOS_DE_TRACO = new Set([
  "freedraw",
  "line",
  "arrow",
  "rectangle",
  "ellipse",
  "diamond",
  "text",
]);

export function limparTracos(lista: unknown): Traco[] | null {
  if (!Array.isArray(lista)) return null;
  const bons = lista
    .filter(
      (e) =>
        e &&
        TIPOS_DE_TRACO.has(e.type) &&
        !e.isDeleted &&
        Number.isFinite(e.x) &&
        Number.isFinite(e.y) &&
        (e.points === undefined || Array.isArray(e.points)),
    )
    .map((e) => ({ ...e, link: null, frameId: null }));
  return bons.length ? bons : null;
}
function lerTracos(d: HTMLElement): Traco[] | null {
  if (!d.dataset.tracos) return null;
  try {
    return limparTracos(JSON.parse(d.dataset.tracos));
  } catch {
    return null;
  }
}
/** Blocos inteiros, sem texto por dentro. Os traços feitos sobre eles moram neles. */
export const BLOCOS_FECHADOS: ReadonlySet<string> = new Set([
  "espaco",
  "material",
  "consulta",
  "interativo",
  "equacao",
  "kanban",
]);
export interface Cartao {
  texto: string;
  /** Um cartão que é uma nota. */ nota?: string;
}
export interface Coluna {
  nome: string;
  cartoes: Cartao[];
}
function lerColunas(d: HTMLElement): Coluna[] {
  try {
    const lidas = JSON.parse(d.dataset.kanban ?? "[]");
    return Array.isArray(lidas)
      ? lidas.map((c) => ({
          nome: String(c?.nome ?? ""),
          cartoes: (Array.isArray(c?.cartoes) ? c.cartoes : []).map(
            (x: any) => ({
              texto: String(x?.texto ?? ""),
              ...(typeof x?.nota === "string" ? { nota: x.nota } : {}),
            }),
          ),
        }))
      : [];
  } catch {
    return [];
  }
}
function lerMomentos(d: HTMLElement) {
  try {
    const lista = JSON.parse(d.dataset.momentos ?? "null");
    const bons = Array.isArray(lista)
      ? lista
          .filter((m) => typeof m?.audio === "string" && Number.isFinite(m.t))
          .map((m) => ({
            audio: m.audio,
            t: m.t,
            fim: Number.isFinite(m.fim) ? m.fim : null,
            exato: m.exato !== false,
          }))
      : [];
    return bons.length ? bons : null;
  } catch {
    return null;
  }
}

/** Só entra o que tem um valor possível. O resto fica no padrão. */
function lerConsulta(d: HTMLElement) {
  let lida: Record<string, unknown> = {};
  try {
    lida = JSON.parse(d.dataset.consulta ?? "{}") ?? {};
  } catch {
    /* fica o padrão */
  }
  const ler = (chave: string, ...valores: string[]) =>
      valores.includes(lida[chave] as string) ? { [chave]: lida[chave] } : {},
    texto = (chave: string) =>
      typeof lida[chave] === "string" ? { [chave]: lida[chave] } : {};
  return {
    ...ler("mostra", "notas", "favoritos", "tarefas", "gravacoes", "proximo"),
    ...ler("ordem", "alterada", "criada", "nome", "manual", "dia"),
    ...ler("forma", "cartoes", "lista", "tabela"),
    ...texto("espaco"),
    ...texto("pasta"),
    ...texto("titulo"),
    ...texto("onde"),
    ...(Array.isArray(lida.campos)
      ? { campos: lida.campos.filter((x) => typeof x === "string") }
      : {}),
    ...(typeof (lida.porCampo as any)?.campo === "string"
      ? {
          porCampo: {
            campo: (lida.porCampo as any).campo,
            desce: !!(lida.porCampo as any).desce,
          },
        }
      : {}),
    ...(Number.isInteger(lida.quantas) && (lida.quantas as number) >= 0
      ? { quantas: lida.quantas }
      : {}),
    ...(Array.isArray(lida.sequencia)
      ? { sequencia: lida.sequencia.filter((x) => typeof x === "string") }
      : {}),
    ...(Array.isArray(lida.fora)
      ? { fora: lida.fora.filter((x) => typeof x === "string") }
      : {}),
    ...(typeof lida.so === "boolean" ? { so: lida.so } : {}),
    ...(typeof lida.filtros === "boolean" ? { filtros: lida.filtros } : {}),
  };
}

const bloco = "block solto";
/** Uma célula aceita o mesmo que a página, menos colunas e outra tabela. */
const celula = (tag: "td" | "th", tableRole: string): NodeSpec => ({
  content:
    "(paragraph | heading | citacao | bullet_list | ordered_list | code_block | dobra | regua | espaco | material | consulta | interativo | equacao | kanban)+",
  isolating: true,
  tableRole,
  attrs: {
    colspan: { default: 1 },
    rowspan: { default: 1 },
    colwidth: { default: null },
    alinhar: { default: null },
  },
  parseDOM: [
    {
      tag,
      getAttrs: (d: HTMLElement) => {
        const colspan = Number(d.getAttribute("colspan")) || 1,
          larguras = (d.dataset.colwidth ?? "").split(",").map(Number),
          lado = d.style.textAlign || d.getAttribute("align");
        return {
          colspan,
          rowspan: Number(d.getAttribute("rowspan")) || 1,
          colwidth:
            larguras.length === colspan && larguras.every((l) => l > 0)
              ? larguras
              : null,
          alinhar: lado === "center" || lado === "right" ? lado : null,
        };
      },
    },
  ],
  toDOM: ({ attrs: { colspan, rowspan, colwidth, alinhar } }: Node) => [
    tag,
    {
      ...(colspan > 1 ? { colspan } : {}),
      ...(rowspan > 1 ? { rowspan } : {}),
      ...(colwidth ? { "data-colwidth": colwidth.join(",") } : {}),
      ...(alinhar ? { style: `text-align: ${alinhar}` } : {}),
    },
    0,
  ],
});
const nodes = {
  /** A folha normal quebra o texto sempre no mesmo lugar. A larga acompanha a janela. */
  doc: { content: "titulo block+", attrs: { larga: { default: false } } },
  titulo: {
    content: "text*",
    marks: "risco",
    defining: true,
    parseDOM: [{ tag: "h1[data-titulo]", priority: 60 }],
    toDOM: () => ["h1", { class: "titulo", "data-titulo": "" }, 0],
  },
  paragraph: {
    content: "inline*",
    group: bloco,
    parseDOM: [{ tag: "p" }],
    toDOM: () => ["p", 0],
  },
  heading: {
    /** Fechado, esconde a seção: o que vem até o próximo título do mesmo nível. */
    attrs: { level: { default: 2 }, fechado: { default: false } },
    content: "inline*",
    group: bloco,
    defining: true,
    parseDOM: [1, 2, 3, 4, 5, 6].map((n) => ({
      tag: `h${n}`,
      getAttrs: (d: HTMLElement) => ({
        level: Number(d.dataset.nivel) || Math.min(3, n),
        fechado: d.dataset.fechado === "1",
      }),
    })),
    toDOM: (n: Node) => [
      `h${n.attrs.level + 1}`,
      {
        "data-nivel": n.attrs.level,
        ...(n.attrs.fechado ? { "data-fechado": "1" } : {}),
      },
      0,
    ],
  },
  /** Com cor, é um destaque. */
  citacao: {
    content: "solto+",
    group: bloco,
    defining: true,
    attrs: { cor: { default: null } },
    parseDOM: [
      {
        tag: "blockquote",
        getAttrs: (d: HTMLElement) => ({
          cor: /^#[0-9a-f]{6}$/i.test(d.dataset.destaque ?? "")
            ? d.dataset.destaque
            : null,
        }),
      },
    ],
    toDOM: (n: Node) => [
      "blockquote",
      n.attrs.cor ? { "data-destaque": n.attrs.cor } : {},
      0,
    ],
  },
  bullet_list: {
    content: "list_item+",
    group: bloco,
    parseDOM: [{ tag: "ul" }],
    toDOM: () => ["ul", 0],
  },
  ordered_list: {
    content: "list_item+",
    group: bloco,
    attrs: { order: { default: 1 } },
    parseDOM: [
      {
        tag: "ol",
        getAttrs: (d: HTMLElement) => ({
          order: Number(d.getAttribute("start")) || 1,
        }),
      },
    ],
    toDOM: (n: Node) => ["ol", { start: n.attrs.order }, 0],
  },
  list_item: {
    /** Fechado, só a primeira linha fica à vista. */
    content: "paragraph solto*",
    defining: true,
    attrs: { feito: { default: null }, fechado: { default: false } },
    parseDOM: [
      {
        tag: "li",
        getAttrs: (d: HTMLElement) => ({
          feito:
            d.dataset.feito === undefined ? null : d.dataset.feito === "true",
          fechado: d.dataset.fechado === "1",
        }),
      },
    ],
    toDOM: (n: Node) => [
      "li",
      {
        ...(n.attrs.feito === null
          ? {}
          : { "data-feito": String(n.attrs.feito) }),
        ...(n.attrs.fechado ? { "data-fechado": "1" } : {}),
      },
      0,
    ],
  },
  code_block: {
    content: "text*",
    marks: "risco momento ancora",
    group: bloco,
    code: true,
    defining: true,
    attrs: { linguagem: { default: null } },
    parseDOM: [
      {
        tag: "pre",
        preserveWhitespace: "full",
        getAttrs: (d: HTMLElement) => ({
          linguagem:
            d.dataset.linguagem ||
            /\blanguage-([\w+#-]+)/.exec(
              `${d.className} ${d.firstElementChild?.className ?? ""}`,
            )?.[1] ||
            null,
        }),
      },
    ],
    toDOM: (n: Node) => [
      "pre",
      n.attrs.linguagem ? { "data-linguagem": n.attrs.linguagem } : {},
      ["code", 0],
    ],
  },
  /** Bloco recolhível. Só o nome fica à vista quando está fechado. Aceita tudo o que a página aceita, inclusive colunas. */
  dobra: {
    content: "resumo block+",
    group: bloco,
    defining: true,
    attrs: { aberta: { default: true } },
    parseDOM: [
      {
        tag: "details",
        getAttrs: (d: HTMLElement) => ({ aberta: d.hasAttribute("open") }),
      },
    ],
    toDOM: (n: Node) => ["details", n.attrs.aberta ? { open: "" } : {}, 0],
  },
  resumo: {
    content: "inline*",
    defining: true,
    parseDOM: [{ tag: "summary" }],
    toDOM: () => ["summary", { class: "resumo" }, 0],
  },
  regua: { group: bloco, parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] },
  colunas: {
    content: "coluna+",
    group: "block",
    isolating: true,
    parseDOM: [{ tag: "div.colunas" }],
    toDOM: () => ["div", { class: "colunas" }, 0],
  },
  coluna: {
    content: "solto+",
    attrs: { largura: { default: 1 } },
    isolating: true,
    parseDOM: [
      {
        tag: "div.coluna",
        getAttrs: (d: HTMLElement) => ({
          largura: Number(d.style.flexGrow) || 1,
        }),
      },
    ],
    toDOM: (n: Node) => [
      "div",
      { class: "coluna", style: `flex-grow:${n.attrs.largura}` },
      0,
    ],
  },
  tabela: {
    content: "linha+",
    group: bloco,
    isolating: true,
    tableRole: "table",
    parseDOM: [{ tag: "table" }],
    toDOM: () => ["table", ["tbody", 0]],
  },
  linha: {
    content: "(celula | cabecalho)*",
    tableRole: "row",
    parseDOM: [{ tag: "tr" }],
    toDOM: () => ["tr", 0],
  },
  celula: celula("td", "cell"),
  cabecalho: celula("th", "header_cell"),
  /** Trecho em branco da página, aberto por um desenho. */
  espaco: {
    group: bloco,
    atom: true,
    attrs: { altura: { default: 180 }, tracos, momentos },
    leafText: (n: Node) =>
      (n.attrs.tracos ?? [])
        .filter((e: Traco) => e.type === "text")
        .map((e: Traco) => e.text)
        .join("\n"),
    parseDOM: [
      {
        tag: "div[data-espaco]",
        getAttrs: (d: HTMLElement) => ({
          altura: Number(d.dataset.espaco) || 180,
          tracos: lerTracos(d),
          momentos: lerMomentos(d),
        }),
      },
    ],
    toDOM: (n: Node) => ["div", { "data-espaco": n.attrs.altura }],
  },
  /** Áudio, imagem ou outra nota. Fica guardado à parte e aparece aqui. */
  material: {
    group: bloco,
    atom: true,
    attrs: {
      id: {},
      largura: { default: null },
      /** Vale para uma nota: só o título à vista. */ fechado: {
        default: false,
      },
      tracos,
      momentos,
    },
    parseDOM: [
      {
        tag: "div[data-material]",
        getAttrs: (d: HTMLElement) => ({
          id: d.dataset.material,
          largura: Number(d.dataset.largura) || null,
          fechado: d.dataset.fechado === "1",
          tracos: lerTracos(d),
          momentos: lerMomentos(d),
        }),
      },
    ],
    toDOM: (n: Node) => [
      "div",
      {
        "data-material": n.attrs.id,
        "data-largura": n.attrs.largura ?? "",
        ...(n.attrs.fechado ? { "data-fechado": "1" } : {}),
      },
    ],
  },
  /** Uma lista que se atualiza sozinha: notas, tarefas, gravações. O que ela procura está em "Consulta", no acervo. */
  consulta: {
    group: bloco,
    atom: true,
    attrs: {
      mostra: { default: "notas" },
      espaco: { default: null },
      pasta: { default: null },
      ordem: { default: "alterada" },
      sequencia: { default: null },
      so: { default: false },
      fora: { default: null },
      onde: { default: null },
      campos: { default: null },
      porCampo: { default: null },
      forma: { default: "lista" },
      quantas: { default: 8 },
      filtros: { default: false },
      titulo: { default: null },
      tracos,
      momentos,
    },
    parseDOM: [
      {
        tag: "div[data-consulta]",
        getAttrs: (d: HTMLElement) => ({
          ...lerConsulta(d),
          tracos: lerTracos(d),
          momentos: lerMomentos(d),
        }),
      },
    ],
    toDOM: (n: Node) => {
      const { tracos: _, momentos: __, ...procura } = n.attrs;
      return ["div", { "data-consulta": JSON.stringify(procura) }];
    },
  },
  /** Um HTML que roda isolado dentro da página. Sem altura escolhida, ele acompanha o conteúdo, e "altura" guarda a última medida para a página já abrir do tamanho certo. */
  interativo: {
    group: bloco,
    atom: true,
    attrs: {
      codigo: { default: "" },
      altura: { default: 160 },
      fixa: { default: false },
      tracos,
      momentos,
    },
    parseDOM: [
      {
        tag: "div[data-interativo]",
        getAttrs: (d: HTMLElement) => ({
          codigo: d.dataset.interativo,
          altura: Math.max(40, Math.min(3000, Number(d.dataset.altura) || 160)),
          fixa: d.dataset.fixa === "1",
          tracos: lerTracos(d),
          momentos: lerMomentos(d),
        }),
      },
    ],
    toDOM: (n: Node) => [
      "div",
      {
        "data-interativo": n.attrs.codigo,
        "data-altura": n.attrs.altura,
        ...(n.attrs.fixa ? { "data-fixa": "1" } : {}),
      },
    ],
  },
  /** Uma fórmula em LaTeX numa linha só dela. */
  equacao: {
    group: bloco,
    atom: true,
    attrs: { tex: { default: "" }, tracos, momentos },
    parseDOM: [
      {
        tag: "div[data-equacao]",
        getAttrs: (d: HTMLElement) => ({
          tex: d.dataset.equacao,
          tracos: lerTracos(d),
          momentos: lerMomentos(d),
        }),
      },
    ],
    toDOM: (n: Node) => ["div", { "data-equacao": n.attrs.tex }],
  },
  /** Colunas de cartões. */
  kanban: {
    group: bloco,
    atom: true,
    attrs: { colunas: { default: [] }, tracos, momentos },
    parseDOM: [
      {
        tag: "div[data-kanban]",
        getAttrs: (d: HTMLElement) => ({
          colunas: lerColunas(d),
          tracos: lerTracos(d),
          momentos: lerMomentos(d),
        }),
      },
    ],
    toDOM: (n: Node) => [
      "div",
      { "data-kanban": JSON.stringify(n.attrs.colunas) },
    ],
  },
  formula: {
    group: "inline",
    inline: true,
    atom: true,
    attrs: { tex: { default: "" } },
    parseDOM: [
      {
        tag: "span[data-formula]",
        getAttrs: (d: HTMLElement) => ({ tex: d.dataset.formula }),
      },
    ],
    toDOM: (n: Node) => ["span", { "data-formula": n.attrs.tex }],
  },
  /** Um dia do calendário, em AAAA-MM-DD. Na tela ele se diz em relação a hoje. */
  data: {
    group: "inline",
    inline: true,
    atom: true,
    attrs: { dia: {} },
    parseDOM: [
      {
        tag: "span[data-dia]",
        getAttrs: (d: HTMLElement) =>
          /^\d{4}-\d{2}-\d{2}$/.test(d.dataset.dia ?? "")
            ? { dia: d.dataset.dia }
            : false,
      },
    ],
    toDOM: (n: Node) => ["span", { "data-dia": n.attrs.dia }, n.attrs.dia],
  },
  /** Mostra o título da nota ou, se houver, o texto escrito para esta frase. */
  vinculo: {
    group: "inline",
    inline: true,
    atom: true,
    attrs: {
      id: {},
      texto: { default: null },
      /** A âncora do trecho a que ele leva, em vez do começo da nota. */
      trecho: { default: null },
    },
    parseDOM: [
      {
        tag: "span[data-vinculo]",
        getAttrs: (d: HTMLElement) => ({
          id: d.dataset.vinculo,
          texto: d.dataset.texto || null,
          trecho: d.dataset.trecho || null,
        }),
      },
    ],
    toDOM: (n: Node) => [
      "span",
      {
        "data-vinculo": n.attrs.id,
        ...(n.attrs.texto ? { "data-texto": n.attrs.texto } : {}),
        ...(n.attrs.trecho ? { "data-trecho": n.attrs.trecho } : {}),
      },
    ],
  },
  quebra: {
    inline: true,
    group: "inline",
    selectable: false,
    linebreakReplacement: true,
    parseDOM: [{ tag: "br" }],
    toDOM: () => ["br"],
  },
  text: { group: "inline" },
};

export const esquema = new Schema({
  nodes: nodes as unknown as Record<keyof typeof nodes, NodeSpec>,
  marks: {
    /** Traços feitos sobre estas palavras. Eles as acompanham quando o texto muda de lugar. Os da margem seguem só a altura da linha. */
    risco: {
      attrs: { id: {}, tracos: {}, margem: { default: false } },
      inclusive: false,
      excludes: "",
      parseDOM: [
        {
          tag: "span[data-risco]",
          getAttrs: (d) => {
            const e = d as HTMLElement,
              lidos = lerTracos(e);
            return lidos
              ? {
                  id: e.dataset.risco,
                  tracos: lidos,
                  margem: e.dataset.margem === "1",
                }
              : false;
          },
        },
      ],
      toDOM: (m: Mark) => ["span", { "data-risco": m.attrs.id }, 0],
    },
    /** O ponto a que um link para trecho leva. Não aparece, e acompanha as palavras quando elas mudam de lugar ou de nota. */
    ancora: {
      attrs: { id: {} },
      inclusive: false,
      excludes: "",
      parseDOM: [
        {
          tag: "span[data-ancora]",
          getAttrs: (d) => ({ id: (d as HTMLElement).dataset.ancora }),
        },
      ],
      toDOM: (m: Mark) => ["span", { "data-ancora": m.attrs.id }, 0],
    },
    /** Liga o texto a um instante, ou a um trecho, de um áudio. A mesma frase pode apontar para mais de uma gravação. */
    momento: {
      attrs: {
        audio: {},
        t: {},
        fim: { default: null },
        exato: { default: true },
      },
      inclusive: false,
      excludes: "",
      parseDOM: [
        {
          tag: "span[data-momento]",
          getAttrs: (d) => {
            const e = d as HTMLElement;
            return {
              audio: e.dataset.momento,
              t: Number(e.dataset.t) || 0,
              fim: Number(e.dataset.fim) || null,
              exato: e.dataset.exato !== "0",
            };
          },
        },
      ],
      toDOM: (m: Mark) => [
        "span",
        {
          class: "momento",
          "data-momento": m.attrs.audio,
          "data-t": m.attrs.t,
          "data-fim": m.attrs.fim ?? "",
          "data-exato": m.attrs.exato ? "1" : "0",
        },
        0,
      ],
    },
    link: {
      attrs: { href: {} },
      inclusive: false,
      parseDOM: [
        {
          tag: 'a[href^="http"], a[href^="/api/midia/"]',
          getAttrs: (d) => ({ href: (d as HTMLElement).getAttribute("href") }),
        },
      ],
      toDOM: (m: Mark) => [
        "a",
        {
          href: m.attrs.href,
          title: t("Ctrl+clique abre"),
          rel: "noopener noreferrer",
          target: "_blank",
        },
        0,
      ],
    },
    cor: {
      attrs: { hex: {} },
      parseDOM: [
        {
          tag: "span[data-cor]",
          getAttrs: (d) => ({ hex: (d as HTMLElement).dataset.cor }),
        },
      ],
      toDOM: (m: Mark) => ["span", { "data-cor": m.attrs.hex }, 0],
    },
    realce: {
      attrs: { hex: { default: "#f2b705" } },
      parseDOM: [
        {
          tag: "mark",
          getAttrs: (d) => ({
            hex: (d as HTMLElement).dataset.realce ?? "#f2b705",
          }),
        },
      ],
      toDOM: (m: Mark) => ["mark", { "data-realce": m.attrs.hex }, 0],
    },
    strong: {
      parseDOM: [
        { tag: "strong" },
        { tag: 'b:not([style*="font-weight:normal"])' },
      ],
      toDOM: () => ["strong", 0],
    },
    em: { parseDOM: [{ tag: "em" }, { tag: "i" }], toDOM: () => ["em", 0] },
    tachado: {
      parseDOM: [{ tag: "s" }, { tag: "del" }],
      toDOM: () => ["s", 0],
    },
    code: { code: true, parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] },
  },
});

/** Lê uma nota gravada. Uma marca que se repete no mesmo texto não impede de abrir, e as repetidas saem. */
export function lerNota(conteudo: unknown): Node {
  const doc = Node.fromJSON(esquema, conteudo);
  try {
    doc.check();
    return doc;
  } catch {
    const limpa = semMarcasRepetidas(doc);
    limpa.check();
    return limpa;
  }
}
function semMarcasRepetidas(no: Node): Node {
  const marcas = no.marks.reduce((l, m) => m.addToSet(l), Mark.none);
  if (no.isText) return no.mark(marcas);
  const dentro: Node[] = [];
  no.forEach((f) => dentro.push(semMarcasRepetidas(f)));
  return no.type.create(no.attrs, Fragment.from(dentro), marcas);
}

// Ao copiar, os traços vão junto no HTML. Na tela eles são desenhados numa camada, fora do texto.
const nosDaArea = DOMSerializer.nodesFromSchema(esquema),
  marcasDaArea = DOMSerializer.marksFromSchema(esquema);
for (const nome of BLOCOS_FECHADOS) {
  const original = nosDaArea[nome];
  nosDaArea[nome] = (no) => {
    const [tag, atributos, ...resto] = original(no) as unknown as any[];
    return [
      tag,
      {
        ...atributos,
        ...(no.attrs.tracos?.length
          ? { "data-tracos": JSON.stringify(no.attrs.tracos) }
          : {}),
        ...(no.attrs.momentos?.length
          ? { "data-momentos": JSON.stringify(no.attrs.momentos) }
          : {}),
      },
      ...resto,
    ] as any;
  };
}
marcasDaArea.risco = (m) => [
  "span",
  {
    "data-risco": m.attrs.id,
    "data-margem": m.attrs.margem ? "1" : "0",
    "data-tracos": JSON.stringify(m.attrs.tracos),
  },
  0,
];
export const paraCopiar = new DOMSerializer(nosDaArea, marcasDaArea);

/** Uma cópia precisa de traços próprios, para que apagar um não apague o outro. Os links para um trecho continuam no original. */
export function renovarTracos(
  pedaco: Slice,
  renovar: (t: Traco[]) => Traco[],
  novoId: () => string,
  comAncora: (id: string) => boolean = () => false,
): Slice {
  const novas = new Map<string, Mark>();
  const marcas = (lista: readonly Mark[]) =>
    lista.flatMap((m) => {
      if (m.type === esquema.marks.ancora)
        return comAncora(m.attrs.id) ? m : [];
      if (m.type !== esquema.marks.risco) return m;
      if (!novas.has(m.attrs.id))
        novas.set(
          m.attrs.id,
          m.type.create({
            ...m.attrs,
            id: novoId(),
            tracos: renovar(m.attrs.tracos),
          }),
        );
      return novas.get(m.attrs.id)!;
    });
  const refazer = (f: Fragment): Fragment => {
    const saida: Node[] = [];
    f.forEach((no) => {
      if (no.isText) saida.push(no.mark(marcas(no.marks)));
      else
        saida.push(
          no.type.create(
            no.attrs.tracos
              ? { ...no.attrs, tracos: renovar(no.attrs.tracos) }
              : no.attrs,
            refazer(no.content),
            marcas(no.marks),
          ),
        );
    });
    return Fragment.fromArray(saida);
  };
  return new Slice(refazer(pedaco.content), pedaco.openStart, pedaco.openEnd);
}

export const VAZIO = {
  type: "doc",
  content: [{ type: "titulo" }, { type: "paragraph" }],
};
