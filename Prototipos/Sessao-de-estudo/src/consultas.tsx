// As listas que se atualizam sozinhas dentro de uma página: notas, favoritos, tarefas, gravações e o próximo passo.
import { t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import {
  acoes,
  lerArrastado,
  definirArrastado,
  idsArrastados,
  iniciarArraste,
} from "./acoes";
import {
  criar,
  estudo,
  estudosEmOrdem,
  iconeDaPasta,
  iconeDoItem,
  itens,
  lugares,
  mudarEstudo,
  nomeDaPasta,
  notaVazia,
  paiDaPasta,
  pastasDe,
  caminhoPorExtenso,
  formatarQuando,
  usadoEm,
  useEstudo,
  useItem,
  useLista,
  useVersaoTexto,
  type Consulta,
  type Estudo,
  type Item,
  type Tarefa,
} from "./acervo";
import { destinoDaNotaNova } from "./biblioteca";
import { distancia } from "./blocos";
import { hoje, rotuloDoDia } from "./datas";
import { criarNotaNaPasta } from "./modelos";
import { Campo, definirPropriedades } from "./propriedades";
import {
  camposDe,
  chaveDaTarefa,
  fonteDe,
  gravacoesDe,
  limiteDe,
  notasDe,
  pendentesDe,
  tituloDe,
  type Fonte,
} from "./consulta";
import { coresDe } from "./cores";
import type { EditorVivo } from "./editor";
import { SimboloDoEspaco } from "./espacos";
import { definirDestino } from "./previa-do-arraste";
import { Icone } from "./icones";
import { menus } from "./menus";
import { Miniatura, OndaEmMiniatura } from "./miniatura";
import { Deslizar } from "./animacoes";
import { foco } from "./pagina";
import { favoritar, moverParaFavoritos, moverNotas } from "./pastas";
import { alternar, duracaoDe, formatarTempo, som } from "./som";
import { marcarTarefa, ondeAparece, iniciarPasso } from "./documentos";

/** O próximo passo aparece na barra lateral e nas páginas. Um acompanha o outro sem interromper quem digita. */
export function Proximo({ grande, de }: { grande?: boolean; de?: Estudo }) {
  const atual = useEstudo(),
    e = de ?? atual,
    campo = useRef<HTMLTextAreaElement>(null);
  const crescer = () => {
    const c = campo.current;
    if (c) {
      c.style.height = "0";
      c.style.height = `${c.scrollHeight}px`;
    }
  };
  useEffect(() => {
    const c = campo.current!;
    if (document.activeElement !== c && c.value !== e.proximo)
      c.value = e.proximo;
    crescer();
  }, [e.id, e.proximo]);
  useEffect(() => {
    const o = new ResizeObserver(crescer);
    o.observe(campo.current!.parentElement!);
    return () => o.disconnect();
  }, []);
  return (
    <label className={`proximo${grande ? " grande" : ""}`}>
      <span>{t("Próximo passo")}</span>
      <textarea
        key={e.id}
        ref={campo}
        rows={1}
        defaultValue={e.proximo}
        placeholder={t("Adicionar")}
        spellCheck={false}
        onChange={(ev) => {
          crescer();
          mudarEstudo(
            { proximo: ev.target.value.replace(/\n/g, " ") },
            true,
            e.id,
          );
        }}
        onBlur={() => mudarEstudo({}, false, e.id)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" || ev.key === "Escape") {
            ev.preventDefault();
            ev.currentTarget.blur();
            foco.ler().editor?.vista.focus();
          }
        }}
      />
    </label>
  );
}

const manterFoco = (ev: React.MouseEvent) => ev.preventDefault();
/** O painel onde está o que se clicou. O que abre toma o lugar dele, e não o do painel ao lado. */
const painelDe = (el: Element) =>
  el.closest<HTMLElement>("[data-painel]")?.dataset.painel;
const abrir = (ev: React.MouseEvent, id: string, pos?: number) =>
  acoes.abrir(id, {
    como: ev.ctrlKey
      ? "aba"
      : ev.altKey
        ? "espiar"
        : ev.shiftKey
          ? "lado"
          : "aqui",
    origem: painelDe(ev.currentTarget),
    pos,
  });
const abrirMenu =
  (
    o:
      | { id: string; tirar?: () => void }
      | { parte: string; tirar?: () => void },
  ) =>
  (ev: React.MouseEvent) => {
    if (ev.shiftKey) return;
    ev.preventDefault();
    ev.stopPropagation();
    menus.mudar({ lista: { ...o, x: ev.clientX, y: ev.clientY } });
  };
