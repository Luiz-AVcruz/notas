// Como cada parte que não é texto aparece dentro da página.
import { t } from "./idiomas";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Node } from "prosemirror-model";
import type {
  EditorView,
  NodeView,
  NodeViewConstructor,
  ViewMutationRecord,
} from "prosemirror-view";
import { acoes } from "./acoes";
import { VistaDaConsulta } from "./consultas";
import { corDaNota } from "./cores";
import {
  alterar,
  enderecoDe,
  estudo,
  itens,
  lugares,
  descreverLugar,
  ouvirItem,
  usadoEm,
  useItem,
  useVersaoTexto,
  type Consulta,
  type Item,
} from "./acervo";
import { alternarAberto, alternarNotaIncorporada } from "./recolher";
import { EditorVivo } from "./editor";
import { Icone } from "./icones";
import { VistaDeKanban } from "./kanban";
import { preferencias, useCores } from "./preferencias";
import { menus } from "./menus";
import { comTecla } from "./atalhos";
import { VistaDeCodigo, VistaDeData, VistaDeFormula } from "./nos-escritos";
import type { LigacaoNaPagina } from "./pagina";
import { acompanharArraste } from "./redimensionar";
import {
  alternar,
  calcularPicos,
  carregarSom,
  duracaoDe,
  formatarInstante,
  irAoInstante,
  niveis,
  ouvirMomento,
  pararGravacao,
  posicao,
  formatarTempo,
  repetir,
  som,
  ouvintesDoTempo,
} from "./som";
import { VistaDeTabela } from "./tabelas";
import { limitesDe } from "./desenho";
import { VistaDeInterativo } from "./vista-interativa";
import { iniciarPasso } from "./documentos";

type Onde = () => number | undefined;

class VistaDeEspaco implements NodeView {
  dom = document.createElement("div");
  constructor(
    private no: Node,
    private vista: EditorView,
    private onde: Onde,
    private ed: EditorVivo,
  ) {
    this.dom.className = "espaco";
    const abrir = document.createElement("button");
    abrir.type = "button";
    abrir.tabIndex = -1;
    abrir.className = "abrir-quadro clicavel";
    abrir.title = t("Abrir no Excalidraw");
    abrir.setAttribute("aria-label", abrir.title);
    abrir.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-7.500 7.500M10 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2v-4"/></svg>';
    abrir.addEventListener("mousedown", (e) => e.preventDefault());
    abrir.addEventListener("click", () => {
      const pos = this.onde();
      if (pos !== undefined) menus.mudar({ quadro: { editor: this.ed, pos } });
    });
    const alca = document.createElement("div");
    alca.className = "alca-altura clicavel";
    alca.addEventListener("pointerdown", (e) => {
      const inicial = this.no.attrs.altura as number,
        minima = Math.max(
          40,
          this.no.attrs.tracos?.length
            ? Math.ceil(limitesDe(this.no.attrs.tracos)[3] + 8)
            : 0,
        );
      let altura = inicial;
      acompanharArraste(
        e,
        (_x, dy) => {
          altura = Math.max(
            minima,
            Math.round(inicial + dy / this.ed.pagina.escala),
          );
          this.dom.style.height = `${altura}px`;
        },
        () => {
          const pos = this.onde();
          if (altura !== inicial && pos !== undefined)
            this.vista.dispatch(
              iniciarPasso(
                this.vista.state.tr.setNodeAttribute(pos, "altura", altura),
              ),
            );
        },
      );
    });
    this.dom.append(abrir, alca);
    this.atualizar();
  }
  private atualizar() {
    this.dom.style.height = `${this.no.attrs.altura}px`;
    this.dom.classList.toggle("sem-traco", !this.no.attrs.tracos?.length);
  }
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    this.no = no;
    this.atualizar();
    return true;
  }
  stopEvent(e: Event) {
    return !!(e.target as HTMLElement).closest?.(".clicavel");
  }
  ignoreMutation() {
    return true;
  }
}

