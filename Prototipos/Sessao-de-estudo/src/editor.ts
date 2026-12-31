// Um editor vivo: a janela para uma nota dentro de uma página. Texto, traços e materiais usam a mesma seleção e o mesmo teclado.
import { t } from "./idiomas";
import {
  Fragment,
  Slice,
  type Mark,
  type Node,
  type ResolvedPos,
} from "prosemirror-model";
import {
  EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type SelectionBookmark,
  type Transaction,
} from "prosemirror-state";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
import { avisarUsuario } from "./acoes";
import {
  acharPeloTitulo,
  acharTrecho,
  importarArquivo,
  itens,
  novoId,
  temTempo,
  type Item,
} from "./acervo";
import {
  codigoDoYouTube,
  itemDoYouTube,
  pareceCaminho,
  recusarArquivo,
  trazerArquivos,
  verNoCanto,
} from "./arquivos";
import { blocoDoItem } from "./blocos";
import { abrirAte, escondidoEm, linhaDoNome } from "./recolher";
import { converter } from "../trazer/markdown.mjs";
import { buscarNoPainel } from "./paineis";
import {
  BLOCOS_FECHADOS,
  esquema,
  limparTracos,
  paraCopiar,
  renovarTracos,
  type Traco,
} from "./esquema";
import {
  criarEscritaLigada,
  etiqueta,
  gatilhoEm,
  ligarAoAudio,
  mostrarMarca,
  plugins,
  sugestoes,
  type Gatilho,
} from "./extensoes";
import {
  ferramentaAtiva,
  escolherFerramenta,
  preferencias,
} from "./preferencias";
import { menus } from "./menus";
import { vistasDeNo } from "./nos";
import {
  foco,
  avisarMudancaDeFoco,
  type LigacaoNaPagina,
  type Pagina,
} from "./pagina";
import { alterarTracos } from "./tracos";
import { posicoesDosTracos, SelecaoDeTracos } from "./selecao-de-tracos";
import { alternar, comecarGravacao, instante } from "./som";
import { Camada, comNovosIds, deslocar, limitesDe } from "./desenho";
import {
  aplicar,
  gravarAlteradas,
  iniciarPasso,
  registrar,
  notaAberta,
  acharParaMarkdown,
} from "./documentos";
import { manterParagrafoDoAcento } from "./teclas-mortas";

const n = esquema.nodes;
const ehAudio = (s: Selection) =>
  s instanceof NodeSelection &&
  s.node.type === n.material &&
  temTempo(s.node.attrs.id);
let contador = 0;

interface Ponto {
  ed: EditorVivo;
  marca: SelectionBookmark;
}
/** Riscar algo que já existe, ou mexer no som, não tira o cursor do lugar: ele espera onde estava, e digitar continua dali.
 * "alvo" é o que estava escolhido antes do áudio, texto ou traço, e é isso que Ctrl+J liga. "posto" diz se quem usa já pôs
 * o cursor em algum ponto desde que a nota abriu; sem isso não há lugar a guardar. */
interface Escrita {
  posto: boolean;
  lugar: Ponto | null;
  alvo: Ponto | null;
}
const chaveEscrita = new PluginKey<Escrita>("onde se escreve");

/** Um parágrafo para cada linha. Se o texto só tem parágrafos separados por uma linha vazia, ela não precisa ficar. Numa letra de música ou num código, ela separa partes, e fica. */
function lerTextoColado(texto: string, $onde: ResolvedPos): Slice {
  const linhas = texto.split(/\r\n?|\n/),
    seguidas = linhas.some((l, i) => l.trim() && linhas[i + 1]?.trim()),
    ficam = linhas.filter(
      (l, i) => seguidas || l.trim() || !linhas[i - 1]?.trim(),
    );
  return new Slice(
    Fragment.from(
      ficam.map((l) =>
        n.paragraph.create(null, l ? esquema.text(l, $onde.marks()) : null),
      ),
    ),
    1,
    1,
  );
}

export class EditorVivo {
  readonly numero = ++contador;
  readonly el = document.createElement("div");
  readonly camada: Camada;
  readonly vista: EditorView;
  private soltarGestos: () => void;
  private observador: ResizeObserver;
  private escrita = criarEscritaLigada();

