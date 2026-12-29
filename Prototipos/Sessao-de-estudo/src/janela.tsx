// A barra da janela fica junto das abas. Só vale na janela própria: no navegador, quem cuida disso é ele.
import { t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import { salvarParaFechar } from "./acervo";
import { criarLoja } from "./preferencias";

type Tauri = { invoke<T>(comando: string, dados?: unknown): Promise<T> };
const janela = window as unknown as {
  __notasSemBorda?: boolean;
  __TAURI_INTERNALS__?: Tauri;
};
export const janelaPropria =
  !!janela.__notasSemBorda && !!janela.__TAURI_INTERNALS__;
const chamarJanela = <T,>(acao: string) =>
  janela
    .__TAURI_INTERNALS__!.invoke<T>(`plugin:window|${acao}`, { label: "notas" })
    .catch((e) => {
      console.error(acao, e);
      return undefined;
    });
export const alternarMaximizar = () => chamarJanela("toggle_maximize");

/** Aparece quando salvar demora ou não dá certo. */
const saidaPendente = criarLoja<{ estado: "salvando" | "falha" | null }>({
  estado: null,
});
let saindo = false;
// "destroy" fecha sem passar de novo por aqui.
const encerrar = () =>
  void janela
    .__TAURI_INTERNALS__!.invoke("plugin:window|destroy", { label: "notas" })
    .catch(() => chamarJanela("close"));
async function fecharJanela() {
  if (saindo) return;
  saindo = true;
  const demora = setTimeout(
    () => saidaPendente.mudar({ estado: "salvando" }),
    700,
  );
  const salvo = await salvarParaFechar().catch((e) => {
    console.error(e);
    return false;
  });
  clearTimeout(demora);
  if (!saindo) return;
  saindo = false;
  saidaPendente.mudar({ estado: salvo ? null : "falha" });
  if (salvo) encerrar();
}
export function FecharSemSalvar() {
  const { estado } = saidaPendente.useEstado(),
    caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (estado) caixa.current?.focus();
  }, [estado]);
  if (!estado) return null;
  const cancelar = () => {
    saindo = false;
    saidaPendente.mudar({ estado: null });
  };
  return (
    <div className="cortina">
      <div
        className="janela-antiga"
        role="alertdialog"
        aria-label={t("Fechar")}
        tabIndex={-1}
        ref={caixa}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            cancelar();
          }
        }}
      >
        <p>
          {estado === "salvando"
            ? t("Salvando…")
            : t("Não foi possível salvar as últimas alterações.")}
        </p>
        <div className="escolhas">
          {estado === "falha" && (
            <button
              type="button"
              onClick={() => {
                saidaPendente.mudar({ estado: "salvando" });
                void fecharJanela();
              }}
            >
              {t("Tentar novamente")}
            </button>
          )}
          <button type="button" className="outra" onClick={encerrar}>
            {t("Fechar sem salvar")}
          </button>
          <button type="button" className="outra" onClick={cancelar}>
            {t("Cancelar")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Lugares que movem a janela quando se arrasta uma parte vazia deles. */
const AREAS_DE_ARRASTE =
  ".faixa, .folga, .abas, .topo, .atividades, .vao, .barra-solta";

export function ligarJanela() {
  if (!janelaPropria) return;
  document.documentElement.dataset.janela = "";
  // Alt+F4 e o fechar do sistema chegam por aqui.
  (window as unknown as { __fechar?: () => void }).__fechar = () =>
    void fecharJanela();
  const emAreaVazia = (e: MouseEvent) =>
    e.button === 0 &&
    e.target instanceof Element &&
    e.target.matches(AREAS_DE_ARRASTE) &&
    !document.fullscreenElement;
  let inicio: { x: number; y: number } | null = null;
  addEventListener("pointerdown", (e) => {
    inicio = emAreaVazia(e) ? { x: e.clientX, y: e.clientY } : null;
  });
  addEventListener("mousedown", (e) => {
    if (emAreaVazia(e)) e.preventDefault();
  });
  // Só depois de andar um pouco, para o duplo clique continuar sendo duplo clique.
  addEventListener("pointermove", (e) => {
    if (
      inicio &&
      e.buttons & 1 &&
      Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 3
    ) {
      inicio = null;
      void chamarJanela("start_dragging");
    }
  });
  addEventListener("pointerup", () => {
    inicio = null;
  });
  addEventListener("dblclick", (e) => {
    if (emAreaVazia(e)) void alternarMaximizar();
  });
}

export function BotoesDaJanela() {
  const [cheia, setCheia] = useState(false);
  useEffect(() => {
    if (!janelaPropria) return;
    const ver = () =>
      void chamarJanela<boolean>("is_maximized").then((v) => {
        setCheia(!!v);
        document.documentElement.toggleAttribute("data-maximizada", !!v);
      });
    ver();
    addEventListener("resize", ver);
    return () => removeEventListener("resize", ver);
  }, []);
  if (!janelaPropria) return null;
  const botao = (nome: string, acao: string, d: string) => (
    <button
      type="button"
      aria-label={nome}
      title={nome}
      className={acao}
      onClick={() =>
        void (acao === "close" ? fecharJanela() : chamarJanela(acao))
      }
    >
      <svg
        viewBox="0 0 12 12"
        width="12"
        height="12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={d} />
      </svg>
    </button>
  );
  return (
    <div className="botoes-da-janela" role="group" aria-label={t("Janela")}>
      {botao(t("Minimizar"), "minimize", "M1.5 6h9")}
      {botao(
        cheia ? t("Restaurar") : t("Maximizar"),
        "toggle_maximize",
        cheia ? "M1.5 3.500h7v7h-7zM3.5 3.500v-2h7v7h-2" : "M1.5 1.500h9v9h-9z",
      )}
      {botao(t("Fechar"), "close", "M1.5 1.500l9 9M10.5 1.500l-9 9")}
    </div>
  );
}
