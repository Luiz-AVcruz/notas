// O que aparece por cima da página: sugestões ao digitar, opções de um bloco e a barra de ferramentas.
import { useAoMudar } from "./ganchos";
import { inserirInterativo } from "./editor-interativo";
import { chaveDe, regiao, t } from "./idiomas";
import type { Node as ProseNode } from "prosemirror-model";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { wrapIn } from "prosemirror-commands";
import { wrapInList } from "prosemirror-schema-list";
import {
  NodeSelection,
  Selection,
  TextSelection,
  type Command,
  type Transaction,
} from "prosemirror-state";
import { acoes, avisarUsuario } from "./acoes";
import { useVisivel } from "./barras";
import {
  useEstudo,
  ehPagina,
  rotuloDoLink,
  criar,
  estudo,
  itens,
  lugares,
  NOME_TIPO,
  normalizar,
  notaVazia,
  novoId,
  descreverLugar,
  useLista,
  type Consulta,
  type Item,
} from "./acervo";
import {
  blocoDoCursor,
  blocosDoGrupo,
  COR_DO_DESTAQUE,
  faixaDaSecao,
  grupoDe,
  podeTerColunas,
  colocarLadoALado,
  retirarGrupo,
  transformar,
  type Forma,
} from "./blocos";
import {
  criarDobra,
  desfazerDobra,
  dobrarBloco,
  recolherSecao,
} from "./recolher";
import { alternarRealce, aplicarCor } from "./ferramentas-de-desenho";
import { OpcoesDaConsulta } from "./consultas";
import type { EditorVivo } from "./editor";
import { esquema, renovarTracos } from "./esquema";
import { abrirCampoDe, mudarTipo } from "./extensoes";
import { somarDias, dataDe, diaDe, hoje, lerDia, rotuloDoDia } from "./datas";
import { todasAsEtiquetas } from "./etiquetas";
import { colunasNovas } from "./kanban";
import { inserirModelo, notasModelo } from "./modelos";
import { VARIAVEIS } from "./variaveis-do-modelo";
import { ligado } from "./recursos";
import { extrair, trocarPorLink } from "./extrair";
import { Icone, IconeDaOpcao } from "./icones";
import {
  ferramentaAtiva,
  escolherFerramenta,
  preferencias,
  type Ferramenta,
} from "./preferencias";
import { menuDaBarra, menus } from "./menus";
import { contarPaginas } from "./pdf";
import { comTecla } from "./atalhos";
import { foco } from "./pagina";
import { SelecaoDeTracos } from "./selecao-de-tracos";
import { insercoes, type Insercao } from "./insercoes";
import { naTabela, tabelaNova } from "./tabelas";
import { pararGravacao, som } from "./som";
import { Tocador } from "./tocador";
import { comNovosIds, corNaTela, CORES } from "./desenho";
import { ancorarTrecho, iniciarPasso, trechosParaLigar } from "./documentos";

const n = esquema.nodes;
const manterFoco = (e: React.MouseEvent) => e.preventDefault();

export function escolherArquivos(
  aoEscolher: (f: File[]) => void,
  aceita = "audio/*,image/*,.flac,.opus",
) {
  const campo = document.createElement("input");
  campo.type = "file";
  campo.multiple = true;
  campo.accept = aceita;
  campo.onchange = () => {
    if (campo.files?.length) aoEscolher([...campo.files]);
  };
  campo.click();
}

// ---------- sugestões ----------
export const transformarEmTarefas: Command = (estado, enviar) => {
  const faixa = estado.selection.$from.blockRange();
  if (!faixa || estado.selection.$from.node(-1).type === n.list_item)
    return false;
  enviar?.(
    estado.tr.wrap(faixa, [
      { type: n.bullet_list },
      { type: n.list_item, attrs: { feito: false } },
    ]),
  );
  return true;
};
type Opcao = Insercao;

