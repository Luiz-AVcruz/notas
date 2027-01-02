// Os campos que abrem embaixo de uma fórmula ou de uma data.
import { useAoMudar } from "./ganchos";
import { regiao, t } from "./idiomas";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TextSelection } from "prosemirror-state";
import { desenharFormula } from "./codigo";
import {
  dataDe,
  somarDias,
  diaDe,
  ehDia,
  hoje,
  lerDia,
  rotuloDoDia,
} from "./datas";
import type { EditorVivo } from "./editor";
import { Icone } from "./icones";
import { menus } from "./menus";
import { iniciarPasso } from "./documentos";

/** Fica junto do ponto da nota, inteiro na tela. Fecha com um clique fora ou quando outra nota recebe o foco. */
function usePosicaoJuntoDoNo(
  aberto: { editor: EditorVivo; pos: number } | null,
  fechar: () => void,
) {
  const caixa = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    if (!aberto) return;
    const posicionar = () => {
      const c = caixa.current;
      if (!c || aberto.editor.vista.isDestroyed) return;
      const no = aberto.editor.vista.nodeDOM(aberto.pos),
        r = (
          no instanceof HTMLElement
            ? no.classList.contains("equacao")
              ? no.firstElementChild!
              : no
            : aberto.editor.vista.dom
        ).getBoundingClientRect();
      Object.assign(c.style, {
        left: `${Math.max(8, Math.min(r.left, innerWidth - c.offsetWidth - 8))}px`,
        top: `${r.bottom + c.offsetHeight + 14 < innerHeight ? r.bottom + 8 : Math.max(8, r.top - c.offsetHeight - 8)}px`,
      });
    };
    posicionar();
    const { aoMudarEscala } = aberto.editor.pagina;
    aoMudarEscala.add(posicionar);
    return () => {
      aoMudarEscala.delete(posicionar);
    };
  }, [aberto]);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) fechar();
    };
    const outraNota = (e: FocusEvent) => {
      const painel = (e.target as Element).closest?.(".painel");
      if (painel && !painel.contains(aberto.editor.pagina.area)) fechar();
    };
    addEventListener("pointerdown", fora, true);
    addEventListener("focusin", outraNota);
    return () => {
      removeEventListener("pointerdown", fora, true);
      removeEventListener("focusin", outraNota);
    };
  });
  return caixa;
}
const noDoCampo = (a: { editor: EditorVivo; pos: number } | null) =>
  a && !a.editor.vista.isDestroyed
    ? a.editor.vista.state.doc.nodeAt(a.pos)
    : null;
/** Troca o atributo, ou tira o nó, e devolve o cursor para logo depois dele. */
function alterarNo(
  { editor: ed, pos }: { editor: EditorVivo; pos: number },
  attrs: Record<string, unknown> | null,
) {
  const { tr, doc } = ed.vista.state,
    no = doc.nodeAt(pos)!;
  if (attrs)
    for (const [k, v] of Object.entries(attrs)) {
      if (no.attrs[k] !== v) tr.setNodeAttribute(pos, k, v);
    }
  else tr.delete(pos, pos + no.nodeSize);
  if (tr.docChanged) iniciarPasso(tr);
  const depois = Math.min(attrs ? pos + no.nodeSize : pos, tr.doc.content.size);
  ed.vista.dispatch(
    tr.setSelection(
      TextSelection.near(tr.doc.resolve(depois), no.isBlock ? 1 : -1),
    ),
  );
  const painel = document.activeElement?.closest(".painel");
  if (!painel || painel.contains(ed.pagina.area)) ed.vista.focus();
}

