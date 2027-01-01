// Localizar e substituir dentro da nota aberta (Ctrl+F e Ctrl+H).
import { t } from "./idiomas";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { normalizar } from "./acervo";
import type { EditorVivo } from "./editor";
import { esquema } from "./esquema";
import { Icone } from "./icones";
import { visorAtivo } from "./pdf";
import { menus } from "./menus";
import { comTecla } from "./atalhos";
import { foco } from "./pagina";
import { iniciarPasso, vistasDe } from "./documentos";

interface Achado {
  de: number;
  ate: number;
}
interface Estado {
  q: string;
  atual: number;
  achados: Achado[];
  pintura: DecorationSet;
}
const VAZIO: Estado = {
  q: "",
  atual: -1,
  achados: [],
  pintura: DecorationSet.empty,
};
const chave = new PluginKey<Estado>("localizar");

/** Sem diferenciar maiúsculas nem acentos. Um trecho pode atravessar negrito ou link, mas não passa de um parágrafo a outro. */
function encontrarNoDocumento(doc: Node, q: string): Achado[] {
  const alvo = normalizar(q),
    saida: Achado[] = [];
  if (!alvo) return saida;
  doc.descendants((no, pos) => {
    if (!no.isTextblock) return true;
    let plano = "";
    const onde: number[] = [];
    const letras = no.textBetween(0, no.content.size, "\ufffc", "\ufffc");
    for (let i = 0; i < letras.length; i++) {
      const l = normalizar(letras[i]);
      for (let k = 0; k < l.length; k++) onde.push(i);
      plano += l;
    }
    for (
      let i = plano.indexOf(alvo);
      i >= 0;
      i = plano.indexOf(alvo, i + alvo.length)
    ) {
      let fim = onde[i + alvo.length - 1] + 1;
      // Um acento pode ser um caractere à parte, depois da letra. Ele vai junto com ela.
      while (fim < letras.length && !normalizar(letras[fim])) fim++;
      saida.push({ de: pos + 1 + onde[i], ate: pos + 1 + fim });
    }
    return false;
  });
  return saida;
}
const decorarAchados = (doc: Node, achados: Achado[], atual: number) =>
  DecorationSet.create(
    doc,
    achados.map((a, i) =>
      Decoration.inline(a.de, a.ate, {
        class: i === atual ? "achado-na-nota atual" : "achado-na-nota",
      }),
    ),
  );
export const localizarNaNota = new Plugin<Estado>({
  key: chave,
  state: {
    init: () => VAZIO,
    apply(tr, antes) {
      const pedido = tr.getMeta(chave) as
        { q?: string; atual?: number } | undefined;
      if (!pedido && (!tr.docChanged || !antes.q)) return antes;
      const q = pedido?.q ?? antes.q;
      if (!q) return VAZIO;
      const achados =
          tr.docChanged || q !== antes.q
            ? encontrarNoDocumento(tr.doc, q)
            : antes.achados,
        atual = achados.length
          ? Math.min(
              Math.max(0, pedido?.atual ?? antes.atual),
              achados.length - 1,
            )
          : -1;
      return {
        q,
        atual,
        achados,
        pintura: decorarAchados(tr.doc, achados, atual),
      };
    },
  },
  props: { decorations: (estado) => chave.getState(estado)?.pintura },
});
const estadoDaBusca = (ed: EditorVivo) =>
  chave.getState(ed.vista.state) ?? VAZIO;
const atualizarBusca = (ed: EditorVivo, m: { q?: string; atual?: number }) =>
  ed.vista.dispatch(ed.vista.state.tr.setMeta(chave, m));

/** Leva a página até um dos achados. Antes do primeiro vem o último, e o contrário também vale. */
function irAoAchado(ed: EditorVivo, i: number) {
  const n = estadoDaBusca(ed).achados.length;
  if (!n) return;
  atualizarBusca(ed, { atual: (i + n) % n });
  const a = estadoDaBusca(ed).achados[estadoDaBusca(ed).atual];
  ed.abrirAte(a.de);
  const c = ed.vista.coordsAtPos(a.de),
    { area } = ed.pagina,
    r = area.getBoundingClientRect();
  if (c.top < r.top + 70 || c.bottom > r.bottom - 40)
    area.scrollTop += c.top - r.top - r.height * 0.4;
}

