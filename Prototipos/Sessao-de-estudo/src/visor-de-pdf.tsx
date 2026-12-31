// Um PDF aberto numa página do Notas. Só as páginas perto da tela são desenhadas, com o texto por cima para escolher, copiar e procurar.
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { avisarUsuario, irPara } from "./acoes";
import { estudo, itens, mudarEstudo } from "./acervo";
import { copiarLink, copiarTrechoDoPdf } from "./exportar";
import { useUltimo } from "./ganchos";
import { Icone } from "./icones";
import { t } from "./idiomas";
import {
  andarNoMenu,
  ItemDoMenu,
  useFecharMenu,
  usePosicaoDoMenu,
} from "./menu";
import {
  abrirPdfFora,
  enderecoDaPagina,
  juntarLinhas,
  lerLinhas,
  lerPalavras,
  lerPdf,
  lerTexto,
  ocorrencias,
  planificar,
  visores,
  type CamadaDeTexto,
  type LinhaDoPdf,
  type Tamanho,
} from "./pdf";

const VAO = 14,
  MARGEM = 16,
  MAIOR_LARGURA = 920,
  PASSOS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const ERROS: Record<string, string> = {
  senha: t("Este PDF tem senha e não pode ser mostrado aqui."),
  "sem-poppler": t(
    "Para mostrar PDFs, o Notas usa o poppler, que não está instalado neste computador.",
  ),
  ausente: t("O arquivo deste PDF não está mais no acervo."),
};

