// O começo de uma nota, ao parar o mouse num link para ela.
import { t } from "./idiomas";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  acharTrecho,
  ehPagina,
  itens,
  descreverLugar,
  useLista,
} from "./acervo";
import { lerArrastado } from "./acoes";
import { corDaNota } from "./cores";
import { menus } from "./menus";
import { Miniatura } from "./miniatura";
import { ligado } from "./recursos";

const ESPERA = 550;

export function PreviaDoLink() {
  const [ver, setVer] = useState<{
      id: string;
      trecho?: string;
      de: DOMRect;
    } | null>(null),
    caixa = useRef<HTMLDivElement>(null);
  useLista();
  useEffect(() => {
    let relogio = 0,
      em: Element | null = null;
    const largar = (depois = 0) => {
      clearTimeout(relogio);
      em = null;
      if (depois) relogio = window.setTimeout(() => setVer(null), depois);
      else setVer(null);
    };
    const sobre = (ev: PointerEvent) => {
      const alvo = ev.target as Element,
        link = alvo.closest?.("[data-previa]") ?? null;
      if (caixa.current?.contains(alvo)) {
        clearTimeout(relogio);
        return;
      }
      if (link === em) return;
      if (!link) return largar(180);
      em = link;
      clearTimeout(relogio);
      relogio = window.setTimeout(() => {
        const { previa: id = "", trecho } = (link as HTMLElement).dataset;
        if (
          link.isConnected &&
          ligado("previa") &&
          ehPagina(itens.get(id)) &&
          !lerArrastado() &&
          !ev.buttons &&
          !menus.ler().lista
        )
          setVer({ id, trecho, de: link.getBoundingClientRect() });
      }, ESPERA);
    };
    const fechar = () => largar();
    addEventListener("pointerover", sobre);
    addEventListener("pointerdown", fechar, true);
    addEventListener("keydown", fechar, true);
    addEventListener("wheel", fechar, { passive: true });
    return () => {
      clearTimeout(relogio);
      removeEventListener("pointerover", sobre);
      removeEventListener("pointerdown", fechar, true);
      removeEventListener("keydown", fechar, true);
      removeEventListener("wheel", fechar);
    };
  }, []);
  useLayoutEffect(() => {
    const c = caixa.current;
    if (!ver || !c) return;
    const { de } = ver,
      l = c.offsetWidth,
      a = c.offsetHeight,
      abaixo = de.bottom + a + 14 < innerHeight;
    Object.assign(c.style, {
      left: `${Math.max(8, Math.min(de.left, innerWidth - l - 8))}px`,
      top: `${abaixo ? de.bottom + 7 : Math.max(8, de.top - a - 7)}px`,
    });
  }, [ver]);
  const lugar = ver?.trecho ? acharTrecho(ver.id, ver.trecho) : undefined,
    item = ver && itens.get(lugar?.nota ?? ver.id);
  if (!item) return null;
  return (
    <div
      className="flutuante previa-do-link"
      ref={caixa}
      data-pasta={corDaNota(item.id)}
      aria-label={t("Pré-visualização de {0}", item.titulo)}
    >
      <header>
        <strong>{item.titulo || t("Sem título")}</strong>
        <small>{descreverLugar(item)}</small>
      </header>
      <Miniatura
        conteudo={
          item.tipo === "pdf"
            ? { ...item.conteudo, pagina: lugar?.pos }
            : lugar
              ? { content: item.conteudo.content.slice(lugar.bloco) }
              : item.conteudo
        }
      />
    </div>
  );
}
