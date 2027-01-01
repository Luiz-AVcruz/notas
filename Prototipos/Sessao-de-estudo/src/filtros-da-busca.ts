// O que se escreve numa busca ou no filtro de uma lista: palavras, "frase", -sem, OU, #etiqueta, pasta:, título:, tarefa:, [campo] e [campo:valor].
import {
  itens,
  lugares,
  normalizar,
  tarefasDe,
  trechos,
  versaoDosTitulos,
  type Item,
  type Trecho,
} from "./acervo";
import { temEtiqueta } from "./etiquetas";

type Tipo =
  "texto" | "etiqueta" | "pasta" | "titulo" | "tarefa" | "feita" | "campo";
export interface Termo {
  tipo: Tipo;
  valor: string;
  campo?: string;
  nega: boolean;
}
const NOMES: Record<string, Tipo> = {
  tag: "etiqueta",
  etiqueta: "etiqueta",
  pasta: "pasta",
  path: "pasta",
  folder: "pasta",
  titulo: "titulo",
  title: "titulo",
  file: "titulo",
  tarefa: "tarefa",
  task: "tarefa",
  "task-todo": "tarefa",
  feita: "feita",
  done: "feita",
  "task-done": "feita",
};
/** Cada grupo é uma alternativa, e uma nota serve se cumprir tudo de um deles. */
export function interpretarBusca(escrito: string): Termo[][] {
  const grupos: Termo[][] = [[]];
  for (const m of escrito.matchAll(
    /(-?)(?:\[([^\]:]+)(?::([^\]]*))?\]|([\p{L}-]+):(?:"([^"]*)"|(\S*))|"([^"]*)"|(\S+))/gu,
  )) {
    const nega = m[1] === "-",
      incluirTermo = (tipo: Tipo, valor: string, campo?: string) => {
        if (valor || campo)
          grupos
            .at(-1)!
            .push({ tipo, valor: normalizar(valor.trim()), campo, nega });
      };
    if (m[2] !== undefined) {
      incluirTermo("campo", m[3] ?? "", normalizar(m[2].trim()));
      continue;
    }
    const tipo = m[4] && NOMES[normalizar(m[4])];
    if (tipo) {
      const valor = m[5] ?? m[6] ?? "";
      if (valor)
        incluirTermo(
          tipo,
          tipo === "etiqueta" ? valor.replace(/^#/, "") : valor,
        );
      else if (tipo === "tarefa" || tipo === "feita")
        grupos.at(-1)!.push({ tipo, valor: "", nega });
      continue;
    }
    if (m[7] !== undefined) {
      incluirTermo("texto", m[7]);
      continue;
    }
    const palavra = m[8] ?? m[0].slice(m[1].length);
    if (/^(OR|OU)$/.test(palavra)) {
      if (grupos.at(-1)!.length) grupos.push([]);
      continue;
    }
    if (
      /^#[\p{L}\p{N}_][\p{L}\p{N}_/-]*$/u.test(palavra) &&
      /\p{L}/u.test(palavra)
    )
      incluirTermo("etiqueta", palavra.slice(1));
    else incluirTermo("texto", palavra);
  }
  return grupos.filter((g) => g.length);
}
interface Lido {
  versao: number;
  trechos: Trecho[];
  /** O texto de cada trecho, já sem acento. */
  textos: string[];
  /** O texto de um link muda com o título da nota ou do trecho a que ele leva. */
  temLink: boolean;
}
const lidos = new WeakMap<object, Lido>();
const temLink = (no: any): boolean =>
  no?.type === "vinculo" || !!no?.content?.some(temLink);
/** O conteúdo novo é sempre outro objeto, então o que já foi lido vale até a nota mudar. */
export function lidoParaBusca(i: Item): Lido & { titulo: string } {
  let l = lidos.get(i.conteudo);
  if (!l || (l.temLink && l.versao !== versaoDosTitulos)) {
    const todos = trechos(i);
    l = {
      versao: versaoDosTitulos,
      trechos: todos,
      textos: todos.map((x) => normalizar(x.texto)),
      temLink: temLink(i.conteudo),
    };
    lidos.set(i.conteudo, l);
  }
  return { ...l, titulo: normalizar(i.titulo) };
}
let lendo = 0;
/** Lê as notas aos poucos, entre um quadro e outro, para a primeira busca não parar a tela. */
export function prepararBusca() {
  clearTimeout(lendo);
  const faltam = [...itens.values()].filter((i) => !lidos.has(i.conteudo));
  const seguir = () => {
    const ate = performance.now() + 6;
    while (faltam.length && performance.now() < ate) {
      const i = itens.get(faltam.pop()!.id);
      if (i) lidoParaBusca(i);
    }
    if (faltam.length) lendo = window.setTimeout(seguir, 10);
  };
  seguir();
}
export const valorEscrito = (v: unknown): string =>
  Array.isArray(v)
    ? v.join(", ")
    : typeof v === "boolean"
      ? v
        ? "sim"
        : "não"
      : String(v ?? "");
function atendeAoTermo(i: Item, x: Termo): boolean {
  switch (x.tipo) {
    case "texto": {
      const { titulo, textos } = lidoParaBusca(i);
      return (
        titulo.includes(x.valor) || textos.some((y) => y.includes(x.valor))
      );
    }
    case "etiqueta":
      return temEtiqueta(i, x.valor);
    case "pasta":
      return Object.values(lugares(i)).some((p) => {
        const n = normalizar(p);
        return (
          n === x.valor ||
          n.startsWith(`${x.valor}/`) ||
          n.split("/").some((parte) => parte.startsWith(x.valor))
        );
      });
    case "titulo":
      return normalizar(i.titulo).includes(x.valor);
    case "tarefa":
    case "feita":
      return tarefasDe(i).some(
        (y) =>
          y.feita === (x.tipo === "feita") &&
          normalizar(y.texto).includes(x.valor),
      );
    case "campo": {
      const par = Object.entries(i.propriedades ?? {}).find(
        ([k]) => normalizar(k) === x.campo,
      );
      if (!par) return false;
      if (!x.valor) return true;
      const [, v] = par,
        conta = /^([<>]=?)\s*(.+)$/.exec(x.valor);
      if (conta) {
        const a = typeof v === "number" ? v : String(v),
          b = typeof v === "number" ? Number(conta[2]) : conta[2];
        return conta[1] === "<"
          ? a < b
          : conta[1] === ">"
            ? a > b
            : conta[1] === "<="
              ? a <= b
              : a >= b;
      }
      if (typeof v === "boolean")
        return (v ? ["sim", "true", "yes"] : ["nao", "false", "no"]).includes(
          x.valor,
        );
      return Array.isArray(v)
        ? v.some((y) => normalizar(y).includes(x.valor))
        : normalizar(String(v)).includes(x.valor);
    }
  }
}
export const atendeABusca = (i: Item, grupos: Termo[][]) =>
  !grupos.length ||
  grupos.some((g) => g.every((x) => atendeAoTermo(i, x) !== x.nega));
/** As palavras que se destacam nos trechos achados. */
export const palavrasDe = (grupos: Termo[][]) => [
  ...new Set(
    grupos
      .flat()
      .filter(
        (x) =>
          !x.nega &&
          x.valor &&
          ["texto", "tarefa", "feita", "titulo", "etiqueta"].includes(x.tipo),
      )
      .map((x) => (x.tipo === "etiqueta" ? `#${x.valor}` : x.valor)),
  ),
];
export const camposUsados = () =>
  [
    ...new Set(
      [...itens.values()].flatMap((i) => Object.keys(i.propriedades ?? {})),
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