class VistaDeMaterial implements NodeView {
  dom = document.createElement("div");
  private raiz: Root;
  constructor(
    private no: Node,
    private vista: EditorView,
    private onde: Onde,
    private ed: EditorVivo,
  ) {
    this.dom.className = "material";
    this.raiz = createRoot(this.dom);
    this.desenhar();
  }
  private escolher = () => {
    const pos = this.onde();
    if (pos !== undefined) this.ed.escolherSom(pos);
  };
  private desenhar() {
    this.raiz.render(
      <Material
        id={this.no.attrs.id}
        largura={this.no.attrs.largura}
        fechado={this.no.attrs.fechado}
        editor={this.ed}
        aoEscolher={this.escolher}
        aoVirar={() => {
          const pos = this.onde();
          if (pos !== undefined)
            this.vista.dispatch(
              alternarNotaIncorporada(this.vista.state.tr, pos),
            );
        }}
        aoLargura={(largura) => {
          const pos = this.onde();
          if (pos !== undefined)
            this.vista.dispatch(
              iniciarPasso(
                this.vista.state.tr.setNodeAttribute(pos, "largura", largura),
              ),
            );
        }}
      />,
    );
  }
  update(no: Node) {
    if (no.type !== this.no.type || no.attrs.id !== this.no.attrs.id)
      return false;
    const redesenhar =
      no.attrs.largura !== this.no.attrs.largura ||
      no.attrs.fechado !== this.no.attrs.fechado;
    this.no = no;
    if (redesenhar) this.desenhar();
    return true;
  }
  stopEvent(e: Event) {
    return !!(e.target as HTMLElement).closest?.(".clicavel, .dentro");
  }
  ignoreMutation() {
    return true;
  }
  destroy() {
    const { raiz } = this;
    queueMicrotask(() => raiz.unmount());
  }
}

class VistaDeConsulta implements NodeView {
  dom = document.createElement("div");
  private raiz: Root;
  constructor(
    private no: Node,
    private onde: Onde,
    private ed: EditorVivo,
  ) {
    this.dom.className = "consulta";
    this.raiz = createRoot(this.dom);
    this.desenhar();
  }
  private opcoes = (b: HTMLElement) => {
    const pos = this.onde(),
      r = b.getBoundingClientRect();
    if (pos !== undefined)
      menus.mudar({
        bloco: menus.ler().bloco
          ? null
          : { editor: this.ed, pos, x: r.right - 300, y: r.bottom + 4 },
      });
  };
  private mudar = (m: Partial<Consulta>) => {
    const pos = this.onde(),
      { tr } = this.ed.vista.state;
    if (pos === undefined) return;
    for (const [k, v] of Object.entries(m)) tr.setNodeAttribute(pos, k, v);
    this.ed.vista.dispatch(iniciarPasso(tr));
  };
  private desenhar() {
    const { tracos: _, momentos: __, ...c } = this.no.attrs;
    this.dom.dataset.mostra = c.mostra;
    this.raiz.render(
      <VistaDaConsulta
        c={c as Consulta}
        editor={this.ed}
        aoOpcoes={this.opcoes}
        aoMudar={this.mudar}
      />,
    );
  }
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    const antes = this.no;
    this.no = no;
    if (
      Object.keys(no.attrs).some(
        (k) => k !== "tracos" && no.attrs[k] !== antes.attrs[k],
      )
    )
      this.desenhar();
    return true;
  }
  stopEvent(e: Event) {
    return !!(e.target as HTMLElement).closest?.(".clicavel, .dentro");
  }
  ignoreMutation() {
    return true;
  }
  destroy() {
    const { raiz } = this;
    queueMicrotask(() => raiz.unmount());
  }
}

