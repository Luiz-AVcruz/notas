// O que cabe nas laterais. Cada painel fica à esquerda ou à direita, e a tira de ícones troca entre os que estão do mesmo lado.
import { t } from "./idiomas";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { acoes, lerArrastado, definirArrastado, iniciarArraste } from "./acoes";
import {
  ehPagina,
  buscar,
  estudo,
  iconeDoItem,
  ehInicioSemPasta,
  itens,
  type Item,
  normalizar,
  caminhoPorExtenso,
  descreverLugar,
  lugares,
  formatarQuando,
  useEstudo,
  useLista,
  useVersaoLista,
  useVersaoTexto,
} from "./acervo";
import { Biblioteca } from "./biblioteca";
import { comoAbrir, realcarTermos, recorte } from "./busca";
import { corDaNota, coresDe } from "./cores";
import { Detalhes } from "./detalhes";
import { todasAsEtiquetas } from "./etiquetas";
import { Grafo } from "./grafo";
import { Icone } from "./icones";
import {
  alternarBiblioteca,
  cabeOPainelDireito,
  pedirPainelDireito,
  aparencia,
  criarLoja,
  preferencias,
  mudarPreferencias,
} from "./preferencias";
import { menus } from "./menus";
import {
  interpretarBusca,
  palavrasDe,
  prepararBusca,
} from "./filtros-da-busca";
import { useAoMudar } from "./ganchos";
import { ligado, type Recurso } from "./recursos";

export type Lado = "esquerda" | "direita";
interface DefinicaoDePainel {
  id: string;
  nome: string;
  icone: string;
  recurso?: Recurso;
  corpo: (ativa: string | undefined) => ReactNode;
}
export const PAINEIS: DefinicaoDePainel[] = [
  {
    id: "arquivos",
    nome: t("Notas"),
    icone: "pasta",
    corpo: (ativa) => <Biblioteca ativa={ativa} />,
  },
  {
    id: "busca",
    nome: t("Busca"),
    icone: "buscar",
    corpo: () => <PainelDeBusca />,
  },
  {
    id: "etiquetas",
    nome: t("Etiquetas"),
    icone: "etiqueta",
    recurso: "etiquetas",
    corpo: () => <PainelDeEtiquetas />,
  },
  {
    id: "recentes",
    nome: t("Recentes"),
    icone: "relogio",
    recurso: "recentes",
    corpo: (ativa) => <Recentes ativa={ativa} />,
  },
  {
    id: "nota",
    nome: t("Sobre esta nota"),
    icone: "info",
    corpo: (ativa) => <Detalhes id={ativa} />,
  },
  {
    id: "grafo",
    nome: t("Grafo"),
    icone: "grafo",
    recurso: "grafo",
    corpo: (ativa) => <Grafo nota={ativa} />,
  },
];
const CAMPO_DO_LADO = { esquerda: "naEsquerda", direita: "naDireita" } as const;
export const outroLado = (l: Lado): Lado =>
  l === "esquerda" ? "direita" : "esquerda";
/** Um painel guardado duas vezes, ou que deixou de existir, não aparece. */
export function paineisDe(
  lado: Lado,
  p = preferencias.ler(),
): DefinicaoDePainel[] {
  return [...new Set(p[lado])].flatMap((id) => {
    const x = PAINEIS.find((y) => y.id === id);
    return x &&
      (!x.recurso || ligado(x.recurso, p)) &&
      !(lado === "direita" && p.esquerda.includes(id))
      ? [x]
      : [];
  });
}
export const ladoDe = (id: string, p = preferencias.ler()): Lado | null =>
  p.esquerda.includes(id)
    ? "esquerda"
    : p.direita.includes(id)
      ? "direita"
      : null;
