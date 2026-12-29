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
  posicionarPainel,
} from "./paineis";
import { ligado } from "./recursos";
import { acoes } from "./acoes";
import {
  ehInicio,
  estaNaPasta,
  estudo,
  estudos,
  ehInicioSemPasta,
  itens,
  lugares,
  marcarModelo,
  mudarEstudo,
  normalizar,
  descreverLugar,
  paiDaPasta,
  pastasDe,
  caminhoPorExtenso,
  type Item,
} from "./acervo";
import { mostrarNaLateral, criarPasta, nomear, novaNota } from "./biblioteca";
import {
  alternarFerramentas,
  alternarParte,
  alternarStatus,
  estaVisivel,
  BARRAS,
  type Lugar,
} from "./barras";
import { CORES_DE_PASTA, coresDe, pintarPasta } from "./cores";
import { selecionarNaLista } from "./selecao-da-lista";
import { copiarLink, copiarMarkdown } from "./exportar";
import { duplicar } from "./extrair";
import { Icone, IconeDaOpcao, ICONES } from "./icones";
import { preferencias, mudarPreferencias } from "./preferencias";
import { menus } from "./menus";
import {
  modelos,
  notasModelo,
  definirModeloDaPasta,
  restaurarInicio,
  usarComoInicio,
  usarModelo,
} from "./modelos";
import { juntarNotas } from "./mesclar";
import {
  apagar,
  ehFavorito,
  excluirPasta,
  favoritar,
  mover,
  moverPasta,
  moverVarias,
  ORDENS,
  ordenarPasta,
  pastaVazia,
  definirIconeDaNota,
  definirIconeDaPasta,
  removerPasta,
} from "./pastas";
import { alternar, som } from "./som";
import { Submenu } from "./submenu";
import { ehPaginaLarga, definirPaginaLarga } from "./documentos";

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
  const opcao = (nome: string, fazer: () => void, atalho?: string): Opcao => ({
      nome,
      fazer,
      atalho,
    }),
    incluirSe = (vale: boolean, ...o: Opcao[]) => (vale ? o : []);
  /** Numa lista dentro de uma página, só tira dela. O arquivo se exclui pela barra lateral. */
  const excluirOu = (excluir: () => void) =>
    m.tirar
      ? opcao(t("Remover"), m.tirar, "Del")
      : opcao(t("Excluir"), excluir, "Del");
  const irParaPasso = (
    nome: string,
    para: "mover" | "tambem" | "modelo" | "juntar",
  ): Opcao => ({ nome, fazer: () => setPasso(para), fica: true });
  /** Na grade, as setas andam pelas casas. Para a esquerda, na primeira coluna, fecha. */
  const navegarNaGrade = (ev: React.KeyboardEvent<HTMLDivElement>) => {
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
        onKeyDown={navegarNaGrade}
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
  const opcoesDaAba = (n: number) => [
    {
      nome: t("Fixar aba"),
      fazer: () => mudarAba(n, { fixa: !abas[n].fixa }),
      marcada: !!abas[n].fixa,
      solta: true,
    } as Opcao,
    ...incluirSe(abas[n].abertas.length > 1, {
      nome: t("Empilhar páginas"),
      fazer: () => mudarAba(n, { empilhada: !abas[n].empilhada }),
      marcada: !!abas[n].empilhada,
      solta: true,
    } as Opcao),
    null,
    ...incluirSe(
      abas.length > 1 && !abas[n].fixa,
      opcao(t("Fechar aba"), () => fecharAba(n), "Ctrl+W"),
    ),
    ...incluirSe(
      abas.length > 1,
      opcao(t("Fechar outras abas"), () => fecharOutras(n)),
    ),
    ...incluirSe(
      n < abas.length - 1,
      opcao(t("Fechar abas à direita"), () => fecharOutras(n, true)),
    ),
    ...incluirSe(abas.length > 1, null),
  ];
  const layouts = (): Opcao[] =>
    incluirSe(ligado("layouts", prefs), {
      nome: t("Layouts"),
      sub: [
        ...(aqui.layouts ?? []).map((l) => opcao(l.nome, () => abrirLayout(l))),
        ...incluirSe(!!aqui.layouts?.length, null),
        opcao(t("Gerenciar layouts…"), () => menus.mudar({ layouts: true })),
      ],
    });
  /** Os painéis de uma lateral: onde cada um fica e quais aparecem. */
  const opcoesDosPaineis = ({
    lado,
    id,
  }: {
    lado: "esquerda" | "direita";
    id?: string;
  }): Opcao[] => [
    ...incluirSe(
      !!id,
      opcao(
        lado === "esquerda"
          ? t("Mover para o painel direito")
          : t("Mover para a barra lateral"),
        () => posicionarPainel(id!, outroLado(lado)),
      ),
      null,
    ),
    t("Mostrar"),
    ...PAINEIS.filter((x) => !x.recurso || ligado(x.recurso, prefs)).map(
      (x): Opcao => ({
        nome: x.nome,
        icone: x.icone,
        fazer: () =>
          ladoDe(x.id) ? esconderPainel(x.id) : posicionarPainel(x.id, lado),
        marcada: !!ladoDe(x.id, prefs),
        solta: true,
        fica: true,
      }),
    ),
  ];
  const opcaoPaginaLarga = (id: string): Opcao => ({
    nome: t("Página larga"),
    fazer: () => definirPaginaLarga(id, !ehPaginaLarga(id)),
    marcada: ehPaginaLarga(id),
    solta: true,
  });
  const opcaoUsarComoModelo = (id: string): Opcao => ({
    nome: t("Usar como modelo"),
    fazer: () => marcarModelo(id, !itens.get(id)?.modelo),
    marcada: !!itens.get(id)?.modelo,
    solta: true,
  });
  const opcoesDaNota = (id: string) => {
    const nota = itens.get(id)!,
      daqui = aqui.id in lugares(nota);
    // O início que nasceu com o espaço não tem pasta para onde ir, e não faz sentido sem ele.
    if (ehInicioSemPasta(nota))
      return [
        ...incluirSe(
          !ehInicio(id),
          opcao(
            t("Abrir ao lado"),
            () => acoes.abrir(id, { como: "lado" }),
            t("Ctrl+clique"),
          ),
          null,
        ),
        opcaoPaginaLarga(id),
        opcaoUsarComoModelo(id),
        null,
        opcao(t("Duplicar"), () => {
          const nova = duplicar(id);
          if (nova) acoes.abrir(nova, { como: "aqui" });
        }),
        opcao(t("Copiar como Markdown"), () => void copiarMarkdown(id)),
        ...incluirSe(
          ehInicio(id),
          null,
          opcao(t("Restaurar modelo original"), restaurarInicio),
        ),
      ];
    return [
      opcao(
        t("Abrir ao lado"),
        () => acoes.abrir(id, { como: "lado" }),
        t("Ctrl+clique"),
      ),
      opcao(
        t("Abrir em nova aba"),
        () => acoes.abrir(id, { como: "aba" }),
        t("Clique do meio"),
      ),
      ...incluirSe(
        !aqui.abertas.includes(id),
        opcao(
          t("Pré-visualizar"),
          () => acoes.abrir(id, { como: "espiar" }),
          "Alt+Enter",
        ),
      ),
      ...incluirSe(
        daqui && !m.naLateral,
        opcao(t("Mostrar na barra lateral"), () => mostrarNaLateral(id)),
      ),
      null,
      opcao(t("Renomear"), () => nomear({ id }), "F2"),
      opcao(t("Duplicar"), () => {
        const nova = duplicar(id);
        if (nova) acoes.abrir(nova, { como: "aqui" });
      }),
      opcao(
        ehFavorito(id)
          ? t("Remover dos favoritos")
          : t("Adicionar aos favoritos"),
        () => favoritar(id),
      ),
      {
        nome: t("Copiar"),
        sub: [
          opcao(t("Link da nota"), () => void copiarLink(id)),
          opcao(t("Texto em Markdown"), () => void copiarMarkdown(id)),
        ],
      },
      icones(nota.icone, "nota", (icone) => definirIconeDaNota(id, icone)),
      null,
      opcaoPaginaLarga(id),
      {
        nome: t("Usar como"),
        sub: [
          {
            nome: t("Página inicial do espaço"),
            fazer: () => usarComoInicio(ehInicio(id) ? undefined : id),
            marcada: ehInicio(id),
          },
          {
            ...(opcaoUsarComoModelo(id) as object),
            nome: t("Modelo"),
            solta: undefined,
          } as Opcao,
        ],
      },
      null,
      daqui
        ? irParaPasso(t("Mover para…"), "mover")
        : opcao(t("Adicionar a este espaço"), () =>
            mover(id, { ...lugares(nota), [aqui.id]: "" }),
          ),
      ...incluirSe(
        daqui && estudos.some((e) => !(e.id in lugares(nota))),
        irParaPasso(t("Adicionar a outro espaço…"), "tambem"),
      ),
      irParaPasso(t("Mesclar com…"), "juntar"),
      ...incluirSe(
        ligado("versoes", prefs),
        opcao(t("Histórico de versões"), () => menus.mudar({ versoes: id })),
      ),
      ...incluirSe(
        daqui && Object.keys(lugares(nota)).length > 1,
        opcao(t("Remover deste espaço"), () => {
          const { [aqui.id]: _, ...resto } = lugares(nota);
          mover(
            id,
            resto,
            t(
              "“{0}” foi removida deste espaço e continua em {1}.",
              nota.titulo,
              descreverLugar({ ...nota, em: resto }),
            ),
          );
        }),
      ),
      null,
      excluirOu(() => apagar(nota)),
    ];
  };
  const opcoesDeVarios = (): Opcao[] => {
    const notas = varios.filter((x) => x.tipo === "nota"),
      ids = notas.map((x) => x.id),
      so = notas.length === varios.length,
      comuns = so && !notas.some(ehInicioSemPasta);
    return [
      t("{0} itens", varios.length),
      ...incluirSe(
        so,
        opcao(t("Abrir em novas abas"), () =>
          ids.forEach((id) => acoes.abrir(id, { como: "aba" })),
        ),
        opcao(
          ids.every(ehFavorito)
            ? t("Remover dos favoritos")
            : t("Adicionar aos favoritos"),
          () => favoritar(...ids),
        ),
        null,
      ),
      ...incluirSe(comuns, irParaPasso(t("Mover para…"), "mover"), null),
      opcao(
        t("Excluir"),
        () => {
          selecionarNaLista([]);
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
        marcada: estaVisivel(id, prefs),
        solta: true,
        fica: true,
      }),
    ),
  ];
  const opcoes: Opcao[] = m.painel
    ? opcoesDosPaineis(m.painel)
    : m.barra
      ? [
          ...partes(m.barra),
          null,
          ...incluirSe(
            m.barra === "ferramentas",
            opcao(t("Ocultar barra de ferramentas"), alternarFerramentas),
          ),
          ...incluirSe(
            m.barra === "status",
            opcao(t("Ocultar barra de status"), alternarStatus),
          ),
          opcao(t("Personalizar barras"), () =>
            menus.mudar({ config: "barras" }),
          ),
        ]
      : m.secao
        ? [
            opcao(
              m.secao === "mostrarAudios"
                ? t("Ocultar áudios")
                : t("Ocultar imagens"),
              () => mudarPreferencias({ [m.secao!]: false }),
            ),
          ]
        : m.vazio
          ? [
              ...(m.vazio === "abas"
                ? [
                    opcao(t("Nova aba"), () => abrirAba(), "Ctrl+T"),
                    ...incluirSe(
                      podeReabrir(),
                      opcao(
                        t("Reabrir aba fechada"),
                        reabrirAba,
                        "Ctrl+Shift+T",
                      ),
                    ),
                    null,
                    ...layouts(),
                    null,
                    ...partes("abas"),
                  ]
                : [
                    opcao(t("Nova nota"), () => novaNota(), "Ctrl+N"),
                    irParaPasso(t("Nova nota a partir de modelo…"), "modelo"),
                    opcao(t("Nova pasta"), () => criarPasta()),
                  ]),
              ...incluirSe(
                m.vazio === "lista",
                null,
                t("Ordenar por"),
                ...ORDENS.map(([o, nome]): Opcao => ({
                  nome,
                  fazer: () => {
                    mudarPreferencias({ ordem: o });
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
                  fazer: () =>
                    mudarPreferencias({ mostrarAudios: !mostrarAudios }),
                  marcada: mostrarAudios,
                  solta: true,
                },
                {
                  nome: t("Imagens"),
                  fazer: () =>
                    mudarPreferencias({ mostrarImagens: !mostrarImagens }),
                  marcada: mostrarImagens,
                  solta: true,
                },
                ...incluirSe(
                  !!m.recolher,
                  null,
                  opcao(m.recolher?.nome ?? "", () => m.recolher?.fazer()),
                ),
              ),
            ]
          : m.aba !== undefined
            ? [
                ...opcoesDaAba(m.aba),
                ...layouts(),
                opcao(t("Nova aba"), () => abrirAba(), "Ctrl+T"),
                ...incluirSe(
                  podeReabrir(),
                  opcao(t("Reabrir aba fechada"), reabrirAba, "Ctrl+Shift+T"),
                ),
              ]
            : m.parte !== undefined
              ? [
                  opcao(t("Nova nota"), () => novaNota(m.parte!)),
                  irParaPasso(t("Nova nota a partir de modelo…"), "modelo"),
                  opcao(t("Nova pasta"), () => criarPasta(m.parte!)),
                  null,
                  opcao(t("Renomear"), () => nomear({ pasta: m.parte! }), "F2"),
                  irParaPasso(t("Mover para…"), "mover"),
                  icones(aqui.icones?.[m.parte], "pastaCheia", (icone) =>
                    definirIconeDaPasta(m.parte!, icone),
                  ),
                  ...incluirSe(notasModelo().length > 0, {
                    nome: t("Modelo para novas notas"),
                    sub: [undefined, ...notasModelo()].map((x): Opcao => ({
                      nome: x?.titulo ?? t("Nenhum"),
                      fazer: () => definirModeloDaPasta(m.parte!, x?.id),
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
                          opcao(
                            t("Excluir pasta"),
                            () => void removerPasta(m.parte!),
                            "Del",
                          ),
                        ]
                      : [
                          opcao(
                            t("Excluir só a pasta"),
                            () => void removerPasta(m.parte!),
                          ),
                          opcao(
                            t("Excluir pasta e notas"),
                            () => excluirPasta(m.parte!),
                            "Del",
                          ),
                        ]),
                ]
              : varios.length
                ? opcoesDeVarios()
                : i!.tipo === "nota"
                  ? opcoesDaNota(i!.id)
                  : [
                      ...incluirSe(
                        i!.tipo === "audio",
                        opcao(
                          tocando ? t("Pausar") : t("Reproduzir"),
                          () => void alternar(i!.id),
                        ),
                      ),
                      opcao(t("Ir para a nota"), () =>
                        acoes.abrir(i!.id, { como: "aqui" }),
                      ),
                      null,
                      opcao(t("Renomear"), () => nomear({ id: i!.id }), "F2"),
                      null,
                      excluirOu(() => apagar(i!)),
                    ];

  const levar = (id: string, parte: string) => () => {
    const lugaresNovos = (x: Item) => {
        const em = { ...lugares(x), [id]: parte };
        if (passo === "mover" && id !== aqui.id) delete em[aqui.id];
        return em;
      },
      la = descreverLugar({ ...alvos[0], em: { [id]: parte } });
    moverVarias(
      alvos.map((x) => x.id),
      lugaresNovos,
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
              (x) =>
                x.tipo === "nota" && x.id !== i!.id && !ehInicioSemPasta(x),
            )
            .sort(
              (a, b) =>
                Number(aqui.id in lugares(b)) - Number(aqui.id in lugares(a)) ||
                b.alterado.localeCompare(a.alterado),
            )
            .map((x) => ({
              nome: x.titulo || t("Sem título"),
              detalhe: descreverLugar(x),
              usar: () => juntarNotas(i!.id, x.id),
            }))
        : passo === "modelo"
          ? modelos(!!m.parte).map((x) => ({
              nome: x.nome,
              usar: () => usarModelo(x, m.parte ?? ""),
            }))
          : !alvos.length
            ? [
                ...pastasDe(aqui.id)
                  .filter(
                    (p) =>
                      !estaNaPasta(p, m.parte!) && p !== paiDaPasta(m.parte!),
                  )
                  .map((p) => ({
                    nome: caminhoPorExtenso(p),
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
                      ...pastasDe(aqui.id)
                        .filter((p) =>
                          alvos.some((x) => p !== lugares(x)[aqui.id]),
                        )
                        .map((p) => ({
                          nome: caminhoPorExtenso(p),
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
                    ...pastasDe(e.id).map((p) => ({
                      nome: `${e.nome} · ${caminhoPorExtenso(p)}`,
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
        <ListaDeDestinos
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
function ListaDeDestinos({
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
