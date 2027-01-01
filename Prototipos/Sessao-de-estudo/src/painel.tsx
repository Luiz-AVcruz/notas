// Uma página aberta na tela.
import { t } from "./idiomas";
import {
  Fragment,
  lazy,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Selection, TextSelection } from "prosemirror-state";
import { irPara, type Como } from "./acoes";
import { avisoDaParte, Barreira } from "./barreira";
import {
  ehInicio,
  encerrarRetomada,
  estudo,
  iconeDaPasta,
  iconeDoItem,
  itens,
  lugares,
  mudarEstudo,
  descreverLugar,
  retomada,
  useItem,
  type Item,
  useLista,
  nomeDaPasta,
  paiDaPasta,
  pastaAberta,
} from "./acervo";
import { irParaPasta } from "./biblioteca";
import { comoAbrir } from "./busca";
import { corDaNota } from "./cores";
import { Localizar } from "./localizar";
import { mudarZoom, preferencias } from "./preferencias";
import { menus } from "./menus";
import { ligarArraste } from "./arrastar";
import { ligarGestos } from "./ferramentas-de-desenho";
import { EditorVivo } from "./editor";
import { abrirMenuDoTexto } from "./formatos";
import { Icone } from "./icones";
import { Pagina } from "./pagina";
import PastaAberta from "./pasta-aberta";
import { cursorGuardado, guardarCursor } from "./documentos";
import { abaAtual } from "./abas";
import { irParaVizinha, vizinhasNaPasta } from "./pastas";

/** A altura de cada nota em cada aba, enquanto o Notas está aberto. No espaço fica a última, para quando ele abrir de novo. */
const alturas = new Map<string, number>();

interface Props {
  id: string;
  aoFechar?: () => void;
  aoAtivar?: () => void;
  focar?: boolean;
}

/** Só carrega o Excalidraw quando um quadro é aberto. */
const QuadroLivre = lazy(() => import("./quadro-livre"));
const VisorDePdf = lazy(() => import("./visor-de-pdf"));

export function Painel(props: Props) {
  const pasta = pastaAberta(props.id);
  const tipo = itens.get(props.id)?.tipo;
  return (
    <Barreira
      chave={props.id}
      aviso={(tentar) => (
        <section className="painel" data-painel={props.id}>
          <Cabecalho id={props.id} aoFechar={props.aoFechar} />
          {avisoDaParte(tentar)}
        </section>
      )}
    >
      {pasta !== undefined ? (
        <PainelDaPasta {...props} pasta={pasta} />
      ) : tipo === "quadro" || tipo === "pdf" ? (
        <PainelSemEditor {...props} tipo={tipo} />
      ) : (
        <PainelDaNota {...props} />
      )}
    </Barreira>
  );
}
function PainelDaPasta({
  id,
  pasta,
  aoFechar,
  aoAtivar,
  focar,
}: Props & { pasta: string }) {
  return (
    <section
      className="painel"
      data-painel={id}
      data-pasta={corDaNota(id)}
      onFocus={aoAtivar}
      onPointerDownCapture={aoAtivar}
    >
      <Cabecalho id={id} aoFechar={aoFechar} />
      <PastaAberta id={id} pasta={pasta} focar={focar} />
    </section>
  );
}
function PainelSemEditor({
  id,
  tipo,
  aoFechar,
  aoAtivar,
  focar,
}: Props & { tipo: "quadro" | "pdf" }) {
  return (
    <section
      className="painel"
      data-painel={id}
      data-pasta={corDaNota(id)}
      onFocus={aoAtivar}
      onPointerDownCapture={aoAtivar}
    >
      <Cabecalho id={id} aoFechar={aoFechar} />
      <Suspense
        fallback={
          <p className="abrindo-quadro">
            {tipo === "pdf" ? t("Abrindo o PDF…") : t("Abrindo o quadro…")}
          </p>
        }
      >
        {tipo === "pdf" ? (
          <VisorDePdf id={id} focar={focar} />
        ) : (
          <QuadroLivre id={id} focar={focar} />
        )}
      </Suspense>
    </section>
  );
}

