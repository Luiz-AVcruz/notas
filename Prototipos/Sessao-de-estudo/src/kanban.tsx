// Um quadro de colunas e cartões dentro da página. Um cartão pode ser só um texto ou uma nota.
import { t } from "./idiomas";
import { useLayoutEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Node } from "prosemirror-model";
import type { NodeView } from "prosemirror-view";
import {
  acoes,
  lerArrastado,
  definirArrastado,
  idsArrastados,
  iniciarArraste,
} from "./acoes";
import {
  acharPeloTitulo,
  criar,
  itens,
  lugares,
  notaVazia,
  useLista,
} from "./acervo";
import { corDaNota, coresDe } from "./cores";
import type { EditorVivo } from "./editor";
import type { Cartao, Coluna } from "./esquema";
import { ETIQUETA } from "./etiquetas";
import { Icone } from "./icones";
import { menus } from "./menus";
import { buscarNoPainel } from "./paineis";
import { agruparNumPasso, iniciarPasso, registrarCriacao } from "./documentos";

export const colunasNovas = (): Coluna[] =>
  [t("A fazer"), t("Em andamento"), t("Concluído")].map((nome) => ({
    nome,
    cartoes: [],
  }));
type Lugar = { c: number; k: number };
type RefDeCartao = Lugar & { cartao: Cartao };
type EmEdicao = RefDeCartao & { rascunho: string };
/** Onde o cartão está agora. O mesmo quadro pode mudar em outro painel enquanto se escreve nele. */
function acharCartao(
  colunas: Coluna[],
  { c, k, cartao }: RefDeCartao,
): Lugar | null {
  const igual = (x?: Cartao) =>
      x?.texto === cartao.texto && x.nota === cartao.nota,
    procurar = (serve: (x: Cartao) => boolean) => {
      for (const [i, col] of colunas.entries()) {
        const j = col.cartoes.findIndex(serve);
        if (j >= 0) return { c: i, k: j };
      }
      return null;
    };
  return (
    procurar((x) => x === cartao) ??
    (igual(colunas[c]?.cartoes[k]) ? { c, k } : procurar(igual))
  );
}
/** A coluna com esse nome, de preferência na mesma posição. Se ela saiu, a mais próxima. */
function acharColuna(colunas: Coluna[], c: number, nome: string) {
  if (colunas[c]?.nome === nome) return c;
  const i = colunas.findIndex((x) => x.nome === nome);
  return i >= 0 ? i : Math.min(c, colunas.length - 1);
}
const manterFoco = (e: React.MouseEvent) => e.preventDefault();
/** Escrever só o nome de uma nota entre colchetes faz do cartão essa nota. */
function lerCartao(texto: string, de: string): Cartao | null {
  const limpo = texto.trim(),
    so = /^\[\[([^\]]+)\]\]$/.exec(limpo);
  if (!limpo) return null;
  const nota = so && acharPeloTitulo(so[1], de, "nota");
  return nota ? { texto: "", nota: nota.id } : { texto: limpo };
}
function ComEtiquetas({ texto }: { texto: string }) {
  const partes: React.ReactNode[] = [];
  let fim = 0;
  for (const m of texto.matchAll(ETIQUETA)) {
    const de = m.index + m[1].length,
      ate = de + m[2].length + 1;
    partes.push(
      texto.slice(fim, de),
      <span
        key={de}
        className="tag"
        role="button"
        onClick={(e) => {
          e.stopPropagation();
          buscarNoPainel(texto.slice(de, ate));
        }}
      >
        {texto.slice(de, ate)}
      </span>,
    );
    fim = ate;
  }
  return (
    <>
      {partes}
      {texto.slice(fim)}
    </>
  );
}
function CampoDeTexto({
  inicial,
  dica,
  aoFim,
  aoEscrever,
  continua,
}: {
  inicial: string;
  dica: string;
  aoFim: (texto: string | null) => void;
  aoEscrever?: (texto: string) => void;
  continua?: boolean;
}) {
  const campo = useRef<HTMLTextAreaElement>(null),
    fechado = useRef(false),
    crescer = () => {
      const c = campo.current!;
      c.style.height = "0";
      c.style.height = `${c.scrollHeight}px`;
    };
  useLayoutEffect(() => {
    const c = campo.current!;
    c.focus();
    c.setSelectionRange(c.value.length, c.value.length);
    crescer();
  }, []);
  const fim = (texto: string | null) => {
    if (fechado.current) return;
    fechado.current = true;
    aoFim(texto);
  };
  return (
    <textarea
      ref={campo}
      rows={1}
      defaultValue={inicial}
      placeholder={dica}
      aria-label={dica}
      spellCheck={false}
      onInput={(e) => {
        crescer();
        aoEscrever?.(e.currentTarget.value);
      }}
      onBlur={(e) => fim(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          fim(null);
        }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          const c = e.currentTarget;
          if (continua && c.value.trim()) {
            aoFim(c.value);
            c.value = "";
            crescer();
          } else fim(c.value);
        }
      }}
    />
  );
}

