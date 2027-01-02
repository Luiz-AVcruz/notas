import { lembrar } from "./lembrancas";
import { t } from "./idiomas";
import { useSyncExternalStore } from "react";
import { avisarUsuario } from "./acoes";

export function criarLoja<T extends object>(inicial: T) {
  let valor = inicial;
  const ouvintes = new Set<() => void>();
  const ouvir = (f: () => void) => {
    ouvintes.add(f);
    return () => {
      ouvintes.delete(f);
    };
  };
  return {
    ler: () => valor,
    mudar(m: Partial<T>) {
      valor = { ...valor, ...m };
      for (const f of [...ouvintes]) f();
    },
    ouvir,
    useEstado: () => useSyncExternalStore(ouvir, () => valor),
  };
}

// ---------- preferências ----------
export const PALETAS: [id: string, nome: string][] = [
  ["padrao", t("Padrão")],
  ["preto", t("Preto e branco")],
  ["breeze", "Breeze"],
  ["catppuccin", "Catppuccin"],
  ["dracula", "Dracula"],
  ["everforest", "Everforest"],
  ["gruvbox", "Gruvbox"],
  ["nord", "Nord"],
  ["one", "One"],
  ["rosepine", "Rosé Pine"],
  ["solarized", "Solarized"],
  ["tokyo", "Tokyo Night"],
];
const PADRAO = {
  paleta: "padrao",
  /** Cor usada quando a nota não tem pasta. -1 é a do tema. */
  destaque: -1,
  coresDasPastas: true,
  /** Tamanho da nota na tela, em relação ao normal. */
  zoom: 1,
  /** Em pixels. As divisas em App.tsx dizem até onde vão. */
  larguraBiblioteca: 274,
  larguraDetalhes: 286,
  ordem: "nome" as "nome" | "alterada" | "criada",
  aoClicar: "aqui" as "aqui" | "aba",
  notaNova: "lado" as "lado" | "aqui" | "aba",
  aoAbrir: "ultima" as "ultima" | "inicio",
  mostrarAudios: true,
  mostrarImagens: true,
  mostrarVideos: true,
  /** Vazia, a fonte é a do Notas. */
  fonteDaNota: "",
  fonteDaInterface: "",
  fonteDoCodigo: "",
  /** Largura da coluna de texto, na medida da página. */
  larguraDoTexto: 632,
  /** A barra de ferramentas inteira, e o que foi ocultado em cada barra. Ver barras.ts. */
  ferramentas: true,
  ocultos: [] as string[],
  barrinha: true,
  marcarTempo: true,
  ondeParou: true,
  /** Ver recursos.ts. */
  desligados: [] as string[],
  /** O que fica em cada lateral, na ordem, e o que está à vista. Ver paineis.tsx. */
  esquerda: ["arquivos", "busca", "etiquetas", "recentes"],
  direita: ["nota", "grafo"],
  naEsquerda: "arquivos",
  naDireita: "nota",
  barraDeStatus: true,
  /** Os atalhos trocados, pelo nome do comando. Vazio é sem atalho. Ver atalhos.ts. */
  atalhos: {} as Record<string, string>,
  tipografia: false,
  alturaDaLinha: 1,
  localDaNota: "junto" as "junto" | "raiz",
  /** A nota que recebe a captura rápida. */
  notaDeCaptura: "",
  /** CSS escrito por quem usa. Vale por cima de tudo. */
  css: "",
};
export type Preferencias = typeof PADRAO;
/** Só vale o que existe e tem o tipo certo, para um valor antigo ou estragado não impedir o Notas de abrir. */
function lerPreferencias(): Preferencias {
  let lido: Record<string, unknown> = {};
  try {
    lido = JSON.parse(localStorage.getItem("notas:preferencias") ?? "{}") ?? {};
  } catch {
    /* fica o padrão */
  }
  return Object.fromEntries(
    Object.entries(PADRAO).map(([k, v]) => [
      k,
      Array.isArray(v)
        ? Array.isArray(lido[k])
          ? lido[k].filter((x) => typeof x === "string")
          : v
        : typeof lido[k] === typeof v &&
            lido[k] !== null &&
            !Array.isArray(lido[k])
          ? typeof v === "object"
            ? Object.fromEntries(
                Object.entries(lido[k] as object).filter(
                  ([, x]) => typeof x === "string",
                ),
              )
            : lido[k]
          : v,
    ]),
  ) as Preferencias;
}
export const preferencias = criarLoja<Preferencias>(lerPreferencias());
export const mudarPreferencias = (m: Partial<Preferencias>) => {
  preferencias.mudar(m);
  lembrar("notas:preferencias", JSON.stringify(preferencias.ler()));
};

