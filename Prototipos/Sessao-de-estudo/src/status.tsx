// A linha embaixo da página: quem cita a nota e quanto há escrito nela, ou no que está selecionado.
import { regiao, t } from "./idiomas";
import { useEffect, useState } from "react";
import {
  ehPagina,
  trechos,
  usadoEm,
  useItem,
  useLista,
  useVersaoTexto,
} from "./acervo";
import { useVisivel } from "./barras";
import { contar } from "./contar";
import { preferencias } from "./preferencias";
import { menuDaBarra } from "./menus";
import { foco } from "./pagina";
import { mostrarPainel } from "./paineis";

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
  const item = useItem(id ?? ""),
    visivel = useVisivel(),
    { barraDeStatus } = preferencias.useEstado(),
    escolhido = useSelecao();
  if (!barraDeStatus || !item || item.tipo !== "nota") return null;
  const [palavras, caracteres] = contar(
      escolhido ? escolhido.split("\n") : trechos(item).map((x) => x.texto),
    ),
    citam = usadoEm(item.id).filter(ehPagina).length;
  return (
    <footer
      className={`status${escolhido ? " de-selecao" : ""}`}
      aria-label={t("Barra de status")}
      onContextMenu={menuDaBarra("status")}
    >
      {visivel("contaBacklinks") && citam > 0 && (
        <button type="button" onClick={() => mostrarPainel("nota")}>
          {citam === 1
            ? t("1 backlink")
            : t("{0} backlinks", formatarNumero(citam))}
        </button>
      )}
      {escolhido && <span>{t("Seleção:")}</span>}
      {visivel("contaPalavras") && (
        <span>
          {palavras === 1
            ? t("1 palavra")
            : t("{0} palavras", formatarNumero(palavras))}
        </span>
      )}
      {visivel("contaCaracteres") && (
        <span>
          {caracteres === 1
            ? t("1 caractere")
            : t("{0} caracteres", formatarNumero(caracteres))}
        </span>
      )}
    </footer>
  );
}
