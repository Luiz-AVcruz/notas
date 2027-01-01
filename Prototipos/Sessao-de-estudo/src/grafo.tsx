// As notas do espaço e os links entre elas, desenhadas num canvas.
import { useUltimo } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import type {
  Simulation,
  SimulationLinkDatum,
  SimulationNodeDatum,
} from "d3-force"; // vem junto com o Excalidraw
import { acoes } from "./acoes";
import {
  ehPagina,
  doEstudo,
  ehInicioSemPasta,
  itens,
  referencias,
  useEstudo,
  useLista,
  useVersaoTexto,
} from "./acervo";
import { corDaNota, CORES_DE_PASTA, coresDe } from "./cores";
import { Icone } from "./icones";
import { useCores } from "./preferencias";
import { menus } from "./menus";
import { foco } from "./pagina";

interface Ponto extends SimulationNodeDatum {
  id: string;
  titulo: string;
  cor: string;
  raio: number;
}
type LigacaoDoGrafo = SimulationLinkDatum<Ponto>;
const PASSOS_FORA_DA_TELA = 160;
/** "passos" é a distância até a nota dada. Zero é o espaço inteiro. */
function montarRede(
  espaco: string,
  nota: string | undefined,
  passos: number,
): { ids: string[]; fios: [string, string][] } {
  const ids = new Set(
      doEstudo(espaco)
        .notas.filter((i) => !ehInicioSemPasta(i))
        .map((i) => i.id),
    ),
    fios: [string, string][] = [];
  if (nota && ehPagina(itens.get(nota))) ids.add(nota);
  for (const id of ids)
    for (const x of referencias(itens.get(id)!))
      if (x !== id && ids.has(x)) fios.push([id, x]);
  if (!passos || !nota) return { ids: [...ids], fios };
  let perto = new Set([nota]);
  for (let k = 0; k < passos; k++)
    perto = new Set([
      ...perto,
      ...fios.flatMap(([a, b]) =>
        perto.has(a) ? [b] : perto.has(b) ? [a] : [],
      ),
    ]);
  return {
    ids: [...perto],
    fios: fios.filter(([a, b]) => perto.has(a) && perto.has(b)),
  };
}
export function Grafo({
  nota,
  grande,
}: {
  nota: string | undefined;
  grande?: boolean;
}) {
  const tela = useRef<HTMLCanvasElement>(null),
    e = useEstudo(),
    cores = useCores(),
    [passos, setPassos] = useState(grande ? 0 : 1),
    lugares = useRef(new Map<string, { x: number; y: number }>()),
    vista = useRef({ x: 0, y: 0, z: 1 }),
    [vazio, setVazio] = useState(false);
  useLista();
  useVersaoTexto();
  const { ids, fios } = montarRede(e.id, nota, passos),
    pastas = coresDe(e.id),
    chave = `${e.id}|${passos}|${passos ? nota : ""}|${ids.map((id) => `${id}:${itens.get(id)!.titulo}:${corDaNota(id, pastas)}`).join()}|${fios.join()}`;
  const atual = useUltimo(nota),
    pintarJa = useRef(() => {});
  useEffect(() => {
    pintarJa.current();
  }, [nota]);
  useEffect(() => {
    const c = tela.current!,
      g = c.getContext("2d")!,
      estilo = getComputedStyle(c),
      porId = new Map<string, Ponto>(),
      amostra = document.createElement("i");
    let vivo = true,
      sim: Simulation<Ponto, LigacaoDoGrafo> | null = null,
      quadro = 0,
      sobre: Ponto | null = null,
      arrastado: Ponto | null = null;
    c.parentElement!.append(amostra);
    const tons = new Map<string, string>([
      ["", ""],
      ...CORES_DE_PASTA.map((_, k) => [String(k), ""] as [string, string]),
    ]);
    for (const k of tons.keys()) {
      amostra.dataset.pasta = k;
      tons.set(
        k,
        getComputedStyle(amostra).getPropertyValue("--pasta").trim() ||
          estilo.color,
      );
    }
    amostra.remove();
    const quantos = new Map<string, number>();
    for (const [a, b] of fios) {
      quantos.set(a, (quantos.get(a) ?? 0) + 1);
      quantos.set(b, (quantos.get(b) ?? 0) + 1);
    }
    const pontos: Ponto[] = ids.map((id) => ({
      id,
      titulo: itens.get(id)!.titulo || t("Sem título"),
      cor: tons.get(corDaNota(id, pastas))!,
      raio: 4 + Math.min(9, Math.sqrt(quantos.get(id) ?? 0) * 1.9),
      ...lugares.current.get(id),
    }));
    for (const p of pontos) porId.set(p.id, p);
    const linhas = fios.map(([source, target]) => ({
        source: porId.get(source)!,
        target: porId.get(target)!,
      })),
      vizinhos = new Map<Ponto, Set<Ponto>>();
    for (const l of linhas) {
      (
        vizinhos.get(l.source) ??
        vizinhos.set(l.source, new Set()).get(l.source)!
      ).add(l.target);
      (
        vizinhos.get(l.target) ??
        vizinhos.set(l.target, new Set()).get(l.target)!
      ).add(l.source);
    }
    setVazio(pontos.length < 2);
    const v = vista.current;
    const pintar = () => {
      quadro = 0;
      const { clientWidth: l, clientHeight: a } = c,
        n = devicePixelRatio;
      if (!l || !a) return;
      if (c.width !== Math.round(l * n) || c.height !== Math.round(a * n)) {
        c.width = Math.round(l * n);
        c.height = Math.round(a * n);
      }
      g.setTransform(n, 0, 0, n, 0, 0);
      g.clearRect(0, 0, l, a);
      g.setTransform(
        n * v.z,
        0,
        0,
        n * v.z,
        n * (l / 2 + v.x),
        n * (a / 2 + v.y),
      );
      const cor = (x: string) => estilo.getPropertyValue(x).trim(),
        perto = sobre ? (vizinhos.get(sobre) ?? new Set<Ponto>()) : null,
        emDestaque = (p: Ponto) => !perto || p === sobre || perto.has(p);
      g.lineWidth = 1 / v.z;
      g.strokeStyle = cor("--suave");
      for (const x of linhas) {
        g.globalAlpha = !perto
          ? 0.38
          : x.source === sobre || x.target === sobre
            ? 0.9
            : 0.1;
        g.beginPath();
        g.moveTo(x.source.x!, x.source.y!);
        g.lineTo(x.target.x!, x.target.y!);
        g.stroke();
      }
      for (const p of pontos) {
        g.globalAlpha = emDestaque(p) ? 1 : 0.2;
        g.fillStyle = p.cor;
        g.beginPath();
        g.arc(p.x!, p.y!, p.raio, 0, 7);
        g.fill();
        if (p.id === atual.current) {
          g.strokeStyle = cor("--tinta");
          g.lineWidth = 2 / v.z;
          g.beginPath();
          g.arc(p.x!, p.y!, p.raio + 3 / v.z, 0, 7);
          g.stroke();
        }
      }
      // De longe os nomes se amontoam: ficam só os dos pontos maiores.
      g.fillStyle = cor("--tinta");
      g.textAlign = "center";
      g.textBaseline = "top";
      g.font = `${12 / v.z}px ${cor("--ui")}`;
      for (const p of pontos) {
        const mostra =
          p === sobre ||
          (perto?.has(p) ?? false) ||
          p.id === atual.current ||
          (!perto && (v.z >= 0.8 || p.raio * v.z > 8));
        if (!mostra) continue;
        g.globalAlpha = 1;
        const nome =
          p.titulo.length > 30 && p !== sobre
            ? `${p.titulo.slice(0, 28)}…`
            : p.titulo;
        g.fillText(nome, p.x!, p.y! + p.raio + 4 / v.z);
      }
      g.globalAlpha = 1;
    };
    const pedir = () => {
      quadro ||= requestAnimationFrame(pintar);
    };
    pintarJa.current = pedir;
    const enquadrar = () => {
      if (!pontos.length || !c.clientWidth) return;
      const xs = pontos.map((p) => p.x!),
        ys = pontos.map((p) => p.y!),
        l = Math.max(...xs) - Math.min(...xs) + 130,
        a = Math.max(...ys) - Math.min(...ys) + 90;
      v.z = Math.max(
        0.12,
        Math.min(grande ? 2.2 : 1.4, c.clientWidth / l, c.clientHeight / a),
      );
      v.x = (-v.z * (Math.max(...xs) + Math.min(...xs))) / 2;
      v.y = (-v.z * (Math.max(...ys) + Math.min(...ys))) / 2;
    };
    void import("d3-force").then((d) => {
      if (!vivo) return;
      const conhecidos = pontos.every((p) => p.x !== undefined);
      sim = d
        .forceSimulation(pontos)
        .force(
          "fio",
          d.forceLink<Ponto, LigacaoDoGrafo>(linhas).distance(70).strength(0.5),
        )
        .force(
          "longe",
          d.forceManyBody<Ponto>().strength(-190).distanceMax(500),
        )
        .force("x", d.forceX(0).strength(0.06))
        .force("y", d.forceY(0).strength(0.06))
        .force(
          "corpo",
          d.forceCollide<Ponto>((p) => p.raio + 9),
        )
        .stop();
      // O desenho já aparece assentado, em vez de se espalhar na frente de quem olha.
      const comeco = performance.now();
      for (
        let k = 0;
        k < (conhecidos ? 20 : PASSOS_FORA_DA_TELA) &&
        performance.now() - comeco < 400;
        k++
      )
        sim.tick();
      const guardar = () => {
        for (const p of pontos) lugares.current.set(p.id, { x: p.x!, y: p.y! });
      };
      guardar();
      enquadrar();
      pintar();
      sim.on("tick", () => {
        guardar();
        pedir();
      });
    });
    const noMundo = (ev: {
      clientX: number;
      clientY: number;
    }): [number, number] => {
      const r = c.getBoundingClientRect();
      return [
        (ev.clientX - r.left - r.width / 2 - v.x) / v.z,
        (ev.clientY - r.top - r.height / 2 - v.y) / v.z,
      ];
    };
    const em = (ev: { clientX: number; clientY: number }) => {
      const [x, y] = noMundo(ev);
      return (
        pontos.findLast(
          (p) => Math.hypot(p.x! - x, p.y! - y) < p.raio + 5 / v.z,
        ) ?? null
      );
    };
    const mover = (ev: PointerEvent) => {
      if (ev.buttons) return;
      const p = em(ev);
      if (p !== sobre) {
        sobre = p;
        c.style.cursor = p ? "pointer" : "grab";
        c.title = p?.titulo ?? "";
        pedir();
      }
    };
    const sair = () => {
      if (sobre) {
        sobre = null;
        pedir();
      }
    };
    const baixar = (ev: PointerEvent) => {
      if (ev.button) return;
      ev.preventDefault();
      arrastado = em(ev);
      const x0 = ev.clientX,
        y0 = ev.clientY,
        vx = v.x,
        vy = v.y;
      let moveu = false;
      const levar = (m: PointerEvent) => {
        if (!moveu && Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return;
        if (!moveu && arrastado) sim?.alphaTarget(0.25).restart();
        moveu = true;
        if (arrastado) [arrastado.fx, arrastado.fy] = noMundo(m);
        else {
          v.x = vx + m.clientX - x0;
          v.y = vy + m.clientY - y0;
          pedir();
        }
      };
      const soltar = (m: PointerEvent) => {
        removeEventListener("pointermove", levar);
        removeEventListener("pointerup", soltar);
        removeEventListener("pointercancel", soltar);
        const p = arrastado;
        arrastado = null;
        if (p) {
          p.fx = p.fy = null;
          sim?.alphaTarget(0);
        }
        if (!moveu && p && m.type === "pointerup") {
          menus.mudar({ grafo: false });
          acoes.abrir(p.id, {
            como: m.ctrlKey ? "lado" : m.altKey ? "espiar" : "aqui",
          });
        }
      };
      addEventListener("pointermove", levar);
      addEventListener("pointerup", soltar);
      addEventListener("pointercancel", soltar);
    };
    const roda = (ev: WheelEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      const r = c.getBoundingClientRect(),
        x = ev.clientX - r.left - r.width / 2,
        y = ev.clientY - r.top - r.height / 2,
        z = Math.max(
          0.1,
          Math.min(
            4,
            v.z * Math.exp(-ev.deltaY * (ev.deltaMode ? 40 : 1) * 0.0015),
          ),
        ),
        k = z / v.z;
      v.x = x - (x - v.x) * k;
      v.y = y - (y - v.y) * k;
      v.z = z;
      pedir();
    };
    const direito = (ev: MouseEvent) => {
      const p = em(ev);
      if (!p || ev.shiftKey) return;
      ev.preventDefault();
      ev.stopPropagation();
      menus.mudar({ lista: { id: p.id, x: ev.clientX, y: ev.clientY } });
    };
    const mostrarTudo = () => {
      enquadrar();
      pedir();
    };
    c.addEventListener("pointermove", mover);
    c.addEventListener("pointerleave", sair);
    c.addEventListener("pointerdown", baixar);
    c.addEventListener("wheel", roda, { passive: false });
    c.addEventListener("contextmenu", direito);
    c.addEventListener("dblclick", mostrarTudo);
    let largura = c.clientWidth;
    const o = new ResizeObserver(() => {
      if (Math.abs(c.clientWidth - largura) > 40) {
        largura = c.clientWidth;
        enquadrar();
      }
      pedir();
    });
    o.observe(c);
    return () => {
      vivo = false;
      sim?.stop();
      cancelAnimationFrame(quadro);
      o.disconnect();
      c.removeEventListener("pointermove", mover);
      c.removeEventListener("pointerleave", sair);
      c.removeEventListener("pointerdown", baixar);
      c.removeEventListener("wheel", roda);
      c.removeEventListener("contextmenu", direito);
      c.removeEventListener("dblclick", mostrarTudo);
    };
    // A chave resume as notas e os links. Os arranjos são novos a cada desenho.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, cores]);
  return (
    <div className="grafo">
      <div className="segmentos" role="radiogroup" aria-label={t("Mostrar")}>
        {(
          [
            [1, t("Links diretos")],
            [2, t("Dois níveis")],
            [0, t("Todo o espaço")],
          ] as const
        ).map(([n, nome]) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={passos === n}
            onClick={() => setPassos(n)}
          >
            {nome}
          </button>
        ))}
      </div>
      <canvas
        ref={tela}
        role="img"
        aria-label={t(
          "Grafo com {0} notas e {1} links",
          ids.length,
          fios.length,
        )}
      />
      {vazio && (
        <p className="nada">
          {passos
            ? t("Esta nota ainda não tem links.")
            : t("Este espaço ainda não tem notas.")}
        </p>
      )}
      {!grande && (
        <button
          type="button"
          className="ampliar"
          aria-label={t("Ampliar o grafo")}
          title={t("Ampliar o grafo")}
          onClick={() => menus.mudar({ grafo: true })}
        >
          <Icone nome="telaCheia" tamanho={17} />
        </button>
      )}
    </div>
  );
}
export function GrafoGrande({ nota }: { nota: string | undefined }) {
  const { grafo } = menus.useEstado(),
    caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (grafo) caixa.current?.focus();
  }, [grafo]);
  if (!grafo) return null;
  const fechar = () => {
    menus.mudar({ grafo: false });
    const { editor } = foco.ler();
    if (editor && !editor.vista.isDestroyed) editor.vista.focus();
  };
  return (
    <div
      className="cortina"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) fechar();
      }}
    >
      <div
        className="grafo-grande"
        ref={caixa}
        role="dialog"
        aria-label={t("Grafo")}
        tabIndex={-1}
        onKeyDown={(ev) => {
          if (ev.key === "Escape") {
            ev.stopPropagation();
            fechar();
          }
        }}
      >
        <Grafo nota={nota} grande />
        <button
          type="button"
          className="fechar-dialogo"
          aria-label={t("Fechar")}
          title={t("Fechar (Esc)")}
          onClick={fechar}
        >
          <Icone nome="fechar" tamanho={17} />
        </button>
      </div>
    </div>
  );
}
