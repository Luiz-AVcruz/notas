// A linha embaixo da página: o botão que recolhe as ferramentas, quem cita a nota e quanto há escrito nela, ou no que está selecionado.
import { regiao, t } from "./idiomas";
import { useEffect, useState } from "react";
import {
  ehPagina,
  itens,
  trechos,
  usadoEm,
  useItem,
  useLista,
  useVersaoTexto,
} from "./acervo";
import { alternarFerramentas, useVisivel } from "./barras";
import { contar } from "./contar";
import { preferencias } from "./preferencias";
import { menuDaBarra } from "./menus";
import { foco } from "./pagina";
import { mostrarPainel } from "./paineis";
import { Icone } from "./icones";
import { useSoQuadros } from "./interface";
import { som } from "./som";
import { TocadorPequeno } from "./tocador";

const formatarNumero = (n: number) => n.toLocaleString(regiao);
/** O que está selecionado na página, ou nada. */
function useSelecao(): string {
  const [texto, setTexto] = useState("");
  useEffect(() => {
    let quadro = 0;
    const ver = () => {
      quadro = 0;
      const { editor } = foco.ler(),
        s =
          editor && !editor.vista.isDestroyed
            ? editor.vista.state.selection
            : null;
      setTexto(
        s && !s.empty
          ? editor!.vista.state.doc.textBetween(s.from, s.to, "\n", " ")
          : "",
      );
    };
    const pedir = () => {
      quadro ||= requestAnimationFrame(ver);
    };
    document.addEventListener("selectionchange", pedir);
    return () => {
      document.removeEventListener("selectionchange", pedir);
      cancelAnimationFrame(quadro);
    };
  }, []);
  return texto;
}
export function BarraDeStatus({ id }: { id: string | undefined }) {
  useLista();
  useVersaoTexto();
  const soQuadros = useSoQuadros(),
    { audio } = som.useEstado(),
    item = useItem(id ?? ""),
    visivel = useVisivel(),
    { barraDeStatus, ferramentas } = preferencias.useEstado(),
    escolhido = useSelecao();
  // Com as ferramentas recolhidas, o que toca ou grava é controlado daqui.
  const tocador =
    !ferramentas &&
    !soQuadros &&
    !!audio &&
    itens.has(audio) &&
    itens.get(audio)!.tipo !== "video";
  if (!item || soQuadros || (!barraDeStatus && !tocador)) return null;
  const conta = barraDeStatus && item.tipo === "nota",
    [palavras, caracteres] = conta
      ? contar(
          escolhido ? escolhido.split("\n") : trechos(item).map((x) => x.texto),
        )
      : [0, 0],
    citam = conta ? usadoEm(item.id).filter(ehPagina).length : 0;
  return (
    <footer
      className={`status${escolhido ? " de-selecao" : ""}`}
      aria-label={t("Barra de status")}
      onContextMenu={menuDaBarra("status")}
    >
      <button
        type="button"
        className="recolher-ferramentas"
        aria-expanded={ferramentas}
        title={
          ferramentas
            ? t("Ocultar barra de ferramentas")
            : t("Mostrar barra de ferramentas")
        }
        onMouseDown={(e) => e.preventDefault()}
        onClick={alternarFerramentas}
      >
        <Icone nome="baixo" tamanho={14} />
        {t("Ferramentas")}
      </button>
      {tocador && <TocadorPequeno audio={audio} />}
      <span className="vao" />
      {visivel("contaBacklinks") && citam > 0 && (
        <button type="button" onClick={() => mostrarPainel("nota")}>
          {citam === 1
            ? t("1 backlink")
            : t("{0} backlinks", formatarNumero(citam))}
        </button>
      )}
      {conta && escolhido && <span>{t("Seleção:")}</span>}
      {caracteres > 0 && visivel("contaPalavras") && (
        <span>
          {palavras === 1
            ? t("1 palavra")
            : t("{0} palavras", formatarNumero(palavras))}
        </span>
      )}
      {caracteres > 0 && visivel("contaCaracteres") && (
        <span>
          {caracteres === 1
            ? t("1 caractere")
            : t("{0} caracteres", formatarNumero(caracteres))}
        </span>
      )}
    </footer>
  );
}