export type Tema = "claro" | "escuro";
export type Modo = Tema | "sistema";
const escuroNoSistema = matchMedia("(prefers-color-scheme: dark)"),
  temaDoSistema = (): Tema => (escuroNoSistema.matches ? "escuro" : "claro");
const modoGuardado = (): Modo => {
  const m = localStorage.getItem("notas:tema");
  return m === "claro" || m === "escuro" ? m : "sistema";
};
/** "tema" é o que está na tela. "modo" é o que foi escolhido, que pode ser seguir o sistema. */
export const aparencia = criarLoja<{
  modo: Modo;
  tema: Tema;
  biblioteca: boolean;
  detalhes: boolean;
  foco: boolean;
}>({
  modo: modoGuardado(),
  tema:
    modoGuardado() === "sistema" ? temaDoSistema() : (modoGuardado() as Tema),
  biblioteca: localStorage.getItem("notas:biblioteca") !== "fechada",
  detalhes:
    (localStorage.getItem("notas:detalhes") ??
      (innerWidth >= 1500 ? "aberto" : "")) === "aberto",
  foco: false,
});
/** O tema e a cor do espaço em que se está. Sem eles, valem os gerais. */
export const aparenciaDoEspaco = criarLoja<{ paleta?: string; cor?: number }>(
  {},
);
const estiloPersonalizado = document.createElement("style");
estiloPersonalizado.id = "css-proprio";
/** No fim do corpo da página, para vir depois das folhas do Notas. */
document.body.append(estiloPersonalizado);
const aplicarAparencia = () => {
  const { dataset, style } = document.documentElement,
    p = preferencias.ler();
  dataset.tema = aparencia.ler().tema;
  const paleta = aparenciaDoEspaco.ler().paleta ?? p.paleta;
  dataset.paleta = PALETAS.some(([id]) => id === paleta) ? paleta : "padrao";
  dataset.destaque = String(aparenciaDoEspaco.ler().cor ?? p.destaque);
  dataset.cores = p.coresDasPastas ? "pastas" : "uma";
  if (aparencia.ler().foco) dataset.foco = "";
  else delete dataset.foco;
  for (const [variavel, fonte] of [
    ["--letra", p.fonteDaNota],
    ["--ui", p.fonteDaInterface],
    ["--mono", p.fonteDoCodigo],
  ]) {
    // Sem a fonte escolhida no computador, vale a do Notas.
    if (fonte)
      style.setProperty(
        variavel,
        `${JSON.stringify(fonte)}, var(${variavel}-padrao)`,
      );
    else style.removeProperty(variavel);
  }
  style.setProperty("--altura-da-linha", String(p.alturaDaLinha));
  if (estiloPersonalizado.textContent !== p.css)
    estiloPersonalizado.textContent = p.css;
  style.setProperty("--largura-biblioteca", `${p.larguraBiblioteca}px`);
  style.setProperty("--largura-detalhes", `${p.larguraDetalhes}px`);
};
aparencia.ouvir(aplicarAparencia);
aparenciaDoEspaco.ouvir(aplicarAparencia);
preferencias.ouvir(aplicarAparencia);
aplicarAparencia();
/** No papel, sempre o tema claro. */
addEventListener("beforeprint", () => {
  document.documentElement.dataset.tema = "claro";
});
addEventListener("afterprint", aplicarAparencia);
/** Muda quando as cores da tela mudam. Quem desenha num canvas usa isto para saber que precisa desenhar de novo. */
export function useCores() {
  const { tema } = aparencia.useEstado(),
    { paleta, destaque, coresDasPastas } = preferencias.useEstado(),
    e = aparenciaDoEspaco.useEstado();
  return `${tema} ${e.paleta ?? paleta} ${e.cor ?? destaque} ${coresDasPastas}`;
}