// ---------- texto ----------
const medidor = document.createElement("canvas").getContext("2d")!;
/** Põe a linha em cima do desenho dela, no mesmo giro e esticada para ter o mesmo comprimento. */
const lugarDaLinha = ([x, y, l, a, texto, giro]: LinhaDoPdf) => {
  const deitada = giro % 180 !== 0,
    [comprimento, letra] = deitada ? [a, l] : [l, a];
  medidor.font = `${letra}px sans-serif`;
  const k = comprimento / (medidor.measureText(texto).width || 1);
  return {
    left: giro === 90 || giro === 180 ? x + l : x,
    top: giro === 180 || giro === 270 ? y + a : y,
    fontSize: letra,
    transform: `rotate(${giro}deg) scaleX(${k})`,
  };
};
type Marca = [de: number, ate: number, atual: boolean];
function comMarcas(texto: string, marcas: Marca[]): React.ReactNode {
  if (!marcas.length) return texto;
  const partes: React.ReactNode[] = [];
  let fim = 0;
  for (const [de, ate, atual] of marcas) {
    partes.push(
      texto.slice(fim, de),
      <mark key={de} className={atual ? "atual" : undefined}>
        {texto.slice(de, ate)}
      </mark>,
    );
    fim = ate;
  }
  return [...partes, texto.slice(fim)];
}
/** O que se procura, em cada linha da página. Um achado pode começar numa e terminar na outra. */
function marcasDaPagina(linhas: LinhaDoPdf[], q: string, atual: number) {
  const marcas: Marca[][] = linhas.map(() => []);
  if (!q) return marcas;
  const comecos: number[] = [];
  let junto = "";
  for (const [, , , , texto] of linhas) {
    comecos.push(junto.length);
    // Uma palavra partida segue na linha de baixo, como no texto em que se conta quantas vezes ela aparece.
    junto += /\p{L}[-\u00ad\u2010]$/u.test(texto) ? texto : `${texto} `;
  }
  const { plano, de } = planificar(junto),
    achados = ocorrencias(plano, q);
  achados.forEach((em, i) => {
    const a = de[em],
      b = de[em + q.length - 1] + 1;
    linhas.forEach(([, , , , texto], k) => {
      const x = Math.max(a - comecos[k], 0),
        y = Math.min(b - comecos[k], texto.length);
      if (x < y)
        marcas[k].push([x, y, i === Math.min(atual, achados.length - 1)]);
    });
  });
  return marcas;
}
const Pagina = memo(function Pagina({
  arquivo,
  n,
  topo,
  largura,
  altura,
  q,
  atual,
}: {
  arquivo: string;
  n: number;
  topo: number;
  largura: number;
  altura: number;
  q: string;
  /** Qual achado desta página é o atual, ou -1. */ atual: number;
}) {
  const [camada, setCamada] = useState<CamadaDeTexto | null>(null),
    [pronta, setPronta] = useState(false),
    caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let vivo = true;
    // Rolando depressa, a página que só passa pela tela não chega a ser pedida.
    const r = setTimeout(() => {
      setPronta(true);
      lerLinhas(arquivo, n).then(
        (c) => vivo && setCamada(c),
        () => {},
      );
    }, 60);
    return () => {
      vivo = false;
      clearTimeout(r);
    };
  }, [arquivo, n]);
  const marcas = useMemo(
    () => marcasDaPagina(camada?.blocos.flat() ?? [], q, atual),
    [camada, q, atual],
  );
  // O achado pode estar fora da vista mesmo com a página nela.
  useEffect(() => {
    if (atual >= 0)
      caixa.current
        ?.querySelector("mark.atual")
        ?.scrollIntoView({ block: "center", inline: "nearest" });
  }, [atual, q, camada]);
  let k = 0;
  return (
    <div
      className="pagina-do-pdf"
      data-pagina={n}
      ref={caixa}
      style={{ top: topo, width: largura, height: altura }}
    >
      {pronta && (
        <img
          src={enderecoDaPagina(arquivo, n, largura)}
          alt={t("Página {0}", n)}
          draggable={false}
        />
      )}
      {camada && (
        <div
          className="texto-do-pdf"
          style={{
            width: camada.largura,
            height: camada.altura,
            transform: `scale(${largura / camada.largura})`,
          }}
        >
          {camada.blocos.map((linhasDoBloco, b) => (
            <p key={b}>
              {linhasDoBloco.map((l, i) => (
                <span key={i} style={lugarDaLinha(l)}>
                  {comMarcas(l[4], marcas[k++] ?? [])}
                </span>
              ))}
            </p>
          ))}
        </div>
      )}
    </div>
  );
});
/** O texto escolhido, com cada parágrafo numa linha só. "palavras" são as do PDF inteiro. */
function escolhido(dentro: HTMLElement, palavras: Set<string>) {
  const s = getSelection();
  if (!s?.rangeCount || s.isCollapsed) return null;
  const faixa = s.getRangeAt(0);
  if (!dentro.contains(faixa.commonAncestorContainer)) return null;
  const juntar = (linhas: string[]) =>
      linhas.reduce((a, l) => juntarLinhas(a, l, palavras), "").trim(),
    pedaco = faixa.cloneContents(),
    textoDe = (no: ParentNode) =>
      [...no.querySelectorAll("span")].map((x) => x.textContent ?? ""),
    ps = [...pedaco.querySelectorAll("p")].map((p) => juntar(textoDe(p))),
    paragrafos = ps.length
      ? ps.filter(Boolean)
      : [juntar(textoDe(pedaco)) || (pedaco.textContent ?? "").trim()].filter(
          Boolean,
        );
  if (!paragrafos.length) return null;
  const onde =
    faixa.startContainer.parentElement?.closest<HTMLElement>("[data-pagina]")
      ?.dataset.pagina;
  return { paragrafos, pagina: Number(onde ?? 0) };
}

