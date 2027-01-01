// O idioma da interface. O texto das notas nunca muda com ele.
import { INGLES } from "./ingles";
import { guardarAqui } from "./lembrancas";

export type Idioma = "en" | "pt";
export const IDIOMAS: [Idioma, string][] = [
  ["en", "English"],
  ["pt", "Português"],
];
type Texto = keyof typeof INGLES;
/** Vale desde a abertura até a próxima recarga. O endereço também pode pedir um idioma. */
const idiomaPedido = new URLSearchParams(location.search).get("idioma");
if (idiomaPedido === "en" || idiomaPedido === "pt")
  guardarAqui("notas:idioma", idiomaPedido);
export const idioma: Idioma =
  localStorage.getItem("notas:idioma") === "pt" ? "pt" : "en";
/** Para datas e horas: dia antes do mês e 24 horas nos dois. */
export const regiao = idioma === "pt" ? "pt-BR" : "en-GB";
document.documentElement.lang = idioma === "pt" ? "pt-BR" : "en";

const chaves = new Map<string, string>();
/** O texto no idioma escolhido, com os valores no lugar de {0}, {1}… */
export function t(texto: Texto, ...valores: (string | number)[]): string {
  const saida = (idioma === "pt" ? texto : INGLES[texto]).replace(
    /\{(\d)\}/g,
    (_, n) => String(valores[n]),
  );
  if (saida !== texto && chaves.size < 5000) chaves.set(saida, texto);
  return saida;
}
/** O texto em português de onde veio o que está na tela. Serve para achar o ícone de uma opção e para buscar nos dois idiomas. */
export const chaveDe = (saida: string) => chaves.get(saida) ?? saida;
