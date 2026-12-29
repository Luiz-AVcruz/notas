// A alça ao lado de cada bloco e o arraste, iguais para texto, desenho, áudio, imagem e nota.
import { t } from "./idiomas";
import type { Node as No } from "prosemirror-model";
import { NodeSelection, type Selection } from "prosemirror-state";
import { arrastado, arrastar, avisarUsuario, levados } from "./acoes";
import { importarArquivo, itens, novoId } from "./acervo";
import {
  alvoEm,
  blocoPerto,
  blocosDoGrupo,
  carregar,
  grupoDe,
  inserir,
  levarPara,
  moverGrupo,
  retirarGrupo,
  type Alvo,
  type Bloco,
  type Carga,
} from "./blocos";
import type { EditorVivo } from "./editor";
import { esquema, renovarTracos } from "./esquema";
import { pousarEm } from "./previa-do-arraste";
import { mao } from "./preferencias";
import { menus } from "./menus";
import type { Pagina } from "./pagina";
import { comNovosIds } from "./desenho";
import { juntar, passoNovo } from "./documentos";

const { material, list_item, bullet_list } = esquema.nodes;

export function ligarArraste(pagina: Pagina): () => void {
  const { area } = pagina;
  const alca = document.createElement("div"),
    marca = document.createElement("div");
  alca.className = "alca clicavel";
  alca.draggable = true;
  alca.title = t("Arraste para mover. Clique para ver opções.");
  alca.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"><path d="M9 6v.01M9 12v.01M9 18v.01M15 6v.01M15 12v.01M15 18v.01"/></svg>';
  alca.hidden = true;
  marca.className = "marca-de-soltar";
  marca.hidden = true;
  area.append(alca);
  document.body.append(marca);
  let atual: { ed: EditorVivo; bloco: Bloco } | null = null;

  const esconder = () => {
    alca.hidden = true;
    atual = null;
  };
  const passar = (e: PointerEvent) => {
    if (
      e.buttons ||
      arrastado() ||
      e.target === alca ||
      alca.contains(e.target as Node)
    )
      return;
    if (mao.ler().ferramenta !== "escrever" || menus.ler().bloco)
      return menus.ler().bloco ? undefined : esconder();
    for (const ed of pagina.editoresEm(e.clientX, e.clientY)) {
      const perto = blocoPerto(ed.vista, e.clientX, e.clientY, true);
      if (!perto || perto.bloco.fixo || perto.fora > 6 * pagina.escala)
        continue;
      atual = { ed, bloco: perto.bloco };
      const { dom, no } = perto.bloco,
        r = dom.getBoundingClientRect(),
        a = area.getBoundingClientRect(),
        item = no.type === list_item,
        linha = no.isTextblock
          ? parseFloat(getComputedStyle(dom).lineHeight) * pagina.escala
          : 28 * pagina.escala;
      // Deixa livre o marcador do item e a setinha que recolhe.
      const livre =
        (item ? 25 : 0) +
        (dom.matches(".recolhe, :has(> .incorporada)") ? 21 : 0);
      alca.hidden = false;
      alca.style.transform = `translate(${r.left - a.left + area.scrollLeft - 24 - livre * pagina.escala}px, ${r.top - a.top + area.scrollTop + Math.min(linha, r.height || linha) / 2 - 11}px)`;
      return;
    }
    esconder();
  };
  /** O WebKit vai selecionando texto enquanto se arrasta. Ao soltar, volta a valer a seleção de antes. */
  let selecao: { ed: EditorVivo; antes: Selection; doc: No } | null = null;
  const devolver = () => {
    if (selecao && !selecao.ed.vista.isDestroyed) {
      const { state } = selecao.ed.vista;
      if (state.doc === selecao.doc && !state.selection.eq(selecao.antes))
        selecao.ed.vista.dispatch(state.tr.setSelection(selecao.antes));
    }
    selecao = null;
  };
  const comecar = (e: DragEvent) => {
    if (!atual || !e.dataTransfer) return;
    menus.mudar({ bloco: null });
    const { state } = atual.ed.vista,
      { de, ate } = grupoDe(state, atual.bloco.pos);
    selecao = { ed: atual.ed, antes: state.selection, doc: state.doc };
    arrastar({ tipo: "bloco", ed: atual.ed, pos: de, ate });
    e.dataTransfer.effectAllowed = "copyMove";
    e.dataTransfer.setData(
      "text/plain",
      state.doc.textBetween(de, ate, "\n") || " ",
    );
  };
  const terminar = () => {
    devolver();
    arrastar(null);
    marca.hidden = true;
    esconder();
  };
  const abrirMenu = () => {
    if (!atual) return;
    const r = alca.getBoundingClientRect();
    menus.mudar({
      bloco: menus.ler().bloco
        ? null
        : {
            editor: atual.ed,
            pos: atual.bloco.pos,
            x: r.left,
            y: r.bottom + 4,
          },
    });
  };

  const destino = (e: DragEvent): { ed: EditorVivo; alvo: Alvo } | null => {
    const ed = pagina.editoresEm(e.clientX, e.clientY)[0],
      a = arrastado();
    if (!ed || (a?.tipo === "bloco" && a.ed.vista.isDestroyed)) return null;
    const alvo = alvoEm(
      ed.vista,
      e.clientX,
      e.clientY,
      a?.tipo === "bloco"
        ? carregar(
            a.ed.vista.state.doc,
            { de: a.pos, ate: a.ate },
            a.ed.id === ed.id,
          )
        : solta(material.create({ id: "" })),
    );
    return alvo ? { ed, alvo } : null;
  };
  const solta = (...nos: No[]): Carga => ({ nos, lista: bullet_list });
  /** Uma lista ou um filtro que recebe a nota por conta própria. */
  const temDono = (e: DragEvent) => {
    const a = arrastado();
    return (
      (a?.tipo === "cartao" ||
        (a?.tipo === "item" && itens.get(a.id)?.tipo === "nota")) &&
      !!(e.target as Element).closest?.("[data-recebe]")
    );
  };
  /** O que saiu de uma lista desta página só entra nela como cópia, com Ctrl. Sem ele, a nota volta para a lista. */
  const aceita = (e: DragEvent) => {
    const a = arrastado();
    if (!a) return e.dataTransfer?.types.includes("Files");
    if (a.tipo === "item")
      return (
        !temDono(e) &&
        (e.ctrlKey ||
          a.de === undefined ||
          ![...pagina.editores].some((ed) => ed.id === a.de))
      );
    return a.tipo === "bloco";
  };
  const sobre = (e: DragEvent) => {
    if (!aceita(e)) {
      marca.hidden = true;
      // Sem isto, o editor aceitaria o nome do que se arrasta como texto.
      if (arrastado() && !temDono(e)) e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const d = destino(e);
    marca.hidden = !d;
    if (!d) return;
    const { x, y, w, h } = d.alvo.marca;
    Object.assign(marca.style, {
      transform: `translate(${x}px, ${y}px)`,
      width: `${w}px`,
      height: `${h}px`,
    });
    e.dataTransfer!.dropEffect =
      arrastado()?.tipo === "bloco" && !e.ctrlKey ? "move" : "copy";
  };
  const sair = (e: DragEvent) => {
    if (!area.contains(e.relatedTarget as Node | null)) marca.hidden = true;
  };
  const soltar = (e: DragEvent) => {
    if (!aceita(e)) {
      if (arrastado() && !temDono(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    marca.hidden = true;
    devolver();
    const d = destino(e),
      a = arrastado();
    arrastar(null);
    if (!d) return;
    const { ed, alvo } = d,
      { tr } = ed.vista.state;
    if (!a) {
      const novos = [...(e.dataTransfer?.files ?? [])].flatMap((f) => {
        const i = importarArquivo(f);
        if (!i)
          avisarUsuario(
            t("“{0}” não é compatível. Use áudio ou imagem.", f.name),
          );
        return i ? [material.create({ id: i.id })] : [];
      });
      if (novos.length) ed.vista.dispatch(passoNovo(inserir(tr, alvo, novos)));
      return;
    }
    if (a.tipo === "item") {
      const cabem = levados(a).filter((id) => !contem(id, ed));
      if (!cabem.length)
        return avisarUsuario(
          t("Não é possível incorporar uma nota nela mesma."),
        );
      const novos = cabem.map((id) => material.create({ id }));
      ed.vista.dispatch(
        passoNovo(inserir(tr, alvo, novos)).setMeta("deslizar", true),
      );
      pousarNo(ed, novos[0]);
      return;
    }
    if (a?.tipo !== "bloco" || a.ed.vista.isDestroyed) return;
    const g = { de: a.pos, ate: a.ate },
      { doc } = a.ed.vista.state,
      nos = blocosDoGrupo(doc, g);
    if (!nos.length) return;
    const copia = e.ctrlKey
        ? nos.map(
            (no) =>
              renovarTracos(ed.fatiaDe(no), comNovosIds, novoId).content
                .firstChild!,
          )
        : undefined,
      leva = copia ?? nos;
    if (a.ed.id === ed.id) {
      moverGrupo(ed.vista, g, alvo, copia);
      return pousarNo(ed, leva[0]);
    }
    let ciclo = false;
    doc.nodesBetween(g.de, g.ate, (no) => {
      ciclo ||= no.type === material && contem(no.attrs.id, ed);
    });
    if (ciclo)
      return avisarUsuario(t("Não é possível incorporar uma nota nela mesma."));
    const cabem = levarPara(ed.vista.state.doc, alvo, {
      ...carregar(doc, g, false),
      nos: leva,
    });
    if (!cabem) return;
    // Entre notas, tirar de uma e pôr na outra é uma ação só para o desfazer.
    juntar(() => {
      ed.vista.dispatch(
        passoNovo(inserir(tr, alvo, cabem)).setMeta("deslizar", true),
      );
      if (!copia)
        a.ed.vista.dispatch(
          passoNovo(retirarGrupo(a.ed.vista.state.tr, g)).setMeta(
            "deslizar",
            true,
          ),
        );
    });
    pousarNo(ed, leva[0]);
  };
  /** O que se segurava assenta em cima do bloco, no lugar em que ele ficou. */
  const pousarNo = (ed: EditorVivo, no: No) =>
    pousarEm(() => {
      let onde: number | null = null;
      if (ed.vista.isDestroyed) return null;
      ed.vista.state.doc.descendants((n, pos) => {
        if (n === no) onde ??= pos;
        return onde === null && !n.isTextblock;
      });
      const dom = onde === null ? null : ed.vista.nodeDOM(onde);
      return dom instanceof HTMLElement ? dom : null;
    });
  /** Arrastar um bloco já escolhido, como um áudio, segue o mesmo caminho da alça. */
  const arrasteDoEditor = (e: DragEvent) => {
    if (alca.contains(e.target as Node) || arrastado()?.tipo === "cartao")
      return;
    for (const ed of pagina.editores) {
      const { selection } = ed.vista.state;
      if (
        selection instanceof NodeSelection &&
        selection.node.isBlock &&
        ed.vista.dom.contains(e.target as Node)
      ) {
        arrastar({ tipo: "bloco", ed, pos: selection.from, ate: selection.to });
        return;
      }
    }
  };

  alca.addEventListener("dragstart", comecar);
  alca.addEventListener("dragend", terminar);
  alca.addEventListener("click", abrirMenu);
  area.addEventListener("pointermove", passar);
  area.addEventListener("pointerleave", esconder);
  area.addEventListener("keydown", esconder, true);
  area.addEventListener("dragstart", arrasteDoEditor);
  area.addEventListener("dragend", terminar);
  area.addEventListener("dragover", sobre, true);
  area.addEventListener("dragleave", sair, true);
  area.addEventListener("drop", soltar, true);
  return () => {
    alca.remove();
    marca.remove();
  };
}
/** Verdadeiro se pôr "id" em "ed" faria uma nota aparecer dentro dela mesma. */
function contem(id: string, ed: EditorVivo): boolean {
  return (
    itens.get(id)?.tipo === "nota" && (id === ed.id || ed.caminho.includes(id))
  );
}