/** O que uma nota numa lista aceita: clicar, abrir ao lado ou em outra aba, arrastar e o botão direito. */
const propsDaNota = (
  i: Item,
  de: string,
  tirar: (id: string) => void,
  aoLevar?: (id: string | null) => void,
) => ({
  draggable: true,
  onDragStart: (ev: React.DragEvent) => {
    iniciarArraste(
      ev,
      { tipo: "item", id: i.id, de },
      i.titulo || t("Sem título"),
    );
    aoLevar?.(i.id);
  },
  onDragEnd: () => {
    definirArrastado(null);
    aoLevar?.(null);
  },
  onClick: (ev: React.MouseEvent) => abrir(ev, i.id),
  onMouseDown: (ev: React.MouseEvent) => {
    if (ev.button === 1) ev.preventDefault();
  },
  onAuxClick: (ev: React.MouseEvent) => {
    if (ev.button === 1) acoes.abrir(i.id, { como: "aba" });
  },
  onContextMenu: abrirMenu({ id: i.id, tirar: () => tirar(i.id) }),
  onKeyDown: (ev: React.KeyboardEvent) => {
    if (ev.key === "Delete") {
      ev.preventDefault();
      ev.stopPropagation();
      tirar(i.id);
    }
  },
});

export function VistaDaConsulta({
  c,
  editor,
  aoOpcoes,
  aoMudar,
}: {
  c: Consulta;
  editor: EditorVivo;
  aoOpcoes: (b: HTMLElement) => void;
  aoMudar: (m: Partial<Consulta>) => void;
}) {
  useEstudo();
  useLista();
  useVersaoTexto();
  useItem(editor.id);
  const [escolhida, escolher] = useState<string | null>(null),
    [recebe, setRecebe] = useState<string | null>(null),
    f = fonteDe(c, editor.id);
  if (!f)
    return <p className="ausente">{t("O espaço desta lista foi excluído.")}</p>;
  const { e } = f,
    cores = coresDe(e.id),
    corDe = (i: Item) => cores.get(lugares(i)[e.id] ?? "") ?? "";
  const opcoes = (
    <button
      type="button"
      className="opcoes clicavel"
      tabIndex={-1}
      aria-label={t("Opções da lista")}
      title={t("Opções")}
      onMouseDown={manterFoco}
      onClick={(ev) => aoOpcoes(ev.currentTarget)}
    >
      <Icone nome="ajustes" tamanho={16} />
    </button>
  );
  if (c.mostra === "proximo")
    return (
      <div className="dentro">
        {opcoes}
        <Proximo grande de={e} />
      </div>
    );
  const pastas =
      c.mostra === "notas" && c.filtros
        ? pastasDe(e.id).filter(
            (p) =>
              p !== f.pasta &&
              !c.fora?.includes(`pasta:${p}`) &&
              paiDaPasta(p) === (f.pasta ?? ""),
          )
        : [],
    pasta = escolhida !== null && pastas.includes(escolhida) ? escolhida : null;
  const alvo: Fonte = pasta === null ? f : { e, pasta },
    titulo = tituloDe(c, editor.id);
  /** Soltar uma nota num filtro a leva para a pasta dele. */
  const deSoltar = (p: string) => {
    const notasRecebidas = () =>
      e.id === estudo().id
        ? idsArrastados(lerArrastado()).filter((id) => {
            const i = itens.get(id);
            return i?.tipo === "nota" && lugares(i)[e.id] !== p;
          })
        : [];
    return {
      "data-recebe": "",
      onDragOver: (ev: React.DragEvent) => {
        if (!notasRecebidas().length) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.dataTransfer.dropEffect = "move";
        setRecebe(p);
      },
      onDragLeave: (ev: React.DragEvent) => {
        if (!ev.currentTarget.contains(ev.relatedTarget as Node | null))
          setRecebe(null);
      },
      onDrop: (ev: React.DragEvent) => {
        const ids = notasRecebidas(),
          b = ev.currentTarget;
        setRecebe(null);
        if (!ids.length) return;
        ev.preventDefault();
        ev.stopPropagation();
        definirArrastado(null);
        moverNotas(ids, p);
        definirDestino(() => b);
      },
    };
  };
  /** Uma pasta escolhida nos filtros mostra o que há nela, mesmo numa lista arrumada à mão. */
  const cDaqui: Consulta =
    pasta !== null && c.so ? { ...c, so: false, ordem: "alterada" } : c;
  const visiveis = () =>
    notasDe(c, editor.id, f)
      .slice(0, limiteDe(c) || undefined)
      .map((i) => i.id);
  /** Tira só desta lista. As outras notas ficam como estão, sem que uma nova tome o lugar. */
  const tirar = (id: string) => {
    if (c.mostra === "favoritos" && e.id === estudo().id) favoritar(id);
    else
      aoMudar({
        fora: [...(c.fora ?? []), id],
        ...(c.mostra === "notas"
          ? {
              ordem: "manual",
              so: true,
              sequencia: visiveis().filter((x) => x !== id),
            }
          : {}),
      });
    editor.vista.focus();
  };
  /** Notas postas num lugar da lista, vindas dela mesma ou de fora. */
  const posicionar = (ids: string[], resto: string[], lugar: number) => {
    if (c.mostra === "favoritos")
      return moverParaFavoritos(
        ids,
        resto.length
          ? { de: resto[lugar ? lugar - 1 : 0], depois: lugar > 0 }
          : undefined,
      );
    if (pasta === null)
      return aoMudar({
        ordem: "manual",
        so: true,
        sequencia: resto.toSpliced(lugar, 0, ...ids),
        fora: c.fora?.filter((x) => !ids.includes(x)) ?? null,
      });
    const ordem = notasDe(c, editor.id, f)
      .map((i) => i.id)
      .filter((x) => !ids.includes(x));
    aoMudar({
      ordem: "manual",
      sequencia: ordem.toSpliced(
        resto.length
          ? ordem.indexOf(resto[lugar ? lugar - 1 : 0]) + (lugar ? 1 : 0)
          : 0,
        0,
        ...ids,
      ),
    });
  };
  const podePor =
    c.mostra === "favoritos" ? e.id === estudo().id : pasta === null || !c.so;
  const nova = () => {
    const abrir = (id: string) => {
      if (c.so && pasta === null)
        aoMudar({ sequencia: [id, ...(c.sequencia ?? [])] });
      acoes.abrir(id, { como: destinoDaNotaNova() });
    };
    if (e.id === estudo().id) criarNotaNaPasta(alvo.pasta ?? "", abrir);
    else
      abrir(
        criar("nota", t("Sem título"), notaVazia(), {
          [e.id]: alvo.pasta ?? "",
        }).id,
      );
  };
  return (
    <>
      <header>
        {pastas.length ? (
          <div className="filtros" role="group" aria-label={t("Pastas")}>
            <button
              type="button"
              className="clicavel"
              tabIndex={-1}
              aria-pressed={pasta === null}
              onMouseDown={manterFoco}
              onClick={() => escolher(null)}
            >
              {titulo}
            </button>
            {pastas.map((p) => (
              <button
                key={p}
                type="button"
                className={`clicavel${recebe === p ? " recebe" : ""}`}
                tabIndex={-1}
                {...deSoltar(p)}
                data-pasta={cores.get(p)}
                aria-pressed={pasta === p}
                onMouseDown={manterFoco}
                onClick={() => escolher(p)}
                onContextMenu={
                  e.id === estudo().id
                    ? abrirMenu({
                        parte: p,
                        tirar: () => {
                          if (pasta === p) escolher(null);
                          aoMudar({ fora: [...(c.fora ?? []), `pasta:${p}`] });
                          editor.vista.focus();
                        },
                      })
                    : undefined
                }
              >
                <Icone nome={iconeDaPasta(p, e)} tamanho={15} />
                {nomeDaPasta(p)}
                <small>
                  {
                    notasDe({ ...c, mostra: "notas" }, editor.id, {
                      e,
                      pasta: p,
                    }).length
                  }
                </small>
              </button>
            ))}
          </div>
        ) : (
          <h2>{titulo}</h2>
        )}
        {c.espaco !== null && (
          <span className="de-espaco">
            <SimboloDoEspaco e={e} tamanho={20} />
            {e.nome}
          </span>
        )}
        <span className="vao" />
        {opcoes}
        {c.mostra === "notas" && (
          <button
            type="button"
            className="nova clicavel"
            tabIndex={-1}
            onMouseDown={manterFoco}
            onClick={nova}
          >
            <Icone nome="notaNova" tamanho={16} />
            {t("Nova nota")}
          </button>
        )}
      </header>
      {c.mostra === "tarefas" ? (
        <Tarefas c={c} f={alvo} nota={editor.id} corDe={corDe} tirar={tirar} />
      ) : c.mostra === "gravacoes" ? (
        <Gravacoes c={c} f={alvo} nota={editor.id} tirar={tirar} />
      ) : (
        <Notas
          c={cDaqui}
          f={alvo}
          nota={editor.id}
          corDe={corDe}
          aoMudar={aoMudar}
          tudo={pasta !== null}
          tirar={tirar}
          aoPor={podePor ? posicionar : undefined}
        />
      )}
    </>
  );
}

