// Ponto de encontro entre a interface e o conteúdo da página.
import type { EditorVivo } from "./editor";

export type Como = "aqui" | "lado" | "aba" | "espiar";
export interface Destino {
  como?: Como;
  origem?: string;
  pos?: number;
}
/** A interface diz como abrir. O conteúdo só pede. */
export const acoes: { abrir: (id: string, destino?: Destino) => void } = {
  abrir: () => {},
};

let avisador: (texto: string, desfazer?: () => void) => void = () => {};
export const definirAvisador = (f: typeof avisador) => {
  avisador = f;
};
export const avisarUsuario = (texto: string, desfazer?: () => void) =>
  avisador(texto, desfazer);

/** Trecho a destacar assim que a nota aparecer. */
export const irPara = new Map<string, number>();

export type Arrastado =
  | {
      tipo: "item";
      id: string;
      /** Quando são vários, todos eles. */ ids?: string[];
      /** A página em que está a lista de onde veio. */ de?: string;
    }
  | { tipo: "pasta"; pasta: string }
  | {
      tipo: "bloco";
      ed: EditorVivo;
      /** De onde até onde vão os blocos. */ pos: number;
      ate: number;
    }
  | { tipo: "aba" }
  | { tipo: "painel"; id: string }
  | {
      tipo: "cartao";
      quadro: object;
      c: number;
      /** Nulo é a coluna inteira. */ k: number | null;
    }
  | { tipo: "espaco" };
let naMao: Arrastado | null = null;
export const arrastado = () => naMao;
/** Tudo que vem junto do que se arrasta. */
export const levados = (a: Arrastado | null) =>
  a?.tipo === "item" ? (a.ids ?? [a.id]) : [];
export function arrastar(a: Arrastado | null) {
  naMao = a;
  document.body.classList.toggle("arrastando", !!a);
}
/** Começa a arrastar. O nome é o que chega a outros programas. */
export function levar(
  ev: { dataTransfer: DataTransfer },
  a: Arrastado,
  nome: string,
) {
  ev.dataTransfer.setData("text/plain", nome);
  ev.dataTransfer.effectAllowed = "copyMove";
  arrastar(a);
}
