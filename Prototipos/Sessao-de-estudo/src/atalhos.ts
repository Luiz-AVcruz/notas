// Os atalhos que se podem trocar. Cada um é conhecido pela combinação original, e o resto do Notas continua a pensar nela.
import { chaveDe, t } from "./idiomas";
import type { Comando } from "./comandos";
import { criarLoja, preferencias, mudarPreferencias } from "./preferencias";

export const PADROES = new Set([
  "Ctrl+N",
  "Ctrl+K",
  "Ctrl+F",
  "Ctrl+H",
  "Ctrl+P",
  "Ctrl+Shift+F",
  "Ctrl+Shift+N",
  "Ctrl+T",
  "Ctrl+W",
  "Ctrl+Shift+T",
  "Ctrl+\\",
  "Alt+P",
  "Alt+F",
  "F11",
  "Ctrl+,",
  "Ctrl+/",
  "Alt+C",
  "Alt+M",
  "Alt+S",
  "Alt+X",
  "Alt+B",
  "Alt+G",
  "Alt+T",
  "Alt+R",
  "Alt+A",
  "Ctrl+J",
]);
/** O que o texto, as abas e o sistema já usam. */
const COMBINACOES_RESERVADAS =
  /^(Ctrl\+([ABCEIVXYZ0-9=+-]|Enter|Tab|Backspace|Delete|Home|End|Arrow\w+)|Ctrl\+Shift\+([HKVXZ]|Tab|Arrow\w+)|Ctrl\+Alt\+[0-9]|Alt\+([0-9N]|Enter|Tab|F4|Arrow\w+|Page\w+)|Ctrl\+Shift\+[+=])$/;
/** A combinação de uma tecla, ou vazio se ela não serve de atalho. */
export function combinacao(
  e: Pick<
    KeyboardEvent,
    "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
  >,
): string {
  if (
    /^(Control|Shift|Alt|Meta|AltGraph|Dead|Process|Unidentified)$/.test(e.key)
  )
    return "";
  const ctrl = e.ctrlKey || e.metaKey,
    funcao = /^F\d{1,2}$/.test(e.key);
  if (!ctrl && !e.altKey && !funcao) return "";
  // Com Alt ou Shift, alguns teclados escrevem outro símbolo. A tecla em si continua a mesma.
  const letra = /^Key([A-Z])$/.exec(e.code)?.[1],
    tecla =
      letra && !/^[a-z]$/i.test(e.key)
        ? letra
        : e.key.length === 1
          ? e.key.toUpperCase()
          : e.key;
  return `${ctrl ? "Ctrl+" : ""}${e.altKey ? "Alt+" : ""}${e.shiftKey ? "Shift+" : ""}${tecla === " " ? "Space" : tecla}`;
}
export const idDoComando = (c: Comando) =>
  c.dica && PADROES.has(c.dica) ? c.dica : `:${c.id ?? chaveDe(c.nome)}`;
/** O atalho que vale agora. Vazio se não tem. */
export const teclaDe = (id: string, atalhos = preferencias.ler().atalhos) =>
  atalhos[id] ?? (PADROES.has(id) ? id : "");
export const dicaDe = (c: Comando) =>
  c.dica && !PADROES.has(c.dica) ? c.dica : teclaDe(idDoComando(c));
/** Troca "(Ctrl+K)" no fim de um rótulo pela combinação que vale agora. */
export const comTecla = (rotulo: string) =>
  rotulo.replace(/ \(([^()]+)\)$/, (tudo, x) => {
    const id = x.split(" ")[0];
    if (!PADROES.has(id)) return tudo;
    const vale = teclaDe(id);
    return vale === id ? tudo : vale ? ` (${vale})` : "";
  });
/** Que atalho uma tecla aciona. Nulo é nenhum: a combinação foi dada a outro ou ficou livre. */
export function comandoDoAtalho(
  combo: string,
  atalhos = preferencias.ler().atalhos,
): string | null {
  for (const [id, x] of Object.entries(atalhos)) if (x === combo) return id;
  return atalhos[combo] !== undefined ? null : combo;
}
/** Enquanto se escolhe uma combinação, nenhuma aciona nada. */
export const atalhoEmEdicao = criarLoja<{ id: string | null }>({ id: null });
/** Devolve o motivo de não poder, ou o atalho que perdeu a combinação. */
export function trocarAtalho(
  id: string,
  combo: string,
): { erro?: string; perdeu?: string } {
  if (combo && combo !== id && COMBINACOES_RESERVADAS.test(combo))
    return { erro: t("{0} já é usado no texto ou nas abas.", combo) };
  const { [id]: _, ...resto } = preferencias.ler().atalhos,
    dono = combo ? comandoDoAtalho(combo, resto) : null;
  const perdeu =
    dono && dono !== id && (dono.startsWith(":") || PADROES.has(dono))
      ? dono
      : undefined;
  const novos: Record<string, string> = { ...resto };
  if (perdeu) {
    if (perdeu.startsWith(":")) delete novos[perdeu];
    else novos[perdeu] = "";
  }
  if (combo !== (PADROES.has(id) ? id : "")) novos[id] = combo;
  mudarPreferencias({ atalhos: novos });
  return { perdeu };
}
type Tecla = Pick<
  KeyboardEvent,
  | "key"
  | "code"
  | "ctrlKey"
  | "metaKey"
  | "altKey"
  | "shiftKey"
  | "repeat"
  | "target"
  | "preventDefault"
  | "stopPropagation"
>;
/** A tecla como o Notas a entende. Um texto é o id de um comando sem atalho de origem. */
export function traduzirTecla(e: KeyboardEvent): Tecla | string | null {
  const { atalhos } = preferencias.ler();
  if (!Object.keys(atalhos).length) return e;
  const combo = combinacao(e);
  if (!combo) return e;
  const id = comandoDoAtalho(combo, atalhos);
  if (id === null) return null;
  if (id === combo) return e;
  if (id.startsWith(":")) return id;
  const partes = id.split("+"),
    key = partes.at(-1)!;
  return {
    key: key.length === 1 ? key.toLowerCase() : key,
    code: /^[A-Z]$/.test(key) ? `Key${key}` : key,
    ctrlKey: partes.includes("Ctrl"),
    metaKey: false,
    altKey: partes.includes("Alt"),
    shiftKey: partes.includes("Shift"),
    repeat: e.repeat,
    target: e.target,
    preventDefault: () => e.preventDefault(),
    stopPropagation: () => e.stopPropagation(),
  };
}