// ---------- visor ----------
/** O zoom de cada PDF enquanto o Notas está aberto. */
const zooms = new Map<string, number>();
export default function VisorDePdf({
  id,
  focar,
}: {
  id: string;
  focar?: boolean;
}) {
  const arquivo: string = itens.get(id)!.conteudo.arquivo,
    area = useRef<HTMLDivElement>(null),
    [paginas, setPaginas] = useState<Tamanho[] | null>(null),
    [erro, setErro] = useState(""),
    [zoom, setZoom] = useState(zooms.get(id) ?? 1),
    [cabe, setCabe] = useState(0),
    [vista, setVista] = useState({ de: 0, ate: 0, atual: 1 }),
    [busca, setBusca] = useState<{ vez: number } | null>(null),
    [q, setQ] = useState(""),
    [textos, setTextos] = useState<string[] | null>(null),
    [achado, setAchado] = useState(0),
    [menu, setMenu] = useState<{
      x: number;
      y: number;
      area: HTMLElement;
      texto: ReturnType<typeof escolhido>;
    } | null>(null),
    palavras = useRef(new Set<string>()),
    pediuPalavras = useRef(false),
    /** A página do topo da tela e quanto dela já passou: 12,5 é o meio da página 13. */
    lugar = useRef(estudo().rolagem[id] ?? 0);

  useEffect(() => {
    let vivo = true;
    lerPdf(arquivo).then(
      (p) => vivo && setPaginas(p),
      (e: Error) => vivo && setErro(e.message || "ilegivel"),
    );
    return () => {
      vivo = false;
    };
  }, [arquivo]);
  useLayoutEffect(() => {
    const a = area.current!,
      medir = () => setCabe(a.clientWidth),
      olho = new ResizeObserver(medir);
    medir();
    olho.observe(a);
    return () => olho.disconnect();
  }, []);

  const largura = Math.round(
    Math.max(120, Math.min(cabe - 2 * MARGEM, MAIOR_LARGURA)) * zoom,
  );
  const { topos, alturas, total } = useMemo(() => {
      const topos: number[] = [],
        alturas: number[] = [];
      let y = VAO;
      for (const [l, a] of paginas ?? []) {
        const altura = Math.round((largura * a) / l);
        topos.push(y);
        alturas.push(altura);
        y += altura + VAO;
      }
      return { topos, alturas, total: y };
    }, [paginas, largura]),
    paginaEm = (y: number) =>
      Math.max(
        0,
        topos.findLastIndex((topo) => topo <= y),
      );
  const olhar = () => {
    const a = area.current!,
      de = paginaEm(a.scrollTop),
      ate = paginaEm(a.scrollTop + a.clientHeight),
      atual = paginaEm(a.scrollTop + a.clientHeight / 2) + 1;
    lugar.current =
      de +
      Math.min(0.999, Math.max(0, (a.scrollTop - topos[de]) / alturas[de]));
    setVista((v) =>
      v.de === de && v.ate === ate && v.atual === atual
        ? v
        : { de, ate, atual },
    );
  };
  const irAoLugar = (onde: number) => {
    const i = Math.min(topos.length - 1, Math.max(0, Math.floor(onde)));
    area.current!.scrollTop =
      topos[i] + (onde - Math.floor(onde)) * alturas[i] - (onde % 1 ? 0 : VAO);
    olhar();
  };
  /** Um link antigo, ou escrito à mão, pode ser para uma página que não existe. */
  const conferirPagina = (pedida: number) => {
    if (pedida > topos.length)
      avisarUsuario(
        t(
          "O link é para a página {0}, mas este PDF tem {1}.",
          pedida,
          topos.length,
        ),
      );
  };
  const aqui = useUltimo({ irAoLugar, olhar, topos, conferirPagina });
  // Mudar o tamanho das páginas não muda o ponto em que se lê.
  useLayoutEffect(() => {
    if (!paginas || !cabe) return;
    const pedida = irPara.get(id);
    if (pedida !== undefined) {
      irPara.delete(id);
      lugar.current = Math.max(0, pedida - 1);
      aqui.current.conferirPagina(pedida);
    }
    aqui.current.irAoLugar(lugar.current);
  }, [paginas, largura, cabe, id, aqui]);
  useEffect(() => {
    const a = area.current!,
      doEstudo = estudo().id;
    let relogio = 0,
      mexeu = false;
    const guardar = () => {
      clearTimeout(relogio);
      relogio = 0;
      const agora = Math.round(lugar.current * 1000) / 1000;
      if (mexeu && estudo().id === doEstudo && agora !== estudo().rolagem[id])
        mudarEstudo({ rolagem: { ...estudo().rolagem, [id]: agora } }, true);
    };
    const rolar = () => {
      if (!aqui.current.topos.length) return;
      mexeu = true;
      aqui.current.olhar();
      clearTimeout(relogio);
      relogio = window.setTimeout(guardar, 300);
    };
    const ir = () => {
      const pedida = irPara.get(id);
      if (pedida === undefined || !aqui.current.topos.length) return;
      irPara.delete(id);
      if (pedida > 0) aqui.current.irAoLugar(pedida - 1);
      aqui.current.conferirPagina(pedida);
      a.focus({ preventScroll: true });
    };
    a.addEventListener("scroll", rolar, { passive: true });
    addEventListener("notas:ir", ir);
    return () => {
      a.removeEventListener("scroll", rolar);
      removeEventListener("notas:ir", ir);
      guardar();
    };
  }, [id, aqui]);
  useEffect(() => {
    if (focar) area.current!.focus({ preventScroll: true });
    // Só vale para a abertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mudarZoom = useCallback(
    (sentido: -1 | 0 | 1) =>
      setZoom((z) => {
        const novo =
          sentido === 0
            ? 1
            : ((sentido > 0
                ? PASSOS.find((x) => x > z)
                : PASSOS.findLast((x) => x < z)) ?? z);
        zooms.set(id, novo);
        return novo;
      }),
    [id],
  );
  useEffect(() => {
    const visor = {
      zoom: mudarZoom,
      abrirFora: () => void abrirPdfFora(id),
      localizar: () => setBusca((b) => ({ vez: (b?.vez ?? 0) + 1 })),
    };
    visores.set(id, visor);
    return () => {
      if (visores.get(id) === visor) visores.delete(id);
    };
  }, [id, mudarZoom]);

  // ---------- busca ----------
  const procurado = busca ? planificar(q).plano.trim() : "";
  useEffect(() => {
    if (!busca || textos) return;
    let vivo = true;
    lerTexto(arquivo).then(
      (x) => vivo && setTextos(x.map((p) => planificar(p).plano)),
      () => vivo && setTextos([]),
    );
    return () => {
      vivo = false;
    };
  }, [busca, textos, arquivo]);
  /** A página de cada achado e qual dos achados dela ele é. */
  const achados = useMemo(
    () =>
      (textos ?? []).flatMap((p, i) =>
        ocorrencias(p, procurado).map((_, k) => ({ pagina: i, k })),
      ),
    [textos, procurado],
  );
  const mostrarAchado = (i: number) => {
    if (!achados.length) return;
    const novo = (i + achados.length) % achados.length,
      { pagina } = achados[novo];
    setAchado(novo);
    if (pagina < vista.de || pagina > vista.ate) irAoLugar(pagina);
  };
  const comecar = useUltimo(() =>
    mostrarAchado(
      Math.max(
        0,
        achados.findIndex((x) => x.pagina >= vista.atual - 1),
      ),
    ),
  );
  // Começa do primeiro achado a partir da página que se lê.
  useEffect(() => {
    comecar.current();
  }, [achados, comecar]);

  const paginaAtual = Math.min(vista.atual, paginas?.length ?? 1);
  const visiveis: number[] = [];
  if (paginas && cabe)
    for (
      let i = Math.max(0, vista.de - 1);
      i <= Math.min(paginas.length - 1, vista.ate + 1);
      i++
    )
      visiveis.push(i);
  return (
    <div className="visor-do-pdf" data-pdf={id}>
      <div className="barra-do-pdf" role="toolbar" aria-label={t("PDF")}>
        <IrParaPagina
          key={paginaAtual}
          atual={paginaAtual}
          total={paginas?.length ?? 0}
          ir={(p) => {
            irAoLugar(p - 1);
            area.current!.focus({ preventScroll: true });
          }}
        />
        <span className="vao" />
        <button
          type="button"
          aria-label={t("Diminuir zoom")}
          title={t("Diminuir zoom")}
          disabled={zoom === PASSOS[0]}
          onClick={() => mudarZoom(-1)}
        >
          −
        </button>
        <button
          type="button"
          className="quanto"
          title={t("Ajustar à largura")}
          onClick={() => mudarZoom(0)}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          aria-label={t("Aumentar zoom")}
          title={t("Aumentar zoom")}
          disabled={zoom === PASSOS.at(-1)}
          onClick={() => mudarZoom(1)}
        >
          +
        </button>
        <button
          type="button"
          aria-label={t("Localizar")}
          title={t("Localizar (Ctrl+F)")}
          aria-pressed={!!busca}
          onClick={() => setBusca(busca ? null : { vez: 1 })}
        >
          <Icone nome="buscar" tamanho={16} />
        </button>
        <button
          type="button"
          aria-label={t("Copiar link da página")}
          title={t("Copiar link da página")}
          disabled={!paginas}
          onClick={() => void copiarLink(id, String(paginaAtual))}
        >
          <Icone nome="ligar" tamanho={16} />
        </button>
      </div>
      {busca && (
        <BuscaNoPdf
          vez={busca.vez}
          q={q}
          conta={
            !procurado
              ? ""
              : !textos
                ? "…"
                : achados.length
                  ? t("{0} de {1}", achado + 1, achados.length)
                  : textos.some(Boolean)
                    ? t("Nenhum")
                    : t("Sem texto")
          }
          pode={achados.length > 0}
          aoMudar={setQ}
          aoAndar={(passo) => mostrarAchado(achado + passo)}
          aoFechar={() => {
            setBusca(null);
            area.current!.focus({ preventScroll: true });
          }}
        />
      )}
      <div
        className="area-do-pdf"
        ref={area}
        tabIndex={0}
        role="document"
        aria-label={itens.get(id)?.titulo}
        onCopy={(e) => {
          const x = escolhido(e.currentTarget, palavras.current);
          if (!x) return;
          e.preventDefault();
          e.clipboardData.setData("text/plain", x.paragrafos.join("\n\n"));
        }}
        onContextMenu={(e) => {
          if (e.shiftKey || !paginas) return;
          e.preventDefault();
          setMenu({
            x: e.clientX,
            y: e.clientY,
            area: e.currentTarget,
            texto: escolhido(e.currentTarget, palavras.current),
          });
        }}
        // Quem começa a escolher um texto pode querer copiar, e copiar não espera.
        onPointerDown={() => {
          if (pediuPalavras.current) return;
          pediuPalavras.current = true;
          lerPalavras(arquivo).then(
            (x) => {
              palavras.current = x;
            },
            () => {},
          );
        }}
      >
        {erro ? (
          <div className="aviso-do-pdf">
            <p>{ERROS[erro] ?? t("Não foi possível ler este PDF.")}</p>
            {erro !== "ausente" && (
              <button type="button" onClick={() => void abrirPdfFora(id)}>
                {t("Abrir no programa padrão")}
              </button>
            )}
          </div>
        ) : !paginas ? (
          <p className="aviso-do-pdf">{t("Abrindo o PDF…")}</p>
        ) : (
          <div
            className="paginas-do-pdf"
            style={{ height: total, width: largura + 2 * MARGEM }}
          >
            {visiveis.map((i) => (
              <Pagina
                key={i}
                arquivo={arquivo}
                n={i + 1}
                topo={topos[i]}
                largura={largura}
                altura={alturas[i]}
                q={procurado}
                atual={achados[achado]?.pagina === i ? achados[achado].k : -1}
              />
            ))}
          </div>
        )}
      </div>
      {menu && (
        <MenuDoPdf
          id={id}
          onde={menu}
          area={menu.area}
          texto={menu.texto}
          pagina={paginaAtual}
          fechar={() => setMenu(null)}
        />
      )}
    </div>
  );
}
function IrParaPagina({
  atual,
  total,
  ir,
}: {
  atual: number;
  total: number;
  ir: (pagina: number) => void;
}) {
  const [escrito, setEscrito] = useState(String(atual));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const p = Math.round(Number(escrito));
        if (p >= 1) ir(Math.min(p, total));
        else setEscrito(String(atual));
      }}
    >
      <input
        value={escrito}
        inputMode="numeric"
        aria-label={t("Página")}
        style={{ width: `${Math.max(2, String(total).length) + 2}ch` }}
        disabled={!total}
        onChange={(e) => setEscrito(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => setEscrito(String(atual))}
      />
      <span>{t("de {0}", total || "…")}</span>
    </form>
  );
}
function BuscaNoPdf({
  vez,
  q,
  conta,
  pode,
  aoMudar,
  aoAndar,
  aoFechar,
}: {
  /** Muda a cada pedido, para o campo receber o foco de novo. */ vez: number;
  q: string;
  conta: string;
  pode: boolean;
  aoMudar: (q: string) => void;
  aoAndar: (passo: 1 | -1) => void;
  aoFechar: () => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    campo.current!.focus();
    campo.current!.select();
  }, [vez]);
  return (
    <div
      className="localizar"
      role="search"
      aria-label={t("Localizar no PDF")}
      onKeyDown={(e) => {
        if (e.key === "Escape") aoFechar();
        else if (e.key === "Enter" && e.target === campo.current)
          aoAndar(e.shiftKey ? -1 : 1);
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div>
        <div>
          <input
            ref={campo}
            value={q}
            placeholder={t("Localizar")}
            aria-label={t("Localizar")}
            spellCheck={false}
            onChange={(e) => aoMudar(e.target.value)}
          />
          <span className="conta" aria-live="polite">
            {conta}
          </span>
          <button
            type="button"
            aria-label={t("Anterior")}
            title={t("Anterior (Shift+Enter)")}
            disabled={!pode}
            onClick={() => aoAndar(-1)}
          >
            <Icone nome="cima" tamanho={16} />
          </button>
          <button
            type="button"
            aria-label={t("Próximo")}
            title={t("Próximo (Enter)")}
            disabled={!pode}
            onClick={() => aoAndar(1)}
          >
            <Icone nome="baixo" tamanho={16} />
          </button>
          <button
            type="button"
            aria-label={t("Fechar")}
            title={t("Fechar (Esc)")}
            onClick={aoFechar}
          >
            <Icone nome="fechar" tamanho={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
function MenuDoPdf({
  id,
  onde,
  area,
  texto,
  pagina,
  fechar,
}: {
  id: string;
  onde: { x: number; y: number };
  area: HTMLElement;
  texto: ReturnType<typeof escolhido>;
  pagina: number;
  fechar: () => void;
}) {
  const caixa = useRef<HTMLDivElement>(null),
    // Sem texto escolhido, vale a página em que se clicou.
    [clicada] = useState(() =>
      Number(
        document
          .elementFromPoint(onde.x, onde.y)
          ?.closest<HTMLElement>("[data-pagina]")?.dataset.pagina ?? pagina,
      ),
    );
  usePosicaoDoMenu(caixa, onde);
  useFecharMenu(caixa, true, fechar);
  useEffect(() => caixa.current!.focus({ preventScroll: true }), []);
  const fazer = (f: () => unknown) => () => {
    fechar();
    area.focus({ preventScroll: true });
    f();
  };
  return (
    <div
      className="flutuante menu"
      role="menu"
      tabIndex={-1}
      aria-label={t("Opções do PDF")}
      ref={caixa}
      onKeyDown={(e) => andarNoMenu(e, caixa.current)}
      onMouseDown={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {texto && (
        <>
          <ItemDoMenu
            nome={t("Copiar")}
            atalho="Ctrl+C"
            fazer={fazer(() =>
              navigator.clipboard.writeText(texto.paragrafos.join("\n\n")),
            )}
          />
          <ItemDoMenu
            nome={t("Copiar como citação")}
            fazer={fazer(() =>
              copiarTrechoDoPdf(id, texto.paragrafos, texto.pagina || clicada),
            )}
          />
          <hr />
        </>
      )}
      <ItemDoMenu
        nome={t("Copiar link da página")}
        fazer={fazer(() => copiarLink(id, String(clicada)))}
      />
      <hr />
      <ItemDoMenu
        nome={t("Abrir no programa padrão")}
        fazer={fazer(() => abrirPdfFora(id))}
      />
    </div>
  );
}