  /** "caminho" são as notas que contêm esta, de fora para dentro. Serve para não abrir uma nota dentro dela mesma. */
  constructor(
    readonly id: string,
    readonly pagina: Pagina,
    host: HTMLElement,
    readonly caminho: string[] = [],
  ) {
    this.el.className = caminho.length ? "texto dentro" : "texto";
    this.camada = new Camada(
      () => this.vista,
      () => pagina.escala,
      etiqueta,
    );
    const { doc } = notaAberta(id).mestre;
    this.vista = new EditorView(
      { mount: this.el.appendChild(document.createElement("div")) },
      {
        state: EditorState.create({
          doc,
          plugins: plugins(
            [
              this.teclado(),
              sugestoes(
                (g) => this.sugerir(g),
                (e) => menus.ler().sugestao?.tecla?.(e) ?? false,
              ),
              this.pluginDaEscrita(),
              this.pluginDeMudancas(),
            ],
            (etiqueta) => buscarNoPainel(`#${etiqueta}`),
          ),
        }),
        dispatchTransaction: (tr) => aplicar(this, tr),
        nodeViews: vistasDeNo(this),
        clipboardSerializer: paraCopiar,
        // O que foi recortado leva o ponto dos links junto. O que foi copiado, não.
        transformPasted: (pedaco, vista) => {
          gravarAlteradas();
          return renovarTracos(
            pedaco,
            comNovosIds,
            novoId,
            (id) => !!vista.dragging?.move || !acharTrecho("", id),
          );
        },
        attributes: {
          spellcheck: "false",
          "aria-label": caminho.length ? t("Nota incorporada") : t("Nota"),
        },
        // Embaixo ficam a barra e o tocador: a linha em que se escreve não passa por trás deles.
        scrollMargin: { top: 90, right: 0, bottom: 150, left: 0 },
        scrollThreshold: { top: 40, right: 0, bottom: 125, left: 0 },
      },
    );
    manterParagrafoDoAcento(this.vista);
    // No WebKit, o ProseMirror ignora um Enter até 200 ms depois de um acento, supondo que ele confirme uma composição. Esse Enter viria com o código 229, não 13.
    this.vista.dom.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Enter" && e.keyCode === 13)
          (
            this.vista as unknown as { input: { compositionEndedAt: number } }
          ).input.compositionEndedAt = 0;
      },
      true,
    );
    this.el.append(this.camada.el);
    host.append(this.el);
    this.soltarGestos = registrar(this);
    pagina.editores.add(this);
    this.observador = new ResizeObserver(() => {
      this.camada.posicionar();
      if (!caminho.length) pagina.ajustar();
    });
    this.observador.observe(this.vista.dom);
    this.camada.sincronizar();
    pagina.avisar();
    document.fonts.ready.then(() => {
      if (!this.vista.isDestroyed) this.camada.posicionar();
    });
  }
  destruir() {
    if (this.vista.isDestroyed) return;
    this.soltarGestos();
    this.pagina.editores.delete(this);
    this.observador.disconnect();
    if (foco.ler().editor === this)
      foco.mudar({ editor: this.pagina.raiz ?? null });
    if (
      menus.ler().sugestao?.editor === this ||
      menus.ler().bloco?.editor === this
    )
      menus.mudar({ sugestao: null, bloco: null });
    this.vista.destroy();
    this.el.remove();
  }

  private pluginDaEscrita() {
    const mapearPonto = (p: Ponto | null, tr: Transaction) =>
      p?.ed === this ? { ed: this, marca: p.marca.map(tr.mapping) } : p;
    return new Plugin<Escrita>({
      key: chaveEscrita,
      state: {
        init: () => ({ posto: false, lugar: null, alvo: null }),
        apply: (tr, e) => {
          // Escolher outra coisa por conta própria encerra a espera. "lembrar" avisa que a escolha não foi essa.
          const { lugar, alvo } =
            (tr.getMeta(chaveEscrita) as Escrita | undefined) ??
            (tr.selectionSet && !tr.getMeta("lembrar")
              ? { lugar: null, alvo: null }
              : e);
          return {
            posto:
              e.posto ||
              ((tr.selectionSet || tr.docChanged) &&
                tr.selection instanceof TextSelection &&
                !tr.getMeta("abertura") &&
                !tr.getMeta("remota") &&
                !tr.getMeta("olhar")),
            lugar: mapearPonto(lugar, tr),
            alvo: mapearPonto(alvo, tr),
          };
        },
      },
      props: {
        decorations: (estado) => {
          const l = chaveEscrita.getState(estado)!.lugar;
          if (l?.ed !== this) return null;
          const { from, to, empty } = l.marca.resolve(estado.doc);
          return DecorationSet.create(estado.doc, [
            empty
              ? Decoration.widget(
                  from,
                  () =>
                    Object.assign(document.createElement("span"), {
                      className: "cursor-espera",
                    }),
                  { side: -1, key: "espera", ignoreSelection: true },
                )
              : Decoration.inline(from, to, { class: "a-espera" }),
          ]);
        },
      },
    });
  }
  private pluginDeMudancas() {
    return new Plugin({
      view: () => ({
        update: (vista, antes) => {
          if (vista.state.doc !== antes.doc) {
            this.camada.sincronizar();
            if (!this.caminho.length) this.pagina.ajustar();
            this.pagina.avisar();
          } else if (this.camada.pecas.size) this.camada.posicionar();
          if (foco.ler().editor === this && vista.state !== antes)
            avisarMudancaDeFoco();
        },
      }),
    });
  }
  destacarLigados(ligacoes: LigacaoNaPagina[]) {
    this.camada.destacar(new Set(ligacoes.flatMap((x) => x.traco ?? [])));
    const trechos = ligacoes.flatMap((x) =>
      x.trecho ? [{ de: x.trecho.de, ate: x.trecho.ate }] : [],
    );
    mostrarMarca(
      this.vista,
      trechos.length
        ? { tipo: "soando", trechos }
        : { tipo: "limpar", qual: "soando" },
    );
  }

  // ---------- teclado e mouse ----------
  private teclado() {
    return new Plugin({
      props: {
        handleKeyDown: (vista, e) => {
          if (e.isComposing || vista.composing) return false;
          const comando = e.ctrlKey || e.metaKey,
            tecla = e.key.toLowerCase();
          if (comando && !e.altKey && tecla === "z") {
            if (e.shiftKey) this.pagina.refazer();
            else this.pagina.desfazer();
            return true;
          }
          if (comando && !e.altKey && tecla === "y") {
            this.pagina.refazer();
            return true;
          }
          let { selection } = vista.state,
            bloco =
              selection instanceof NodeSelection && selection.node.isBlock
                ? selection.node
                : null;
          let tracos = selection instanceof SelecaoDeTracos;
          if (e.key === "Escape") {
            if (ferramentaAtiva.ler().ferramenta !== "escrever") {
              escolherFerramenta("escrever");
              e.stopPropagation();
              return true;
            }
            if (tracos || bloco) {
              if (!this.voltarAoCursor()) this.escreverPerto();
              e.stopPropagation();
              return true;
            }
            return false;
          }
          if (bloco && ehAudio(selection) && e.key === " " && !comando) {
            alternar(bloco.attrs.id);
            return true;
          }
          const escreve =
            !comando &&
            !e.altKey &&
            (e.key.length === 1 ||
              e.key === "Dead" ||
              e.key === "Process" ||
              e.keyCode === 229); // 229 é tudo o que o WebKitGTK diz de um acento
          if (
            tracos &&
            !comando &&
            (e.key === "Backspace" || e.key === "Delete")
          ) {
            const l = this.lerGuardado("lugar"),
              tr = vista.state.tr.deleteSelection();
            if (l?.ed === this)
              tr.setSelection(l.marca.map(tr.mapping).resolve(tr.doc));
            vista.dispatch(iniciarPasso(tr));
            if (l && l.ed !== this) l.ed.vista.focus();
            return true;
          }
          // As setas também partem de onde o cursor espera. Sem lugar guardado, das palavras riscadas.
          if (
            tracos &&
            !e.altKey &&
            !comando &&
            !e.shiftKey &&
            /^(Arrow|Home|End|Page)/.test(e.key)
          ) {
            const onde = this.voltarAoCursor(),
              a = this.camada.pecas.get([...this.escolhidos][0])?.ancora;
            if (onde) return onde !== this;
            if (a?.tipo === "texto") {
              vista.dispatch(
                vista.state.tr.setSelection(
                  TextSelection.create(
                    vista.state.doc,
                    /Left|Up|Home/.test(e.key) ? a.de : a.ate,
                  ),
                ),
              );
              return true;
            }
          }
          if (
            (bloco && escreve) ||
            (tracos &&
              !e.altKey &&
              (escreve || (e.key === "Enter" && !comando)))
          ) {
            const onde = this.voltarAoCursor();
            if (onde && onde !== this) {
              if (preferencias.ler().marcarTempo)
                onde.escrita.antesDeEscrever(onde.vista, e.key);
              return false;
            }
          }
          ({ selection } = vista.state);
          bloco =
            selection instanceof NodeSelection && selection.node.isBlock
              ? selection.node
              : null;
          tracos = selection instanceof SelecaoDeTracos;
          // Começar a digitar já é largar a caneta.
          if (
            ferramentaAtiva.ler().ferramenta !== "escrever" &&
            !comando &&
            !e.altKey &&
            (escreve || e.key === "Enter" || e.key === "Backspace")
          )
            escolherFerramenta("escrever");
          // Escrever nunca substitui um desenho ou um áudio: o texto vai para a linha seguinte.
          if (
            (bloco || tracos) &&
            !comando &&
            !e.altKey &&
            (escreve || e.key === "Enter")
          ) {
            this.escreverPerto(e.key);
            if (e.key === "Enter") return true;
          }
          if (escreve && preferencias.ler().marcarTempo)
            this.escrita.antesDeEscrever(vista, e.key);
          return false;
        },
        // Trocar letras no lugar, como ao completar um acento ou corrigir uma palavra, mantém o círculo e a ligação que estavam ali.
        handleTextInput: (vista, de, ate, texto, padrao) => {
          if (ate <= de) return false;
          let mantidas: readonly Mark[] | null = null;
          vista.state.doc.nodesBetween(de, ate, (no) => {
            if (no.isInline)
              mantidas = (mantidas ?? no.marks).filter(
                (m) => m.type.spec.inclusive === false && m.isInSet(no.marks),
              );
          });
          if (!mantidas || !(mantidas as readonly Mark[]).length) return false;
          const tr = padrao();
          for (const m of mantidas as readonly Mark[])
            tr.addMark(de, de + texto.length, m);
          vista.dispatch(tr);
          return true;
        },
        clipboardTextParser: (texto, $onde) => lerTextoColado(texto, $onde),
        handlePaste: (vista, e, fatia) => {
          const { selection } = vista.state,
            onde =
              selection instanceof TextSelection ? this : this.voltarAoCursor();
          if (onde && onde !== this) {
            const html = e.clipboardData?.getData("text/html");
            if (!onde.colar(e)) {
              if (html) onde.vista.pasteHTML(html, e);
              else
                onde.vista.pasteText(
                  e.clipboardData?.getData("text/plain") ?? "",
                  e,
                );
            }
            return true;
          }
          if (
            !onde &&
            (selection instanceof SelecaoDeTracos ||
              (selection instanceof NodeSelection && selection.node.isBlock))
          )
            this.escreverPerto("");
          return this.colar(e, fatia);
        },
        handleDOMEvents: {
          focus: () => {
            this.pagina.focar(this);
            return false;
          },
          beforeinput: (_v, e) => {
            if (e.inputType !== "historyUndo" && e.inputType !== "historyRedo")
              return false;
            e.preventDefault();
            if (e.inputType === "historyUndo") this.pagina.desfazer();
            else this.pagina.refazer();
            return true;
          },
          mousedown: (vista, e) => {
            const li = (e.target as HTMLElement).closest?.(
              "li[data-feito]",
            ) as HTMLElement | null;
            // Mais à esquerda da caixinha fica a setinha que recolhe o item.
            const esquerda = li?.getBoundingClientRect().left ?? 0;
            if (
              !li ||
              e.button ||
              e.clientX > esquerda ||
              e.clientX < esquerda - 25 * this.pagina.escala
            )
              return false;
            const $p = vista.state.doc.resolve(vista.posAtDOM(li, 0));
            for (let d = $p.depth; d > 0; d--)
              if ($p.node(d).type === n.list_item) {
                vista.dispatch(
                  vista.state.tr.setNodeAttribute(
                    $p.before(d),
                    "feito",
                    !$p.node(d).attrs.feito,
                  ),
                );
                e.preventDefault();
                return true;
              }
            return false;
          },
        },
        handleClick: (vista, pos, e) => {
          const link = vista.state.doc
            .resolve(pos)
            .marks()
            .find((k) => k.type === esquema.marks.link);
          if (
            !link ||
            !(e.ctrlKey || e.metaKey) ||
            !/^(https?:|\/api\/midia\/)/.test(link.attrs.href)
          )
            return false;
          const codigo = codigoDoYouTube(link.attrs.href);
          if (codigo) verNoCanto(codigo);
          else open(link.attrs.href, "_blank", "noopener");
          return true;
        },
      },
    });
  }
  private sugerir(gatilho: Gatilho | null) {
    if (!gatilho) {
      if (menus.ler().sugestao?.editor === this)
        menus.mudar({ sugestao: null });
      return;
    }
    menus.mudar({
      sugestao: { editor: this, gatilho, tecla: menus.ler().sugestao?.tecla },
      bloco: null,
    });
  }
  gatilho() {
    return gatilhoEm(this.vista.state);
  }

  /** Leva o cursor do desenho, áudio ou traço escolhido para o texto mais próximo. Com "tecla", prepara o lugar para ela. */
  escreverPerto(tecla?: string) {
    const { state } = this.vista,
      { selection, tr } = state,
      nova = tecla !== undefined;
    if (
      selection instanceof SelecaoDeTracos &&
      selection.$head.parent.inlineContent
    ) {
      const { $head } = selection,
        fim = $head.end();
      tr.setSelection(TextSelection.create(tr.doc, fim));
      // Quem riscou uma frase e começa a escrever está começando outra palavra.
      if (
        tecla &&
        /^([\p{L}\d]|Dead)$/u.test(tecla) &&
        /\S$/.test($head.parent.textContent)
      )
        tr.insertText(" ");
    } else {
      const depois =
          selection instanceof NodeSelection
            ? selection.to
            : selection.head + 1,
        seguinte = tr.doc.nodeAt(depois);
      if (!(
        seguinte?.type === n.paragraph &&
        (!nova || !seguinte.content.size)
      ))
        tr.insert(depois, n.paragraph.create());
      tr.setSelection(TextSelection.create(tr.doc, depois + 1));
    }
    this.vista.dispatch(tr.scrollIntoView());
  }
  /** Mexer no som escolhe o áudio, como clicar em qualquer outro bloco: espaço toca, Delete apaga. */
  escolherSom(pos: number, escrita = foco.ler().editor) {
    const { state } = this.vista;
    if (state.doc.nodeAt(pos)?.type !== n.material) return;
    const tr = state.tr.setSelection(NodeSelection.create(state.doc, pos));
    this.guardarLugar(tr, escrita);
    this.vista.dispatch(tr);
    this.vista.focus();
  }
  /** "escrita" é o editor onde se escrevia, que pode ser o da página ao lado. */
  guardarLugar(tr: Transaction, escrita = foco.ler().editor) {
    const ed = escrita && !escrita.vista.isDestroyed ? escrita : this,
      { selection } = ed.vista.state,
      e = chaveEscrita.getState(ed.vista.state)!;
    const aqui = { ed, marca: selection.getBookmark() },
      posto = e.posto ? aqui : null;
    if (selection instanceof TextSelection)
      tr.setMeta(chaveEscrita, { lugar: posto, alvo: posto });
    else
      tr.setMeta(chaveEscrita, {
        lugar: e.lugar,
        alvo: ehAudio(selection) ? e.alvo : aqui,
      });
  }
  private lerGuardado(qual: "lugar" | "alvo") {
    const p = chaveEscrita.getState(this.vista.state)![qual];
    if (!p || p.ed.vista.isDestroyed) return null;
    const { state } = p.ed.vista;
    try {
      return { ...p, selecao: p.marca.resolve(state.doc) };
    } catch {
      return { ...p, selecao: state.selection };
    }
  }
  /** Onde se escreve nesta nota, mesmo que agora haja um áudio ou um traço escolhido. Nada, se quem usa ainda não pôs o cursor nela. */
  lugar(): number | undefined {
    const { state } = this.vista,
      l = this.lerGuardado("lugar");
    return l?.ed === this
      ? l.selecao.to
      : chaveEscrita.getState(state)!.posto
        ? state.selection.to
        : undefined;
  }
  /** Devolve o cursor a onde se escrevia. Nunca deixa um trecho escolhido, para a próxima letra não apagar nada. */
  private voltarAoCursor(): EditorVivo | null {
    const l = this.lerGuardado("lugar");
    if (!l) return null;
    const { vista } = l.ed;
    vista.dispatch(
      vista.state.tr
        .setSelection(
          TextSelection.near(vista.state.doc.resolve(l.selecao.to), -1),
        )
        .scrollIntoView(),
    );
    if (l.ed !== this) vista.focus();
    return l.ed;
  }
  /** O que Ctrl+J vai ligar: o que está escolhido ou, com um áudio escolhido, o que estava antes dele. */
  alvoDaLigacao(): { ed: EditorVivo; estado: EditorState } | null {
    const { state } = this.vista;
    if (!ehAudio(state.selection)) return { ed: this, estado: state };
    const l = this.lerGuardado("alvo");
    if (!l) return null;
    const { state: outro } = l.ed.vista;
    return { ed: l.ed, estado: outro.apply(outro.tr.setSelection(l.selecao)) };
  }
  /** Ctrl+J: liga ao ponto do áudio, ou solta se já estiver ligado a ele. */
  ligarAgora() {
    const m = instante(),
      alvo = this.alvoDaLigacao();
    if (!m)
      return avisarUsuario(
        t("Reproduza um áudio ou clique na onda para escolher o tempo."),
      );
    const feito =
      alvo &&
      ligarAoAudio(m)(alvo.estado, (t) => {
        const { tr } = alvo.ed.vista.state;
        for (const p of t.steps) tr.step(p);
        if (t.storedMarks) tr.setStoredMarks(t.storedMarks);
        alvo.ed.vista.dispatch(iniciarPasso(tr.setMeta("lembrar", true)));
      });
    if (!feito)
      avisarUsuario(t("Selecione antes o texto, o desenho ou a imagem."));
  }

  // ---------- traços ----------
  escolher(ids: Iterable<string>) {
    const lista = new Set(ids),
      tracos = [...lista].flatMap((id) => {
        const p = this.camada.pecas.get(id);
        return p ? this.camada.tracosNaPagina(p) : [];
      });
    const selecao = SelecaoDeTracos.criar(
      this.vista.state.doc,
      lista,
      posicoesDosTracos(tracos),
    );
    if (!selecao) return;
    const { tr } = this.vista.state;
    // Escolher um traço que está sobre o texto não tira o cursor do lugar; escolher um de um desenho é ir para o desenho.
    if (
      [...lista].every(
        (id) => this.camada.pecas.get(id)?.ancora.tipo === "texto",
      )
    )
      this.guardarLugar(tr);
    this.vista.dispatch(tr.setSelection(selecao));
    this.vista.focus();
  }
  get escolhidos(): ReadonlySet<string> {
    const { selection } = this.vista.state;
    return selection instanceof SelecaoDeTracos ? selection.ids : new Set();
  }
  mudarTracos(mudar: (e: Traco) => Partial<Traco>) {
    this.vista.dispatch(
      iniciarPasso(alterarTracos(this.vista.state.tr, this.escolhidos, mudar)),
    );
  }

  // ---------- colar e inserir ----------
  private colar(e: ClipboardEvent, fatia?: Slice): boolean {
    const dados = e.clipboardData;
    if (!dados) return false;
    // Um desenho, áudio ou imagem sozinho entra inteiro, sem partir a frase em que o cursor está.
    const so =
      fatia?.content.childCount === 1 && !fatia.openStart
        ? fatia.content.firstChild!
        : null;
    if (so && BLOCOS_FECHADOS.has(so.type.name) && so.type !== n.consulta) {
      this.inserirBloco(so);
      return true;
    }
    const arquivos = [...dados.files];
    if (arquivos.length && !dados.types.includes("text/html")) {
      this.inserirArquivos(arquivos);
      return true;
    }
    const texto = dados.getData("text/plain");
    if (texto.startsWith("{") && texto.includes('"excalidraw')) {
      try {
        const lido = JSON.parse(texto),
          tracos = limparTracos(lido.elements);
        if (tracos && /^excalidraw/.test(lido.type)) {
          const [x, y, , y2] = limitesDe(tracos);
          this.inserirBloco(
            n.espaco.create({
              altura: Math.ceil(y2 - y + 28),
              tracos: comNovosIds(deslocar(tracos, -x + 8, -y + 14)),
            }),
          );
          return true;
        }
      } catch {
        /* não é um desenho: segue como texto */
      }
    }
    return this.colarTexto(texto.trim(), dados.types.includes("text/html"));
  }
  /** Um endereço vira link, no texto escolhido se houver. Texto em Markdown vira o que ele descreve. Com Shift, entra como está. */
  private colarTexto(texto: string, comHtml: boolean): boolean {
    const { state } = this.vista,
      { selection, tr } = state,
      { $from, $to, from, to, empty } = selection,
      soTexto = (this.vista as unknown as { input: { shiftKey: boolean } })
        .input.shiftKey;
    if (
      soTexto ||
      !texto ||
      $from.parent.type.spec.code ||
      !$from.parent.type.allowsMarkType(esquema.marks.link)
    )
      return false;
    if (pareceCaminho(texto)) {
      void trazerArquivos([texto]).then((v) => {
        if (!this.vista.isDestroyed) this.inserirItens(v);
      });
      return true;
    }
    if (/^https?:\/\/\S+$/.test(texto)) {
      const naLinhaVazia =
          $from.parent.type === n.paragraph && !$from.parent.content.size,
        codigo = naLinhaVazia && codigoDoYouTube(texto);
      if (codigo) {
        // Entra primeiro como link, e desfazer uma vez volta a ele.
        this.vista.dispatch(
          iniciarPasso(
            tr.replaceSelectionWith(
              esquema.text(texto, [esquema.marks.link.create({ href: texto })]),
              false,
            ),
          ),
        );
        const { $from: fim } = this.vista.state.selection;
        this.inserirBloco(n.material.create({ id: itemDoYouTube(codigo).id }), {
          preparar: (x) => x.delete(fim.start(), fim.end()),
        });
        return true;
      }
      const link = esquema.marks.link.create({ href: texto });
      if (!empty && $from.sameParent($to)) tr.addMark(from, to, link);
      else
        tr.replaceSelectionWith(
          esquema.text(texto, [
            ...$from.marks().filter((m) => m.type.spec.inclusive !== false),
            link,
          ]),
          false,
        );
      this.vista.dispatch(iniciarPasso(tr.scrollIntoView()));
      return true;
    }
    if (
      comHtml ||
      (!/^(#{1,6} |[-*+] |\d+[.)] |> |```|~~~|\$\$|\|.+\|$)/m.test(texto) &&
        !/\*\*\S[^*]*\*\*|\[\[[^\]]+\]\]|\[[^\]]+\]\(https?:/.test(texto))
    )
      return false;
    try {
      const doc = converter(texto, {
        titulo: "",
        tudo: true,
        avisar: () => {},
        achar: (alvo: string, ponto?: string) =>
          acharParaMarkdown(alvo, ponto, this.id),
      });
      let corpo = Fragment.from(
        doc.content.slice(1).map((b: unknown) => esquema.nodeFromJSON(b)),
      );
      // O conversor deixa uma linha vazia no fim quando a nota não termina em texto. Aqui ela não faz falta.
      if (
        corpo.childCount > 1 &&
        corpo.lastChild!.type === n.paragraph &&
        !corpo.lastChild!.content.size
      )
        corpo = corpo.cut(0, corpo.size - 2);
      if (!corpo.childCount) return false;
      // Um link para um título desta nota acabou de marcar o título, então vale o estado de agora.
      this.vista.dispatch(
        iniciarPasso(
          this.vista.state.tr
            .replaceSelection(
              new Slice(
                corpo,
                corpo.firstChild!.type === n.paragraph ? 1 : 0,
                corpo.lastChild!.type === n.paragraph ? 1 : 0,
              ),
            )
            .scrollIntoView(),
        ),
      );
      return true;
    } catch (e) {
      console.warn("não deu para ler como Markdown", e);
      return false;
    }
  }
  /** Põe um bloco onde está o cursor, inclusive dentro de um item de lista ou de uma coluna. Linha vazia é aproveitada. */
  inserirBloco(
    no: Node,
    {
      preparar,
      escreverDepois = false,
      escreverDentro = false,
    }: {
      preparar?: (tr: Transaction) => void;
      escreverDepois?: boolean;
      escreverDentro?: boolean;
    } = {},
  ): void {
    // Com o cursor à espera em outro ponto, é lá que o bloco entra.
    const onde = this.voltarAoCursor();
    if (onde && onde !== this)
      return onde.inserirBloco(no, {
        preparar,
        escreverDepois,
        escreverDentro,
      });
    const { tr } = this.vista.state;
    preparar?.(tr);
    const { selection } = tr,
      { $from } = selection;
    let pos: number;
    if ($from.parent.isTextblock) {
      const pai = $from.node(-1),
        vazia =
          $from.parent.type === n.paragraph &&
          !$from.parent.content.size &&
          !(pai.type === n.list_item && $from.index(-1) === 0);
      pos = vazia ? $from.before() : $from.after();
      if (vazia) tr.replaceWith(pos, pos + 2, no);
      else tr.insert(pos, no);
    } else {
      // Um desenho, um áudio ou um traço escolhido: entra logo depois dele.
      pos = Math.max(
        selection instanceof SelecaoDeTracos
          ? selection.head + 1
          : selection.to,
        tr.doc.firstChild!.nodeSize,
      );
      tr.insert(pos, no);
    }
    const depois = pos + no.nodeSize,
      seguinte = tr.doc.nodeAt(depois),
      linhaVazia = seguinte?.type === n.paragraph && !seguinte.content.size;
    // O cursor nunca cai no começo de um texto que já existia, para o que vier não emendar nele.
    if (!linhaVazia && (escreverDepois || !seguinte))
      tr.insert(depois, n.paragraph.create());
    if (escreverDentro)
      tr.setSelection(Selection.near(tr.doc.resolve(pos + 1)));
    else
      tr.setSelection(
        linhaVazia || escreverDepois || !seguinte
          ? TextSelection.create(tr.doc, depois + 1)
          : NodeSelection.create(tr.doc, pos),
      );
    this.vista.dispatch(iniciarPasso(tr).scrollIntoView());
    this.vista.focus();
  }
  inserirItens(novos: Item[], preparar?: (tr: Transaction) => void) {
    for (const { id } of novos) {
      this.inserirBloco(blocoDoItem(id), { preparar });
      preparar = undefined;
    }
  }
  inserirArquivos(arquivos: File[], preparar?: (tr: Transaction) => void) {
    for (const arquivo of arquivos) {
      const item = importarArquivo(arquivo);
      if (!item) {
        recusarArquivo(arquivo.name);
        continue;
      }
      this.inserirBloco(blocoDoItem(item.id), { preparar });
      preparar = undefined;
    }
  }
  async gravar(preparar?: (tr: Transaction) => void) {
    if (preparar) {
      const { tr } = this.vista.state;
      preparar(tr);
      this.vista.dispatch(tr);
    }
    const id = await comecarGravacao();
    if (id && !this.vista.isDestroyed)
      this.inserirBloco(n.material.create({ id }), {
        preparar: (tr) => {
          tr.setMeta("gravacao", id);
        },
        escreverDepois: true,
      });
  }
  fatiaDe(no: Node) {
    return new Slice(Fragment.from(no), 0, 0);
  }

  // ---------- ir a um lugar ----------
  private blocoEm(pos: number): number {
    const { doc } = this.vista.state,
      $p = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)));
    return $p.nodeAfter?.isBlock
      ? $p.pos
      : $p.depth
        ? $p.before($p.depth)
        : Math.max(0, $p.pos - ($p.nodeBefore?.nodeSize ?? 0));
  }
  private domEm(pos: number) {
    const d = this.vista.nodeDOM(this.blocoEm(pos));
    return d instanceof HTMLElement ? d : null;
  }
  /** Abre o trecho fechado que esconde este ponto. */
  abrirAte(pos: number) {
    if (escondidoEm(this.vista.state.doc, pos) !== null)
      this.vista.dispatch(abrirAte(this.vista.state.tr, pos));
  }
  /** O bloco que se vê neste ponto: ele mesmo ou, se está escondido, o trecho fechado. */
  private blocoVisivelEm(pos: number) {
    const bloco = this.blocoEm(pos);
    return escondidoEm(this.vista.state.doc, bloco) ?? bloco;
  }
  /** Cursor no fim do bloco que está nesta posição. "abertura" é o cursor posto pelo programa, e não por quem usa: ele não abre um trecho
   * que se deixou fechado, e fica no nome. */
  posicionarCursor(pos: number, abertura = false) {
    const { state } = this.vista,
      fechado = abertura ? escondidoEm(state.doc, this.blocoEm(pos)) : null,
      bloco =
        fechado === null ? this.blocoEm(pos) : linhaDoNome(state.doc, fechado),
      no = state.doc.nodeAt(bloco);
    if (no)
      this.vista.dispatch(
        state.tr
          .setSelection(
            Selection.near(
              state.doc.resolve(bloco + no.nodeSize - (no.isAtom ? 0 : 1)),
              no.isAtom ? 1 : -1,
            ),
          )
          .setMeta("abertura", abertura),
      );
  }
  mostrar(pos: number, suave = true) {
    this.abrirAte(this.blocoEm(pos));
    mostrarMarca(this.vista, { tipo: "achado", pos: this.blocoEm(pos) });
    this.domEm(pos)?.scrollIntoView({
      block: "center",
      behavior:
        suave && !matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "smooth"
          : "instant",
    });
    setTimeout(() => {
      if (!this.vista.isDestroyed)
        mostrarMarca(this.vista, { tipo: "limpar", qual: "achado" });
    }, 2200);
  }
  /** Marca na margem o trecho em que se parou. Some quando se volta a escrever. */
  marcarParada(pos: number) {
    mostrarMarca(this.vista, { tipo: "parada", pos: this.blocoVisivelEm(pos) });
  }
  /** Traz o trecho para o meio da página, só se ele não estiver inteiro à vista. Embaixo fica a barra. */
  rolarAte(pos: number) {
    const r = this.domEm(this.blocoVisivelEm(pos))?.getBoundingClientRect(),
      area = this.pagina.area.getBoundingClientRect();
    if (r && (r.top < area.top || r.bottom > area.bottom - 80))
      this.pagina.area.scrollBy({
        top: (r.top + r.bottom - area.top - area.bottom) / 2,
      });
  }
  /** Depois de desfazer, garante que dá para ver o que mudou. */
  mostrarMudanca(tr: Transaction) {
    for (let i = 0; i < tr.steps.length; i++) {
      const passo = tr.steps[i] as unknown as { from?: number; pos?: number },
        bruto = passo.from ?? passo.pos;
      if (bruto === undefined) continue;
      const onde = tr.mapping.slice(i + 1).map(bruto);
      this.abrirAte(onde);
      const r = this.domEm(onde)?.getBoundingClientRect(),
        area = this.pagina.area.getBoundingClientRect();
      if (r && (r.bottom < area.top + 20 || r.top > area.bottom - 60))
        this.pagina.area.scrollBy({
          top: (r.top + r.bottom - area.top - area.bottom) / 2,
        });
      return;
    }
  }
}
