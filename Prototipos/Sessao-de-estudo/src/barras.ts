// O que cada barra e painel pode mostrar ou ocultar. As configurações e o menu do botão direito leem daqui.
import { t } from "./idiomas";
import { preferencias, mudarPreferencias } from "./preferencias";

export type Lugar =
  "ferramentas" | "atividades" | "abas" | "lateral" | "direito" | "status";
export type Parte = [id: string, nome: string, icone: string];
/** O que não está aqui fica sempre à vista: a seleção, os espaços, as configurações e a situação do salvamento. */
export const BARRAS: [Lugar, string, Parte[]][] = [
  [
    "ferramentas",
    t("Barra de ferramentas"),
    [
      ["caneta", t("Caneta"), "caneta"],
      ["marca", t("Marca-texto"), "marca"],
      ["linha", t("Linha"), "linha"],
      ["seta", t("Seta"), "seta"],
      ["retangulo", t("Retângulo"), "retangulo"],
      ["elipse", t("Elipse"), "elipse"],
      ["texto", t("Caixa de texto"), "texto"],
      ["borracha", t("Borracha"), "borracha"],
      ["cores", t("Cores"), "paleta"],
      ["gravar", t("Gravar áudio"), "gravar"],
      ["inserir", t("Inserir áudio ou imagem"), "arquivo"],
    ],
  ],
  [
    "atividades",
    t("Barra de atividades"),
    [
      ["inicio", t("Início"), "inicio"],
      ["buscar", t("Buscar"), "buscar"],
      ["tema", t("Tema claro ou escuro"), "claro"],
      ["lixeira", t("Lixeira"), "lixeira"],
    ],
  ],
  [
    "abas",
    t("Barra de abas"),
    [
      ["andar", t("Voltar e avançar"), "voltar"],
      ["novaAba", t("Nova aba"), "arquivo"],
      ["painelDireito", t("Painel direito"), "painelDireito"],
    ],
  ],
  [
    "lateral",
    t("Barra lateral"),
    [
      ["mostrarAudios", t("Áudios"), "onda"],
      ["mostrarImagens", t("Imagens"), "imagem"],
      ["mostrarVideos", t("Vídeos"), "video"],
    ],
  ],
  [
    "direito",
    t("Sobre esta nota"),
    [
      ["sumario", t("Sumário"), "marcadores"],
      ["audios", t("Áudios e vídeos"), "onda"],
      ["backlinks", t("Backlinks"), "ligar"],
      ["propriedades", t("Propriedades"), "ajustes"],
      ["saida", t("Links"), "extrair"],
      ["mencoes", t("Menções sem link"), "buscar"],
    ],
  ],
  [
    "status",
    t("Barra de status"),
    [
      ["contaBacklinks", t("Backlinks"), "ligar"],
      ["contaPalavras", t("Palavras"), "titulo"],
      ["contaCaracteres", t("Caracteres"), "texto"],
    ],
  ],
];
const GRUPOS = ["mostrarAudios", "mostrarImagens", "mostrarVideos"] as const;
const ehGrupoDaLista = (id: string): id is (typeof GRUPOS)[number] =>
  (GRUPOS as readonly string[]).includes(id);
export const estaVisivel = (id: string, p = preferencias.ler()) =>
  ehGrupoDaLista(id) ? p[id] : !p.ocultos.includes(id);
export function alternarParte(id: string) {
  const p = preferencias.ler();
  mudarPreferencias(
    ehGrupoDaLista(id)
      ? { [id]: !p[id] }
      : {
          ocultos: p.ocultos.includes(id)
            ? p.ocultos.filter((x) => x !== id)
            : [...p.ocultos, id],
        },
  );
}
export function useVisivel() {
  const p = preferencias.useEstado();
  return (id: string) => estaVisivel(id, p);
}
export const alternarStatus = () =>
  mudarPreferencias({ barraDeStatus: !preferencias.ler().barraDeStatus });
export const alternarFerramentas = () =>
  mudarPreferencias({ ferramentas: !preferencias.ler().ferramentas });
