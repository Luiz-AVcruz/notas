import { t } from "./idiomas";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  acoes,
  avisarUsuario,
  definirAviso,
  irPara,
  type Destino,
} from "./acoes";
import {
  ehPagina,
  ehInicio,
  estudo,
  garantirInicio,
  gravarTudo,
  avisarMudancasDaAbertura,
  salvarAgora,
  salvarParaFechar,
  itens,
  mudarEstudo,
  usadoEm,
  useEstudo,
  useLista,
  useSituacao,
  nomeDaPasta,
  pastaAberta,
  podeAbrir,
} from "./acervo";
import {
  abaAtual,
  abrirAba,
  navegar,
  irParaAbaVizinha,
  abasDe,
  fecharAba,
  irParaAba,
  irParaInicio,
  reabrirAba,
  mostraSoInicio,
} from "./abas";
import { MenuDeEspacos, novaNota } from "./biblioteca";
import { Busca } from "./busca";
import { Configuracoes } from "./configuracoes";
import { GrafoGrande } from "./grafo";
import { Layouts } from "./layouts";
import { registrarRecente, Lateral, buscarNoPainel } from "./paineis";
import { CampoDaFormula, CampoDoDia } from "./campos";
import { NotaRapida, PerguntasDoModelo } from "./nota-rapida";
import { PreviaDoLink } from "./previa";
import { ligado } from "./recursos";
import { comandos } from "./comandos";
import {
  comTecla,
  atalhoEmEdicao,
  idDoComando,
  traduzirTecla,
} from "./atalhos";
import { Versoes } from "./versoes";
import { BarraDeStatus } from "./status";
import type { EditorVivo } from "./editor";
import { EditarEspaco, Espacos, irParaEspaco } from "./espacos";
import { corDaNota } from "./cores";
import { irParaVizinha } from "./pastas";
import { avisoDaParte, Barreira } from "./barreira";
import { BarraDeAbas } from "./barra-de-abas";
import { BarraDaSelecao, CampoDoLink, linkDaWeb } from "./formatos";
import { Icone } from "./icones";
import { BarraDeFerramentas, alternarGravacao, Sugestoes } from "./interface";
import { Lixeira } from "./lixeira";
import { abrirLocalizar } from "./localizar";
import {
  alternarBiblioteca,
  pedirPainelDireito,
  alternarFoco,
  aparencia,
  mudarZoom,
  aparenciaDoEspaco,
  ferramentaAtiva,
  escolherFerramenta,
  preferencias,
  mudarPreferencias,
  telaCheia,
  trocarTema,
  useCores,
  type Ferramenta,
} from "./preferencias";
import { FecharSemSalvar } from "./janela";
import { MenuDaLista } from "./menu-da-lista";
import { menuDaBarra, menus } from "./menus";
import { MenuDoBloco, MenuDoTexto } from "./menus-da-pagina";
import { useVisivel } from "./barras";
import { foco, paginas } from "./pagina";
import { EditorInterativo } from "./editor-interativo";
import { Painel } from "./painel";
import { visorAtivo, visores, zoomDaPagina } from "./pdf";
import {
  alternar,
  tocarProximaGravacao,
  fecharSom,
  irAoInstante,
  pararGravacao,
  posicao,
  prepararSom,
  recuar,
  som,
  ouvintesDoTempo,
} from "./som";
import { CORES, corNaTela } from "./desenho";
import { VideoFlutuante } from "./video";
import { ondeAparece, vistasDe, desfazerOuRefazer } from "./documentos";

/** Espera a letra da página ficar disponível também para o canvas do Excalidraw. */
const EditorDeDesenho = lazy(async () => {
  const [m] = await Promise.all([
    import("./excalidraw"),
    document.fonts.load("17px Helvetica").catch(() => []),
  ]);
  return m;
});

