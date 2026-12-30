// Uma nota em tamanho pequeno, desenhada a partir do que está guardado. As medidas seguem a largura do cartão.
import { memo, type ReactNode } from "react";
import { enderecoDe, itens, textoDaParte } from "./acervo";
import type { Traco } from "./esquema";
import { nomeDoInterativo } from "./interativo";
import { contorno, corNaTela, ehMarcaTexto, limitesDe } from "./desenho";
import { t } from "./idiomas";

/** A forma de um áudio como máscara. Quem usa decide a cor e até onde ela vai. */
const mascaras = new WeakMap<number[], Map<number, string>>();
export function mascaraDaOnda(
  picos: number[] | undefined,
  barras: number,
): string {
  const p = picos?.length ? picos : [0.04],
    feitas = mascaras.get(p) ?? new Map<number, string>();
  mascaras.set(p, feitas);
  if (!feitas.has(barras)) {
    let d = "";
    for (let i = 0; i < barras; i++) {
      const a = Math.floor((i / barras) * p.length),
        b = Math.max(a + 1, Math.floor(((i + 1) / barras) * p.length));
      const h = Math.max(
        5,
        Math.sqrt(Math.min(1, Math.max(...p.slice(a, b)))) * 98,
      );
      d += `M${i * 3} ${(50 - h / 2).toFixed(1)}h2v${h.toFixed(1)}h-2z`;
    }
    feitas.set(
      barras,
      `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${barras * 3 - 1} 100" preserveAspectRatio="none"><path d="${d}"/></svg>`)}")`,
    );
  }
  return feitas.get(barras)!;
}
export function OndaEmMiniatura({
  id,
  barras = 60,
  children,
}: {
  id: string;
  barras?: number;
  children?: ReactNode;
}) {
  const m = mascaraDaOnda(itens.get(id)?.conteudo.picos, barras);
  return (
    <span className="ondinha" style={{ maskImage: m, WebkitMaskImage: m }}>
      {children}
    </span>
  );
}

function Desenho({
  altura,
  tracos,
}: {
  altura: number;
  tracos: Traco[] | null;
}) {
  return (
    <svg
      className="mi-desenho"
      viewBox={`0 0 632 ${altura}`}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {(tracos ?? []).map((e, i) => {
        const cor = corNaTela(e.strokeColor),
          comum = {
            stroke: cor,
            strokeWidth: ehMarcaTexto(e) ? 16 : 3,
            opacity: ehMarcaTexto(e) ? 0.35 : 1,
          };
        if (e.type === "text")
          return (
            <text
              key={i}
              x={e.x}
              y={e.y + e.fontSize}
              fontSize={e.fontSize}
              fill={cor}
            >
              {e.text}
            </text>
          );
        if (e.type === "ellipse")
          return (
            <ellipse
              key={i}
              cx={e.x + e.width / 2}
              cy={e.y + e.height / 2}
              rx={e.width / 2}
              ry={e.height / 2}
              {...comum}
            />
          );
        if (e.type === "rectangle" || e.type === "diamond")
          return (
            <rect
              key={i}
              x={e.x}
              y={e.y}
              width={e.width}
              height={e.height}
              rx="6"
              {...comum}
            />
          );
        return (
          <polyline
            key={i}
            points={(e.points ?? [])
              .map(([x, y]: number[]) => `${e.x + x},${e.y + y}`)
              .join(" ")}
            {...comum}
          />
        );
      })}
    </svg>
  );
}