class VistaDeVinculo implements NodeView {
  dom = document.createElement("span");
  private pararDeOuvir: () => void;
  constructor(private no: Node) {
    this.dom.className = "vinculo clicavel";
    const { id, texto } = no.attrs,
      atualizar = () => {
        const item = itens.get(id);
        this.dom.textContent = texto ?? item?.titulo ?? t("nota excluída");
        this.dom.classList.toggle("perdido", !item);
        this.dom.dataset.pasta = corDaNota(id);
        if (item?.tipo === "nota") this.dom.dataset.previa = id;
        else delete this.dom.dataset.previa;
        // Uma nota de outro espaço diz de onde é.
        const fora =
          item && !(estudo().id in lugares(item)) && estudo().inicio !== id
            ? descreverLugar(item).split(" · ")[0]
            : "";
        if (fora) this.dom.dataset.espaco = fora;
        else delete this.dom.dataset.espaco;
        this.dom.title = item
          ? t(
              "Abrir {0}ao lado. Alt+clique pré-visualiza.",
              texto && texto !== item.titulo ? `“${item.titulo}” ` : "",
            )
          : texto
            ? t("A nota foi excluída.")
            : "";
      };
    atualizar();
    this.pararDeOuvir = ouvirItem(id, atualizar);
    this.dom.addEventListener("mousedown", (e) => {
      if (e.button === 0) e.preventDefault();
    });
    this.dom.addEventListener("click", (e) => {
      if (itens.has(id))
        acoes.abrir(id, {
          como: e.altKey ? "espiar" : "lado",
          origem: (this.dom.closest("[data-painel]") as HTMLElement | null)
            ?.dataset.painel,
        });
    });
  }
  update(no: Node) {
    return (
      no.type === this.no.type &&
      no.attrs.id === this.no.attrs.id &&
      no.attrs.texto === this.no.attrs.texto
    );
  }
  stopEvent(e: Event) {
    return e.type === "mousedown" || e.type === "click";
  }
  ignoreMutation() {
    return true;
  }
  destroy() {
    this.pararDeOuvir();
  }
}

class VistaDeDobra implements NodeView {
  dom = document.createElement("div");
  contentDOM = document.createElement("div");
  private botao = document.createElement("button");
  constructor(
    private no: Node,
    vista: EditorView,
    onde: Onde,
  ) {
    this.dom.className = "dobra";
    this.contentDOM.className = "dobra-dentro";
    Object.assign(this.botao, {
      type: "button",
      tabIndex: -1,
      className: "abrir-dobra clicavel",
      contentEditable: "false",
    });
    this.botao.innerHTML =
      '<svg viewBox="0 0 10 10" width="11" height="11" aria-hidden="true"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    this.botao.addEventListener("mousedown", (e) => e.preventDefault());
    this.botao.addEventListener("click", () => {
      const pos = onde();
      if (pos !== undefined)
        vista.dispatch(alternarAberto(vista.state.tr, pos));
    });
    this.dom.append(this.botao, this.contentDOM);
    this.atualizar();
  }
  private atualizar() {
    const { aberta } = this.no.attrs,
      fazer = aberta ? t("Fechar") : t("Abrir");
    this.dom.classList.toggle("aberta", aberta);
    this.botao.setAttribute("aria-expanded", String(aberta));
    this.botao.setAttribute(
      "aria-label",
      `${fazer} “${this.no.firstChild!.textContent || t("sem nome")}”`,
    );
    this.botao.title = comTecla(t("{0} (Ctrl+Enter no nome)", fazer));
  }
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    this.no = no;
    this.atualizar();
    return true;
  }
  stopEvent(e: Event) {
    return this.botao.contains(e.target as globalThis.Node);
  }
  ignoreMutation(m: ViewMutationRecord) {
    return m.type !== "selection" && !this.contentDOM.contains(m.target);
  }
}