const SEM_MENUS = menus.ler();
export function App() {
  const e = useEstudo(),
    { biblioteca, detalhes } = aparencia.useEstado(),
    { quadro } = menus.useEstado(),
    [espiando, setEspiando] = useState<string | null>(null),
    [vezDosMenus, setVezDosMenus] = useState(0),
    ultimaFalha = useRef(-Infinity),
    voltarPara = useRef<EditorVivo | null>(null);
  useLista();
  const abertas = e.abertas.filter(podeAbrir),
    ativa = Math.min(e.ativa, Math.max(0, abertas.length - 1));

  useEffect(() => {
    acoes.abrir = (
      id: string,
      { como = "lado", origem, pos }: Destino = {},
    ) => {
      const item = itens.get(id);
      if (!podeAbrir(id)) return;
      if (item && !ehPagina(item)) {
        // Um áudio ou uma imagem abre onde está, de preferência numa página que já esteja na tela.
        const usos = usadoEm(id).map((nota) => ({
            id: nota.id,
            pos: ondeAparece(nota.id, id),
          })),
          aparece = usos.filter((x) => x.pos !== undefined);
        const dona =
          aparece.find((x) => estudo().abertas.includes(x.id)) ??
          aparece[0] ??
          usos[0];
        if (dona) acoes.abrir(dona.id, { como, origem, pos: dona.pos });
        // Num vídeo, a busca diz o segundo em que aquilo foi dito.
        if (item.tipo === "video" && pos !== undefined) irAoInstante(id, pos);
        if (dona) return;
        avisarUsuario(
          t(
            "“{0}” não está em nenhuma nota. Arraste para uma nota aberta.",
            item.titulo,
          ),
        );
        return;
      }
      if (pos !== undefined) irPara.set(id, pos);
      if (como === "espiar" && item) {
        voltarPara.current = foco.ler().editor;
        setEspiando(id);
        return;
      }
      setEspiando(null);
      // Uma aba fixada continua com a nota dela.
      if (
        como === "aba" ||
        (como !== "lado" && abaAtual().fixa && !estudo().abertas.includes(id))
      ) {
        abrirAba([id]);
        return;
      }
      const atual = estudo(),
        lista = atual.abertas.filter(podeAbrir),
        onde = lista.indexOf(id);
      if (onde >= 0) {
        mudarEstudo({ abertas: lista, ativa: onde });
        requestAnimationFrame(() => {
          const v = vistasDe(id).find((x) => !x.caminho.length);
          v?.vista.focus();
          v?.el
            .closest(".painel")
            ?.scrollIntoView({ inline: "nearest", block: "nearest" });
          dispatchEvent(new Event("notas:ir"));
        });
        return;
      }
      const base =
        origem && lista.includes(origem)
          ? lista.indexOf(origem)
          : Math.min(atual.ativa, lista.length - 1);
      const nova =
        como !== "lado" && lista.length
          ? lista.with(Math.max(0, base), id)
          : lista.toSpliced(base + 1, 0, id);
      mudarEstudo({ abertas: nova, ativa: nova.indexOf(id) });
    };
  }, []);

  // Uma aba sem nada mostra o início, que é criado quando ainda não existe.
  useLayoutEffect(() => {
    if (!abertas.length) mudarEstudo({ abertas: [garantirInicio()], ativa: 0 });
  });
  useAtalhos();
  useCursor();
  const notaAtiva = abertas[ativa],
    pasta = pastaAberta(notaAtiva),
    titulo =
      pasta === undefined ? itens.get(notaAtiva)?.titulo : nomeDaPasta(pasta),
    cor = corDaNota(notaAtiva),
    noInicio = mostraSoInicio(abertas);
  // A cor da pasta em que se está vale para a janela toda.
  useLayoutEffect(() => {
    document.documentElement.dataset.pasta = cor;
  }, [cor]);
  useLayoutEffect(() => {
    aparenciaDoEspaco.mudar({ paleta: e.tema, cor: e.cor });
  }, [e.tema, e.cor]);
  useEffect(() => {
    const recentes = registrarRecente(notaAtiva);
    if (recentes) mudarEstudo({ recentes });
  }, [notaAtiva, e.id]);
  useEffect(() => {
    document.title = titulo && !noInicio ? `${titulo} · Notas` : "Notas";
  }, [titulo, noInicio]);
  useEffect(() => {
    fecharSom();
    const ouvido = estudo().parada?.som;
    if (ouvido) prepararSom(ouvido.audio, ouvido.t);
  }, [e.id]);
  // Acende, em todas as páginas, o que está ligado ao trecho que se ouve.
  useEffect(() => {
    let ultimo = 0;
    const f = () => {
      const s = som.ler(),
        agora = performance.now();
      if (s.tocando && agora - ultimo < 90) return;
      ultimo = agora;
      for (const p of paginas)
        p.destacarLigados(
          s.tocando ? s.audio : null,
          s.audio ? posicao(s.audio) : 0,
        );
    };
    ouvintesDoTempo.add(f);
    return () => {
      ouvintesDoTempo.delete(f);
    };
  }, []);

  const fechar = (id: string) => {
    const onde = abertas.indexOf(id),
      lista = abertas.toSpliced(onde, 1);
    mudarEstudo({
      abertas: lista,
      ativa: Math.max(
        0,
        Math.min(ativa - (onde < ativa ? 1 : 0), lista.length - 1),
      ),
    });
  };
  /** O lugar da página é visto na hora, porque fechar ou trocar outra muda a ordem. */
  const ativar = (id: string) => {
    const { abertas, ativa } = estudo(),
      onde = abertas.filter(podeAbrir).indexOf(id);
    if (onde >= 0 && onde !== ativa) mudarEstudo({ ativa: onde });
  };
  /** Um menu ou uma janela que não pôde ser desenhada se fecha, e os outros continuam a funcionar. */
  const fecharMenus = () => {
    menus.mudar(SEM_MENUS);
    // Se falha de novo logo depois, o erro não é da janela que estava aberta, e insistir travaria a tela.
    if (performance.now() - ultimaFalha.current > 1000)
      setVezDosMenus((v) => v + 1);
    ultimaFalha.current = performance.now();
    avisarUsuario(t("Não foi possível mostrar esta janela."));
  };
  /** Fecha a espiada e devolve o cursor ao ponto exato onde se estava escrevendo. */
  const fecharPrevia = () => {
    setEspiando(null);
    const ed = voltarPara.current;
    if (ed && !ed.vista.isDestroyed) ed.vista.focus();
  };
  return (
    <>
      <Atividades noInicio={ehInicio(abertas[ativa])} />
      <div className="corpo">
        {biblioteca && (
          <div className="barra-lateral">
            <header className="topo">
              <MenuDeEspacos />
            </header>
            <Barreira aviso={avisoDaParte}>
              <Lateral lado="esquerda" ativa={abertas[ativa]} />
            </Barreira>
            <Divisa qual="larguraBiblioteca" />
          </div>
        )}
        <main className={noInicio ? "no-inicio" : ""}>
          <BarraDeAbas />
          <div className="meio">
            <div
              className={`paginas${abertas.length > 1 && abaAtual().empilhada ? " empilhadas" : ""}`}
              key={`paginas:${e.id}:${abasDe(e).lista[abasDe(e).atual].id}`}
            >
              {abertas.map((id, i) => (
                <Painel
                  key={id}
                  id={id}
                  focar={i === ativa}
                  aoAtivar={() => ativar(id)}
                  aoFechar={abertas.length > 1 ? () => fechar(id) : undefined}
                />
              ))}
            </div>
            <VideoFlutuante />
            {detalhes && !noInicio && (
              <div className="lado-direito">
                <Divisa qual="larguraDetalhes" />
                <Barreira aviso={avisoDaParte}>
                  <Lateral lado="direita" ativa={abertas[ativa]} />
                </Barreira>
              </div>
            )}
          </div>
          <BarraDeFerramentas />
          <Barreira chave={abertas[ativa]}>
            <BarraDeStatus id={abertas[ativa]} />
          </Barreira>
          {quadro &&
            (quadro.editor.vista.state.doc.nodeAt(quadro.pos)?.type.name ===
            "interativo" ? (
              <EditorInterativo editor={quadro.editor} pos={quadro.pos} />
            ) : (
              <Suspense
                fallback={
                  <div className="quadro carregando">
                    {t("Abrindo o Excalidraw…")}
                  </div>
                }
              >
                <EditorDeDesenho editor={quadro.editor} pos={quadro.pos} />
              </Suspense>
            ))}
        </main>
      </div>
      {espiando && itens.has(espiando) && (
        <div
          className="cortina espiando"
          onMouseDown={(ev) => {
            if (ev.target === ev.currentTarget) fecharPrevia();
          }}
          onKeyDown={(ev) => {
            if (ev.key === "Escape") fecharPrevia();
          }}
        >
          <div
            className="espiada"
            role="dialog"
            aria-label={t(
              "Pré-visualização de {0}",
              itens.get(espiando)!.titulo,
            )}
          >
            <header>
              <span>{t("Pré-visualização")}</span>
              <button
                type="button"
                onClick={() => acoes.abrir(espiando, { como: "lado" })}
              >
                <Icone nome="lado" tamanho={16} />
                {t("Abrir ao lado")}
              </button>
              <button
                type="button"
                aria-label={t("Fechar")}
                title={t("Fechar (Esc)")}
                onClick={fecharPrevia}
              >
                <Icone nome="fechar" tamanho={16} />
              </button>
            </header>
            <Painel key={espiando} id={espiando} focar />
          </div>
        </div>
      )}
      <Barreira aoFalhar={fecharMenus} chave={vezDosMenus}>
        <Sugestoes />
        <MenuDoBloco />
        <MenuDoTexto />
        <BarraDaSelecao />
        <MenuDaLista />
        <Busca />
        <CampoDoLink />
        <EditarEspaco />
        <Lixeira />
        <Configuracoes />
        <Layouts />
        <GrafoGrande nota={abertas[ativa]} />
        <PreviaDoLink />
        <CampoDaFormula />
        <CampoDoDia />
        <NotaRapida />
        <PerguntasDoModelo />
        <Versoes />
        <ImagemGrande />
      </Barreira>
      <Avisos />
      <OutraJanela />
      <FecharSemSalvar />
    </>
  );
}