export function Sugestoes() {
  const { sugestao } = menus.useEstado(),
    lista = useRef<HTMLDivElement>(null),
    [atual, setAtual] = useState(0);
  useLista();
  const g = sugestao?.gatilho,
    ed = sugestao?.editor;
  const achar = (): Opcao[] => {
    if (!g || !ed) return [];
    const { de, ate } = g,
      q = normalizar(g.consulta),
      tirar = (tr: Transaction) => {
        tr.delete(de, ate);
      };
    if (g.tipo === "inserir") {
      const todas = insercoes(ed, de, ate, !!q);
      return todas.filter(
        (o) =>
          !q ||
          normalizar(`${o.nome} ${chaveDe(o.nome)} ${o.outros ?? ""}`)
            .split(/\s+/)
            .some((p) => p.startsWith(q)) ||
          normalizar(o.nome).includes(q),
      );
    }
    const trocarPor =
      (no: ProseNode | string, espaco = true) =>
      () => {
        const { tr } = ed.vista.state,
          novo = typeof no === "string" ? esquema.text(no) : no;
        tr.replaceWith(de, ate, espaco ? [novo, esquema.text(" ")] : novo);
        ed.vista.dispatch(
          iniciarPasso(
            tr.setSelection(
              TextSelection.create(
                tr.doc,
                de + novo.nodeSize + (espaco ? 1 : 0),
              ),
            ),
          ),
        );
        ed.vista.focus();
      };
    if (g.tipo === "etiqueta") {
      const todas = todasAsEtiquetas().filter(
        (x) => normalizar(x.nome) !== q || x.notas > 1,
      );
      if (todas.some((x) => normalizar(x.nome) === q)) return [];
      return todas
        .filter(
          (x) =>
            normalizar(x.nome)
              .split("/")
              .some((p) => p.startsWith(q)) || normalizar(x.nome).startsWith(q),
        )
        .slice(0, 8)
        .map((x) => ({
          chave: x.nome,
          nome: `#${x.nome}`,
          dica: String(x.notas),
          fazer: trocarPor(`#${x.nome}`),
        }));
    }
    if (g.tipo === "data") {
      const lido = lerDia(g.consulta),
        dias = lido
          ? [lido]
          : [
              hoje(),
              ...Array.from({ length: 7 }, (_, k) => diaDe(somarDias(k + 1))),
            ];
      return dias
        .map((dia) => ({ dia, nome: rotuloDoDia(dia) }))
        .filter(({ nome }) => lido || !q || normalizar(nome).startsWith(q))
        .map(({ dia, nome }) => ({
          chave: dia,
          nome,
          dica: dataDe(dia).toLocaleDateString(regiao, {
            day: "numeric",
            month: "short",
          }),
          fazer: trocarPor(n.data.create({ dia })),
        }));
    }
    if (g.tipo === "variavel") {
      if (!itens.get(ed.id)?.modelo) return [];
      return VARIAVEIS.filter(
        ([x, nome]) => !q || x.startsWith(q) || normalizar(nome).includes(q),
      )
        .sort(([a], [b]) => Number(b.startsWith(q)) - Number(a.startsWith(q)))
        .map(([x, nome]) => ({
          chave: x,
          nome,
          dica: `{{${x}}}`,
          fazer: () => {
            const { tr, doc } = ed.vista.state,
              resto =
                doc.textBetween(
                  ate,
                  Math.min(ate + 2, doc.resolve(ate).end()),
                ) === "}}"
                  ? 2
                  : 0;
            tr.insertText(`{{${x}}}`, de, ate + resto);
            const dentro = x.startsWith("pergunta:")
              ? de + 11
              : de + x.length + 4;
            ed.vista.dispatch(
              iniciarPasso(
                tr.setSelection(TextSelection.create(tr.doc, dentro)),
              ),
            );
            ed.vista.focus();
          },
        }));
    }
    const incorporar = g.tipo === "incorporar",
      permitida = (i: Item) =>
        incorporar
          ? i.tipo !== "pdf" &&
            !(
              i.tipo === "nota" &&
              (i.id === ed.id || ed.caminho.includes(i.id))
            )
          : ehPagina(i) && i.id !== ed.id;
    const pontos = (i: Item, nome = q) => {
      const t = normalizar(i.titulo);
      return t === nome ? 3 : t.startsWith(nome) ? 2 : t.includes(nome) ? 1 : 0;
    };
    const usar = (id: string) => () => {
      if (incorporar)
        return ed.inserirBloco(n.material.create({ id }), { preparar: tirar });
      ligarA(id);
    };
    const ligarA = (id: string, trecho: string | null = null) => {
      const { tr } = ed.vista.state;
      tr.replaceWith(de, ate, [
        n.vinculo.create(
          { id, trecho },
          null,
          ed.vista.state.doc.resolve(ate).marks(),
        ),
        esquema.text(" "),
      ]);
      ed.vista.dispatch(
        iniciarPasso(tr.setSelection(TextSelection.create(tr.doc, de + 2))),
      );
      ed.vista.focus();
    };
    // Depois do "#" vêm os títulos da nota escolhida e, escrevendo, o texto dela. Sem nome antes dele, os desta nota.
    const corte = incorporar ? -1 : g.consulta.indexOf("#"),
      comEsseNome = [...itens.values()].some((i) => permitida(i) && pontos(i));
    if (corte >= 0 && !comEsseNome) {
      const escrito = normalizar(g.consulta.slice(0, corte)).trim(),
        busca = normalizar(g.consulta.slice(corte + 1)).trim(),
        [alvo] = escrito
          ? [...itens.values()]
              .filter(
                (i) =>
                  (i.tipo === "nota" ||
                    (i.tipo === "pdf" && /^\d*$/.test(busca))) &&
                  pontos(i, escrito),
              )
              .sort(
                (a, b) =>
                  pontos(b, escrito) - pontos(a, escrito) ||
                  b.alterado.localeCompare(a.alterado),
              )
          : [itens.get(ed.id)!];
      if (!alvo) return [];
      const paginas =
        alvo.tipo === "pdf" &&
        contarPaginas(alvo.conteudo.arquivo, () => menus.mudar({}));
      if (alvo.tipo === "pdf")
        return Number(busca) && Number(busca) <= (paginas || 0)
          ? [
              {
                chave: busca,
                nome: rotuloDoLink({ id: alvo.id, trecho: busca }),
                fazer: () => ligarA(alvo.id, String(Number(busca))),
              },
            ]
          : [];
      return trechosParaLigar(
        alvo.id,
        alvo.id === ed.id ? ed.vista.state.doc : undefined,
      )
        .filter(
          (x) =>
            !(alvo.id === ed.id && x.de <= de && x.ate >= ate) &&
            (busca ? normalizar(x.texto).includes(busca) : x.nivel),
        )
        .sort((a, b) =>
          busca ? Number(!!b.nivel) - Number(!!a.nivel) : a.de - b.de,
        )
        .slice(0, 12)
        .map((x) => ({
          chave: String(x.de),
          nome: x.texto.length > 70 ? `${x.texto.slice(0, 70)}…` : x.texto,
          dica: x.nivel ? "#".repeat(x.nivel) : undefined,
          fazer: () => ligarA(alvo.id, ancorarTrecho(alvo.id, x.de, x.ate)),
        }));
    }
    const achadas: Opcao[] = [...itens.values()]
      .filter((i) => permitida(i) && (!q || pontos(i)))
      .sort(
        (a, b) =>
          (q ? pontos(b) - pontos(a) : 0) ||
          b.alterado.localeCompare(a.alterado),
      )
      .slice(0, 8)
      .map((i) => ({
        chave: i.id,
        nome: i.titulo,
        dica:
          !ehPagina(i) || i.tipo === "pdf"
            ? NOME_TIPO[i.tipo]
            : estudo().id in lugares(i)
              ? undefined
              : descreverLugar(i),
        fazer: usar(i.id),
      }));
    if (
      q &&
      ![...itens.values()].some(
        (i) => i.tipo === "nota" && normalizar(i.titulo) === q,
      )
    )
      achadas.push({
        chave: "nova",
        nome: t("Criar a nota “{0}”", g.consulta.trim()),
        fazer: () =>
          usar(
            criar("nota", g.consulta.trim(), notaVazia(g.consulta.trim())).id,
          )(),
      });
    return achadas;
  };
  const opcoes = achar();
  useAoMudar(`${g?.tipo} ${g?.consulta}`, () => setAtual(0));
  const executar = (o?: Opcao) => {
    menus.mudar({ sugestao: null });
    o?.fazer();
  };
  // Quem lê as teclas é o editor, que conhece só a sugestão aberta.
  useLayoutEffect(() => {
    const aberta = menus.ler().sugestao;
    if (!aberta) return;
    aberta.tecla = (e) => {
      if (!opcoes.length) return false;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        setAtual(
          (i) =>
            (i + (e.key === "ArrowDown" ? 1 : opcoes.length - 1)) %
            opcoes.length,
        );
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        executar(opcoes[Math.min(atual, opcoes.length - 1)]);
        return true;
      }
      return false;
    };
  });
  useLayoutEffect(() => {
    lista.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [atual]);
  if (
    !g ||
    !ed ||
    !opcoes.length ||
    ed.vista.isDestroyed ||
    g.de > ed.vista.state.doc.content.size
  )
    return null;
  const c = ed.vista.coordsAtPos(g.de),
    alto = Math.min(320, opcoes.length * 32 + 10),
    acima = c.bottom + alto + 12 > innerHeight;
  return (
    <div
      className="flutuante sugestoes"
      ref={lista}
      role="listbox"
      aria-label={t("Sugestões")}
      style={{
        left: Math.min(c.left, innerWidth - 330),
        ...(acima
          ? { bottom: innerHeight - c.top + 6 }
          : { top: c.bottom + 6 }),
      }}
      onMouseDown={manterFoco}
    >
      {opcoes.map((o, i) => (
        <div
          key={o.chave}
          role="option"
          aria-selected={i === atual}
          onMouseMove={() => setAtual(i)}
          onClick={() => executar(o)}
        >
          <span className="com-icone">
            <IconeDaOpcao
              nome={/^\d{4}-\d\d-\d\d$/.test(o.chave) ? t("Data") : o.nome}
            />
            {o.nome}
          </span>
          {o.dica && <kbd>{o.dica}</kbd>}
        </div>
      ))}
    </div>
  );
}

