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

let mostrarAviso: (texto: string, desfazer?: () => void) => void = () => {};
export const definirAviso = (f: typeof mostrarAviso) => {
  mostrarAviso = f;
};
export const avisarUsuario = (texto: string, desfazer?: () => void) =>
  mostrarAviso(texto, desfazer);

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
let itemArrastado: Arrastado | null = null;
export const lerArrastado = () => itemArrastado;
/** Tudo que vem junto do que se arrasta. */
export const idsArrastados = (a: Arrastado | null) =>
  a?.tipo === "item" ? (a.ids ?? [a.id]) : [];
export function definirArrastado(a: Arrastado | null) {
  itemArrastado = a;
  document.body.classList.toggle("arrastando", !!a);
}
/** Começa a arrastar. O nome é o que chega a outros programas. */
export function iniciarArraste(
  ev: { dataTransfer: DataTransfer },
  a: Arrastado,
  nome: string,
) {
  ev.dataTransfer.setData("text/plain", nome);
  ev.dataTransfer.effectAllowed = "copyMove";
  definirArrastado(a);
}