// ---------- barra de atividades ----------
function Atividades({ noInicio }: { noInicio: boolean }) {
  const { tema, biblioteca } = aparencia.useEstado(),
    { busca, config, lixeira } = menus.useEstado(),
    situacao = useSituacao(),
    visivel = useVisivel();
  const botao = (
    nome: string,
    icone: string,
    dica: string,
    ligado: boolean,
    fazer: () => void,
  ) => (
    <button
      type="button"
      aria-label={nome}
      aria-pressed={ligado}
      title={dica}
      onClick={fazer}
    >
      <Icone nome={icone} tamanho={21} />
    </button>
  );
  return (
    <nav
      className="atividades"
      aria-label={t("Barra de atividades")}
      onContextMenu={menuDaBarra("atividades")}
    >
      {botao(
        t("Barra lateral"),
        "barraLateral",
        comTecla(t("Mostrar ou ocultar a barra lateral (Ctrl+\\)")),
        biblioteca,
        alternarBiblioteca,
      )}
      {visivel("inicio") &&
        botao(t("Início"), "inicio", t("Início"), noInicio, irParaInicio)}
      {visivel("buscar") &&
        botao(
          t("Buscar"),
          "buscar",
          comTecla(t("Buscar notas e comandos (Ctrl+K)")),
          !!busca,
          () => menus.mudar({ busca: true }),
        )}
      <Espacos />
      <span className="vao" />
      {visivel("tema") &&
        botao(
          tema === "escuro" ? t("Usar tema claro") : t("Usar tema escuro"),
          tema === "escuro" ? "claro" : "escuro",
          tema === "escuro" ? t("Tema claro") : t("Tema escuro"),
          false,
          trocarTema,
        )}
      {visivel("lixeira") &&
        botao(t("Lixeira"), "lixeira", t("Lixeira"), lixeira, () =>
          menus.mudar({ lixeira: true }),
        )}
      {botao(
        t("Configurações"),
        "ajustes",
        comTecla(t("Configurações (Ctrl+,)")),
        !!config,
        () => menus.mudar({ config: "geral" }),
      )}
      <span className={`situacao ${situacao}`} role="status">
        {situacao === "falha" ? (
          <button type="button" onClick={() => void gravarTudo()}>
            {t("Erro ao salvar. Tentar novamente")}
          </button>
        ) : situacao === "salvando" ? (
          t("salvando")
        ) : situacao === "outra-janela" ? (
          t("parada")
        ) : (
          t("salvo")
        )}
      </span>
    </nav>
  );
}