let ultimaBusca = "";
const guardarUltimaBusca = (texto: string) => {
  ultimaBusca = texto;
};
export function abrirLocalizar(trocar = false) {
  const visor = visorAtivo();
  if (visor) return visor.localizar();
  const { editor } = foco.ler(),
    raiz = editor?.pagina.raiz;
  if (!raiz) {
    menus.mudar({ busca: true });
    return;
  }
  const { selection, doc } = raiz.vista.state,
    antes = menus.ler().localizar;
  if (
    selection instanceof TextSelection &&
    !selection.empty &&
    selection.$from.sameParent(selection.$to)
  )
    ultimaBusca = doc.textBetween(selection.from, selection.to, " ", " ");
  menus.mudar({
    localizar: {
      id: raiz.id,
      trocar: trocar || (antes?.id === raiz.id && antes.trocar),
      vez: (antes?.vez ?? 0) + 1,
    },
  });
}
/** A faixa empurra a página, em vez de cobrir o começo da nota. Quem já rolou não vê o texto pular. */
function abrirEspaco(area: HTMLElement, faixa: HTMLElement) {
  let altura = 0;
  const reservar = (nova: number) => {
    const antes = area.scrollTop;
    area.style.marginTop = nova ? `${nova}px` : "";
    if (nova < altura || antes >= nova - altura)
      area.scrollTop = antes + nova - altura;
    altura = nova;
  };
  const o = new ResizeObserver(() => reservar(faixa.offsetHeight));
  reservar(faixa.offsetHeight);
  o.observe(faixa);
  return () => {
    o.disconnect();
    reservar(0);
  };
}
export function Localizar({ id }: { id: string }) {
  const { localizar } = menus.useEstado(),
    aberto = localizar?.id === id,
    ed = aberto ? vistasDe(id).find((x) => !x.caminho.length) : undefined;
  const [q, setQ] = useState(""),
    [novo, setNovo] = useState(""),
    [, repintar] = useState(0),
    campo = useRef<HTMLInputElement>(null),
    faixa = useRef<HTMLDivElement>(null),
    area = ed?.pagina.area;
  foco.useEstado();
  const { achados, atual } = ed ? estadoDaBusca(ed) : VAZIO;
  const mostrar = (i: number) => {
    if (!ed) return;
    irAoAchado(ed, i);
    repintar((v) => v + 1);
  };
  const procurar = (texto: string) => {
    if (!ed) return;
    guardarUltimaBusca(texto);
    setQ(texto);
    atualizarBusca(ed, { q: texto, atual: 0 });
    // Começa do primeiro que vem depois do cursor.
    const { from } = ed.vista.state.selection,
      i = estadoDaBusca(ed).achados.findIndex((a) => a.de >= from);
    mostrar(Math.max(0, i));
  };
  useLayoutEffect(
    () =>
      faixa.current && area ? abrirEspaco(area, faixa.current) : undefined,
    [aberto, area],
  );
  useLayoutEffect(() => {
    if (aberto) {
      // A nota só é percorrida quando a busca abre, ou quando se pede de novo.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      procurar(ultimaBusca);
      campo.current?.focus();
      campo.current?.select();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, localizar?.vez]);
  // Ao trocar de nota ou fechar a página, nada fica pintado.
  useEffect(
    () => () => {
      const v = vistasDe(id).find((x) => !x.caminho.length);
      if (v && !v.vista.isDestroyed) atualizarBusca(v, { q: "" });
      if (menus.ler().localizar?.id === id) menus.mudar({ localizar: null });
    },
    [id],
  );
  if (!aberto || !ed) return null;
  const fechar = () => {
    const a = achados[atual],
      { tr } = ed.vista.state;
    if (a) tr.setSelection(TextSelection.create(tr.doc, a.de, a.ate));
    ed.vista.dispatch(tr.setMeta(chave, { q: "" }));
    menus.mudar({ localizar: null });
    ed.vista.focus();
  };
  const substituir = (lista: Achado[]) => {
    if (!lista.length) return;
    const { tr } = ed.vista.state;
    for (const a of lista.toReversed()) {
      const marcas = tr.doc.nodeAt(a.de)?.marks ?? [];
      if (novo) tr.replaceWith(a.de, a.ate, esquema.text(novo, marcas));
      else tr.delete(a.de, a.ate);
    }
    ed.vista.dispatch(iniciarPasso(tr));
    mostrar(estadoDaBusca(ed).atual);
  };
  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      fechar();
    }
    if (e.key === "Enter" && e.target === campo.current) {
      e.preventDefault();
      mostrar(atual + (e.shiftKey ? -1 : 1));
    }
  };
  return (
    <div
      className="localizar"
      ref={faixa}
      role="search"
      aria-label={t("Localizar na nota")}
      onKeyDown={tecla}
    >
      <button
        type="button"
        aria-expanded={localizar.trocar}
        aria-label={t("Substituir")}
        title={comTecla(t("Substituir (Ctrl+H)"))}
        onClick={() =>
          menus.mudar({
            localizar: { ...localizar, trocar: !localizar.trocar },
          })
        }
      >
        <Icone nome={localizar.trocar ? "baixo" : "avancar"} tamanho={16} />
      </button>
      <div>
        <div>
          <input
            ref={campo}
            value={q}
            placeholder={t("Localizar")}
            aria-label={t("Localizar")}
            spellCheck={false}
            onChange={(e) => procurar(e.target.value)}
          />
          <span className="conta" aria-live="polite">
            {q
              ? achados.length
                ? t("{0} de {1}", atual + 1, achados.length)
                : t("Nenhum")
              : ""}
          </span>
          <button
            type="button"
            aria-label={t("Anterior")}
            title={t("Anterior (Shift+Enter)")}
            disabled={!achados.length}
            onClick={() => mostrar(atual - 1)}
          >
            <Icone nome="cima" tamanho={16} />
          </button>
          <button
            type="button"
            aria-label={t("Próximo")}
            title={t("Próximo (Enter)")}
            disabled={!achados.length}
            onClick={() => mostrar(atual + 1)}
          >
            <Icone nome="baixo" tamanho={16} />
          </button>
          <button
            type="button"
            aria-label={t("Fechar")}
            title={t("Fechar (Esc)")}
            onClick={fechar}
          >
            <Icone nome="fechar" tamanho={15} />
          </button>
        </div>
        {localizar.trocar && (
          <div>
            <input
              value={novo}
              placeholder={t("Substituir por")}
              aria-label={t("Substituir por")}
              spellCheck={false}
              onChange={(e) => setNovo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  substituir(achados.slice(atual, atual + 1));
                }
              }}
            />
            <button
              type="button"
              className="com-nome"
              disabled={!achados.length}
              onClick={() => substituir(achados.slice(atual, atual + 1))}
            >
              {t("Substituir")}
            </button>
            <button
              type="button"
              className="com-nome"
              disabled={!achados.length}
              onClick={() => substituir(achados)}
            >
              {t("Tudo")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