function PainelDaNota({ id, aoFechar, aoAtivar, focar }: Props) {
  const area = useRef<HTMLDivElement>(null),
    palco = useRef<HTMLDivElement>(null),
    folha = useRef<HTMLDivElement>(null),
    [erro, setErro] = useState(false);
  useLayoutEffect(() => {
    const a = area.current!,
      pagina = new Pagina(a, palco.current!, folha.current!);
    let ed: EditorVivo;
    try {
      ed = new EditorVivo(id, pagina, folha.current!);
    } catch (e) {
      console.error(e);
      // Só se sabe que a nota não abre ao montar o editor dela.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setErro(true);
      pagina.destruir();
      return;
    }
    const soltar = [ligarGestos(pagina), ligarArraste(pagina)];
    pagina.ajustar();

    // Volta à altura em que a página ficou. Imagens e notas incorporadas chegam aos poucos, então insiste por um instante.
    const doEstudo = estudo().id,
      aba = abaAtual().id,
      minhaAltura = `${doEstudo}:${aba}:${id}`,
      guardada = alturas.get(minhaAltura) ?? estudo().rolagem[id] ?? 0,
      parou = retomada?.item === id ? retomada : undefined;
    let mexeu = false,
      quadro = 0;
    const comeco = performance.now(),
      parar = () => {
        mexeu = true;
      };
    const voltar = () => {
      if (mexeu) return;
      a.scrollTop = guardada;
      if (parou) ed.rolarAte(parou.pos);
      if (performance.now() - comeco < 900)
        quadro = requestAnimationFrame(voltar);
    };
    const destaque = () => {
      const pos = irPara.get(id);
      if (pos === undefined) return;
      irPara.delete(id);
      mexeu = true;
      if (pos >= 0) {
        ed.posicionarCursor(pos);
        ed.mostrar(pos, false);
      }
    };
    if (irPara.has(id)) requestAnimationFrame(destaque);
    else voltar();
    // O cursor volta para onde foi deixado. Se a nota ainda não apareceu desde que o Notas abriu, vai para onde se escreveu por último,
    // ou para o fim; numa nota sem título, para o título.
    const parada = estudo().parada,
      { doc, tr } = ed.vista.state,
      deixado = cursorGuardado(id, doEstudo, aba);
    if (deixado !== undefined)
      ed.vista.dispatch(tr.setSelection(Selection.near(doc.resolve(deixado))));
    else if (parada?.item === id) ed.posicionarCursor(parada.pos, true);
    else if (doc.firstChild!.content.size)
      ed.posicionarCursor(doc.content.size - doc.lastChild!.nodeSize, true);
    if (parou) {
      if (preferencias.ler().ondeParou) ed.marcarParada(parou.pos);
      encerrarRetomada();
    }
    if (focar) {
      ed.vista.focus();
      a.closest(".painel")!.scrollIntoView({
        inline: "nearest",
        block: "nearest",
      });
    }

    let relogio = 0;
    const guardarRolagem = () => {
      relogio = 0;
      alturas.set(minhaAltura, a.scrollTop);
      mudarEstudo(
        { rolagem: { ...estudo().rolagem, [id]: Math.round(a.scrollTop) } },
        true,
      );
    };
    const rolar = () => {
      clearTimeout(relogio);
      relogio = window.setTimeout(guardarRolagem, 300);
    };
    /** Clicar no vazio em volta do texto põe o cursor no ponto mais próximo. */
    const vazio = (e: MouseEvent) => {
      const alvo = e.target as HTMLElement;
      if (
        e.button ||
        alvo.closest(".ProseMirror, .clicavel, button") ||
        e.clientX > a.getBoundingClientRect().left + a.clientWidth
      )
        return;
      e.preventDefault();
      const { vista } = ed,
        r = vista.dom.getBoundingClientRect(),
        { doc } = vista.state;
      const pos =
        e.clientY >= r.bottom
          ? doc.content.size
          : (vista.posAtCoords({
              left: Math.max(r.left + 2, Math.min(r.right - 2, e.clientX)),
              top: Math.max(r.top + 2, e.clientY),
            })?.pos ?? doc.content.size);
      vista.dispatch(
        vista.state.tr.setSelection(TextSelection.near(doc.resolve(pos), -1)),
      );
      vista.focus();
    };
    const ativar = () => aoAtivar?.();
    // Fica na área, e não no editor, porque áudio e imagem não repassam o clique a ele.
    const direito = (e: MouseEvent) => {
      const [dentro] = pagina.editoresEm(e.clientX, e.clientY);
      if (
        dentro &&
        !(e.target as HTMLElement).closest("input, textarea") &&
        abrirMenuDoTexto(dentro, e)
      )
        e.preventDefault();
    };
    a.addEventListener("contextmenu", direito);
    a.addEventListener("scroll", rolar, { passive: true });
    a.addEventListener("mousedown", vazio);
    a.addEventListener("focusin", ativar);
    for (const t of ["wheel", "pointerdown", "keydown"] as const)
      a.addEventListener(t, parar, { passive: true, once: true });
    addEventListener("notas:ir", destaque);
    return () => {
      cancelAnimationFrame(quadro);
      clearTimeout(relogio);
      // Lê a altura agora, porque o navegador pode ainda não ter avisado da última rolagem.
      if (mexeu) alturas.set(minhaAltura, a.scrollTop);
      if (
        mexeu &&
        estudo().id === doEstudo &&
        Math.round(a.scrollTop) !== (estudo().rolagem[id] ?? 0)
      )
        guardarRolagem();
      const lugar = ed.lugar();
      if (lugar !== undefined) guardarCursor(id, lugar, doEstudo, aba);
      a.removeEventListener("scroll", rolar);
      a.removeEventListener("mousedown", vazio);
      a.removeEventListener("focusin", ativar);
      a.removeEventListener("contextmenu", direito);
      removeEventListener("notas:ir", destaque);
      soltar.forEach((f) => f());
      ed.destruir();
      pagina.destruir();
    };
    // Montar o editor de novo perderia o cursor. As outras propriedades valem como estavam na abertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return (
    <section className="painel" data-painel={id} data-pasta={corDaNota(id)}>
      <Cabecalho id={id} aoFechar={aoFechar} />
      {erro && (
        <p className="ausente nota-ilegivel">
          {t("Não foi possível abrir esta nota. O arquivo continua intacto em")}{" "}
          <code>dados/itens/{id}.json</code>.
        </p>
      )}
      <Localizar id={id} />
      <div className="area" ref={area}>
        <div className="palco" ref={palco}>
          <div className="folha" ref={folha} />
        </div>
      </div>
    </section>
  );
}

/** Passa para a nota de cima ou de baixo na mesma pasta, como quem lê um capítulo atrás do outro. */
function Vizinhas({ id }: { id: string }) {
  const v = vizinhasNaPasta(id);
  if (!v) return null;
  const botao = (
    nome: string,
    dica: string,
    icone: string,
    passo: 1 | -1,
    nota: Item | undefined,
  ) => (
    <button
      type="button"
      aria-label={nome}
      title={nota && `${nota.titulo || t("Sem título")} (${dica})`}
      disabled={!nota}
      onClick={() => irParaVizinha(id, passo)}
    >
      <Icone nome={icone} tamanho={16} />
    </button>
  );
  return (
    <span className="vizinhas">
      {botao(t("Nota anterior da pasta"), "Alt+PageUp", "acima", -1, v.antes)}
      <small>{t("{0} de {1}", v.lugar, v.total)}</small>
      {botao(t("Próxima nota da pasta"), "Alt+PageDown", "abaixo", 1, v.depois)}
    </span>
  );
}
function Cabecalho({ id, aoFechar }: Pick<Props, "id" | "aoFechar">) {
  const item = useItem(id),
    { zoom } = preferencias.useEstado();
  useLista();
  const aberta = pastaAberta(id),
    daqui =
      aberta === undefined
        ? item && lugares(item)[estudo().id]
        : paiDaPasta(aberta),
    pasta = daqui ?? (item && descreverLugar(item)),
    niveis = daqui ? daqui.split("/") : [],
    ir = (i: number, como: Como) =>
      irParaPasta(niveis.slice(0, i + 1).join("/"), id, como),
    menu = (x: number, y: number) =>
      menus.mudar({
        lista: aberta === undefined ? { id, x, y } : { parte: aberta, x, y },
      });
  const [opcoes, fechar] =
    aberta !== undefined
      ? [t("Opções da pasta “{0}”", nomeDaPasta(aberta)), t("Fechar pasta")]
      : item?.tipo === "quadro"
        ? [t("Opções do quadro"), t("Fechar quadro")]
        : item?.tipo === "pdf"
          ? [t("Opções do PDF"), t("Fechar PDF")]
          : [t("Opções da nota"), t("Fechar nota")];
  return (
    <header
      className="cabecalho"
      onContextMenu={(ev) => {
        if (ev.shiftKey) return;
        ev.preventDefault();
        menu(ev.clientX, ev.clientY);
      }}
    >
      <span className="caminho">
        {ehInicio(id) ? (
          <>
            <Icone nome="inicio" tamanho={16} />
            <b>{t("Início")}</b>
          </>
        ) : (
          <>
            {pasta && (
              <>
                <Icone nome={iconeDaPasta(pasta)} tamanho={16} />
                {niveis.length ? (
                  niveis.map((nome, i) => (
                    <Fragment key={i}>
                      <button
                        type="button"
                        title={t(
                          "Abrir “{0}”. Ctrl+clique abre em nova aba.",
                          nome,
                        )}
                        onMouseDown={(ev) => {
                          if (ev.button === 1) ev.preventDefault();
                        }}
                        onAuxClick={(ev) => {
                          if (ev.button === 1) ir(i, "aba");
                        }}
                        onClick={(ev) => ir(i, comoAbrir(ev))}
                      >
                        {nome}
                      </button>
                      <i>/</i>
                    </Fragment>
                  ))
                ) : (
                  <>
                    <span>{pasta.replaceAll("/", " / ")}</span>
                    <i>/</i>
                  </>
                )}
              </>
            )}
            {aberta !== undefined && !niveis.length && (
              <Icone nome={iconeDaPasta(aberta)} tamanho={16} />
            )}
            {(item?.icone || (item && item.tipo !== "nota")) && (
              <Icone nome={iconeDoItem(item)} tamanho={16} />
            )}
            <b>
              {aberta === undefined
                ? item?.titulo || t("Sem título")
                : nomeDaPasta(aberta)}
            </b>
          </>
        )}
      </span>
      {zoom !== 1 && item?.tipo === "nota" && (
        <button
          type="button"
          className="zoom"
          title={t("Restaurar zoom (Ctrl+0)")}
          onClick={() => mudarZoom(0)}
        >
          {Math.round(zoom * 100)}%
        </button>
      )}
      <Vizinhas id={id} />
      <button
        type="button"
        aria-label={opcoes}
        title={t("Opções")}
        onClick={(ev) => {
          const r = ev.currentTarget.getBoundingClientRect();
          menu(r.right - 230, r.bottom + 4);
        }}
      >
        <Icone nome="mais" tamanho={18} />
      </button>
      {aoFechar && (
        <button
          type="button"
          className="fechar"
          aria-label={fechar}
          title={fechar}
          onClick={aoFechar}
        >
          <Icone nome="fechar" tamanho={16} />
        </button>
      )}
    </header>
  );
}