/** Um cartão mostra só o começo da nota, então o resto nem é montado. */
const LIMITE_DE_BLOCOS = 14;
function texto(no: any): ReactNode[] {
  return (no.content ?? []).map((f: any, i: number) => {
    if (f.type === "vinculo")
      return (
        <span
          key={i}
          className="mi-link"
          data-cor={f.marks?.find((x: any) => x.type === "cor")?.attrs.hex}
        >
          {f.attrs.texto ?? itens.get(f.attrs.id)?.titulo}
        </span>
      );
    if (f.type === "data" || f.type === "formula")
      return (
        <span key={i} className={f.type === "data" ? "mi-link" : undefined}>
          {textoDaParte(f)}
        </span>
      );
    if (f.type !== "text") return " ";
    const m = new Map<string, any>(
        (f.marks ?? []).map((x: any) => [x.type, x.attrs]),
      ),
      realce = m.get("realce");
    let s: ReactNode = f.text;
    if (m.has("strong")) s = <strong>{s}</strong>;
    if (m.has("em")) s = <em>{s}</em>;
    if (realce || m.has("momento"))
      s = <mark data-realce={realce?.hex ?? "momento"}>{s}</mark>;
    return (
      <span key={i} data-cor={m.get("cor")?.hex}>
        {s}
      </span>
    );
  });
}
function blocos(lista: any[], resta: { n: number }): ReactNode[] {
  const saida: ReactNode[] = [];
  for (const [i, no] of lista.entries()) {
    if (resta.n <= 0) break;
    const dentro = () => blocos(no.content ?? [], resta);
    if (no.type === "titulo") continue;
    if (no.type === "colunas") {
      saida.push(
        <div key={i} className="mi-colunas">
          {no.content.map((c: any, k: number) => (
            <div key={k}>{blocos(c.content, { n: 4 })}</div>
          ))}
        </div>,
      );
      resta.n -= 4;
      continue;
    }
    if (no.type === "tabela") {
      const linhas = no.content.slice(0, Math.max(1, resta.n));
      saida.push(
        <table key={i}>
          <tbody>
            {linhas.map((l: any, k: number) => (
              <tr key={k}>
                {l.content?.map((c: any, j: number) => {
                  const Celula = c.type === "cabecalho" ? "th" : "td";
                  return (
                    <Celula
                      key={j}
                      colSpan={c.attrs.colspan}
                      rowSpan={c.attrs.rowspan}
                    >
                      {blocos(c.content, { n: 2 })}
                    </Celula>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      resta.n -= linhas.length;
      continue;
    }
    if (no.type === "bullet_list" || no.type === "ordered_list") {
      saida.push(
        <ul key={i} className={no.type === "ordered_list" ? "mi-numeros" : ""}>
          {dentro()}
        </ul>,
      );
      continue;
    }
    if (no.type === "list_item") {
      saida.push(
        <li key={i} data-caixa={no.attrs?.feito ?? undefined}>
          {dentro()}
        </li>,
      );
      continue;
    }
    if (no.type === "citacao" || no.type === "dobra") {
      saida.push(
        <div
          key={i}
          className="mi-citacao"
          data-destaque={no.attrs?.cor ?? undefined}
        >
          {no.type === "dobra"
            ? blocos(no.content.slice(0, 1), resta)
            : dentro()}
        </div>,
      );
      continue;
    }
    resta.n--;
    if (no.type === "heading") saida.push(<h5 key={i}>{texto(no)}</h5>);
    else if (no.type === "espaco") {
      saida.push(
        <Desenho key={i} altura={no.attrs.altura} tracos={no.attrs.tracos} />,
      );
      resta.n -= 2;
    } else if (no.type === "code_block")
      saida.push(<pre key={i}>{texto(no)}</pre>);
    else if (no.type === "interativo")
      saida.push(
        <div key={i} className="mi-interativo">
          {nomeDoInterativo(no.attrs.codigo)}
        </div>,
      );
    else if (no.type === "equacao")
      saida.push(
        <p key={i} className="mi-equacao">
          {no.attrs.tex}
        </p>,
      );
    else if (no.type === "kanban") {
      saida.push(
        <div key={i} className="mi-colunas mi-kanban">
          {no.attrs.colunas.slice(0, 4).map((c: any, k: number) => (
            <div key={k}>
              <strong>{c.nome}</strong>
              {c.cartoes.slice(0, 4).map((x: any, j: number) => (
                <p key={j}>{x.nota ? itens.get(x.nota)?.titulo : x.texto}</p>
              ))}
            </div>
          ))}
        </div>,
      );
      resta.n -= 3;
    } else if (no.type === "regua") saida.push(<hr key={i} />);
    else if (no.type === "material") {
      const item = itens.get(no.attrs.id);
      if (item?.tipo === "audio")
        saida.push(
          <div key={i} className="mi-audio">
            <OndaEmMiniatura id={item.id} barras={70} />
          </div>,
        );
      else if (item?.tipo === "imagem") {
        saida.push(
          <img
            key={i}
            src={enderecoDe(item.conteudo.arquivo)}
            alt=""
            loading="lazy"
            style={{
              width: no.attrs.largura
                ? `${(no.attrs.largura / 632) * 100}%`
                : undefined,
            }}
          />,
        );
        resta.n -= 3;
      } else if (item?.tipo === "video") {
        saida.push(
          <div key={i} className="mi-video">
            {item.titulo}
          </div>,
        );
        resta.n -= 3;
      } else if (item)
        saida.push(
          <p key={i} className="mi-link">
            {item.titulo}
          </p>,
        );
    } else if (no.content?.length) saida.push(<p key={i}>{texto(no)}</p>);
  }
  return saida;
}
export const Miniatura = memo(function Miniatura({
  conteudo,
  inteira,
}: {
  conteudo: any;
  inteira?: boolean;
}) {
  const dentro = blocos(conteudo?.content ?? [], {
    n: inteira ? Infinity : LIMITE_DE_BLOCOS,
  });
  return (
    <div className="miniatura" aria-hidden="true">
      <div className="mi-folha">{dentro}</div>
    </div>
  );
});
