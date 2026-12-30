// A faixa em que se vai a um ponto, se repete um trecho e se veem as marcas de tempo. Serve ao áudio e ao vídeo.
import { t } from "./idiomas";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { acompanharArraste } from "./redimensionar";
import type { EditorVivo } from "./editor";
import { Icone } from "./icones";
import type { LigacaoNaPagina } from "./pagina";
import {
  duracaoDe,
  formatarInstante,
  irAoInstante,
  ouvirMomento,
  repetir,
  som,
} from "./som";

function useLigacoes(id: string, editor: EditorVivo): LigacaoNaPagina[] {
  const [lista, setLista] = useState<LigacaoNaPagina[]>([]);
  useEffect(() => {
    let quadro = 0;
    const juntar = () => setLista(editor.pagina.ligacoes(id)),
      marcar = () => {
        cancelAnimationFrame(quadro);
        quadro = requestAnimationFrame(juntar);
      };
    marcar();
    editor.pagina.mudou.add(marcar);
    return () => {
      cancelAnimationFrame(quadro);
      editor.pagina.mudou.delete(marcar);
    };
  }, [id, editor]);
  return lista;
}
const irPara = (x: LigacaoNaPagina) => {
  if (x.trecho) return x.ed.mostrar(x.trecho.de);
  const p = x.ed.camada.pecas.get(x.traco!);
  if (!p) return;
  x.ed.abrirAte(p.ancora.tipo === "texto" ? p.ancora.de : p.ancora.pos);
  p.el.scrollIntoView({ block: "center", behavior: "smooth" });
};

export function LinhaDoTempo({
  id,
  editor,
  aoEscolher,
  gravando = false,
  children,
}: {
  id: string;
  editor: EditorVivo;
  aoEscolher: () => void;
  gravando?: boolean;
  children: ReactNode;
}) {
  const s = som.useEstado(),
    laco = s.audio === id ? s.laco : null,
    onda = useRef<HTMLDivElement>(null),
    [puxando, setPuxando] = useState<[number, number] | null>(null),
    ligacoes = useLigacoes(id, editor),
    duracao = duracaoDe(id);
  const instanteEm = (x: number) => {
    const r = onda.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (x - r.left) / r.width)) * duracaoDe(id);
  };
  const ordenar = (a: number, b: number): [number, number] =>
    a < b ? [a, b] : [b, a];
  /** Clicar vai ao ponto. Arrastar escolhe um trecho para repetir. */
  const baixar = (e: React.PointerEvent) => {
    if (
      e.button ||
      gravando ||
      !duracaoDe(id) ||
      (e.target as HTMLElement).closest("button, .beira")
    )
      return;
    aoEscolher();
    const comeco = e.clientX;
    let faixa: [number, number] | null = null,
      fim = comeco;
    acompanharArraste(
      e.nativeEvent,
      (dx) => {
        fim = comeco + dx;
        if (faixa || Math.abs(dx) >= 5)
          setPuxando((faixa = ordenar(instanteEm(comeco), instanteEm(fim))));
      },
      () => {
        setPuxando(null);
        if (faixa && faixa[1] - faixa[0] > 0.12) repetir(id, faixa);
        else irAoInstante(id, instanteEm(fim));
      },
    );
  };
  const ajustarBeira = (qual: 0 | 1, e: React.PointerEvent) => {
    if (!laco) return;
    const x = e.clientX,
      outra = laco[1 - qual];
    let faixa = laco;
    acompanharArraste(
      e.nativeEvent,
      (dx) => {
        faixa = ordenar(instanteEm(x + dx), outra);
        setPuxando(faixa);
      },
      () => {
        setPuxando(null);
        if (faixa[1] - faixa[0] > 0.12) repetir(id, faixa);
      },
    );
  };
  const parte = puxando ?? laco,
    pct = (t: number) => `${(t / (duracao || 1)) * 100}%`,
    nada = (e: React.MouseEvent) => e.preventDefault();
  return (
    <div
      className="onda clicavel"
      ref={onda}
      onMouseDown={nada}
      onPointerDown={baixar}
      title={
        gravando
          ? undefined
          : t("Clique para ir a um ponto. Arraste para repetir um trecho.")
      }
    >
      {children}
      {parte && !gravando && (
        <div
          className="laco"
          style={{ left: pct(parte[0]), width: pct(parte[1] - parte[0]) }}
        >
          <div className="beira" onPointerDown={(e) => ajustarBeira(0, e)} />
          <div
            className="beira fim"
            onPointerDown={(e) => ajustarBeira(1, e)}
          />
          {!puxando && (
            <button
              type="button"
              className="clicavel"
              tabIndex={-1}
              title={t("Parar repetição")}
              aria-label={t("Parar repetição")}
              onMouseDown={nada}
              onClick={() => repetir(id, null)}
            >
              <Icone nome="fechar" tamanho={12} />
            </button>
          )}
        </div>
      )}
      {!gravando &&
        duracao > 0 &&
        ligacoes.map((x, i) => (
          <button
            key={i}
            type="button"
            className="marca-na-onda clicavel"
            tabIndex={-1}
            style={{
              left: pct(x.t),
              ...(x.fim ? { width: pct(x.fim - x.t) } : {}),
            }}
            title={`${formatarInstante(x.t)} · ${x.texto.trim().slice(0, 90)}`}
            aria-label={t("Ir para “{0}”", x.texto.trim().slice(0, 40))}
            onMouseDown={nada}
            onClick={() => {
              irPara(x);
              if (som.ler().tocando) ouvirMomento(x);
              else if (x.fim) repetir(id, [x.t, x.fim]);
              else irAoInstante(id, x.t);
            }}
          />
        ))}
    </div>
  );
}
