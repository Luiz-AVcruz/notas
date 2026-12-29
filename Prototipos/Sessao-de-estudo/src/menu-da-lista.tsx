// O menu do botão direito de uma nota, um áudio, uma pasta ou uma aba, e do vazio em volta deles.
import { useAoMudar } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  abasDe,
  abrirAba,
  fecharAba,
  fecharOutras,
  mudarAba,
  podeReabrir,
  reabrirAba,
} from "./abas";
import { abrirLayout } from "./layouts";
import {
  esconderPainel,
  ladoDe,
  outroLado,
  PAINEIS,
  porPainel,
} from "./paineis";
import { ligado } from "./recursos";
import { acoes } from "./acoes";
import {
  eInicio,
  estaNaPasta,
  estudo,
  estudos,
  inicioProprio,
  itens,
  lugares,
  marcarModelo,
  mudarEstudo,
  normalizar,
  ondeFica,
  paiDaPasta,
  partesDe,
  porExtenso,
  type Item,
} from "./acervo";
import { acharNaLateral, criarPasta, nomear, novaNota } from "./biblioteca";
import {
  alternarFerramentas,
  alternarParte,
  alternarStatus,
  aparece,
  BARRAS,
  type Lugar,
} from "./barras";
import { CORES_DE_PASTA, coresDe, pintarPasta } from "./cores";
import { escolher } from "./selecao-da-lista";
import { copiarLink, copiarMarkdown } from "./exportar";
import { duplicar } from "./extrair";
import { Icone, IconeDaOpcao, ICONES } from "./icones";
import { preferencias, preferir } from "./preferencias";
import { menus } from "./menus";
import {
  modelos,
  notasModelo,
  porModeloNaPasta,
  restaurarInicio,
  usarComoInicio,
  usarModelo,
} from "./modelos";
import { juntarNotas } from "./mesclar";
import {
  apagar,
  eFavorito,
  excluirPasta,
  favoritar,
  mover,
  moverPasta,
  moverVarias,
  ORDENS,
  ordenarPasta,
  pastaVazia,
  porIconeNaNota,
  porIconeNaPasta,
  removerPasta,
} from "./pastas";
import { alternar, som } from "./som";
import { Submenu } from "./submenu";
import { eLarga, porLargura } from "./documentos";