/** Leva o painel para um lugar desta lateral, vindo dela mesma ou da outra. */
export function posicionarPainel(id: string, lado: Lado, antesDe?: string) {
  const p = preferencias.ler(),
    sem = {
      esquerda: p.esquerda.filter((x) => x !== id),
      direita: p.direita.filter((x) => x !== id),
    },
    i = antesDe ? sem[lado].indexOf(antesDe) : -1;
  mudarPreferencias({
    ...sem,
    [lado]: sem[lado].toSpliced(i < 0 ? sem[lado].length : i, 0, id),
    [CAMPO_DO_LADO[lado]]: id,
  });
}
export function esconderPainel(id: string) {
  const p = preferencias.ler();
  mudarPreferencias({
    esquerda: p.esquerda.filter((x) => x !== id),
    direita: p.direita.filter((x) => x !== id),
  });
}
/** Abre a lateral em que o painel está e o põe à vista. */
export function mostrarPainel(id: string) {
  let lado = ladoDe(id);
  if (!lado) {
    lado = id === "nota" || id === "grafo" ? "direita" : "esquerda";
    posicionarPainel(id, lado);
  }
  mudarPreferencias({ [CAMPO_DO_LADO[lado]]: id });
  const { biblioteca, detalhes } = aparencia.ler();
  if (lado === "esquerda" ? !biblioteca : !detalhes || !cabeOPainelDireito())
    (lado === "esquerda" ? alternarBiblioteca : pedirPainelDireito)();
}

export function Lateral({
  lado,
  ativa,
}: {
  lado: Lado;
  ativa: string | undefined;
}) {
  const p = preferencias.useEstado(),
    lista = paineisDe(lado, p),
    atual = lista.find((x) => x.id === p[CAMPO_DO_LADO[lado]]) ?? lista[0],
    [sobre, setSobre] = useState<string | null>(null),
    tira = useRef<HTMLDivElement>(null);
  const menu = (id?: string) => (ev: React.MouseEvent) => {
    if (ev.shiftKey) return;
    ev.preventDefault();
    ev.stopPropagation();
    menus.mudar({
      lista: { painel: { lado, id }, x: ev.clientX, y: ev.clientY },
    });
  };
  const vaga = (ev: React.DragEvent) => {
    const bs = [...tira.current!.querySelectorAll<HTMLElement>("[data-guia]")];
    return (
      bs.find((b) => {
        const r = b.getBoundingClientRect();
        return ev.clientX < r.left + r.width / 2;
      })?.dataset.guia ?? ""
    );
  };
  const andar = (ev: React.KeyboardEvent) => {
    const passo = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
    if (!passo) return;
    ev.preventDefault();
    const novo =
      lista[(lista.indexOf(atual) + passo + lista.length) % lista.length];
    mudarPreferencias({ [CAMPO_DO_LADO[lado]]: novo.id });
    requestAnimationFrame(() =>
      tira.current
        ?.querySelector<HTMLElement>(`[data-guia="${novo.id}"]`)
        ?.focus(),
    );
  };
  return (
    <>
      <div
        ref={tira}
        className={`guias${sobre === "" ? " recebe" : ""}`}
        role="tablist"
        aria-label={
          lado === "esquerda" ? t("Barra lateral") : t("Painel direito")
        }
        onContextMenu={menu()}
        onKeyDown={andar}
        onDragOver={(ev) => {
          if (lerArrastado()?.tipo !== "painel") return;
          ev.preventDefault();
          setSobre(vaga(ev));
        }}
        onDragLeave={(ev) => {
          if (!ev.currentTarget.contains(ev.relatedTarget as Node | null))
            setSobre(null);
        }}
        onDrop={(ev) => {
          const a = lerArrastado();
          if (a?.tipo !== "painel") return;
          ev.preventDefault();
          const onde = vaga(ev);
          definirArrastado(null);
          setSobre(null);
          if (onde !== a.id) posicionarPainel(a.id, lado, onde || undefined);
        }}
      >
        {lista.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            data-guia={x.id}
            className={sobre === x.id ? "recebe-antes" : ""}
            aria-selected={x === atual}
            tabIndex={x === atual ? 0 : -1}
            aria-label={x.nome}
            title={x.nome}
            draggable
            onDragStart={(ev) =>
              iniciarArraste(ev, { tipo: "painel", id: x.id }, x.nome)
            }
            onDragEnd={() => {
              definirArrastado(null);
              setSobre(null);
            }}
            onContextMenu={menu(x.id)}
            onClick={() => mudarPreferencias({ [CAMPO_DO_LADO[lado]]: x.id })}
          >
            <Icone nome={x.icone} tamanho={18} />
          </button>
        ))}
      </div>
      {atual ? (
        <div
          className="do-painel"
          key={atual.id}
          role="tabpanel"
          aria-label={atual.nome}
        >
          {atual.corpo(ativa)}
        </div>
      ) : (
        <p className="nada">{t("Arraste um painel para cá.")}</p>
      )}
    </>
  );
}