// ---------- tamanho das laterais ----------
const LIMITES = {
  larguraBiblioteca: [200, 520, 1],
  larguraDetalhes: [220, 520, -1],
} as const;
/** Arrastar muda a largura. Dois cliques voltam ao normal. */
function Divisa({ qual }: { qual: keyof typeof LIMITES }) {
  const [menor, maior, sentido] = LIMITES[qual],
    variavel =
      qual === "larguraBiblioteca"
        ? "--largura-biblioteca"
        : "--largura-detalhes";
  const baixar = (e: React.PointerEvent) => {
    if (e.button) return;
    e.preventDefault();
    const de = preferencias.ler()[qual],
      x = e.clientX,
      alca = e.currentTarget as HTMLElement;
    let agora = de;
    const mover = (m: PointerEvent) => {
      agora = Math.round(
        Math.max(menor, Math.min(maior, de + (m.clientX - x) * sentido)),
      );
      document.documentElement.style.setProperty(variavel, `${agora}px`);
    };
    const soltar = () => {
      alca.classList.remove("puxando");
      removeEventListener("pointermove", mover);
      removeEventListener("pointerup", soltar);
      removeEventListener("pointercancel", soltar);
      if (agora !== de) mudarPreferencias({ [qual]: agora });
    };
    alca.classList.add("puxando");
    addEventListener("pointermove", mover);
    addEventListener("pointerup", soltar);
    addEventListener("pointercancel", soltar);
  };
  return (
    <div
      className={`divisa ${sentido > 0 ? "a-direita" : "a-esquerda"}`}
      role="separator"
      aria-orientation="vertical"
      onPointerDown={baixar}
      onDoubleClick={() =>
        mudarPreferencias({ [qual]: qual === "larguraBiblioteca" ? 274 : 286 })
      }
    />
  );
}

