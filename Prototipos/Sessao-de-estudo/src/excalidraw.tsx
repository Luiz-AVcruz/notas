// O Excalidraw completo, para um desenho mais elaborado. O que se faz aqui volta para a página como um passo só.
import { useUltimo } from "./ganchos";
import { idioma, t } from "./idiomas";
import { useState, useLayoutEffect, useRef } from "react";
import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import { avisarUsuario } from "./acoes";
import { antesDeFechar } from "./acervo";
import type { EditorVivo } from "./editor";
import { limparTracos, type Traco } from "./esquema";
import { aparencia } from "./preferencias";
import { menus } from "./menus";
import { deslocar, limitesDe } from "./desenho";
import { criarPassoConjunto, iniciarPasso } from "./documentos";

const assinatura = (es: Traco[]) =>
  es.map((e) => `${e.id}:${e.version}:${e.versionNonce}`).join();

export default function EditorDeDesenho({
  editor,
  pos,
}: {
  editor: EditorVivo;
  pos: number;
}) {
  const api = useRef<ExcalidrawImperativeAPI | null>(null),
    { tema } = aparencia.useEstado();
  const no = editor.vista.state.doc.nodeAt(pos),
    [iniciais] = useState<Traco[]>(() =>
      structuredClone(no?.attrs.tracos ?? []),
    );
  const guardados = useRef(assinatura(iniciais)),
    passo = useRef(criarPassoConjunto()),
    relogio = useRef(0);
  /** Leva o desenho para a página. Acontece a cada pausa, para nada depender de voltar pelo botão, e conta como um passo só. */
  const guardar = (fim = false) => {
    clearTimeout(relogio.current);
    relogio.current = 0;
    const todos = api.current?.getSceneElements() as unknown as
        Traco[] | undefined,
      atual = editor.vista.isDestroyed
        ? null
        : editor.vista.state.doc.nodeAt(pos);
    if (!todos) return;
    if (atual?.type.name !== "espaco") {
      if (fim)
        avisarUsuario(t("O lugar deste desenho não existe mais na página."));
      return;
    }
    let tracos = limparTracos(todos.map((e) => ({ ...e }))) ?? [];
    if (fim && tracos.length < todos.length)
      avisarUsuario(
        t(
          "Imagens e molduras do Excalidraw ainda não cabem no desenho da página.",
        ),
      );
    const [x, y, , y2] = tracos.length ? limitesDe(tracos) : [0, 0, 0, 0],
      dx = fim && x < 0 ? 4 - x : 0,
      dy = fim && y < 0 ? 4 - y : 0;
    if (assinatura(tracos) === guardados.current && !dx && !dy) return;
    guardados.current = assinatura(tracos);
    const { tr } = editor.vista.state;
    // Só empurra o desenho se ele tiver passado da borda de cima ou da esquerda.
    if (dx || dy) tracos = deslocar(tracos, dx, dy);
    if (tracos.length)
      tr.setNodeAttribute(pos, "altura", Math.max(60, Math.ceil(y2 + dy + 14)));
    tr.setNodeAttribute(pos, "tracos", tracos.length ? tracos : null);
    passo.current(() =>
      editor.vista.dispatch(iniciarPasso(tr.setMeta("lugar", pos))),
    );
  };
  const agora = useUltimo(guardar);
  // Efeito de layout: ao sair, corre antes de o Excalidraw esvaziar a própria cena.
  useLayoutEffect(() => {
    const sair = () => agora.current();
    addEventListener("beforeunload", sair, true);
    addEventListener("visibilitychange", sair, true);
    antesDeFechar.add(sair);
    return () => {
      antesDeFechar.delete(sair);
      removeEventListener("beforeunload", sair, true);
      removeEventListener("visibilitychange", sair, true);
      sair();
    };
  }, [agora]);
  const voltar = () => {
    guardar(true);
    api.current = null;
    menus.mudar({ quadro: null });
    if (!editor.vista.isDestroyed) editor.vista.focus();
  };
  return (
    <div
      className="quadro"
      onKeyDownCapture={(e) => {
        const s = api.current?.getAppState(),
          livre =
            s &&
            !Object.keys(s.selectedElementIds).length &&
            !s.editingTextElement &&
            s.activeTool.type === "selection" &&
            !s.openDialog &&
            !s.openMenu &&
            !s.openPopup &&
            !s.contextMenu;
        if (
          (e.key === "Enter" && (e.ctrlKey || e.metaKey)) ||
          (e.key === "Escape" && livre)
        ) {
          e.preventDefault();
          e.stopPropagation();
          voltar();
        }
      }}
    >
      <Excalidraw
        excalidrawAPI={(a) => {
          api.current = a;
        }}
        onChange={() => {
          relogio.current ||= window.setTimeout(() => agora.current(), 1500);
        }}
        langCode={idioma === "pt" ? "pt-BR" : "en"}
        theme={tema === "escuro" ? "dark" : "light"}
        autoFocus
        initialData={{
          elements: iniciais,
          appState: {
            currentItemRoughness: 0,
            currentItemFontFamily: 2,
            currentItemStrokeWidth: 2,
            viewBackgroundColor: tema === "escuro" ? "#f1f1f1" : "#ffffff",
          },
          scrollToContent: true,
        }}
        UIOptions={{
          tools: { image: false },
          canvasActions: {
            loadScene: false,
            saveToActiveFile: false,
            toggleTheme: false,
            export: false,
          },
        }}
        renderTopRightUI={() => (
          <button
            type="button"
            className="voltar"
            onClick={voltar}
            title={t("Esc ou Ctrl+Enter")}
          >
            {t("Voltar à nota")}
          </button>
        )}
      >
        <MainMenu>
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.DefaultItems.Help />
        </MainMenu>
      </Excalidraw>
    </div>
  );
}