/** Numa linha vazia, a fórmula fica sozinha. No meio de um texto, entra na frase. */
export function inserirFormula(
  ed: EditorVivo,
  preparar?: (tr: Transaction) => void,
) {
  const { tr } = ed.vista.state;
  preparar?.(tr);
  const { $from } = tr.selection;
  if (
    !$from.parent.content.size ||
    !$from.parent.type.contentMatch.matchType(n.formula)
  ) {
    const novo = n.equacao.create();
    ed.inserirBloco(novo, { preparar });
    return abrirCampoDe(novo);
  }
  const novo = n.formula.create();
  ed.vista.dispatch(iniciarPasso(tr.replaceSelectionWith(novo, false)));
  abrirCampoDe(novo);
}

// ---------- barra ----------
export const FERRAMENTAS: {
  nome: Ferramenta;
  texto: string;
  atalho?: string;
}[] = [
  { nome: "escrever", texto: t("Selecionar"), atalho: "Esc" },
  { nome: "caneta", texto: t("Caneta"), atalho: "Alt+C" },
  { nome: "marca", texto: t("Marca-texto"), atalho: "Alt+M" },
  { nome: "linha", texto: t("Linha") },
  { nome: "seta", texto: t("Seta"), atalho: "Alt+S" },
  { nome: "retangulo", texto: t("Retângulo") },
  { nome: "elipse", texto: t("Elipse") },
  { nome: "texto", texto: t("Caixa de texto"), atalho: "Alt+X" },
  { nome: "borracha", texto: t("Borracha"), atalho: "Alt+B" },
];
export const alternarGravacao = () => {
  if (som.ler().gravando) return pararGravacao();
  const { editor } = foco.ler();
  if (editor && !editor.vista.isDestroyed) void editor.gravar();
  else avisarUsuario(t("Clique antes no ponto da nota em que quer gravar."));
};
/** Um quadro tem as ferramentas dele, e numa pasta ou num PDF não há onde desenhar. */
export const useSoQuadros = () =>
  useEstudo()
    .abertas.flatMap((id) => itens.get(id) ?? [])
    .every((i) => i.tipo !== "nota");