export const vistasDeNo = (
  ed: EditorVivo,
): Record<string, NodeViewConstructor> => ({
  espaco: (no, vista, onde) => new VistaDeEspaco(no, vista, onde as Onde, ed),
  material: (no, vista, onde) =>
    new VistaDeMaterial(no, vista, onde as Onde, ed),
  consulta: (no, _vista, onde) => new VistaDeConsulta(no, onde as Onde, ed),
  interativo: (no, vista, onde) =>
    new VistaDeInterativo(no, vista, onde as Onde, ed),
  vinculo: (no) => new VistaDeVinculo(no),
  dobra: (no, vista, onde) => new VistaDeDobra(no, vista, onde as Onde),
  data: (no, _vista, onde) => new VistaDeData(no, onde as Onde, ed),
  formula: (no, _vista, onde) => new VistaDeFormula(no, onde as Onde, ed),
  equacao: (no, _vista, onde) => new VistaDeFormula(no, onde as Onde, ed),
  code_block: (no, vista, onde) => new VistaDeCodigo(no, vista, onde as Onde),
  kanban: (no, _vista, onde) => new VistaDeKanban(no, onde as Onde, ed),
  tabela: (no, vista, onde) => new VistaDeTabela(no, vista, onde as Onde),
});

// ---------- materiais ----------
interface Props {
  item: Item;
  editor: EditorVivo;
}
function Material({
  id,
  largura,
  fechado,
  editor,
  aoEscolher,
  aoVirar,
  aoLargura,
}: {
  id: string;
  largura: number | null;
  fechado: boolean;
  editor: EditorVivo;
  aoEscolher: () => void;
  aoVirar: () => void;
  aoLargura: (l: number | null) => void;
}) {
  const item = useItem(id);
  if (!item) return <p className="ausente">{t("Este item foi excluído.")}</p>;
  if (item.tipo === "audio")
    return <Audio item={item} editor={editor} aoEscolher={aoEscolher} />;
  if (item.tipo === "imagem")
    return (
      <Imagem
        item={item}
        largura={largura}
        editor={editor}
        aoLargura={aoLargura}
      />
    );
  return (
    <NotaDentro
      item={item}
      editor={editor}
      fechada={fechado}
      aoVirar={aoVirar}
    />
  );
}

function Imagem({
  item,
  largura,
  editor,
  aoLargura,
}: Props & { largura: number | null; aoLargura: (l: number | null) => void }) {
  const [viva, mudar] = useState<number | null>(null),
    figura = useRef<HTMLDivElement>(null);
  const comecar = (e: React.PointerEvent) => {
    const inicial =
        figura.current!.getBoundingClientRect().width / editor.pagina.escala,
      maxima =
        figura.current!.parentElement!.getBoundingClientRect().width /
        editor.pagina.escala;
    let atual = inicial;
    acompanharArraste(
      e.nativeEvent,
      (dx) => {
        atual = Math.round(
          Math.max(60, Math.min(maxima, inicial + dx / editor.pagina.escala)),
        );
        mudar(atual);
      },
      () => {
        mudar(null);
        if (Math.abs(atual - inicial) > 1)
          aoLargura(atual >= maxima - 2 ? null : atual);
      },
    );
  };
  return (
    <div
      className="imagem"
      ref={figura}
      style={{ width: viva ?? largura ?? undefined }}
    >
      <img
        src={enderecoDe(item.conteudo.arquivo)}
        alt={item.titulo}
        draggable={false}
        onDoubleClick={() =>
          menus.mudar({
            imagem: {
              endereco: enderecoDe(item.conteudo.arquivo),
              nome: item.titulo,
            },
          })
        }
        onLoad={() => {
          editor.camada.posicionar();
          editor.pagina.ajustar();
        }}
      />
      <div className="alca-largura clicavel" onPointerDown={comecar} />
    </div>
  );
}