interface Destino {
  nome: string;
  detalhe?: string;
  fundo?: boolean;
  usar: () => void;
}
export function MenuDaLista() {
  const prefs = preferencias.useEstado(),
    { lista: m } = menus.useEstado(),
    caixa = useRef<HTMLDivElement>(null),
    [passo, setPasso] = useState<
      "opcoes" | "mover" | "tambem" | "modelo" | "juntar"
    >("opcoes");
  useAoMudar(m, () => setPasso(m?.modelo ? "modelo" : "opcoes"));
  useEffect(() => {
    if (!m) return;
    const fora = (ev: PointerEvent) => {
      if (!caixa.current?.contains(ev.target as Node))
        menus.mudar({ lista: null });
    };
    const sair = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        menus.mudar({ lista: null });
      }
    };
    addEventListener("pointerdown", fora, true);
    addEventListener("keydown", sair, true);
    caixa.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
    return () => {
      removeEventListener("pointerdown", fora, true);
      removeEventListener("keydown", sair, true);
    };
  }, [m]);
  // O menu fica inteiro na tela, qualquer que seja o tamanho dele.
  useLayoutEffect(() => {
    if (!m || !caixa.current) return;
    const { offsetWidth: l, offsetHeight: a } = caixa.current;
    Object.assign(caixa.current.style, {
      left: `${Math.max(8, Math.min(m.x, innerWidth - l - 8))}px`,
      top: `${Math.max(8, Math.min(m.y, innerHeight - a - 8))}px`,
    });
  }, [m, passo]);
  const i = m?.id === undefined ? undefined : itens.get(m.id);
  const varios = m?.ids?.flatMap((id) => itens.get(id) ?? []) ?? [],
    alvos = i ? [i] : varios;
  if (
    !m ||
    (!alvos.length &&
      m.parte === undefined &&
      m.aba === undefined &&
      !m.vazio &&
      !m.barra &&
      !m.painel)
  )
    return null;
  const aqui = estudo(),
    fechar = () => menus.mudar({ lista: null }),
    fazer = (f: () => void) => () => {
      fechar();
      f();
    };
  const andar = (ev: React.KeyboardEvent) => {
    if (passo !== "opcoes" || (ev.key !== "ArrowDown" && ev.key !== "ArrowUp"))
      return;
    ev.preventDefault();
    // Num menu ao lado, as setas ficam nele.
    const neste = document.activeElement?.closest(".menu") ?? caixa.current,
      bs = [
        ...caixa.current!.querySelectorAll<HTMLButtonElement>("button"),
      ].filter((b) => b.closest(".menu") === neste),
      n = bs.indexOf(document.activeElement as HTMLButtonElement);
    bs[(n + (ev.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length].focus();
  };
  const abas = abasDe(aqui).lista,
    { ordem, mostrarAudios, mostrarImagens } = prefs;
  type Opcao =
    | { nome: string; sub: Opcao[] | React.ReactNode }
    | {
        nome: string;
        fazer: () => void;
        atalho?: string;
        fica?: boolean;
        marcada?: boolean;
        solta?: boolean;
        icone?: string;
      }
    | string
    | null;
  const op = (nome: string, fazer: () => void, atalho?: string): Opcao => ({
      nome,
      fazer,
      atalho,
    }),
    se = (vale: boolean, ...o: Opcao[]) => (vale ? o : []);
  /** Numa lista dentro de uma página, só tira dela. O arquivo se exclui pela barra lateral. */
  const excluirOu = (excluir: () => void) =>
    m.tirar
      ? op(t("Remover"), m.tirar, "Del")
      : op(t("Excluir"), excluir, "Del");
  const passar = (
    nome: string,
    para: "mover" | "tambem" | "modelo" | "juntar",
  ): Opcao => ({ nome, fazer: () => setPasso(para), fica: true });
  /** Na grade, as setas andam pelas casas. Para a esquerda, na primeira coluna, fecha. */
  const naGrade = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    const bs = [...ev.currentTarget.querySelectorAll("button")],
      n = bs.indexOf(document.activeElement as HTMLButtonElement),
      passo = {
        ArrowRight: 1,
        ArrowLeft: n % 8 ? -1 : 0,
        ArrowDown: 8,
        ArrowUp: -8,
      }[ev.key];
    if (!passo) return;
    ev.preventDefault();
    ev.stopPropagation();
    bs[n + passo]?.focus();
  };
  /** A grade fica num menu ao lado. O primeiro volta ao ícone comum. */
  const icones = (
    atual: string | undefined,
    comum: string,
    por: (icone: string | undefined) => void,
  ): Opcao => ({
    nome: t("Ícone"),
    sub: (
      <div
        className="icones-do-espaco"
        role="group"
        aria-label={t("Ícone")}
        onKeyDown={naGrade}
      >
        {[[undefined, t("Padrão")] as const, ...ICONES].map(([icone, nome]) => (
          <button
            key={nome}
            type="button"
            aria-label={nome}
            title={nome}
            aria-pressed={atual === icone}
            onClick={fazer(() => por(icone))}
          >
            <Icone nome={icone ?? comum} tamanho={19} />
          </button>
        ))}
      </div>
    ),
  });
  const daAba = (n: number) => [
    {
      nome: t("Fixar aba"),
      fazer: () => mudarAba(n, { fixa: !abas[n].fixa }),
      marcada: !!abas[n].fixa,
      solta: true,
    } as Opcao,
    ...se(abas[n].abertas.length > 1, {
      nome: t("Empilhar páginas"),
      fazer: () => mudarAba(n, { empilhada: !abas[n].empilhada }),
      marcada: !!abas[n].empilhada,
      solta: true,
    } as Opcao),
    null,
    ...se(
      abas.length > 1 && !abas[n].fixa,
      op(t("Fechar aba"), () => fecharAba(n), "Ctrl+W"),
    ),
    ...se(
      abas.length > 1,
      op(t("Fechar outras abas"), () => fecharOutras(n)),
    ),
    ...se(
      n < abas.length - 1,
      op(t("Fechar abas à direita"), () => fecharOutras(n, true)),
    ),
    ...se(abas.length > 1, null),
  ];
  const layouts = (): Opcao[] =>
    se(ligado("layouts", prefs), {
      nome: t("Layouts"),
      sub: [
        ...(aqui.layouts ?? []).map((l) => op(l.nome, () => abrirLayout(l))),
        ...se(!!aqui.layouts?.length, null),
        op(t("Gerenciar layouts…"), () => menus.mudar({ layouts: true })),
      ],
    });
  /** Os painéis de uma lateral: onde cada um fica e quais aparecem. */
  const dosPaineis = ({
    lado,
    id,
  }: {
    lado: "esquerda" | "direita";
    id?: string;
  }): Opcao[] => [
    ...se(
      !!id,
      op(
        lado === "esquerda"
          ? t("Mover para o painel direito")
          : t("Mover para a barra lateral"),
        () => porPainel(id!, outroLado(lado)),
      ),
      null,
    ),
    t("Mostrar"),
    ...PAINEIS.filter((x) => !x.recurso || ligado(x.recurso, prefs)).map(
      (x): Opcao => ({
        nome: x.nome,
        icone: x.icone,
        fazer: () =>
          ladoDe(x.id) ? esconderPainel(x.id) : porPainel(x.id, lado),
        marcada: !!ladoDe(x.id, prefs),
        solta: true,
        fica: true,
      }),
    ),
  ];
  const larga = (id: string): Opcao => ({
    nome: t("Página larga"),
    fazer: () => porLargura(id, !eLarga(id)),
    marcada: eLarga(id),
    solta: true,
  });
  const comoModelo = (id: string): Opcao => ({
    nome: t("Usar como modelo"),
    fazer: () => marcarModelo(id, !itens.get(id)?.modelo),
    marcada: !!itens.get(id)?.modelo,
    solta: true,
  });
  const daNota = (id: string) => {
    const nota = itens.get(id)!,
      daqui = aqui.id in lugares(nota);
    // O início que nasceu com o espaço não tem pasta para onde ir, e não faz sentido sem ele.
    if (inicioProprio(nota))
      return [
        ...se(
          !eInicio(id),
          op(
            t("Abrir ao lado"),
            () => acoes.abrir(id, { como: "lado" }),
            t("Ctrl+clique"),
          ),
          null,
        ),
        larga(id),
        comoModelo(id),
        null,
        op(t("Duplicar"), () => {
          const nova = duplicar(id);
          if (nova) acoes.abrir(nova, { como: "aqui" });
        }),
        op(t("Copiar como Markdown"), () => void copiarMarkdown(id)),
        ...se(
          eInicio(id),
          null,
          op(t("Restaurar modelo original"), restaurarInicio),
        ),
      ];
    return [
      op(
        t("Abrir ao lado"),
        () => acoes.abrir(id, { como: "lado" }),
        t("Ctrl+clique"),
      ),
      op(
        t("Abrir em nova aba"),
        () => acoes.abrir(id, { como: "aba" }),
        t("Clique do meio"),
      ),
      ...se(
        !aqui.abertas.includes(id),
        op(
          t("Pré-visualizar"),
          () => acoes.abrir(id, { como: "espiar" }),
          "Alt+Enter",
        ),
      ),
      ...se(
        daqui && !m.naLateral,
        op(t("Mostrar na barra lateral"), () => acharNaLateral(id)),
      ),
      null,
      op(t("Renomear"), () => nomear({ id }), "F2"),
      op(t("Duplicar"), () => {
        const nova = duplicar(id);
        if (nova) acoes.abrir(nova, { como: "aqui" });
      }),
      op(
        eFavorito(id)
          ? t("Remover dos favoritos")
          : t("Adicionar aos favoritos"),
        () => favoritar(id),
      ),
      {
        nome: t("Copiar"),
        sub: [
          op(t("Link da nota"), () => void copiarLink(id)),
          op(t("Texto em Markdown"), () => void copiarMarkdown(id)),
        ],
      },
      icones(nota.icone, "nota", (icone) => porIconeNaNota(id, icone)),
      null,
      larga(id),
      {
        nome: t("Usar como"),
        sub: [
          {
            nome: t("Página inicial do espaço"),
            fazer: () => usarComoInicio(eInicio(id) ? undefined : id),
            marcada: eInicio(id),
          },
          {
            ...(comoModelo(id) as object),
            nome: t("Modelo"),
            solta: undefined,
          } as Opcao,
        ],
      },
      null,
      daqui
        ? passar(t("Mover para…"), "mover")
        : op(t("Adicionar a este espaço"), () =>
            mover(id, { ...lugares(nota), [aqui.id]: "" }),
          ),
      ...se(
        daqui && estudos.some((e) => !(e.id in lugares(nota))),
        passar(t("Adicionar a outro espaço…"), "tambem"),
      ),
      passar(t("Mesclar com…"), "juntar"),
      ...se(
        ligado("versoes", prefs),
        op(t("Histórico de versões"), () => menus.mudar({ versoes: id })),
      ),
      ...se(
        daqui && Object.keys(lugares(nota)).length > 1,
        op(t("Remover deste espaço"), () => {
          const { [aqui.id]: _, ...resto } = lugares(nota);
          mover(
            id,
            resto,
            t(
              "“{0}” foi removida deste espaço e continua em {1}.",
              nota.titulo,
              ondeFica({ ...nota, em: resto }),
            ),
          );
        }),
      ),
      null,
      excluirOu(() => apagar(nota)),
    ];
  };
  const deVarios = (): Opcao[] => {
    const notas = varios.filter((x) => x.tipo === "nota"),
      ids = notas.map((x) => x.id),
      so = notas.length === varios.length,
      comuns = so && !notas.some(inicioProprio);
    return [
      t("{0} itens", varios.length),
      ...se(
        so,
        op(t("Abrir em novas abas"), () =>
          ids.forEach((id) => acoes.abrir(id, { como: "aba" })),
        ),
        op(
          ids.every(eFavorito)
            ? t("Remover dos favoritos")
            : t("Adicionar aos favoritos"),
          () => favoritar(...ids),
        ),
        null,
      ),
      ...se(comuns, passar(t("Mover para…"), "mover"), null),
      op(
        t("Excluir"),
        () => {
          escolher([]);
          apagar(...varios);
        },
        "Del",
      ),
    ];
  };
  const tocando = som.ler().tocando && som.ler().audio === i?.id;
  // Continua aberto, para mudar mais de uma coisa de uma vez.
  const partes = (lugar: Lugar): Opcao[] => [
    t("Mostrar"),
    ...BARRAS.find(([l]) => l === lugar)![2].map(
      ([id, nome, icone]): Opcao => ({
        nome,
        icone,
        fazer: () => alternarParte(id),
        marcada: aparece(id, prefs),
        solta: true,
        fica: true,
      }),
    ),
  ];
  const opcoes: Opcao[] = m.painel
    ? dosPaineis(m.painel)
    : m.barra
      ? [
          ...partes(m.barra),
          null,
          ...se(
            m.barra === "ferramentas",
            op(t("Ocultar barra de ferramentas"), alternarFerramentas),
          ),
          ...se(
            m.barra === "status",
            op(t("Ocultar barra de status"), alternarStatus),
          ),
          op(t("Personalizar barras"), () => menus.mudar({ config: "barras" })),
        ]
      : m.secao
        ? [
            op(
              m.secao === "mostrarAudios"
                ? t("Ocultar áudios")
                : t("Ocultar imagens"),
              () => preferir({ [m.secao!]: false }),
            ),
          ]
        : m.vazio
          ? [
              ...(m.vazio === "abas"
                ? [
                    op(t("Nova aba"), () => abrirAba(), "Ctrl+T"),
                    ...se(
                      podeReabrir(),
                      op(t("Reabrir aba fechada"), reabrirAba, "Ctrl+Shift+T"),
                    ),
                    null,
                    ...layouts(),
                    null,
                    ...partes("abas"),
                  ]
                : [
                    op(t("Nova nota"), () => novaNota(), "Ctrl+N"),
                    passar(t("Nova nota a partir de modelo…"), "modelo"),
                    op(t("Nova pasta"), () => criarPasta()),
                  ]),
              ...se(
                m.vazio === "lista",
                null,
                t("Ordenar por"),
                ...ORDENS.map(([o, nome]): Opcao => ({
                  nome,
                  fazer: () => {
                    preferir({ ordem: o });
                    if (aqui.manual) mudarEstudo({ manual: false });
                  },
                  marcada: !aqui.manual && ordem === o,
                })),
                {
                  nome: t("Manual"),
                  fazer: () => mudarEstudo({ manual: true }),
                  marcada: !!aqui.manual,
                },
                null,
                t("Mostrar"),
                {
                  nome: t("Áudios"),
                  fazer: () => preferir({ mostrarAudios: !mostrarAudios }),
                  marcada: mostrarAudios,
                  solta: true,
                },
                {
                  nome: t("Imagens"),
                  fazer: () => preferir({ mostrarImagens: !mostrarImagens }),
                  marcada: mostrarImagens,
                  solta: true,
                },
                ...se(
                  !!m.recolher,
                  null,
                  op(m.recolher?.nome ?? "", () => m.recolher?.fazer()),
                ),
              ),
            ]
          : m.aba !== undefined
            ? [
                ...daAba(m.aba),
                ...layouts(),
                op(t("Nova aba"), () => abrirAba(), "Ctrl+T"),
                ...se(
                  podeReabrir(),
                  op(t("Reabrir aba fechada"), reabrirAba, "Ctrl+Shift+T"),
                ),
              ]
            : m.parte !== undefined
              ? [
                  op(t("Nova nota"), () => novaNota(m.parte!)),
                  passar(t("Nova nota a partir de modelo…"), "modelo"),
                  op(t("Nova pasta"), () => criarPasta(m.parte!)),
                  null,
                  op(t("Renomear"), () => nomear({ pasta: m.parte! }), "F2"),
                  passar(t("Mover para…"), "mover"),
                  icones(aqui.icones?.[m.parte], "pastaCheia", (icone) =>
                    porIconeNaPasta(m.parte!, icone),
                  ),
                  ...se(notasModelo().length > 0, {
                    nome: t("Modelo para novas notas"),
                    sub: [undefined, ...notasModelo()].map((x): Opcao => ({
                      nome: x?.titulo ?? t("Nenhum"),
                      fazer: () => porModeloNaPasta(m.parte!, x?.id),
                      marcada: aqui.modeloDe?.[m.parte!] === x?.id,
                    })),
                  }),
                  {
                    nome: t("Ordenar por"),
                    sub: (
                      [
                        [undefined, t("Igual à barra lateral")],
                        ...ORDENS,
                        ["manual", t("Manual")],
                      ] as const
                    ).map(([o, nome]): Opcao => ({
                      nome,
                      fazer: () => ordenarPasta(m.parte!, o),
                      marcada: aqui.ordemDe?.[m.parte!] === o,
                    })),
                  },
                  null,
                  ...(m.tirar
                    ? [excluirOu(m.tirar)]
                    : pastaVazia(m.parte)
                      ? [
                          op(
                            t("Excluir pasta"),
                            () => void removerPasta(m.parte!),
                            "Del",
                          ),
                        ]
                      : [
                          op(
                            t("Excluir só a pasta"),
                            () => void removerPasta(m.parte!),
                          ),
                          op(
                            t("Excluir pasta e notas"),
                            () => excluirPasta(m.parte!),
                            "Del",
                          ),
                        ]),
                ]
              : varios.length
                ? deVarios()
                : i!.tipo === "nota"
                  ? daNota(i!.id)
                  : [
                      ...se(
                        i!.tipo === "audio",
                        op(
                          tocando ? t("Pausar") : t("Reproduzir"),
                          () => void alternar(i!.id),
                        ),
                      ),
                      op(t("Ir para a nota"), () =>
                        acoes.abrir(i!.id, { como: "aqui" }),
                      ),
                      null,
                      op(t("Renomear"), () => nomear({ id: i!.id }), "F2"),
                      null,
                      excluirOu(() => apagar(i!)),
                    ];

  const levar = (id: string, parte: string) => () => {
    const em = (x: Item) => {
        const em = { ...lugares(x), [id]: parte };
        if (passo === "mover" && id !== aqui.id) delete em[aqui.id];
        return em;
      },
      la = ondeFica({ ...alvos[0], em: { [id]: parte } });
    moverVarias(
      alvos.map((x) => x.id),
      em,
      id === aqui.id
        ? undefined
        : varios.length
          ? t("{0} notas agora ficam em {1}.", varios.length, la)
          : t(
              "“{0}” {1} em {2}.",
              i!.titulo,
              passo === "mover" ? t("agora fica") : t("aparece também"),
              la,
            ),
    );
  };
  const destinos: Destino[] =
    passo === "opcoes"
      ? []
      : passo === "juntar"
        ? [...itens.values()]
            .filter(
              (x) => x.tipo === "nota" && x.id !== i!.id && !inicioProprio(x),
            )
            .sort(
              (a, b) =>
                Number(aqui.id in lugares(b)) - Number(aqui.id in lugares(a)) ||
                b.alterado.localeCompare(a.alterado),
            )
            .map((x) => ({
              nome: x.titulo || t("Sem título"),
              detalhe: ondeFica(x),
              usar: () => juntarNotas(i!.id, x.id),
            }))
        : passo === "modelo"
          ? modelos(!!m.parte).map((x) => ({
              nome: x.nome,
              usar: () => usarModelo(x, m.parte ?? ""),
            }))
          : !alvos.length
            ? [
                ...partesDe(aqui.id)
                  .filter(
                    (p) =>
                      !estaNaPasta(p, m.parte!) && p !== paiDaPasta(m.parte!),
                  )
                  .map((p) => ({
                    nome: porExtenso(p),
                    usar: () => void moverPasta(m.parte!, p),
                  })),
                ...(paiDaPasta(m.parte!)
                  ? [
                      {
                        nome: t("Raiz do espaço"),
                        usar: () => void moverPasta(m.parte!, ""),
                      },
                    ]
                  : []),
              ]
            : [
                ...(passo === "mover"
                  ? [
                      ...partesDe(aqui.id)
                        .filter((p) =>
                          alvos.some((x) => p !== lugares(x)[aqui.id]),
                        )
                        .map((p) => ({
                          nome: porExtenso(p),
                          usar: levar(aqui.id, p),
                        })),
                      ...(alvos.some((x) => lugares(x)[aqui.id])
                        ? [{ nome: t("Sem pasta"), usar: levar(aqui.id, "") }]
                        : []),
                    ]
                  : []),
                ...estudos
                  .filter(
                    (e) =>
                      e.id !== aqui.id &&
                      (passo === "mover" ||
                        alvos.some((x) => !(e.id in lugares(x)))),
                  )
                  .flatMap((e) => [
                    {
                      nome: e.nome,
                      detalhe: t("espaço"),
                      usar: levar(e.id, ""),
                    },
                    ...partesDe(e.id).map((p) => ({
                      nome: `${e.nome} · ${porExtenso(p)}`,
                      detalhe: t("espaço"),
                      fundo: true,
                      usar: levar(e.id, p),
                    })),
                  ]),
              ];
  const criarAqui = (nome: string) => {
    const pasta = nome
      .split(/\s*\/\s*/)
      .filter(Boolean)
      .join("/");
    if (!pasta) return;
    if (alvos.length) levar(aqui.id, pasta)();
    else moverPasta(m.parte!, pasta);
  };
  const desenhar = (o: Opcao, k: number): React.ReactNode => {
    if (!o) return <hr key={k} />;
    if (typeof o === "string")
      return (
        <p key={k} className="titulo-do-menu">
          {o}
        </p>
      );
    if ("sub" in o)
      return (
        <Submenu key={o.nome} nome={o.nome}>
          {Array.isArray(o.sub)
            ? (o.sub as Opcao[]).map(desenhar)
            : (o.sub as React.ReactNode)}
        </Submenu>
      );
    return (
      <button
        key={o.nome}
        type="button"
        role={
          o.marcada === undefined
            ? "menuitem"
            : o.solta
              ? "menuitemcheckbox"
              : "menuitemradio"
        }
        aria-checked={o.marcada}
        data-atalho={o.atalho}
        onClick={o.fica ? o.fazer : fazer(o.fazer)}
      >
        {o.icone ? (
          <Icone nome={o.icone} tamanho={17} />
        ) : (
          <IconeDaOpcao nome={o.nome} />
        )}
        {o.nome}
        {o.marcada && <Icone nome="feito" tamanho={16} />}
      </button>
    );
  };
  return (
    <div
      className="flutuante menu"
      role="menu"
      ref={caixa}
      style={{ left: m.x, top: m.y }}
      onKeyDown={andar}
      onContextMenu={(ev) => ev.preventDefault()}
    >
      {passo === "opcoes" && m.parte !== undefined && (
        <div
          className="cores-da-pasta"
          role="group"
          aria-label={t("Cor da pasta")}
        >
          {CORES_DE_PASTA.map((nome, c) => (
            <button
              key={nome}
              type="button"
              className="amostra"
              data-pasta={c}
              aria-label={nome}
              title={nome}
              aria-pressed={coresDe().get(m.parte!) === c}
              onClick={fazer(() => pintarPasta(m.parte!, c))}
            />
          ))}
        </div>
      )}
      {passo === "opcoes" ? (
        opcoes.map(desenhar)
      ) : (
        <Escolher
          key={passo}
          dica={
            passo === "juntar"
              ? t("Escolha a nota de destino")
              : passo === "modelo"
                ? t("Escolha o modelo")
                : passo === "mover"
                  ? t("Escolha ou crie uma pasta")
                  : t("Escolha o espaço")
          }
          destinos={destinos}
          criar={passo === "mover" ? criarAqui : undefined}
          aoFim={fechar}
        />
      )}
    </div>
  );
}
/** Um campo que filtra os lugares e, se o nome não existe, cria a parte. */
function Escolher({
  dica,
  destinos,
  criar: novo,
  aoFim,
}: {
  dica: string;
  destinos: Destino[];
  criar?: (nome: string) => void;
  aoFim: () => void;
}) {
  const [texto, setTexto] = useState(""),
    [atual, setAtual] = useState(0),
    q = normalizar(texto.trim());
  const boas = destinos
      .filter((d) => (q ? normalizar(d.nome).includes(q) : !d.fundo))
      .slice(0, 8),
    nome = texto.trim();
  const linhas: Destino[] =
    novo &&
    nome &&
    !destinos.some((d) => !d.detalhe && normalizar(d.nome) === q)
      ? [
          ...boas,
          { nome: t("Criar a pasta “{0}”", nome), usar: () => novo(nome) },
        ]
      : boas;
  const usar = (d?: Destino) => {
    if (d) {
      aoFim();
      d.usar();
    }
  };
  return (
    <div className="escolher">
      <input
        autoFocus
        value={texto}
        placeholder={dica}
        aria-label={dica}
        spellCheck={false}
        onChange={(ev) => {
          setTexto(ev.target.value);
          setAtual(0);
        }}
        onKeyDown={(ev) => {
          if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
            ev.preventDefault();
            if (linhas.length)
              setAtual(
                (n) =>
                  (n + (ev.key === "ArrowDown" ? 1 : linhas.length - 1)) %
                  linhas.length,
              );
          }
          if (ev.key === "Enter") {
            ev.preventDefault();
            usar(linhas[atual]);
          }
        }}
      />
      <div role="listbox">
        {linhas.map((d, n) => (
          <div
            key={d.nome}
            role="option"
            aria-selected={n === atual}
            onMouseMove={() => setAtual(n)}
            onClick={() => usar(d)}
          >
            <span>{d.nome}</span>
            {d.detalhe && <small>{d.detalhe}</small>}
          </div>
        ))}
      </div>
      {!linhas.length && (
        <p className="nada">
          {novo ? t("Digite o nome da pasta.") : t("Nenhum resultado.")}
        </p>
      )}
    </div>
  );
}