export function CampoDaFormula() {
  const { formula: aberta } = menus.useEstado(),
    [tex, setTex] = useState(""),
    amostra = useRef<HTMLDivElement>(null),
    no = noDoCampo(aberta);
  const guardar = (escrito: string) => {
    if (aberta && noDoCampo(aberta))
      alterarNo(aberta, escrito.trim() ? { tex: escrito.trim() } : null);
    menus.mudar({ formula: null });
  };
  const caixa = usePosicaoJuntoDoNo(no ? aberta : null, () => guardar(tex));
  useAoMudar(aberta, () => setTex(no?.attrs.tex ?? ""));
  useLayoutEffect(() => {
    if (amostra.current) desenharFormula(amostra.current, tex, true);
  }, [tex, aberta]);
  if (!aberta || !no) return null;
  return (
    <form
      className="flutuante campo-da-formula"
      ref={caixa}
      onSubmit={(e) => {
        e.preventDefault();
        guardar(tex);
      }}
    >
      <textarea
        autoFocus
        rows={Math.min(8, tex.split("\n").length + (no.isBlock ? 1 : 0))}
        value={tex}
        placeholder="\frac{a}{b}"
        aria-label={t("Fórmula em LaTeX")}
        spellCheck={false}
        onFocus={(e) =>
          e.target.setSelectionRange(
            e.target.value.length,
            e.target.value.length,
          )
        }
        onChange={(e) => setTex(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            guardar(tex);
          }
          if (e.key === "Escape") {
            e.stopPropagation();
            guardar(no.attrs.tex);
          }
        }}
      />
      {tex.trim() && <div className="amostra-da-formula" ref={amostra} />}
    </form>
  );
}

export function CampoDoDia() {
  const { dia: aberto } = menus.useEstado(),
    [texto, setTexto] = useState(""),
    no = noDoCampo(aberto),
    fechar = () => menus.mudar({ dia: null }),
    caixa = usePosicaoJuntoDoNo(no ? aberto : null, fechar);
  const [mes, setMes] = useState(() => new Date());
  useAoMudar(aberto, () => {
    setTexto("");
    if (no) setMes(dataDe(no.attrs.dia));
  });
  if (!aberto || !no) return null;
  const aplicarDia = (dia: string | null) => {
    fechar();
    alterarNo(aberto, dia ? { dia } : null);
  };
  const lido = lerDia(texto),
    atual = lido ?? (no.attrs.dia as string),
    primeiro = new Date(mes.getFullYear(), mes.getMonth(), 1),
    casas = Array.from({ length: 42 }, (_, k) =>
      somarDias(k - primeiro.getDay(), primeiro),
    );
  const outroMes = (n: number) =>
    setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));
  return (
    <form
      className="flutuante campo-do-dia"
      ref={caixa}
      onSubmit={(e) => {
        e.preventDefault();
        aplicarDia(atual);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          fechar();
          aberto.editor.vista.focus();
        }
      }}
    >
      <input
        autoFocus
        value={texto}
        placeholder={t("amanhã, sexta, 30/12, +3")}
        aria-label={t("Dia")}
        spellCheck={false}
        onChange={(e) => {
          setTexto(e.target.value);
          const d = lerDia(e.target.value);
          if (d) setMes(dataDe(d));
        }}
      />
      <header>
        <button
          type="button"
          aria-label={t("Mês anterior")}
          onClick={() => outroMes(-1)}
        >
          <Icone nome="esquerda" tamanho={15} />
        </button>
        <strong>
          {mes.toLocaleDateString(regiao, { month: "long", year: "numeric" })}
        </strong>
        <button
          type="button"
          aria-label={t("Próximo mês")}
          onClick={() => outroMes(1)}
        >
          <Icone nome="direita" tamanho={15} />
        </button>
      </header>
      <div className="mes">
        {casas.slice(0, 7).map((d) => (
          <small key={d.getDay()}>
            {d.toLocaleDateString(regiao, { weekday: "narrow" })}
          </small>
        ))}
        {casas.map((d) => {
          const x = diaDe(d);
          return (
            <button
              key={x}
              type="button"
              className={`${d.getMonth() === mes.getMonth() ? "" : "fora"}${x === hoje() ? " hoje" : ""}`}
              aria-pressed={x === atual}
              aria-label={d.toLocaleDateString(regiao, {
                day: "numeric",
                month: "long",
              })}
              onClick={() => aplicarDia(x)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <footer>
        <button type="button" onClick={() => aplicarDia(null)}>
          {t("Remover data")}
        </button>
        <span>{ehDia(atual) ? rotuloDoDia(atual) : ""}</span>
      </footer>
    </form>
  );
}