/** Fechada, mostra só o título, e o resto da nota nem é montado. */
function NotaDentro({
  item,
  editor,
  fechada,
  aoVirar,
}: Props & { fechada: boolean; aoVirar: () => void }) {
  const host = useRef<HTMLDivElement>(null),
    [erro, setErro] = useState(false);
  useVersaoTexto();
  const { id } = item,
    ciclo = editor.id === id || editor.caminho.includes(id),
    outras = usadoEm(id).filter((n) => n.id !== editor.id).length;
  useEffect(() => {
    if (ciclo || fechada) return;
    let ed: EditorVivo | undefined;
    try {
      ed = new EditorVivo(id, editor.pagina, host.current!, [
        ...editor.caminho,
        editor.id,
      ]);
    } catch (e) {
      console.error(e);
      // Só se sabe que a nota não abre ao montar o editor dela.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setErro(true);
    }
    return () => ed?.destruir();
  }, [id, ciclo, fechada, editor]);
  const abrir = (e: React.MouseEvent) =>
    acoes.abrir(id, {
      como: e.altKey ? "espiar" : "lado",
      origem: (host.current?.closest("[data-painel]") as HTMLElement | null)
        ?.dataset.painel,
    });
  if (ciclo)
    return (
      <p className="ausente">
        {t("“{0}” já está aberta logo acima.", item.titulo)}
      </p>
    );
  if (erro)
    return (
      <p className="ausente">
        {t("Não foi possível abrir “{0}” aqui.", item.titulo)}
      </p>
    );
  return (
    <div className={`incorporada${fechada ? " fechada" : ""}`}>
      <button
        type="button"
        className="abrir-nota clicavel"
        tabIndex={-1}
        aria-expanded={!fechada}
        aria-label={
          fechada
            ? t("Expandir “{0}”", item.titulo)
            : t("Recolher “{0}”", item.titulo)
        }
        title={fechada ? t("Expandir") : t("Recolher")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={aoVirar}
      >
        <Icone nome="direita" tamanho={17} />
      </button>
      {fechada ? (
        <button
          type="button"
          className="titulo so-titulo clicavel"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={aoVirar}
        >
          {item.titulo || t("Sem título")}
        </button>
      ) : (
        <div ref={host} />
      )}
      <button
        type="button"
        className="origem clicavel"
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={abrir}
      >
        {outras > 0 && (
          <i>
            {t(
              "também em {0} {1}",
              outras,
              outras === 1 ? t("outra nota") : t("outras notas"),
            )}
          </i>
        )}
        {t("abrir ao lado")}
      </button>
    </div>
  );
}

// ---------- áudio ----------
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

const ALTURA = 56;
function Audio({
  item,
  editor,
  aoEscolher,
}: Props & { aoEscolher: () => void }) {
  const { id } = item,
    s = som.useEstado(),
    cores = useCores(),
    { zoom } = preferencias.useEstado();
  const meu = s.audio === id,
    gravando = meu && s.gravando,
    tocando = meu && s.tocando,
    laco = meu ? s.laco : null;
  const onda = useRef<HTMLDivElement>(null),
    tela = useRef<HTMLCanvasElement>(null),
    tempo = useRef<HTMLSpanElement>(null);
  const { arquivo } = item.conteudo,
    picos: number[] | null = item.conteudo.picos ?? null,
    [ilegivel, setIlegivel] = useState<string | null>(null),
    [puxando, setPuxando] = useState<[number, number] | null>(null);
  const ligacoes = useLigacoes(id, editor),
    duracao = duracaoDe(id);

  useEffect(() => {
    if (gravando || picos || !arquivo) return;
    let vivo = true;
    carregarSom(id).then(
      (b) => {
        if (!vivo) return;
        setIlegivel(null);
        // Guarda a onda, para a próxima abertura não precisar ler o arquivo inteiro.
        alterar(id, {
          conteudo: {
            ...itens.get(id)?.conteudo,
            duracao: b.duration,
            picos: calcularPicos(b),
          },
        });
      },
      () => {
        if (vivo) setIlegivel(arquivo);
      },
    );
    return () => {
      vivo = false;
    };
  }, [id, gravando, picos, arquivo]);
  const erro =
    gravando || picos
      ? ""
      : !arquivo
        ? t("Esta gravação não chegou a ser guardada.")
        : ilegivel === arquivo
          ? t("Não foi possível abrir este áudio.")
          : "";

  const pintar = useCallback(() => {
    const c = tela.current;
    if (!c?.clientWidth) return;
    const nitidez = devicePixelRatio * editor.pagina.escala,
      largura = c.clientWidth;
    if (c.width !== Math.round(largura * nitidez)) {
      c.width = Math.round(largura * nitidez);
      c.height = Math.round(ALTURA * nitidez);
    }
    const g = c.getContext("2d")!,
      estilo = getComputedStyle(c),
      d = duracaoDe(id),
      t = posicao(id),
      passo = 3,
      n = Math.floor(largura / passo),
      gravandoAgora = som.ler().gravando && som.ler().audio === id;
    g.setTransform(nitidez, 0, 0, nitidez, 0, 0);
    g.clearRect(0, 0, largura, ALTURA);
    g.fillStyle = estilo.color;
    const barra = (i: number, p: number, forte: boolean) => {
      const h = Math.max(1.5, Math.sqrt(Math.min(1, p)) * (ALTURA - 6));
      g.globalAlpha = forte ? 1 : 0.42;
      g.fillRect(i * passo, (ALTURA - h) / 2, 2, h);
    };
    if (gravandoAgora) {
      const total = Math.max(200, niveis.length);
      for (let i = 0; i < n; i++) {
        const a = Math.floor((i / n) * total),
          b = Math.max(a + 1, Math.floor(((i + 1) / n) * total));
        if (a < niveis.length)
          barra(i, Math.max(...niveis.slice(a, b)) * 1.4, true);
      }
      if (tempo.current) tempo.current.textContent = formatarTempo(t);
      return;
    }
    if (picos)
      for (let i = 0; i < n; i++)
        barra(
          i,
          picos[Math.floor((i / n) * picos.length)],
          d > 0 && t > 0 && i / n <= t / d,
        );
    if (d && t > 0) {
      g.globalAlpha = 1;
      g.fillStyle = estilo.getPropertyValue("--ligacao");
      g.fillRect((t / d) * largura - 0.75, 1, 1.5, ALTURA - 2);
    }
    if (tempo.current) tempo.current.textContent = formatarTempo(t > 0 ? t : d);
  }, [id, picos, editor]);

  useLayoutEffect(pintar, [pintar, cores, zoom, duracao, gravando, tocando]);
  useEffect(() => {
    ouvintesDoTempo.add(pintar);
    const o = new ResizeObserver(pintar);
    o.observe(tela.current!);
    return () => {
      ouvintesDoTempo.delete(pintar);
      o.disconnect();
    };
  }, [pintar]);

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
    <div className={`audio${gravando ? " gravando" : ""}`} data-audio={id}>
      <button
        type="button"
        className="tocar clicavel"
        tabIndex={-1}
        onMouseDown={nada}
        disabled={!!erro}
        aria-label={
          gravando
            ? t("Parar gravação")
            : tocando
              ? t("Pausar")
              : t("Reproduzir")
        }
        title={
          gravando
            ? comTecla(t("Parar gravação (Alt+G)"))
            : tocando
              ? comTecla(t("Pausar (Alt+T)"))
              : comTecla(t("Reproduzir {0} (Alt+T)", item.titulo))
        }
        onClick={() => {
          if (gravando) return pararGravacao();
          aoEscolher();
          void alternar(id);
        }}
      >
        <Icone nome={gravando ? "parar" : tocando ? "pausar" : "tocar"} />
      </button>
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
        <canvas ref={tela} />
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
      <span className="tempo" ref={tempo}>
        {formatarTempo(duracao)}
      </span>
      <span className="nome-do-audio">
        {gravando ? t("Gravando") : item.titulo}
      </span>
      {erro && <p className="ausente">{erro}</p>}
    </div>
  );
}