export function BarraDeFerramentas() {
  const { ferramenta, cor, corMarca } = ferramentaAtiva.useEstado(),
    { editor } = foco.useEstado(),
    s = som.useEstado(),
    { quadro } = menus.useEstado();
  const visivel = useVisivel(),
    { ferramentas } = preferencias.useEstado(),
    soQuadros = useSoQuadros();
  const selecao =
    editor && !editor.vista.isDestroyed ? editor.vista.state.selection : null;
  // As cores mostram a do que está escolhido; sem escolha, a da ferramenta.
  const doTraco =
      ferramenta === "escrever" && selecao instanceof SelecaoDeTracos
        ? selecao.tracos()[0]?.strokeColor
        : null,
    corAtual = doTraco ?? (ferramenta === "marca" ? corMarca : cor);
  const usar = (f: Ferramenta) => {
    if (
      f === "marca" &&
      editor &&
      selecao instanceof TextSelection &&
      !selecao.empty
    )
      return alternarRealce(editor, selecao.from, selecao.to, corMarca);
    escolherFerramenta(ferramenta === f ? "escrever" : f);
  };
  // Na tela cheia do Excalidraw ficam só os controles do som, para dar para parar uma gravação.
  if (quadro)
    return s.audio && itens.has(s.audio) ? (
      <div className="barras no-quadro" onMouseDown={manterFoco}>
        <Tocador audio={s.audio} semLigar parar />
      </div>
    ) : null;
  // Sem nenhuma ferramenta de desenho, o botão de selecionar não teria o que desligar.
  const desenho = FERRAMENTAS.filter(
      (f) => f.nome === "escrever" || visivel(f.nome),
    ),
    arquivos = visivel("gravar") || visivel("inserir"),
    temBarra =
      ferramentas &&
      !soQuadros &&
      (desenho.length > 1 || visivel("cores") || arquivos),
    // Um vídeo já tem os controles dele, na nota ou no canto.
    temSom =
      (ferramentas || soQuadros) &&
      !!s.audio &&
      itens.has(s.audio) &&
      itens.get(s.audio)!.tipo !== "video";
  if (!temBarra && !temSom) return null;
  return (
    <div
      className="barras"
      onMouseDown={manterFoco}
      onContextMenu={menuDaBarra("ferramentas")}
    >
      {temBarra && (
        <div
          className="barra"
          role="toolbar"
          aria-label={t("Ferramentas da página")}
        >
          {desenho.length > 1 && (
            <div className="grupo">
              {desenho.map((f) => (
                <button
                  key={f.nome}
                  type="button"
                  aria-pressed={ferramenta === f.nome}
                  aria-label={f.texto}
                  title={f.atalho ? `${f.texto} (${f.atalho})` : f.texto}
                  onClick={() => usar(f.nome)}
                >
                  <Icone nome={f.nome} />
                </button>
              ))}
            </div>
          )}
          {visivel("cores") && (
            <div className="grupo cores">
              {CORES.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  aria-pressed={corAtual === c.hex}
                  aria-label={c.nome}
                  title={c.nome}
                  onClick={() => aplicarCor(editor, c.hex)}
                >
                  <span style={{ background: corNaTela(c.hex) }} />
                </button>
              ))}
            </div>
          )}
          {arquivos && (
            <div className="grupo">
              {visivel("gravar") && (
                <button
                  type="button"
                  data-nome={s.gravando ? t("Parar") : t("Gravar")}
                  className={`gravar${s.gravando ? " ligado" : ""}`}
                  aria-pressed={s.gravando}
                  aria-label={
                    s.gravando ? t("Parar gravação") : t("Gravar áudio")
                  }
                  title={
                    s.gravando
                      ? comTecla(t("Parar gravação (Alt+G)"))
                      : comTecla(t("Gravar áudio (Alt+G)"))
                  }
                  onClick={alternarGravacao}
                >
                  <Icone nome={s.gravando ? "parar" : "gravar"} />
                </button>
              )}
              {visivel("inserir") && (
                <button
                  type="button"
                  aria-label={t("Inserir áudio ou imagem")}
                  title={t("Inserir áudio ou imagem")}
                  onClick={() => {
                    if (editor)
                      escolherArquivos((f) => editor.inserirArquivos(f));
                    else
                      avisarUsuario(
                        t(
                          "Clique antes no ponto da nota em que quer inserir o arquivo.",
                        ),
                      );
                  }}
                >
                  <Icone nome="arquivo" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {temSom && (
        <Tocador
          audio={s.audio!}
          semLigar={soQuadros}
          parar={!temBarra || !visivel("gravar")}
        />
      )}
    </div>
  );
}