/** Numa pasta escolhida nos filtros aparecem todas, e não só as primeiras. */
function Notas({
  c,
  f,
  nota,
  corDe,
  tudo,
  tirar,
  aoPor,
  aoMudar,
}: {
  aoMudar: (m: Partial<Consulta>) => void;
  c: Consulta;
  f: Fonte;
  nota: string;
  corDe: (i: Item) => number | "";
  tudo: boolean;
  tirar: (id: string) => void;
  aoPor?: (ids: string[], resto: string[], lugar: number) => void;
}) {
  const caixa = useRef<HTMLUListElement>(null),
    [levada, setLevada] = useState<{
      ids: string[];
      para: number | null;
    } | null>(null);
  const certa = notasDe(c, nota, f).slice(
      0,
      tudo ? undefined : limiteDe(c) || undefined,
    ),
    onde = (i: Item) => {
      const p = lugares(i)[f.e.id];
      return p && p !== f.pasta ? nomeDaPasta(p) : "";
    };
  const para = levada?.para ?? null,
    resto = certa.filter((i) => !levada?.ids.includes(i.id));
  // Enquanto se arrasta, a lista já mostra como vai ficar.
  const lista =
    levada && para !== null
      ? resto.toSpliced(
          para,
          0,
          ...levada.ids.flatMap((id) => itens.get(id) ?? []),
        )
      : certa;
  const levar =
    aoPor &&
    ((id: string | null) => setLevada(id ? { ids: [id], para: null } : null));
  /** Notas que esta lista pode receber. Numa pasta escolhida nos filtros, só as que já estão nela. */
  const notasAceitas = () => {
    const ids = idsArrastados(lerArrastado());
    return aoPor &&
      ids.length &&
      ids.every(
        (id) =>
          id !== nota &&
          itens.get(id)?.tipo === "nota" &&
          (!tudo || certa.some((i) => i.id === id)),
      )
      ? ids
      : null;
  };
  // O que veio de fora e não foi solto aqui não deixa rastro.
  const haLevada = !!levada;
  useEffect(() => {
    if (!haLevada) return;
    const fim = () => setLevada(null);
    addEventListener("dragend", fim);
    return () => removeEventListener("dragend", fim);
  }, [haLevada]);
  /** O lugar da lista mais perto do mouse. As medidas são as da grade, e não as do cartão que ainda está deslizando. */
  const vaga = (ev: React.DragEvent) => {
    const ul = caixa.current;
    if (!ul?.children.length) return 0;
    const r = ul.getBoundingClientRect(),
      z = r.width / ul.offsetWidth || 1,
      x = (ev.clientX - r.left) / z,
      y = (ev.clientY - r.top) / z;
    const longe = (li: HTMLElement) =>
      Math.hypot(
        distancia(x, li.offsetLeft, li.offsetLeft + li.offsetWidth),
        distancia(y, li.offsetTop, li.offsetTop + li.offsetHeight),
      );
    return ([...ul.children] as HTMLElement[])
      .map(longe)
      .reduce((m, d, i, todas) => (d < todas[m] ? i : m), 0);
  };
  const propsDaLista = {
    "data-recebe": aoPor ? "" : undefined,
    onDragOver: (ev: React.DragEvent) => {
      const ids = notasAceitas();
      if (!ids) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.dataTransfer.dropEffect = "move";
      const v = Math.min(
        vaga(ev),
        certa.filter((i) => !ids.includes(i.id)).length,
      );
      if (v !== para) setLevada({ ids, para: v });
    },
    onDragLeave: (ev: React.DragEvent) => {
      if (levada && !ev.currentTarget.contains(ev.relatedTarget as Node | null))
        setLevada({ ids: levada.ids, para: null });
    },
    onDrop: (ev: React.DragEvent) => {
      const ids = notasAceitas();
      if (!ids) return;
      ev.preventDefault();
      ev.stopPropagation();
      definirArrastado(null);
      setLevada(null);
      if (para !== null && lista.some((i, k) => i !== certa[k]))
        aoPor!(
          ids,
          resto.map((i) => i.id),
          para,
        );
      definirDestino(() =>
        caixa.current?.querySelector(
          `[data-item="${CSS.escape(ids[0])}"] > button`,
        ),
      );
    },
  };
  if (!lista.length)
    return (
      <p className="nada" {...propsDaLista}>
        {c.mostra === "favoritos"
          ? t("Nenhum favorito")
          : c.so
            ? t("Arraste notas da barra lateral para cá.")
            : t("Nenhuma nota")}
      </p>
    );
  if (c.forma === "tabela")
    return (
      <Tabela
        lista={lista}
        c={c}
        onde={onde}
        corDe={corDe}
        deLinha={(i) => propsDaNota(i, nota, tirar)}
        aoMudar={aoMudar}
      />
    );
  if (c.forma === "lista")
    return (
      <Deslizar dentro={caixa} itens=":scope > li">
        <ul ref={caixa} className="linhas" {...propsDaLista}>
          {lista.map((i) => (
            <li key={i.id} data-item={i.id} data-pasta={corDe(i)}>
              <button
                type="button"
                className="clicavel"
                {...propsDaNota(i, nota, tirar, levar)}
              >
                <Icone nome={iconeDoItem(i)} tamanho={16} />
                <strong>{i.titulo || t("Sem título")}</strong>
                <em>{onde(i)}</em>
                <small>
                  {formatarQuando(c.ordem === "criada" ? i.criado : i.alterado)}
                </small>
              </button>
            </li>
          ))}
        </ul>
      </Deslizar>
    );
  return (
    <Deslizar dentro={caixa} itens=":scope > li" tamanho>
      <ul
        className={`cartoes${!tudo && lista.length > 4 ? " com-destaque" : ""}`}
        ref={caixa}
        {...propsDaLista}
      >
        {lista.map((i) => (
          <li key={i.id} data-item={i.id} data-pasta={corDe(i)}>
            <button
              type="button"
              className="clicavel"
              {...propsDaNota(i, nota, tirar, levar)}
            >
              <Miniatura conteudo={i.conteudo} />
              <span className="legenda">
                <strong>
                  {i.icone && <Icone nome={i.icone} tamanho={16} />}
                  {i.titulo || t("Sem título")}
                </strong>
                <small>
                  {onde(i) && (
                    <em>
                      <Icone
                        nome={iconeDaPasta(lugares(i)[f.e.id] ?? "", f.e)}
                        tamanho={14}
                      />
                      <span>{onde(i)}</span>
                    </em>
                  )}
                  {formatarQuando(c.ordem === "criada" ? i.criado : i.alterado)}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Deslizar>
  );
}

/** Uma linha por nota e uma coluna por propriedade. Clicar no nome da coluna ordena por ela, e cada célula se edita ali mesmo. */
function Tabela({
  lista,
  c,
  onde,
  corDe,
  deLinha,
  aoMudar,
}: {
  lista: Item[];
  c: Consulta;
  onde: (i: Item) => string;
  corDe: (i: Item) => number | "";
  deLinha: (i: Item) => object;
  aoMudar: (m: Partial<Consulta>) => void;
}) {
  const campos = camposDe(c, lista),
    por = c.porCampo;
  const ordenar = (campo: string) =>
    aoMudar({
      porCampo:
        por?.campo !== campo
          ? { campo, desce: false }
          : por.desce
            ? null
            : { campo, desce: true },
    });
  return (
    <div className="tabela-de-notas dentro">
      <table>
        <thead>
          <tr>
            <th>{t("Nota")}</th>
            {campos.map((k) => (
              <th
                key={k}
                aria-sort={
                  por?.campo === k
                    ? por.desce
                      ? "descending"
                      : "ascending"
                    : undefined
                }
              >
                <button
                  type="button"
                  onMouseDown={manterFoco}
                  onClick={() => ordenar(k)}
                >
                  {k}
                  {por?.campo === k && (
                    <Icone nome={por.desce ? "baixo" : "cima"} tamanho={13} />
                  )}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lista.map((i) => (
            <tr key={i.id} data-pasta={corDe(i)}>
              <td>
                <button
                  type="button"
                  className="clicavel"
                  data-previa={i.id}
                  {...deLinha(i)}
                >
                  <Icone nome={iconeDoItem(i)} tamanho={16} />
                  <span>{i.titulo || t("Sem título")}</span>
                  {onde(i) && <small>{onde(i)}</small>}
                </button>
              </td>
              {campos.map((k) => (
                <td key={k}>
                  <Campo
                    nome={k}
                    valor={i.propriedades?.[k] ?? ""}
                    aoMudar={(v) => {
                      if (v !== "" || i.propriedades?.[k] !== undefined)
                        definirPropriedades(i.id, {
                          ...itens.get(i.id)?.propriedades,
                          [k]: v,
                        });
                    }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** As tarefas de todas as notas numa lista só, pela data. */
function TarefasPorDia({
  grupos,
  corDe,
  marcar,
  limite,
}: {
  grupos: { i: Item; tarefas: Tarefa[] }[];
  corDe: (i: Item) => number | "";
  marcar: (i: Item, t: Tarefa) => void;
  limite: number;
}) {
  const todas = grupos
      .flatMap(({ i, tarefas }) => tarefas.map((x) => ({ i, x })))
      .sort((a, b) => (a.x.dia ?? "9").localeCompare(b.x.dia ?? "9"))
      .slice(0, limite),
    hojeE = hoje();
  const quando = (x: Tarefa) =>
      !x.dia
        ? t("Sem data")
        : x.dia < hojeE
          ? t("Atrasadas")
          : rotuloDoDia(x.dia),
    nomes = [...new Set(todas.map(({ x }) => quando(x)))];
  return (
    <>
      {nomes.map((nome) => (
        <section
          key={nome}
          className={nome === t("Atrasadas") ? "atrasadas" : ""}
        >
          <h3>{nome}</h3>
          <ul>
            {todas
              .filter(({ x }) => quando(x) === nome)
              .map(({ i, x }) => (
                <LinhaDeTarefa
                  key={chaveDaTarefa(i, x)}
                  i={i}
                  x={x}
                  cor={corDe(i)}
                  marcar={marcar}
                  daNota
                />
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
function LinhaDeTarefa({
  i,
  x,
  cor,
  marcar,
  daNota,
}: {
  i: Item;
  x: Tarefa;
  cor: number | "";
  marcar: (i: Item, t: Tarefa) => void;
  daNota?: boolean;
}) {
  const chave = chaveDaTarefa(i, x),
    atrasada = !x.feita && !!x.dia && x.dia < hoje();
  return (
    <li data-chave={chave} data-pasta={cor} className={x.feita ? "feita" : ""}>
      <button
        type="button"
        role="checkbox"
        className="caixinha clicavel"
        aria-checked={x.feita}
        aria-label={x.texto}
        onMouseDown={manterFoco}
        onClick={() => marcar(i, x)}
      >
        {x.feita && <Icone nome="feito" tamanho={13} />}
      </button>
      <button
        type="button"
        className="clicavel"
        onMouseDown={manterFoco}
        onClick={(ev) => abrir(ev, i.id, x.pos)}
      >
        {x.texto}
      </button>
      {daNota ? (
        <small className={atrasada ? "passou" : ""}>
          {atrasada && `${rotuloDoDia(x.dia!)} · `}
          {i.titulo}
        </small>
      ) : (
        x.dia && (
          <small className={atrasada ? "passou" : ""}>
            {rotuloDoDia(x.dia)}
          </small>
        )
      )}
    </li>
  );
}
function Tarefas({
  c,
  f,
  nota,
  corDe,
  tirar,
}: {
  c: Consulta;
  f: Fonte;
  nota: string;
  corDe: (i: Item) => number | "";
  tirar: (id: string) => void;
}) {
  const caixa = useRef<HTMLDivElement>(null),
    [recentes, setRecentes] = useState<ReadonlySet<string>>(new Set()),
    [todas, setTodas] = useState(false),
    relogios = useRef<number[]>([]);
  useEffect(() => () => relogios.current.forEach(clearTimeout), []);
  const grupos = pendentesDe(c, nota, f, recentes),
    total = grupos.reduce((t, g) => t + g.tarefas.length, 0),
    limite = todas || !c.quantas ? Infinity : c.quantas;
  if (!total) return <p className="nada">{t("Nenhuma tarefa pendente")}</p>;
  const marcar = (i: Item, t: (typeof grupos)[number]["tarefas"][number]) => {
    const chave = chaveDaTarefa(i, t),
      semAtual = (s: ReadonlySet<string>) =>
        new Set([...s].filter((x) => x !== chave));
    if (!t.feita) {
      setRecentes((s) => new Set([...s, chave]));
      relogios.current.push(
        window.setTimeout(() => setRecentes(semAtual), 2500),
      );
    } else setRecentes(semAtual);
    marcarTarefa(i.id, t, !t.feita);
  };
  let resta = limite;
  return (
    <>
      <Deslizar dentro={caixa} itens="li, .da-nota">
        <div ref={caixa} className="tarefas">
          {c.ordem === "dia" ? (
            <TarefasPorDia
              grupos={grupos}
              corDe={corDe}
              marcar={marcar}
              limite={limite}
            />
          ) : (
            grupos.map(({ i, tarefas }) => {
              const aqui = tarefas.slice(0, Math.max(0, resta));
              resta -= aqui.length;
              return (
                aqui.length > 0 && (
                  <section key={i.id} data-pasta={corDe(i)}>
                    <button
                      type="button"
                      className="da-nota clicavel"
                      data-chave={i.id}
                      {...propsDaNota(i, nota, tirar)}
                    >
                      {i.titulo || t("Sem título")}
                    </button>
                    <ul>
                      {aqui.map((x) => (
                        <LinhaDeTarefa
                          key={chaveDaTarefa(i, x)}
                          i={i}
                          x={x}
                          cor=""
                          marcar={marcar}
                        />
                      ))}
                    </ul>
                  </section>
                )
              );
            })
          )}
        </div>
      </Deslizar>
      {total > limite && (
        <button
          type="button"
          className="mostrar-mais clicavel"
          onMouseDown={manterFoco}
          onClick={() => setTodas(true)}
        >
          {t("Mostrar todas ({0})", total)}
        </button>
      )}
    </>
  );
}

function Gravacoes({
  c,
  f,
  nota: pagina,
  tirar,
}: {
  c: Consulta;
  f: Fonte;
  nota: string;
  tirar: (id: string) => void;
}) {
  const s = som.useEstado(),
    cores = coresDe(f.e.id),
    lista = gravacoesDe(f, c.fora).slice(0, c.quantas || undefined);
  if (!lista.length) return <p className="nada">{t("Nenhuma gravação")}</p>;
  return (
    <ul className="gravacoes">
      {lista.map((a) => {
        const toca = s.tocando && s.audio === a.id,
          nota =
            usadoEm(a.id).find((n) => f.e.id in lugares(n)) ?? usadoEm(a.id)[0];
        return (
          <li
            key={a.id}
            data-pasta={(nota && cores.get(lugares(nota)[f.e.id] ?? "")) ?? ""}
            className={toca ? "tocando" : ""}
            draggable
            onDragStart={(ev) =>
              iniciarArraste(
                ev,
                { tipo: "item", id: a.id, de: pagina },
                a.titulo,
              )
            }
            onDragEnd={() => definirArrastado(null)}
            onContextMenu={abrirMenu({ id: a.id, tirar: () => tirar(a.id) })}
          >
            <button
              type="button"
              className="redondo clicavel"
              aria-label={`${toca ? t("Pausar") : t("Reproduzir")} “${a.titulo}”`}
              title={toca ? t("Pausar") : t("Reproduzir")}
              onMouseDown={manterFoco}
              onClick={() => void alternar(a.id)}
            >
              <Icone nome={toca ? "pausar" : "tocar"} tamanho={15} />
            </button>
            <button
              type="button"
              className="qual clicavel"
              title={nota ? t("Ir para “{0}”", nota.titulo) : undefined}
              onMouseDown={manterFoco}
              onClick={(ev) =>
                nota && abrir(ev, nota.id, ondeAparece(nota.id, a.id))
              }
            >
              <strong>{a.titulo}</strong>
              <small>{nota?.titulo}</small>
            </button>
            <OndaEmMiniatura id={a.id} barras={54} />
            <small>{formatarTempo(duracaoDe(a.id))}</small>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- opções ----------
const TIPOS_DE_CONSULTA: [Consulta["mostra"], string][] = [
  ["notas", t("Notas")],
  ["favoritos", t("Favoritos")],
  ["tarefas", t("Tarefas pendentes")],
  ["gravacoes", t("Gravações")],
  ["proximo", t("Próximo passo")],
];
/** Ficam no menu do bloco e valem na hora, para se ver o resultado enquanto se escolhe. */
export function OpcoesDaConsulta({ ed, pos }: { ed: EditorVivo; pos: number }) {
  foco.useEstado();
  useLista();
  const no = ed.vista.isDestroyed ? null : ed.vista.state.doc.nodeAt(pos);
  if (no?.type.name !== "consulta") return null;
  const c = no.attrs as unknown as Consulta,
    f = fonteDe(c, ed.id),
    casa = fonteDe({ ...c, espaco: null }, ed.id)!.e,
    minha = lugares(itens.get(ed.id)!)[casa.id],
    outros = estudosEmOrdem().filter((e) => e.id !== casa.id);
  const mudar = (x: Partial<Consulta>) => {
    const { tr } = ed.vista.state;
    for (const [k, v] of Object.entries(x)) tr.setNodeAttribute(pos, k, v);
    ed.vista.dispatch(iniciarPasso(tr));
  };
  /** Outra escolha do que mostrar desfaz a arrumação à mão. */
  const automatica: Partial<Consulta> = {
    so: false,
    fora: null,
    ...(c.so ? { ordem: "alterada" } : {}),
  };
  const escolha = <T extends string>(
    nome: string,
    valor: T,
    lista: [T, string][],
    aoMudar: (v: T) => void,
  ) => (
    <label>
      <span>{nome}</span>
      <span className="selecionar">
        <select value={valor} onChange={(ev) => aoMudar(ev.target.value as T)}>
          {lista.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <Icone nome="baixo" tamanho={14} />
      </span>
    </label>
  );
  const opcoesDoEspaco = (e: Estudo) => (
    <optgroup key={e.id} label={e.nome}>
      <option value={JSON.stringify([e === casa ? null : e.id, null])}>
        {t("Todo o espaço")}
      </option>
      {pastasDe(e.id).map((p) => (
        <option key={p} value={JSON.stringify([e === casa ? null : e.id, p])}>
          {caminhoPorExtenso(p)}
        </option>
      ))}
    </optgroup>
  );
  return (
    <div
      className="opcoes-da-consulta"
      onKeyDown={(ev) => {
        if (ev.key !== "Escape") ev.stopPropagation();
      }}
    >
      {escolha(t("Mostrar"), c.mostra, TIPOS_DE_CONSULTA, (mostra) =>
        mudar({ mostra, ...automatica }),
      )}
      {c.mostra === "proximo" ? (
        outros.length > 0 &&
        escolha(
          t("De"),
          c.espaco ?? "",
          [
            ["", casa.nome],
            ...outros.map((e): [string, string] => [e.id, e.nome]),
          ],
          (v) => mudar({ espaco: v || null }),
        )
      ) : (
        <label>
          <span>{t("De")}</span>
          <span className="selecionar">
            <select
              value={JSON.stringify([c.espaco, c.pasta])}
              onChange={(ev) => {
                const [espaco, pasta] = JSON.parse(ev.target.value);
                mudar({ espaco, pasta, ...automatica });
              }}
            >
              {(minha || c.pasta === ".") && (
                <option value={JSON.stringify([null, "."])}>
                  {t("Pasta desta página")}
                </option>
              )}
              {c.pasta &&
                c.pasta !== "." &&
                !pastasDe(c.espaco ?? casa.id).includes(c.pasta) && (
                  <option value={JSON.stringify([c.espaco, c.pasta])}>
                    {t("{0} (não existe)", c.pasta)}
                  </option>
                )}
              {opcoesDoEspaco(casa)}
              {outros.map(opcoesDoEspaco)}
            </select>
            <Icone nome="baixo" tamanho={14} />
          </span>
        </label>
      )}
      {c.mostra === "notas" &&
        escolha(
          t("Ordenar por"),
          c.ordem,
          [
            ["alterada", t("Última alteração")],
            ["criada", t("Data de criação")],
            ["nome", t("Nome")],
            ["manual", t("Manual")],
          ],
          (ordem) =>
            mudar(
              ordem === "manual"
                ? {
                    ordem,
                    so: true,
                    sequencia: f
                      ? notasDe(c, ed.id, f)
                          .slice(0, limiteDe(c) || undefined)
                          .map((i) => i.id)
                      : [],
                  }
                : { ...automatica, ordem },
            ),
        )}
      {c.mostra === "tarefas" &&
        escolha(
          t("Ordenar por"),
          c.ordem === "dia" ? "dia" : "alterada",
          [
            ["alterada", t("Por nota")],
            ["dia", t("Por data")],
          ],
          (ordem) => mudar({ ordem }),
        )}
      {(c.mostra === "notas" || c.mostra === "favoritos") && (
        <div className="linha-de-opcao">
          <span>{t("Exibir")}</span>
          <div className="segmentos" role="radiogroup" aria-label={t("Exibir")}>
            {(
              [
                ["cartoes", t("Cartões")],
                ["lista", t("Lista")],
                ...(c.mostra === "notas"
                  ? [["tabela", t("Tabela")] as const]
                  : []),
              ] as const
            ).map(([v, n]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={c.forma === v}
                onClick={() => mudar({ forma: v })}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      {c.mostra !== "proximo" &&
        !(c.mostra === "notas" && c.so) &&
        escolha(
          t("Quantidade"),
          String(c.quantas),
          [...new Set([3, 5, 8, 9, 12, 20, 50, c.quantas])]
            .filter(Boolean)
            .sort((a, b) => a - b)
            .map((n): [string, string] => [String(n), String(n)])
            .concat([["0", t("Todas")]]),
          (v) => mudar({ quantas: Number(v) }),
        )}
      {c.mostra === "notas" && (
        <div className="linha-de-opcao">
          <span>{t("Filtro por pasta")}</span>
          <button
            type="button"
            role="switch"
            className="interruptor"
            aria-checked={c.filtros}
            aria-label={t("Filtro por pasta")}
            onClick={() =>
              mudar({
                filtros: !c.filtros,
                fora: c.fora?.filter((x) => !x.startsWith("pasta:")) ?? null,
              })
            }
          />
        </div>
      )}
      {["notas", "favoritos", "tarefas"].includes(c.mostra) &&
        !(c.mostra === "notas" && c.so) && (
          <label>
            <span>{t("Filtro")}</span>
            <input
              key={`${c.mostra}onde`}
              defaultValue={c.onde ?? ""}
              placeholder="#música [situação:feito]"
              spellCheck={false}
              onBlur={(ev) => {
                const v = ev.target.value.trim() || null;
                if (v !== c.onde) mudar({ onde: v });
              }}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") ev.currentTarget.blur();
              }}
            />
          </label>
        )}
      {c.mostra === "notas" && c.forma === "tabela" && (
        <label>
          <span>{t("Colunas")}</span>
          <input
            key="campos"
            defaultValue={c.campos?.join(", ") ?? ""}
            placeholder={
              f
                ? camposDe({ ...c, campos: null }, notasDe(c, ed.id, f)).join(
                    ", ",
                  ) || t("artista, situação")
                : ""
            }
            spellCheck={false}
            onBlur={(ev) => {
              const v = ev.target.value
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean);
              if (v.join() !== (c.campos ?? []).join())
                mudar({ campos: v.length ? v : null });
            }}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") ev.currentTarget.blur();
            }}
          />
        </label>
      )}
      {c.mostra !== "proximo" && (
        <label>
          <span>{t("Título")}</span>
          <input
            key={c.mostra}
            defaultValue={c.titulo ?? ""}
            placeholder={tituloDe({ ...c, titulo: null }, ed.id)}
            spellCheck={false}
            onBlur={(ev) => {
              const t = ev.target.value.trim() || null;
              if (t !== c.titulo) mudar({ titulo: t });
            }}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") ev.currentTarget.blur();
            }}
          />
        </label>
      )}
      <hr />
    </div>
  );
}
