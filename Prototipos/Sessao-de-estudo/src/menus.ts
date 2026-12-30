import type { Lugar } from "./barras";
import type { EditorVivo } from "./editor";
import type { Gatilho } from "./extensoes";
import { criarLoja } from "./preferencias";
import type { Pergunta } from "./variaveis-do-modelo";

export type Secao =
  "geral" | "editor" | "aparencia" | "barras" | "recursos" | "atalhos";

/** O que está aberto por cima da página. A interface lê daqui; o editor só avisa. */
export const menus = criarLoja<{
  sugestao: {
    editor: EditorVivo;
    gatilho: Gatilho;
    tecla?: (e: KeyboardEvent) => boolean;
  } | null;
  /** O menu do botão direito num texto. */
  texto: {
    editor: EditorVivo;
    x: number;
    y: number;
    /** O link para nota em que se clicou. */ vinculo?: number;
  } | null;
  bloco: { editor: EditorVivo; pos: number; x: number; y: number } | null;
  /** O que ocupa a tela toda: um desenho no Excalidraw ou o código de um bloco interativo. */
  quadro: { editor: EditorVivo; pos: number } | null;
  /** Uma nota ou um áudio, uma pasta, uma aba ou o vazio de um lugar. */
  lista: {
    /** Os painéis de uma lateral. */ painel?: {
      lado: "esquerda" | "direita";
      id?: string;
    };
    id?: string;
    /** Os que estão selecionados na lista. */ ids?: string[];
    parte?: string;
    /** Veio de uma lista dentro de uma página. Excluir ali só tira da lista. */ tirar?: () => void;
    /** O botão direito foi na linha da própria nota, na barra lateral. */ naLateral?: boolean;
    aba?: number;
    vazio?: "lista" | "abas";
    /** Já na escolha do modelo. */ modelo?: boolean;
    /** O menu que mostra e oculta o que há numa barra. */ barra?: Lugar;
    secao?: "mostrarAudios" | "mostrarImagens" | "mostrarVideos";
    recolher?: { nome: string; fazer: () => void };
    x: number;
    y: number;
  } | null;
  /** A linha da barra lateral que está ganhando nome: "p:" e a pasta, "n:" e a nota, ou "f:" e a nota, nos favoritos. */
  nomeando: string | null;
  /** Aberta, ou aberta já com um texto. */
  busca: boolean | string;
  /** A nota que a barra lateral deve mostrar. */
  /** A linha da barra lateral a mostrar: "n:" e a nota, ou "p:" e a pasta. */
  achar: string | null;
  /** A seção aberta das configurações. */
  config: Secao | null;
  layouts: boolean;
  /** O grafo do espaço em tamanho grande. */
  grafo: boolean;
  lixeira: boolean;
  /** O espaço que se está criando, sem id, ou editando. */
  espaco: { id?: string; x: number; y: number } | null;
  /** Busca dentro da nota. "vez" muda a cada pedido, para o campo receber o foco de novo. */
  localizar: { id: string; trocar: boolean; vez: number } | null;
  /** O endereço de um link que se está escrevendo ou editando. */
  link: { editor: EditorVivo; de: number; ate: number; href: string } | null;
  imagem: { endereco: string; nome: string } | null;
  formula: { editor: EditorVivo; pos: number } | null;
  dia: { editor: EditorVivo; pos: number } | null;
  /** A nota de que se veem as versões. */
  versoes: string | null;
  /** O campo para anotar algo sem sair de onde se está. */
  captura: boolean;
  /** O que um modelo quer saber antes de virar nota. */
  perguntas: {
    nome: string;
    perguntas: Pergunta[];
    pronto: (respostas: Record<string, string>) => void;
  } | null;
}>({
  sugestao: null,
  texto: null,
  bloco: null,
  quadro: null,
  lista: null,
  nomeando: null,
  achar: null,
  layouts: false,
  grafo: false,
  busca: false,
  config: null,
  lixeira: false,
  espaco: null,
  localizar: null,
  link: null,
  imagem: null,
  formula: null,
  dia: null,
  versoes: null,
  captura: false,
  perguntas: null,
});
export const menuDaBarra =
  (barra: Lugar) =>
  (ev: {
    shiftKey: boolean;
    defaultPrevented: boolean;
    preventDefault: () => void;
    clientX: number;
    clientY: number;
  }) => {
    if (ev.defaultPrevented || ev.shiftKey) return;
    ev.preventDefault();
    menus.mudar({ lista: { barra, x: ev.clientX, y: ev.clientY } });
  };