function Quadro({
  colunas,
  editor,
  aoMudar,
}: {
  colunas: Coluna[];
  editor: EditorVivo;
  aoMudar: (c: Coluna[]) => void;
}) {
  useLista();
  const cores = coresDe();
  const eu = useRef({}),
    [editando, setEditando] = useState<EmEdicao | null>(null),
    [colunaDoNovo, setColunaDoNovo] = useState<{
      c: number;
      nome: string;
    } | null>(null),
    [vaga, setVaga] = useState<Lugar | null>(null),
    [vagaDeColuna, setVagaDeColuna] = useState<number | null>(null),
    [emArraste, setNaMao] = useState<{ c: number; k: number | null } | null>(
      null,
    );
  const agora = useRef(colunas);
  useLayoutEffect(() => {
    agora.current = colunas;
  });
  const mudar = (c: Coluna[]) => {
    agora.current = c;
    aoMudar(c);
  };
  const naColuna = (c: number, f: (l: Cartao[]) => Cartao[]) =>
    mudar(
      agora.current.with(c, {
        ...agora.current[c],
        cartoes: f(agora.current[c].cartoes),
      }),
    );
  const tirarCartao = (x: RefDeCartao) => {
    const onde = acharCartao(agora.current, x);
    if (onde) naColuna(onde.c, (l) => l.toSpliced(onde.k, 1));
  };
  const editar = (x: RefDeCartao) =>
    setEditando({ ...x, rascunho: x.cartao.texto });
  const concluirEdicao = (x: EmEdicao, texto: string | null) => {
    setEditando(null);
    if (texto === null || texto === x.cartao.texto) return;
    const onde = acharCartao(agora.current, x),
      cartao = lerCartao(texto, editor.id);
    if (onde)
      return naColuna(onde.c, (l) =>
        cartao ? l.with(onde.k, cartao) : l.toSpliced(onde.k, 1),
      );
    // O cartão foi excluído em outro painel. O que se escreveu fica num novo, sem tomar o lugar de outro.
    const c = Math.min(x.c, agora.current.length - 1);
    if (cartao && c >= 0) naColuna(c, (l) => [...l, cartao]);
  };
  const lugarDaEdicao = editando && acharCartao(colunas, editando),
    colunaDaSobra =
      editando && !lugarDaEdicao
        ? Math.min(editando.c, colunas.length - 1)
        : -1,
    novo = colunaDoNovo
      ? acharColuna(colunas, colunaDoNovo.c, colunaDoNovo.nome)
      : null,
    campoDaEdicao = editando && (
      <div key="editando" className="cartao editando">
        <CampoDeTexto
          inicial={editando.rascunho}
          dica={t("Texto do cartão")}
          aoEscrever={(rascunho) => setEditando({ ...editando, rascunho })}
          aoFim={(texto) => concluirEdicao(editando, texto)}
        />
      </div>
    );
  const cartaoDesteQuadro = () => {
    const a = lerArrastado();
    return a?.tipo === "cartao" && a.quadro === eu.current ? a : null;
  };
  const notasNaMao = () =>
    idsArrastados(lerArrastado()).filter(
      (id) => itens.get(id)?.tipo === "nota" && id !== editor.id,
    );
  const lugarEm = (e: React.DragEvent) => {
    const cs = [...e.currentTarget.querySelectorAll<HTMLElement>(".cartao")],
      i = cs.findIndex((x) => {
        const r = x.getBoundingClientRect();
        return e.clientY < r.top + r.height / 2;
      });
    return i < 0 ? cs.length : i;
  };
  const limpar = () => {
    setVaga(null);
    setVagaDeColuna(null);
    setNaMao(null);
  };
  const soltar = (c: number) => (e: React.DragEvent) => {
    const a = cartaoDesteQuadro(),
      notas = a ? [] : notasNaMao();
    if (!a && !notas.length) return;
    e.preventDefault();
    e.stopPropagation();
    const k = lugarEm(e),
      l = agora.current,
      r = e.currentTarget.getBoundingClientRect(),
      depois = e.clientX > r.left + r.width / 2;
    definirArrastado(null);
    limpar();
    if (!a)
      return naColuna(c, (x) =>
        x.toSpliced(k, 0, ...notas.map((nota) => ({ texto: "", nota }))),
      );
    if (a.k === null) {
      const resto = l.toSpliced(a.c, 1),
        para = c + (depois ? 1 : 0) - (a.c < c + (depois ? 1 : 0) ? 1 : 0);
      if (para !== a.c) mudar(resto.toSpliced(para, 0, l[a.c]));
      return;
    }
    const cartao = l[a.c].cartoes[a.k],
      sem = l.with(a.c, {
        ...l[a.c],
        cartoes: l[a.c].cartoes.toSpliced(a.k, 1),
      }),
      para = a.c === c && a.k < k ? k - 1 : k;
    if (a.c === c && a.k === para) return;
    mudar(
      sem.with(c, {
        ...sem[c],
        cartoes: sem[c].cartoes.toSpliced(para, 0, cartao),
      }),
    );
  };
  const passar = (c: number) => (e: React.DragEvent) => {
    const a = cartaoDesteQuadro();
    if (!a && !notasNaMao().length) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (a?.k === null) {
      const r = e.currentTarget.getBoundingClientRect();
      setVagaDeColuna(c + (e.clientX > r.left + r.width / 2 ? 1 : 0));
    } else {
      const k = lugarEm(e);
      if (vaga?.c !== c || vaga.k !== k) setVaga({ c, k });
    }
  };
  const abrir = (id: string) => (e: React.MouseEvent) =>
    acoes.abrir(id, {
      como: e.ctrlKey ? "aba" : e.altKey ? "espiar" : "lado",
      origem: (e.currentTarget as HTMLElement).closest<HTMLElement>(
        "[data-painel]",
      )?.dataset.painel,
    });
  /** A primeira linha dá nome à nota, e o resto vira o texto dela. */
  const converterEmNota = (c: number, k: number) => {
    const [titulo, ...resto] = agora.current[c].cartoes[k].texto.split("\n"),
      doc = notaVazia(titulo) as any;
    if (resto.length)
      doc.content = [
        doc.content[0],
        ...resto.map((l) => ({
          type: "paragraph",
          ...(l ? { content: [{ type: "text", text: l }] } : {}),
        })),
      ];
    agruparNumPasso(() => {
      const { id } = criar(
        "nota",
        titulo,
        doc,
        Object.keys(lugares(itens.get(editor.id)!)).length
          ? { ...lugares(itens.get(editor.id)!) }
          : undefined,
      );
      naColuna(c, (l) => l.with(k, { texto: "", nota: id }));
      registrarCriacao(id, editor.id);
    });
  };
  return (
    <div
      className="colunas-do-quadro dentro"
      onDragLeave={(e) => {
        if (
          !e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)
        ) {
          setVaga(null);
          setVagaDeColuna(null);
        }
      }}
    >
      {colunas.map((col, c) => (
        <section
          key={c}
          className={`${emArraste?.c === c && emArraste.k === null ? "na-mao-agora" : ""}${vagaDeColuna === c ? " recebe-antes" : ""}${vagaDeColuna === colunas.length && c === colunas.length - 1 ? " recebe-depois" : ""}`}
          data-recebe=""
          onDragOver={passar(c)}
          onDrop={soltar(c)}
        >
          <header
            draggable
            onDragStart={(e) => {
              if (
                document.activeElement ===
                e.currentTarget.querySelector("input")
              )
                return e.preventDefault();
              e.stopPropagation();
              iniciarArraste(
                e,
                { tipo: "cartao", quadro: eu.current, c, k: null },
                col.nome,
              );
              setNaMao({ c, k: null });
            }}
            onDragEnd={() => {
              definirArrastado(null);
              limpar();
            }}
          >
            <input
              key={col.nome}
              defaultValue={col.nome}
              aria-label={t("Nome da coluna")}
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape") {
                  if (e.key === "Escape") e.currentTarget.value = col.nome;
                  e.stopPropagation();
                  e.currentTarget.blur();
                }
              }}
              onBlur={(e) => {
                const nome = e.target.value.trim();
                const onde = acharColuna(agora.current, c, col.nome);
                if (nome && nome !== col.nome && onde >= 0)
                  mudar(
                    agora.current.with(onde, { ...agora.current[onde], nome }),
                  );
                else e.target.value = col.nome;
              }}
            />
            <small>{col.cartoes.length || ""}</small>
            <button
              type="button"
              tabIndex={-1}
              aria-label={t("Excluir a coluna “{0}”", col.nome)}
              title={t("Excluir coluna")}
              onMouseDown={manterFoco}
              onClick={() => mudar(agora.current.toSpliced(c, 1))}
            >
              <Icone nome="lixeira" tamanho={14} />
            </button>
          </header>
          <div className="cartoes-da-coluna">
            {col.cartoes.map((x, k) => {
              const nota = x.nota ? itens.get(x.nota) : undefined,
                dito = x.nota ? (nota?.titulo ?? t("nota excluída")) : x.texto;
              if (lugarDaEdicao?.c === c && lugarDaEdicao.k === k)
                return campoDaEdicao;
              return (
                <div
                  key={k}
                  className={`cartao${vaga?.c === c && vaga.k === k ? " recebe-antes" : ""}${vaga?.c === c && vaga.k === col.cartoes.length && k === col.cartoes.length - 1 ? " recebe-depois" : ""}${emArraste?.c === c && emArraste.k === k ? " na-mao-agora" : ""}${x.nota ? " de-nota" : ""}`}
                  data-pasta={x.nota ? corDaNota(x.nota, cores) : undefined}
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    iniciarArraste(
                      e,
                      { tipo: "cartao", quadro: eu.current, c, k },
                      dito,
                    );
                    setNaMao({ c, k });
                  }}
                  onDragEnd={() => {
                    definirArrastado(null);
                    limpar();
                  }}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    className="dito"
                    data-previa={x.nota}
                    onClick={
                      x.nota
                        ? nota
                          ? abrir(x.nota)
                          : undefined
                        : () => editar({ c, k, cartao: x })
                    }
                    onContextMenu={
                      nota
                        ? (e) => {
                            if (e.shiftKey) return;
                            e.preventDefault();
                            e.stopPropagation();
                            menus.mudar({
                              lista: {
                                id: nota.id,
                                tirar: () => tirarCartao({ c, k, cartao: x }),
                                x: e.clientX,
                                y: e.clientY,
                              },
                            });
                          }
                        : undefined
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.click();
                      }
                      if (e.key === "Delete") {
                        e.preventDefault();
                        naColuna(c, (l) => l.toSpliced(k, 1));
                      }
                    }}
                  >
                    {x.nota && <Icone nome="nota" tamanho={15} />}
                    <span>
                      {x.nota ? dito : <ComEtiquetas texto={x.texto} />}
                    </span>
                  </div>
                  <span className="do-cartao">
                    {!x.nota && (
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={t("Criar nota a partir do cartão")}
                        title={t("Criar nota a partir do cartão")}
                        onMouseDown={manterFoco}
                        onClick={() => converterEmNota(c, k)}
                      >
                        <Icone nome="notaNova" tamanho={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={t("Excluir cartão")}
                      title={t("Excluir cartão")}
                      onMouseDown={manterFoco}
                      onClick={() => naColuna(c, (l) => l.toSpliced(k, 1))}
                    >
                      <Icone nome="fechar" tamanho={13} />
                    </button>
                  </span>
                </div>
              );
            })}
            {colunaDaSobra === c && campoDaEdicao}
            {!col.cartoes.length && vaga?.c === c && (
              <div className="lugar-vago" />
            )}
            {novo === c ? (
              <div className="cartao editando">
                <CampoDeTexto
                  inicial=""
                  dica={t("Texto do cartão")}
                  continua
                  aoFim={(texto) => {
                    const x =
                      texto === null ? null : lerCartao(texto, editor.id);
                    if (x) naColuna(c, (l) => [...l, x]);
                    if (!x || document.activeElement?.tagName !== "TEXTAREA")
                      setColunaDoNovo(null);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                className="novo-cartao"
                tabIndex={-1}
                onMouseDown={manterFoco}
                onClick={() => setColunaDoNovo({ c, nome: col.nome })}
              >
                <Icone nome="arquivo" tamanho={14} />
                {t("Cartão")}
              </button>
            )}
          </div>
        </section>
      ))}
      <button
        type="button"
        className="nova-coluna"
        tabIndex={-1}
        aria-label={t("Adicionar coluna")}
        title={t("Adicionar coluna")}
        onMouseDown={manterFoco}
        onClick={() =>
          mudar([...agora.current, { nome: t("Nova coluna"), cartoes: [] }])
        }
      >
        <Icone nome="arquivo" tamanho={16} />
      </button>
    </div>
  );
}
export class VistaDeKanban implements NodeView {
  dom = document.createElement("div");
  private raiz: Root;
  constructor(
    private no: Node,
    private onde: () => number | undefined,
    private ed: EditorVivo,
  ) {
    this.dom.className = "kanban";
    this.raiz = createRoot(this.dom);
    this.desenhar();
  }
  private mudar = (colunas: Coluna[]) => {
    const pos = this.onde();
    if (pos !== undefined)
      this.ed.vista.dispatch(
        iniciarPasso(
          this.ed.vista.state.tr.setNodeAttribute(pos, "colunas", colunas),
        ),
      );
  };
  private desenhar() {
    this.raiz.render(
      <Quadro
        colunas={this.no.attrs.colunas}
        editor={this.ed}
        aoMudar={this.mudar}
      />,
    );
  }
  update(no: Node) {
    if (no.type !== this.no.type) return false;
    const mudou = no.attrs.colunas !== this.no.attrs.colunas;
    this.no = no;
    if (mudou) this.desenhar();
    return true;
  }
  stopEvent(e: Event) {
    return !!(e.target as HTMLElement).closest?.(".dentro");
  }
  ignoreMutation() {
    return true;
  }
  destroy() {
    const { raiz } = this;
    queueMicrotask(() => raiz.unmount());
  }
}
