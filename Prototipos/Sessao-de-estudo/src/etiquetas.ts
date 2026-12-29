// As etiquetas escritas nas notas. "#música/teoria" fica dentro de "#música".
import { itens, lugares, normalizar, type Item } from "./acervo";

/** Precisa de ao menos uma letra, para "#1" continuar sendo só um número. */
export const ETIQUETA =
  /(^|[\s([{"'“])#((?=[\p{L}\p{N}_/-]*\p{L})[\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu;
const limparEtiqueta = (x: string) => x.replace(/^#/, "").replace(/\/+$/, "");
const etiquetasLidas = new WeakMap<object, string[]>();
export function etiquetasNoTexto(texto: string): string[] {
  return [...texto.matchAll(ETIQUETA)].map((m) => limparEtiqueta(m[2]));
}
export function etiquetasDe(i: Item): string[] {
  if (i.tipo !== "nota") return [];
  let escritas = etiquetasLidas.get(i.conteudo);
  if (!escritas) {
    const achadas: string[] = [];
    const andar = (no: any) => {
      if (no.type === "code_block") return;
      if (no.type === "kanban") {
        for (const c of no.attrs?.colunas ?? [])
          for (const x of c.cartoes ?? [])
            achadas.push(...etiquetasNoTexto(String(x.texto ?? "")));
        return;
      }
      if (no.content?.some((f: any) => f.type === "text"))
        achadas.push(
          ...etiquetasNoTexto(
            no.content
              .map((f: any) =>
                f.type === "text" &&
                !f.marks?.some((m: any) => m.type === "code")
                  ? f.text
                  : " ",
              )
              .join(""),
          ),
        );
      no.content?.forEach(andar);
    };
    andar(i.conteudo);
    etiquetasLidas.set(i.conteudo, (escritas = achadas));
  }
  const p = i.propriedades?.etiquetas ?? i.propriedades?.tags,
    daNota = Array.isArray(p)
      ? p.map(limparEtiqueta)
      : typeof p === "string"
        ? p.split(/[,\s]+/).map(limparEtiqueta)
        : [];
  const vistas = new Map<string, string>();
  for (const x of [...escritas, ...daNota])
    if (x && !vistas.has(normalizar(x))) vistas.set(normalizar(x), x);
  return [...vistas.values()];
}
export const temEtiqueta = (i: Item, qual: string) => {
  const q = normalizar(limparEtiqueta(qual));
  return etiquetasDe(i).some((x) => {
    const n = normalizar(x);
    return n === q || n.startsWith(`${q}/`);
  });
};
/** Todas, com quantas notas têm cada uma. A de fora conta as de dentro. */
export function todasAsEtiquetas(
  espaco?: string,
): { nome: string; notas: number }[] {
  const saida = new Map<string, { nome: string; notas: Set<string> }>();
  for (const i of itens.values()) {
    if (i.tipo !== "nota" || (espaco && !(espaco in lugares(i)))) continue;
    for (const x of etiquetasDe(i)) {
      const partes = x.split("/");
      for (let k = 1; k <= partes.length; k++) {
        const nome = partes.slice(0, k).join("/"),
          chave = normalizar(nome);
        if (!saida.has(chave)) saida.set(chave, { nome, notas: new Set() });
        saida.get(chave)!.notas.add(i.id);
      }
    }
  }
  return [...saida.values()]
    .map(({ nome, notas }) => ({ nome, notas: notas.size }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