// ---------- busca ----------
/** Fica guardada enquanto o Notas está aberto, para se poder abrir um resultado, voltar e abrir outro. */
const buscaDoPainel = criarLoja<{ q: string; soAqui: boolean; vez: number }>({
  q: "",
  soAqui: false,
  vez: 0,
});
export function buscarNoPainel(q?: string) {
  mostrarPainel("busca");
  buscaDoPainel.mudar({
    ...(q === undefined ? {} : { q }),
    vez: buscaDoPainel.ler().vez + 1,
  });
}
const OPERADORES: [string, string][] = [
  ["#", t("etiqueta")],
  ["pasta:", t("dentro da pasta")],
  ["titulo:", t("só no título")],
  ["tarefa:", t("tarefa pendente")],
  ["[campo:valor]", t("propriedade")],
  ['"…"', t("frase exata")],
  ["-", t("sem a palavra")],
  ["OU", t("qualquer um dos termos")],
];
const RESULTADOS_DE_UMA_VEZ = 200;
function PainelDeBusca() {
  const { q, soAqui, vez } = buscaDoPainel.useEstado(),
    campo = useRef<HTMLInputElement>(null),
    versao = useVersaoTexto(),
    versaoLista = useVersaoLista(),
    e = useEstudo(),
    [fechadas, setFechadas] = useState<ReadonlySet<string>>(new Set()),
    [limite, setLimite] = useState(RESULTADOS_DE_UMA_VEZ);
  useAoMudar(q, () => setLimite(RESULTADOS_DE_UMA_VEZ));
  useEffect(prepararBusca, []);
  useEffect(() => {
    if (vez) {
      campo.current?.focus();
      campo.current?.select();
    }
  }, [vez]);
  const termos = useMemo(() => palavrasDe(interpretarBusca(q)), [q]),
    achados = useMemo(
      () => (q.trim() ? buscar(q, soAqui ? e.id : undefined) : []),
      // As versões mudam com o texto, o lugar ou as propriedades de alguma nota.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [q, soAqui, e.id, versao, versaoLista],
    ),
    cores = coresDe();
  const acrescentarFiltro = (x: string) => {
    const novo = x === '"…"' ? '""' : x,
      antes = q.trim();
    buscaDoPainel.mudar({ q: `${antes}${antes ? " " : ""}${novo}` });
    requestAnimationFrame(() => {
      const c = campo.current;
      if (!c) return;
      c.focus();
      const fim = c.value.length - (novo === '""' ? 1 : 0);
      if (novo === "[campo:valor]")
        c.setSelectionRange(c.value.length - 12, c.value.length - 1);
      else c.setSelectionRange(fim, fim);
    });
  };
  return (
    <div className="painel-de-busca">
      <div className="cabeca">
        <label>
          <Icone nome="buscar" tamanho={16} />
          <input
            ref={campo}
            value={q}
            onChange={(ev) => buscaDoPainel.mudar({ q: ev.target.value })}
            onKeyDown={(ev) => {
              if (ev.key === "Escape" && q) {
                ev.stopPropagation();
                buscaDoPainel.mudar({ q: "" });
              }
            }}
            placeholder={t("Buscar nas notas")}
            aria-label={t("Buscar nas notas")}
            spellCheck={false}
          />
        </label>
        <button
          type="button"
          aria-pressed={soAqui}
          aria-label={t("Somente neste espaço")}
          title={t("Somente neste espaço")}
          onClick={() => buscaDoPainel.mudar({ soAqui: !soAqui })}
        >
          <Icone nome="estudo" tamanho={18} />
        </button>
      </div>
      <div className="resultados">
        {!q.trim() && (
          <ul className="operadores">
            {OPERADORES.map(([x, nome]) => (
              <li key={x}>
                <button type="button" onClick={() => acrescentarFiltro(x)}>
                  <code>{x}</code>
                  {nome}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!!q.trim() && (
          <p className="nada" role="status">
            {achados.length
              ? achados.length === 1
                ? t("1 resultado")
                : t("{0} resultados", achados.length)
              : t("Nenhum resultado para “{0}”.", q.trim())}
          </p>
        )}
        {achados.slice(0, limite).map(({ item, trechos }) => {
          const aberta = !fechadas.has(item.id);
          return (
            <section
              key={item.id}
              data-pasta={corDaNota(item.id, cores)}
              className={aberta ? "" : "recolhida"}
            >
              <h3>
                {trechos.length > 0 && (
                  <button
                    type="button"
                    className="abre"
                    aria-expanded={aberta}
                    aria-label={
                      aberta
                        ? t("Recolher “{0}”", item.titulo)
                        : t("Expandir “{0}”", item.titulo)
                    }
                    onClick={() =>
                      setFechadas((s) => {
                        const n = new Set(s);
                        if (!n.delete(item.id)) n.add(item.id);
                        return n;
                      })
                    }
                  >
                    <Icone nome="direita" tamanho={13} />
                  </button>
                )}
                <button
                  type="button"
                  className="nome"
                  data-previa={ehPagina(item) ? item.id : undefined}
                  onContextMenu={(ev) => {
                    if (ev.shiftKey) return;
                    ev.preventDefault();
                    menus.mudar({
                      lista: { id: item.id, x: ev.clientX, y: ev.clientY },
                    });
                  }}
                  onClick={(ev) =>
                    acoes.abrir(item.id, {
                      como: comoAbrir(ev),
                      pos: trechos[0]?.pos,
                    })
                  }
                >
                  {item.tipo !== "nota" && (
                    <Icone nome={iconeDoItem(item)} tamanho={15} />
                  )}
                  <span>{realcarTermos(item.titulo, termos)}</span>
                </button>
              </h3>
              {aberta &&
                trechos.map((x) => (
                  <button
                    key={x.pos}
                    type="button"
                    className="trecho"
                    onClick={(ev) =>
                      acoes.abrir(item.id, { como: comoAbrir(ev), pos: x.pos })
                    }
                  >
                    {realcarTermos(recorte(x, termos), termos)}
                  </button>
                ))}
            </section>
          );
        })}
        {achados.length > limite && (
          <button
            type="button"
            className="mostrar-mais clicavel"
            onClick={() => setLimite((l) => l + RESULTADOS_DE_UMA_VEZ)}
          >
            {t("Mostrar mais ({0})", achados.length - limite)}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- etiquetas ----------
function PainelDeEtiquetas() {
  useVersaoTexto();
  useLista();
  const e = useEstudo(),
    [filtro, setFiltro] = useState(""),
    [fechadas, setFechadas] = useState<ReadonlySet<string>>(new Set()),
    q = normalizar(filtro.trim());
  const todas = todasAsEtiquetas(e.id),
    temFilhas = (nome: string) =>
      todas.some((x) => normalizar(x.nome).startsWith(`${normalizar(nome)}/`));
  const visiveis = todas.filter(({ nome }) => {
    const partes = nome.split("/");
    return q
      ? normalizar(nome).includes(q)
      : !partes.some((_, k) => k && fechadas.has(partes.slice(0, k).join("/")));
  });
  return (
    <div className="painel-de-etiquetas">
      {todas.length > 12 && (
        <div className="cabeca">
          <label>
            <Icone nome="buscar" tamanho={16} />
            <input
              value={filtro}
              onChange={(ev) => setFiltro(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === "Escape") setFiltro("");
              }}
              placeholder={t("Filtrar")}
              aria-label={t("Filtrar etiquetas")}
              spellCheck={false}
            />
          </label>
        </div>
      )}
      {todas.length ? (
        <ul>
          {visiveis.map(({ nome, notas }) => {
            const nivel = q ? 0 : nome.split("/").length - 1,
              abre = !q && temFilhas(nome),
              fechada = fechadas.has(nome);
            return (
              <li key={nome} style={{ paddingLeft: nivel * 16 }}>
                {abre ? (
                  <button
                    type="button"
                    className="abre"
                    aria-expanded={!fechada}
                    aria-label={
                      fechada
                        ? t("Expandir “{0}”", nome)
                        : t("Recolher “{0}”", nome)
                    }
                    onClick={() =>
                      setFechadas((s) => {
                        const n = new Set(s);
                        if (!n.delete(nome)) n.add(nome);
                        return n;
                      })
                    }
                  >
                    <Icone nome="direita" tamanho={13} />
                  </button>
                ) : (
                  <span className="abre" />
                )}
                <button
                  type="button"
                  className="nome"
                  onClick={() => buscarNoPainel(`#${nome}`)}
                >
                  <span>#{q ? nome : nome.split("/").at(-1)}</span>
                  <small>{notas}</small>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="nada">
          {t("Escreva # e uma palavra numa nota para criar uma etiqueta.")}
        </p>
      )}
    </div>
  );
}

// ---------- recentes ----------
export function registrarRecente(id: string | undefined) {
  const i = id === undefined ? undefined : itens.get(id),
    antes = estudo().recentes ?? [];
  if (!ehPagina(i) || ehInicioSemPasta(i) || antes[0] === id) return null;
  return [i.id, ...antes.filter((x) => x !== id)].slice(0, 50);
}
/** A lista é de um espaço só, então basta a pasta. Uma nota de outro espaço mostra o nome dele. */
const ondeFica = (i: Item, espaco: string) => {
  const pasta = lugares(i)[espaco];
  return pasta === undefined
    ? descreverLugar(i).split(" · ")[0]
    : caminhoPorExtenso(pasta);
};
function Recentes({ ativa }: { ativa: string | undefined }) {
  useLista();
  const e = useEstudo(),
    cores = coresDe(),
    lista = (e.recentes ?? []).flatMap((id) => itens.get(id) ?? []);
  return (
    <div className="painel-de-recentes">
      {lista.length ? (
        <ul>
          {lista.map((i) => (
            <li
              key={i.id}
              data-pasta={corDaNota(i.id, cores)}
              className={i.id === ativa ? "ativa" : ""}
            >
              <button
                type="button"
                className="nome"
                data-previa={i.id}
                draggable
                onDragStart={(ev) =>
                  iniciarArraste(ev, { tipo: "item", id: i.id }, i.titulo)
                }
                onDragEnd={() => definirArrastado(null)}
                onContextMenu={(ev) => {
                  if (ev.shiftKey) return;
                  ev.preventDefault();
                  menus.mudar({
                    lista: { id: i.id, x: ev.clientX, y: ev.clientY },
                  });
                }}
                onMouseDown={(ev) => {
                  if (ev.button === 1) ev.preventDefault();
                }}
                onAuxClick={(ev) => {
                  if (ev.button === 1) acoes.abrir(i.id, { como: "aba" });
                }}
                onClick={(ev) =>
                  acoes.abrir(i.id, {
                    como: ev.ctrlKey ? "lado" : ev.altKey ? "espiar" : "aqui",
                  })
                }
              >
                <Icone nome={iconeDoItem(i)} tamanho={16} />
                <span>
                  {i.titulo || t("Sem título")}
                  <small>{ondeFica(i, e.id)}</small>
                </span>
                <small>{formatarQuando(i.alterado)}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="nada">{t("As notas que você abrir aparecem aqui.")}</p>
      )}
    </div>
  );
}