escuroNoSistema.addEventListener("change", () => {
  if (aparencia.ler().modo === "sistema")
    aparencia.mudar({ tema: temaDoSistema() });
});
export function escolherModo(modo: Modo) {
  lembrar("notas:tema", modo === "sistema" ? null : modo);
  aparencia.mudar({ modo, tema: modo === "sistema" ? temaDoSistema() : modo });
}
export const trocarTema = () =>
  escolherModo(aparencia.ler().tema === "escuro" ? "claro" : "escuro");
export function alternarBiblioteca() {
  const biblioteca = !aparencia.ler().biblioteca;
  lembrar("notas:biblioteca", biblioteca ? "aberta" : "fechada");
  aparencia.mudar({ biblioteca, foco: false });
}
export function alternarDetalhes() {
  const detalhes = !aparencia.ler().detalhes;
  lembrar("notas:detalhes", detalhes ? "aberto" : "fechado");
  aparencia.mudar({ detalhes, foco: false });
}
const semLargura = matchMedia("(max-width: 1720px)");
/** Com duas notas numa janela estreita, o painel direito não aparece. */
export const cabeOPainelDireito = () =>
  !semLargura.matches ||
  !document.querySelector(".paginas > .painel + .painel");
export const useSemLargura = () =>
  useSyncExternalStore(
    (f) => {
      semLargura.addEventListener("change", f);
      return () => semLargura.removeEventListener("change", f);
    },
    () => semLargura.matches,
  );
export function pedirPainelDireito() {
  if (cabeOPainelDireito()) alternarDetalhes();
  else
    avisarUsuario(
      t("Com duas notas abertas, não há espaço para o painel direito."),
    );
}
/** Só a nota na tela. */
export const alternarFoco = () =>
  aparencia.mudar({ foco: !aparencia.ler().foco });

export const telaCheia = () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else
    document.documentElement
      .requestFullscreen()
      .catch(() => avisarUsuario(t("Não foi possível usar a tela cheia.")));
};

const PASSOS_DO_ZOOM = [
  0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5,
];
let botaoApertado = false,
  zoomEmEspera: (-1 | 0 | 1)[] = [];
for (const tipo of [
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointercancel",
] as const)
  addEventListener(
    tipo,
    (e) => {
      botaoApertado = tipo !== "pointercancel" && e.buttons > 0;
      if (botaoApertado || !zoomEmEspera.length) return;
      const pedidos = zoomEmEspera;
      zoomEmEspera = [];
      // Quem está arrastando ainda precisa receber este evento.
      setTimeout(() => pedidos.forEach(mudarZoom));
    },
    true,
  );
/** No meio de um risco ou de um arraste, espera soltar: a página mudaria de tamanho embaixo do mouse. */
export function mudarZoom(sentido: -1 | 0 | 1) {
  if (botaoApertado) {
    zoomEmEspera.push(sentido);
    return;
  }
  const { zoom } = preferencias.ler(),
    outro =
      sentido === 0
        ? 1
        : sentido > 0
          ? PASSOS_DO_ZOOM.find((z) => z > zoom + 0.001)
          : PASSOS_DO_ZOOM.findLast((z) => z < zoom - 0.001);
  if (outro && outro !== zoom) mudarPreferencias({ zoom: outro });
}

export type Ferramenta =
  | "escrever"
  | "caneta"
  | "marca"
  | "linha"
  | "seta"
  | "retangulo"
  | "elipse"
  | "texto"
  | "borracha";
/** O que está na mão. A caneta e o marca-texto lembram cada um a sua cor. */
export const ferramentaAtiva = criarLoja<{
  ferramenta: Ferramenta;
  ultima: Ferramenta;
  cor: string;
  corMarca: string;
}>({
  ferramenta: "escrever",
  ultima: "caneta",
  cor: "#1e1e1e",
  corMarca: "#f2b705",
});
export const escolherFerramenta = (ferramenta: Ferramenta) =>
  ferramentaAtiva.mudar(
    ferramenta === "escrever"
      ? { ferramenta }
      : { ferramenta, ultima: ferramenta },
  );
export const corDe = (f: Ferramenta) =>
  f === "marca" ? ferramentaAtiva.ler().corMarca : ferramentaAtiva.ler().cor;