// ---------- imagem ampliada ----------
function ImagemGrande() {
  const { imagem } = menus.useEstado(),
    caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (imagem) caixa.current?.focus();
  }, [imagem]);
  if (!imagem) return null;
  const fechar = () => {
    menus.mudar({ imagem: null });
    foco.ler().editor?.vista.focus();
  };
  return (
    <div
      className="cortina ampliada"
      role="dialog"
      aria-label={imagem.nome}
      tabIndex={-1}
      ref={caixa}
      onClick={fechar}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          fechar();
        }
      }}
    >
      <img src={imagem.endereco} alt={imagem.nome} />
    </div>
  );
}

// ---------- avisos ----------
function Avisos() {
  const [lista, setLista] = useState<
      { id: number; texto: string; desfazer?: () => void; saindo?: boolean }[]
    >([]),
    conta = useRef(0),
    relogios = useRef(new Map<number, number>());
  const tirar = useCallback((id: number) => {
    setLista((l) => l.map((x) => (x.id === id ? { ...x, saindo: true } : x)));
    setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), 140);
  }, []);
  /** Com o mouse em cima, o aviso espera. */
  const contar = useCallback(
    (id: number, ms: number) => {
      clearTimeout(relogios.current.get(id));
      relogios.current.set(
        id,
        window.setTimeout(() => {
          relogios.current.delete(id);
          tirar(id);
        }, ms),
      );
    },
    [tirar],
  );
  useEffect(() => {
    definirAviso((texto, desfazer) => {
      const id = ++conta.current;
      setLista((l) => [
        ...l.filter((x) => x.texto !== texto).slice(-2),
        { id, texto, desfazer },
      ]);
      contar(id, desfazer ? 9000 : 5500);
    });
    avisarMudancasDaAbertura();
  }, [contar]);
  return (
    <div className="avisos" aria-live="polite">
      {lista.map((a) => (
        <div
          key={a.id}
          className={a.saindo ? "saindo" : ""}
          onPointerEnter={() => clearTimeout(relogios.current.get(a.id))}
          onPointerLeave={() => contar(a.id, 2500)}
        >
          <span>{a.texto}</span>
          {a.desfazer && (
            <button
              type="button"
              onClick={() => {
                a.desfazer!();
                tirar(a.id);
              }}
            >
              {t("Desfazer")}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
function OutraJanela() {
  const antiga = useSituacao() === "outra-janela",
    caixa = useRef<HTMLDivElement>(null);
  // O foco vai para a caixa, e não para o botão. Senão, a barra de espaço de quem está digitando recarregaria a página.
  useEffect(() => {
    if (!antiga) return;
    caixa.current?.focus();
    if (som.ler().gravando) void pararGravacao();
  }, [antiga]);
  const [falha, setFalha] = useState(false);
  if (!antiga) return null;
  const continuar = async () => {
    if (await salvarParaFechar().catch(() => false)) location.reload();
    else setFalha(true);
  };
  return (
    <div className="cortina">
      <div
        className="janela-antiga"
        role="alertdialog"
        aria-label={t("O Notas foi aberto em outra janela")}
        tabIndex={-1}
        ref={caixa}
      >
        <p>
          {t(
            "O Notas foi aberto em outra janela, e só a mais recente grava. As alterações pendentes desta janela vão para",
          )}{" "}
          <code>dados/resgate</code>.
        </p>
        {falha && (
          <p role="alert">
            {t(
              "Não foi possível salvar a cópia. Tente novamente antes de fechar.",
            )}
          </p>
        )}
        <button type="button" onClick={continuar}>
          {falha ? t("Tentar novamente") : t("Continuar nesta janela")}
        </button>
      </div>
    </div>
  );
}

// ---------- teclado e cursor ----------
const TECLAS_DAS_FERRAMENTAS: Record<string, Ferramenta> = {
  c: "caneta",
  m: "marca",
  s: "seta",
  x: "texto",
  b: "borracha",
};
/** Há uma janela aberta por cima de tudo. */
const temJanelaAberta = () => {
  const m = menus.ler();
  return (
    !!m.config ||
    m.lixeira ||
    !!m.busca ||
    m.layouts ||
    m.grafo ||
    m.captura ||
    !!m.perguntas ||
    !!m.versoes
  );
};
/** Dentro de um quadro, desfazer, procurar, zoom e as letras das ferramentas são do Excalidraw. O resto continua sendo do Notas. */
const ehDoExcalidraw = (
  k: string,
  comando: boolean,
  alt: boolean,
  shift: boolean,
) =>
  comando
    ? !alt && (shift ? /^[kzhv+]$/ : /^[fhpjzy0=+-]$/).test(k)
    : alt
      ? !shift && (k in TECLAS_DAS_FERRAMENTAS || k === "g" || k === "a")
      : k === "escape";
function useAtalhos() {
  useEffect(() => {
    const tecla = (real: KeyboardEvent) => {
      if (atalhoEmEdicao.ler().id) return;
      const e = traduzirTecla(real);
      if (e === null) return;
      if (typeof e === "string") {
        const c =
          temJanelaAberta() || menus.ler().quadro
            ? undefined
            : comandos().find((x) => idDoComando(x) === e);
        if (c) {
          real.preventDefault();
          real.stopPropagation();
          if (!real.repeat) c.fazer();
        }
        return;
      }
      const k = e.key.toLowerCase(),
        comando = e.ctrlKey || e.metaKey,
        noQuadro = !!menus.ler().quadro;
      if (
        (e.target as HTMLElement).closest?.(".quadro-livre") &&
        ehDoExcalidraw(k, comando, e.altKey, e.shiftKey)
      )
        return;
      // Na tela cheia o teclado é do Excalidraw, menos para o som.
      if (
        noQuadro &&
        !(
          e.altKey &&
          !comando &&
          (k === "t" || (k === "g" && som.ler().gravando))
        )
      )
        return;
      // Trocar de nota ou abrir a busca por baixo de uma janela levaria o teclado para onde não se vê.
      const coberta = temJanelaAberta();
      if (
        coberta &&
        !(k === "k" && menus.ler().busca) &&
        ((comando &&
          !e.altKey &&
          (k === "tab" || (!e.shiftKey && /^[ktw]$/.test(k)))) ||
          (e.altKey &&
            !comando &&
            !e.shiftKey &&
            (/^(arrow(left|right)|page(up|down)|p)$/.test(k) ||
              /^Digit[1-9]$/.test(e.code))))
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (comando && !e.altKey && !e.shiftKey && k === "k") {
        e.preventDefault();
        e.stopPropagation();
        menus.mudar({ busca: !menus.ler().busca, sugestao: null, bloco: null });
        return;
      }
      // Num navegador, Ctrl+T e Ctrl+W são dele. Na janela própria chegam aqui.
      if (comando && !e.altKey && !e.shiftKey && (k === "t" || k === "w")) {
        e.preventDefault();
        e.stopPropagation();
        const { abertas, ativa } = estudo();
        if (k === "t") abrirAba();
        else if (abertas.length > 1)
          mudarEstudo({
            abertas: abertas.toSpliced(ativa, 1),
            ativa: Math.max(0, ativa - 1),
          });
        else fecharAba();
        return;
      }
      if (comando && !e.altKey && k === "tab") {
        e.preventDefault();
        e.stopPropagation();
        irParaAbaVizinha(e.shiftKey ? -1 : 1);
        return;
      }
      if (
        e.altKey &&
        !comando &&
        !e.shiftKey &&
        (k === "arrowleft" || k === "arrowright")
      ) {
        e.preventDefault();
        e.stopPropagation();
        navegar(k === "arrowleft");
        return;
      }
      if (
        e.altKey &&
        !comando &&
        !e.shiftKey &&
        (k === "pageup" || k === "pagedown")
      ) {
        e.preventDefault();
        e.stopPropagation();
        const { abertas, ativa } = estudo();
        irParaVizinha(
          abertas.filter(podeAbrir)[ativa],
          k === "pageup" ? -1 : 1,
        );
        return;
      }
      if (e.altKey && !comando && !e.shiftKey && /^Digit[1-9]$/.test(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        irParaEspaco(Number(e.code[5]) - 1);
        return;
      }
      if (e.altKey && !comando && !e.shiftKey && k === "p") {
        e.preventDefault();
        e.stopPropagation();
        pedirPainelDireito();
        return;
      }
      // Com uma janela aberta por cima, o que vem daqui para baixo espera ela fechar.
      const { config } = menus.ler();
      const daJanela =
        comando && !e.altKey
          ? e.shiftKey
            ? (
                {
                  t: reabrirAba,
                  f: () => buscarNoPainel(),
                  n: () => {
                    if (ligado("captura")) menus.mudar({ captura: true });
                  },
                  k: linkDaWeb,
                  "+": () => zoomDaPagina(1),
                } as Record<string, () => void>
              )[k]
            : ((
                {
                  n: () => novaNota(),
                  f: () => abrirLocalizar(),
                  h: () => abrirLocalizar(true),
                  s: () => {
                    const rapida =
                      document.querySelector<HTMLFormElement>("form.captura");
                    if (rapida) rapida.requestSubmit();
                    else void salvarAgora();
                  },
                  p: () => {
                    const visor = visorAtivo();
                    if (visor) visor.abrirFora();
                    else print();
                  },
                  ",": () => menus.mudar({ config: config ? null : "geral" }),
                  "/": () =>
                    menus.mudar({
                      config: config === "atalhos" ? null : "atalhos",
                    }),
                  "\\": alternarBiblioteca,
                  "=": () => zoomDaPagina(1),
                  "+": () => zoomDaPagina(1),
                  "-": () => zoomDaPagina(-1),
                  "0": () => zoomDaPagina(0),
                } as Record<string, () => void>
              )[k] ??
              (/^[1-9]$/.test(k)
                ? () =>
                    irParaAba(
                      k === "9"
                        ? abasDe(estudo()).lista.length - 1
                        : Number(k) - 1,
                    )
                : undefined))
          : e.altKey && !comando && !e.shiftKey
            ? (
                { n: () => novaNota(), f: alternarFoco } as Record<
                  string,
                  () => void
                >
              )[k]
            : k === "f11"
              ? telaCheia
              : undefined;
      if (daJanela) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat || /^[=+-]$/.test(k))
          if (
            !coberta ||
            /^[,/=+0-]$|f11/.test(k) ||
            (k === "s" && menus.ler().captura)
          )
            daJanela();
        return;
      }
      const { editor } = foco.ler();
      if (comando && !e.altKey && !e.shiftKey && k === "j") {
        e.preventDefault();
        e.stopPropagation();
        editor?.ligarAgora();
        return;
      }
      // Desfazer vale para a página mesmo quando o foco está num botão, como o de uma nota numa lista.
      if (
        comando &&
        !e.altKey &&
        (k === "z" || k === "y") &&
        (!(e.target as HTMLElement).closest?.(
          ".ProseMirror, input, textarea",
        ) ||
          (e.target as HTMLElement).matches(".consulta button"))
      ) {
        e.preventDefault();
        // Excluir a nota aberta fecha a página, e desfazer precisa valer mesmo assim.
        const refazer = k === "y" || e.shiftKey,
          pagina = editor?.pagina ?? [...paginas][0];
        if (!pagina) desfazerOuRefazer([], refazer, () => undefined);
        else if (refazer) pagina.refazer();
        else pagina.desfazer();
        return;
      }
      if (e.altKey && !comando && !e.shiftKey) {
        const acao = TECLAS_DAS_FERRAMENTAS[k]
          ? () =>
              escolherFerramenta(
                ferramentaAtiva.ler().ferramenta === TECLAS_DAS_FERRAMENTAS[k]
                  ? "escrever"
                  : TECLAS_DAS_FERRAMENTAS[k],
              )
          : k === "g"
            ? alternarGravacao
            : k === "t"
              ? () => {
                  // O que toca é pausado de qualquer lugar. Parado, vale um áudio da página em que se está.
                  const { audio, tocando } = som.ler(),
                    daqui = editor?.pagina.audios() ?? [],
                    id =
                      audio &&
                      (tocando || daqui.includes(audio) || !daqui.length)
                        ? audio
                        : daqui[0];
                  if (id) void alternar(id);
                  else avisarUsuario(t("Não há áudio nesta página."));
                }
              : k === "r"
                ? () => recuar(3)
                : k === "a"
                  ? () => tocarProximaGravacao(editor?.pagina.audios() ?? [])
                  : null;
        if (acao) {
          e.preventDefault();
          e.stopPropagation();
          acao();
        }
      }
      if (
        e.key === "Escape" &&
        aparencia.ler().foco &&
        ferramentaAtiva.ler().ferramenta === "escrever" &&
        !document.querySelector(".cortina, .flutuante, .localizar")
      ) {
        e.preventDefault();
        e.stopPropagation();
        alternarFoco();
        return;
      }
      if (
        e.key === "Escape" &&
        ferramentaAtiva.ler().ferramenta !== "escrever" &&
        !(e.target as HTMLElement).closest?.(".ProseMirror")
      )
        escolherFerramenta("escrever");
    };
    // Os botões laterais do mouse voltam e avançam entre as notas, e não na página do navegador.
    const lateral = (e: MouseEvent) => {
      if (e.button !== 3 && e.button !== 4) return;
      e.preventDefault();
      if (e.type === "mouseup" && !menus.ler().quadro) navegar(e.button === 3);
    };
    // Ctrl e a roda mudam o tamanho da nota, e não o da janela inteira.
    let giro = 0;
    const roda = (e: WheelEvent) => {
      if (
        !e.ctrlKey ||
        menus.ler().quadro ||
        (e.target as HTMLElement).closest?.(".quadro-livre")
      )
        return;
      e.preventDefault();
      giro += e.deltaY * (e.deltaMode ? 40 : 1);
      if (Math.abs(giro) >= 60) {
        const { pdf } =
            (e.target as HTMLElement).closest<HTMLElement>("[data-pdf]")
              ?.dataset ?? {},
          sentido = giro < 0 ? 1 : -1;
        if (pdf) visores.get(pdf)?.zoom(sentido);
        else mudarZoom(sentido);
        giro = 0;
      }
    };
    // Onde o Notas não tem menu próprio, o do navegador (recarregar, voltar) não ajuda. Shift ainda o mostra.
    const direito = (e: MouseEvent) => {
      if (
        !e.defaultPrevented &&
        !e.shiftKey &&
        !(e.target as HTMLElement).closest?.("input, textarea, .excalidraw")
      )
        e.preventDefault();
    };
    addEventListener("contextmenu", direito);
    addEventListener("wheel", roda, { capture: true, passive: false });
    addEventListener("keydown", tecla, true);
    addEventListener("mousedown", lateral, true);
    addEventListener("mouseup", lateral, true);
    return () => {
      removeEventListener("contextmenu", direito);
      removeEventListener("wheel", roda, true);
      removeEventListener("keydown", tecla, true);
      removeEventListener("mousedown", lateral, true);
      removeEventListener("mouseup", lateral, true);
    };
  }, []);
}
/** O cursor mostra a cor e a espessura do que está na mão, porque é para ele que se olha ao desenhar. */
function useCursor() {
  const { ferramenta, cor, corMarca } = ferramentaAtiva.useEstado();
  useCores();
  const desenhado = () => {
    if (ferramenta === "escrever") return "";
    if (ferramenta === "texto") return "text";
    const hex = ferramenta === "marca" ? corMarca : cor,
      variavel = CORES.find((c) => c.hex === hex)?.variavel,
      c = variavel
        ? getComputedStyle(document.documentElement)
            .getPropertyValue(variavel)
            .trim() || corNaTela(hex)
        : hex;
    const r = ferramenta === "borracha" ? 8 : ferramenta === "marca" ? 8 : 2.6,
      figura =
        ferramenta === "borracha"
          ? `<circle cx="12" cy="12" r="${r}" fill="white" fill-opacity=".6" stroke="black" stroke-width="1.200"/>`
          : `<circle cx="12" cy="12" r="${r}" fill="${c}" fill-opacity="${ferramenta === "marca" ? 0.55 : 1}" stroke="white" stroke-width="1"/>`;
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">${figura}</svg>`)}") 12 12, crosshair`;
  };
  const valor = desenhado();
  useEffect(() => {
    document.body.dataset.ferramenta = ferramenta;
    document.body.style.setProperty("--cursor", valor || "auto");
  }, [ferramenta, valor]);
}
