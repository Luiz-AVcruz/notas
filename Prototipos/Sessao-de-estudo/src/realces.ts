// O que ganha cor enquanto se escreve, sem mudar o que está guardado: etiquetas e código.
import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { Node } from "prosemirror-model";
import { Decoration, DecorationSet } from "prosemirror-view";
import { colorir, linguagemDe } from "./codigo";
import { esquema } from "./esquema";
import { ETIQUETA } from "./etiquetas";
import { preferencias } from "./preferencias";
import { ligado } from "./recursos";

type Achado = [de: number, ate: number, classe: string, etiqueta?: string];
/** Um bloco que não mudou é o mesmo objeto, e não precisa ser lido de novo. */
const realcesLidos = new WeakMap<Node, Achado[]>();
function encontrarRealces(no: Node): Achado[] {
  let l = realcesLidos.get(no);
  if (l) return l;
  if (no.type === esquema.nodes.code_block)
    l = colorir(no.textContent, linguagemDe(no.attrs.linguagem)).map(
      ([de, ate, cor]) => [de, ate, `cor-${cor}`],
    );
  else {
    l = [];
    // Um caractere por posição, para as contas baterem. O que não é texto, ou está em código, vira um espaço.
    let texto = "";
    no.forEach((f) => {
      texto +=
        f.isText &&
        !f.marks.some((m) => m.type.name === "code" || m.type.name === "link")
          ? f.text!
          : " ".repeat(f.nodeSize);
    });
    if (texto.includes("#"))
      for (const m of texto.matchAll(ETIQUETA)) {
        const de = m.index + m[1].length;
        l.push([de, de + m[2].length + 1, "tag", m[2]]);
      }
  }
  realcesLidos.set(no, l);
  return l;
}
const podeTerRealce = (no: Node, comEtiquetas: boolean) =>
  no.isTextblock &&
  no.type !== esquema.nodes.titulo &&
  (no.type === esquema.nodes.code_block || comEtiquetas);
const decorarBloco = (no: Node, pos: number) =>
  encontrarRealces(no).map(([de, ate, classe, etiqueta]) =>
    Decoration.inline(pos + 1 + de, pos + 1 + ate, {
      class: classe,
      ...(etiqueta ? { "data-etiqueta": etiqueta } : {}),
    }),
  );
function realcesDe(doc: Node): DecorationSet {
  const saida: Decoration[] = [],
    comEtiquetas = ligado("etiquetas");
  doc.descendants((no, pos) => {
    if (podeTerRealce(no, comEtiquetas)) saida.push(...decorarBloco(no, pos));
    return !no.isTextblock;
  });
  return DecorationSet.create(doc, saida);
}
/** Só os blocos em que se mexeu são refeitos. Numa nota longa, refazer todos a cada tecla atrasaria a escrita. */
function atualizar(antes: DecorationSet, tr: Transaction): DecorationSet {
  let de = Infinity,
    ate = -1;
  const ampliarFaixa = (x: number, y: number) => {
    de = Math.min(de, x);
    ate = Math.max(ate, y);
  };
  tr.mapping.maps.forEach((m, k) => {
    const resto = tr.mapping.slice(k + 1);
    m.forEach((_a, _b, x, y) =>
      ampliarFaixa(resto.map(x, -1), resto.map(y, 1)),
    );
  });
  // Marcas e atributos, como a linguagem do código, mudam sem mexer nas posições.
  const inicio = tr.before.content.findDiffStart(tr.doc.content),
    fim = tr.before.content.findDiffEnd(tr.doc.content);
  if (inicio !== null) ampliarFaixa(inicio, Math.max(inicio, fim?.b ?? inicio));
  let conjunto = antes.map(tr.mapping, tr.doc);
  if (ate < 0) return conjunto;
  const comEtiquetas = ligado("etiquetas"),
    novas: Decoration[] = [],
    tamanho = tr.doc.content.size;
  tr.doc.nodesBetween(
    Math.max(0, de - 1),
    Math.min(tamanho, ate + 1),
    (no, pos) => {
      if (!no.isTextblock) return true;
      conjunto = conjunto.remove(conjunto.find(pos + 1, pos + no.nodeSize - 1));
      if (podeTerRealce(no, comEtiquetas)) novas.push(...decorarBloco(no, pos));
      return false;
    },
  );
  return novas.length ? conjunto.add(tr.doc, novas) : conjunto;
}
const chave = new PluginKey<{ conjunto: DecorationSet; compondo: boolean }>(
  "realces",
);
/** Como nas etiquetas do áudio, nada muda em volta do cursor enquanto se compõe um acento. */
export const realces = (aoClicar: (etiqueta: string) => void) =>
  new Plugin({
    key: chave,
    state: {
      init: (_c, estado) => ({
        conjunto: realcesDe(estado.doc),
        compondo: false,
      }),
      apply(tr, antes) {
        const pedido = tr.getMeta(chave) as { compondo?: boolean } | undefined,
          compondo = pedido?.compondo ?? antes.compondo;
        if (compondo)
          return { conjunto: antes.conjunto.map(tr.mapping, tr.doc), compondo };
        if (antes.compondo || pedido)
          return { conjunto: realcesDe(tr.doc), compondo };
        return tr.docChanged
          ? { conjunto: atualizar(antes.conjunto, tr), compondo }
          : antes;
      },
    },
    view(vista) {
      // Ligar ou desligar as etiquetas vale na hora.
      let antes = ligado("etiquetas");
      const largar = preferencias.ouvir(() => {
        const agora = ligado("etiquetas");
        if (agora !== antes && !vista.isDestroyed) {
          antes = agora;
          vista.dispatch(vista.state.tr.setMeta(chave, {}));
        }
      });
      return { destroy: largar };
    },
    props: {
      decorations: (estado) => chave.getState(estado)!.conjunto,
      handleClick(_vista, _pos, ev) {
        const el = (ev.target as HTMLElement).closest?.<HTMLElement>(
          "[data-etiqueta]",
        );
        if (!el || ev.button || ev.shiftKey) return false;
        aoClicar(el.dataset.etiqueta!);
        return true;
      },
      handleDOMEvents: {
        compositionstart: (vista) => {
          vista.dispatch(
            vista.state.tr
              .setMeta(chave, { compondo: true })
              .setStoredMarks(vista.state.storedMarks),
          );
          return false;
        },
        compositionend: (vista) => {
          setTimeout(() => {
            if (!vista.isDestroyed && !vista.composing)
              vista.dispatch(
                vista.state.tr
                  .setMeta(chave, { compondo: false })
                  .setStoredMarks(vista.state.storedMarks),
              );
          }, 60);
          return false;
        },
      },
    },
  });
