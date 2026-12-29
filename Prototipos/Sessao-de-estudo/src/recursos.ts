// O que se pode desligar por inteiro. Desligado, some dos menus, dos painéis e do que se digita. O que já foi escrito continua na nota.
import { t } from "./idiomas";
import { preferencias, mudarPreferencias } from "./preferencias";

export type Recurso =
  | "etiquetas"
  | "propriedades"
  | "datas"
  | "kanban"
  | "formulas"
  | "diagramas"
  | "grafo"
  | "recentes"
  | "mencoes"
  | "previa"
  | "captura"
  | "layouts"
  | "versoes";
export const RECURSOS: [
  id: Recurso,
  nome: string,
  texto: string,
  icone: string,
  /** Outras palavras pelas quais se procura nas configurações. */ outros?: string,
][] = [
  [
    "etiquetas",
    t("Etiquetas"),
    t("Escreva # e uma palavra. O painel mostra todas."),
    "etiqueta",
  ],
  [
    "propriedades",
    t("Propriedades"),
    t(
      "Campos da nota, como artista, situação e prazo. Servem para filtrar listas.",
    ),
    "ajustes",
  ],
  [
    "datas",
    t("Datas"),
    t("Escreva @ e o dia: @amanhã, @sexta, @30/12."),
    "calendario",
  ],
  [
    "kanban",
    t("Quadro kanban"),
    "",
    "kanban",
    t("colunas cartoes tarefas projeto"),
  ],
  [
    "formulas",
    t("Fórmulas"),
    t("LaTeX entre cifrões, como $x^2$, ou pelo /."),
    "formula",
  ],
  [
    "diagramas",
    t("Diagramas"),
    t("Um bloco de código em Mermaid mostra o desenho."),
    "diagrama",
  ],
  ["grafo", t("Grafo"), "", "grafo", t("conexoes links mapa rede")],
  ["recentes", t("Notas recentes"), "", "relogio", t("lista ultimas")],
  [
    "mencoes",
    t("Menções sem link"),
    t("Notas que citam o título desta nota sem criar um link."),
    "buscar",
  ],
  [
    "previa",
    t("Pré-visualização de links"),
    t("Passe o mouse sobre um link para ver a nota."),
    "olho",
  ],
  [
    "captura",
    t("Nota rápida"),
    t("Escreva algo sem sair da nota aberta."),
    "raio",
  ],
  [
    "layouts",
    t("Layouts salvos"),
    t("Guarda abas e painéis para abrir depois."),
    "cartoes",
  ],
  [
    "versoes",
    t("Histórico de versões"),
    "",
    "relogio",
    t("historico recuperar voltar"),
  ],
];
export const ligado = (id: Recurso, p = preferencias.ler()) =>
  !p.desligados.includes(id);
export function useLigado() {
  const p = preferencias.useEstado();
  return (id: Recurso) => ligado(id, p);
}
export function alternarRecurso(id: Recurso) {
  const { desligados } = preferencias.ler();
  mudarPreferencias({
    desligados: desligados.includes(id)
      ? desligados.filter((x) => x !== id)
      : [...desligados, id],
  });
}
