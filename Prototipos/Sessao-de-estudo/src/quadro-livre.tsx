// A página de um quadro. O desenho é do Excalidraw, e os cartões mostram o que já está no acervo.
import { useLayoutEffect, useRef, useState } from "react";
import {
  CaptureUpdateAction,
  Excalidraw,
  MainMenu,
  restoreElements,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import {
  alterar,
  antesDeFechar,
  antesDeGravar,
  elementosDe,
  iconeDoItem,
  importarArquivo,
  itemDoElemento,
  itens,
  ouvirItem,
  relogio,
  useItem,
} from "./acervo";
import {
  acoes,
  avisarUsuario,
  definirArrastado,
  idsArrastados,
  irPara,
  lerArrastado,
} from "./acoes";
import {
  recusarArquivo,
  SOLTOU,
  trazerArquivos,
  type ArquivosSoltos,
} from "./arquivos";
import { corDaNota } from "./cores";
import { Icone } from "./icones";
import { idioma, t } from "./idiomas";
import { useUltimo } from "./ganchos";
import { Miniatura, OndaEmMiniatura } from "./miniatura";
import { aparencia } from "./preferencias";
import { arquivoDaImagem, elementosPara } from "./quadros";
import { alternar, duracaoDe, som } from "./som";
import { mostrarEm, preferir, tirarTelas } from "./telas";

const PAUSA_PARA_GUARDAR = 600;
const assinatura = (es: readonly any[]) =>
  es.map((e) => `${e.id}:${e.version}:${e.versionNonce}`).join();
/** Onde cada quadro foi deixado, enquanto o Notas está aberto. */
const vistas = new Map<
  string,
  { scrollX: number; scrollY: number; zoom: any }
>();

export default function QuadroLivre({
  id,
  focar,
}: {
  id: string;
  focar?: boolean;
}) {
  const api = useRef<ExcalidrawImperativeAPI | null>(null),
    caixa = useRef<HTMLDivElement>(null),
    { tema } = aparencia.useEstado(),
    [iniciais] = useState<any[]>(() =>
      structuredClone(elementosDe(itens.get(id)?.conteudo)),
    ),
    [vazio, setVazio] = useState(!iniciais.length),
    guardado = useRef({ marca: assinatura(iniciais), conteudo: null as any }),
    espera = useRef(0);

  const guardar = () => {
    clearTimeout(espera.current);
    espera.current = 0;
    const a = api.current,
      item = itens.get(id);
    if (!a || !item) return;
    const elementos = a.getSceneElements(),
      marca = assinatura(elementos);
    if (marca === guardado.current.marca) return;
    const conteudo = {
      ...item.conteudo,
      elementos: structuredClone(elementos),
    };
    guardado.current = { marca, conteudo };
    alterar(id, { conteudo });
  };
  /** As imagens que o quadro usa e o Excalidraw ainda não conhece. */
  const trazerImagens = () => {
    const a = api.current!,
      tem = a.getFiles(),
      faltam = a.getSceneElements().flatMap((e) => {
        const x = e.type === "image" && itemDoElemento(e);
        return (x && !tem[x] && arquivoDaImagem(x)) || [];
      });
    if (faltam.length) a.addFiles(faltam as any);
  };
  const agora = useUltimo(guardar);

  const colocar = async (ids: string[], cx: number, cy: number) => {
    const a = api.current;
    if (!a) return;
    const { x, y } = viewportCoordsToSceneCoords(
      { clientX: cx, clientY: cy },
      a.getAppState(),
    );
    const novos = restoreElements(
      (await elementosPara(
        ids.filter((x) => x !== id),
        x,
        y,
      )) as any,
      null,
    );
    if (!novos.length || !api.current) return;
    a.updateScene({
      elements: [...a.getSceneElementsIncludingDeleted(), ...novos],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    trazerImagens();
    caixa.current?.querySelector<HTMLElement>(".excalidraw")?.focus();
  };

  // Efeito de layout: ao sair, corre antes de o Excalidraw esvaziar a própria cena.
  useLayoutEffect(() => {
    const sair = () => agora.current(),
      el = caixa.current!;
    if (focar)
      el.closest(".painel")?.scrollIntoView({
        inline: "nearest",
        block: "nearest",
      });
    const mostrar = () => {
      const pos = irPara.get(id),
        a = api.current;
      if (pos === undefined || !a) return;
      irPara.delete(id);
      const alvo = elementosDe(itens.get(id)?.conteudo)[pos],
        e = alvo && a.getSceneElements().find((x) => x.id === alvo.id);
      if (!e) return;
      a.scrollToContent(e, { animate: false });
      a.updateScene({
        appState: { selectedElementIds: { [e.id]: true } } as any,
      });
    };
    // Uma versão restaurada, ou o mesmo quadro mexido na pré-visualização.
    const parar = ouvirItem(id, () => {
      const conteudo = itens.get(id)?.conteudo,
        a = api.current;
      if (!a || !conteudo || conteudo === guardado.current.conteudo) return;
      const elements = structuredClone(elementosDe(conteudo));
      if (assinatura(elements) === guardado.current.marca) return;
      guardado.current = { marca: assinatura(elements), conteudo };
      a.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
      trazerImagens();
    });
    const receber = (e: Event) => {
      const { caminhos, x, y } = (e as CustomEvent<ArquivosSoltos>).detail;
      if (!el.contains(document.elementFromPoint(x, y))) return;
      e.preventDefault();
      void trazerArquivos(caminhos).then((novos) =>
        colocar(
          novos.map((i) => i.id),
          x,
          y,
        ),
      );
    };
    addEventListener("notas:ir", mostrar);
    addEventListener(SOLTOU, receber);
    addEventListener("beforeunload", sair, true);
    addEventListener("visibilitychange", sair, true);
    antesDeFechar.add(sair);
    antesDeGravar.add(sair);
    return () => {
      removeEventListener("notas:ir", mostrar);
      removeEventListener(SOLTOU, receber);
      removeEventListener("beforeunload", sair, true);
      removeEventListener("visibilitychange", sair, true);
      antesDeFechar.delete(sair);
      antesDeGravar.delete(sair);
      parar();
      sair();
      const s = api.current?.getAppState();
      if (s)
        vistas.set(id, {
          scrollX: s.scrollX,
          scrollY: s.scrollY,
          zoom: s.zoom,
        });
      api.current = null;
    };
    // "colocar" e "trazerImagens" só leem referências, que são as mesmas a vida toda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, agora]);

  const serve = (e: React.DragEvent) => {
    const a = lerArrastado();
    return a
      ? idsArrastados(a).some((x) => x !== id)
      : e.dataTransfer.types.includes("Files");
  };
  const soltar = (e: React.DragEvent) => {
    const ids = idsArrastados(lerArrastado()),
      { clientX, clientY } = e,
      arquivos = [...e.dataTransfer.files];
    // O desenho do próprio Excalidraw, com a extensão dele, é ele que abre.
    if (!ids.length && arquivos.some((f) => /\.excalidraw/.test(f.name)))
      return;
    if (!ids.length && !arquivos.length) return;
    e.preventDefault();
    e.stopPropagation();
    definirArrastado(null);
    for (const f of arquivos) {
      const i = importarArquivo(f);
      if (i) ids.push(i.id);
      else recusarArquivo(f.name);
    }
    void colocar(ids, clientX, clientY);
  };
  /** Dois cliques num cartão abrem o que ele mostra. */
  const abrir = (e: React.MouseEvent) => {
    const a = api.current;
    if (!a || a.getAppState().activeTool.type !== "selection") return;
    const p = viewportCoordsToSceneCoords(e, a.getAppState()),
      alvo = a
        .getSceneElements()
        .findLast(
          (x) =>
            p.x >= x.x &&
            p.x <= x.x + x.width &&
            p.y >= x.y &&
            p.y <= x.y + x.height,
        ),
      item = alvo?.type === "embeddable" && itemDoElemento(alvo);
    if (!item || !itens.has(item)) return;
    e.preventDefault();
    e.stopPropagation();
    abrirItem(item, id);
  };
  return (
    <div
      className="quadro-livre"
      ref={caixa}
      onDragOverCapture={(e) => {
        if (!serve(e)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDropCapture={soltar}
      onDoubleClickCapture={abrir}
    >
      <Excalidraw
        excalidrawAPI={(a) => {
          api.current = a;
          // A cena só está montada depois deste aviso.
          requestAnimationFrame(() => {
            if (api.current !== a) return;
            trazerImagens();
            if (!vistas.has(id) && iniciais.length)
              a.scrollToContent(undefined, {
                fitToContent: true,
                animate: false,
              });
            dispatchEvent(new Event("notas:ir"));
          });
        }}
        onChange={(es) => {
          setVazio(!es.some((e) => !e.isDeleted));
          espera.current ||= window.setTimeout(
            () => agora.current(),
            PAUSA_PARA_GUARDAR,
          );
        }}
        langCode={idioma === "pt" ? "pt-BR" : "en"}
        theme={tema === "escuro" ? "dark" : "light"}
        autoFocus={focar}
        initialData={{
          elements: iniciais,
          appState: {
            currentItemRoughness: 0,
            currentItemFontFamily: 2,
            currentItemStrokeWidth: 2,
            viewBackgroundColor: "transparent",
            ...vistas.get(id),
          },
        }}
        UIOptions={{
          canvasActions: {
            loadScene: false,
            saveToActiveFile: false,
            toggleTheme: false,
            changeViewBackgroundColor: false,
            export: false,
          },
        }}
        validateEmbeddable={(link) => link.startsWith("notas:")}
        renderEmbeddable={(e) => (
          <Cartao id={itemDoElemento(e) ?? ""} quadro={id} />
        )}
        onLinkOpen={(e, ev) => {
          const item = itemDoElemento(e);
          if (!item) return;
          ev.preventDefault();
          abrirItem(item, id);
        }}
        generateIdForFile={(f) => {
          const i = importarArquivo(f);
          if (i) return i.id;
          recusarArquivo(f.name);
          throw new Error(f.type);
        }}
      >
        <MainMenu>
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.DefaultItems.Help />
        </MainMenu>
      </Excalidraw>
      {vazio && (
        <p className="quadro-vazio">
          {t("Desenhe, escreva ou arraste itens da barra lateral para cá.")}
        </p>
      )}
    </div>
  );
}

const abrirItem = (id: string, quadro: string) => {
  if (itens.has(id)) acoes.abrir(id, { como: "lado", origem: quadro });
  else avisarUsuario(t("Este item foi excluído."));
};

function Cartao({ id, quadro }: { id: string; quadro: string }) {
  const item = useItem(id),
    s = som.useEstado();
  if (!item)
    return (
      <p className="cartao-do-quadro sumiu">{t("Este item foi excluído.")}</p>
    );
  const tocando = s.audio === id && s.tocando,
    temSom = item.tipo === "audio" || item.tipo === "video";
  return (
    <div
      className="cartao-do-quadro"
      data-pasta={corDaNota(id)}
      data-tipo={item.tipo}
    >
      <header>
        {temSom ? (
          <button
            type="button"
            className="tocar"
            aria-label={tocando ? t("Pausar") : t("Reproduzir")}
            title={tocando ? t("Pausar") : t("Reproduzir")}
            onClick={(e) => {
              const tela = e.currentTarget
                .closest(".cartao-do-quadro")!
                .querySelector<HTMLElement>("[data-video]");
              if (tela) preferir(tela);
              void alternar(id);
            }}
          >
            <Icone nome={tocando ? "pausar" : "tocar"} tamanho={16} />
          </button>
        ) : (
          <Icone nome={iconeDoItem(item)} tamanho={16} />
        )}
        <strong>{item.titulo || t("Sem título")}</strong>
        {temSom ? (
          <small>{duracaoDe(id) ? relogio(duracaoDe(id)) : ""}</small>
        ) : (
          <button
            type="button"
            aria-label={t("Abrir “{0}” ao lado", item.titulo)}
            title={t("Abrir ao lado")}
            onClick={() => abrirItem(id, quadro)}
          >
            <Icone nome="lado" tamanho={15} />
          </button>
        )}
      </header>
      {item.tipo === "audio" ? (
        <OndaEmMiniatura id={id} barras={70} />
      ) : item.tipo === "video" ? (
        <TelaDoCartao id={id} />
      ) : (
        <Miniatura conteudo={item.conteudo} />
      )}
    </div>
  );
}
function TelaDoCartao({ id }: { id: string }) {
  const tela = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const m = tela.current!;
    mostrarEm(m);
    return () => tirarTelas(m);
  }, [id]);
  return <div className="tela" ref={tela} data-video={id} />;
}
