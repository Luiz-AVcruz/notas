// A barra lateral do espaço. Mostra só o que é dele: pastas, notas e, recolhidos, os áudios e as imagens que elas usam.
import { importarPdfs } from "./pdf";
import { escolherArquivos } from "./interface";
import { useAoMudar } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { irParaAbaDe, mostraSoInicio } from "./abas";
import {
  acoes,
  lerArrastado,
  definirArrastado,
  idsArrastados,
  iniciarArraste,
  avisarUsuario,
  type Como,
} from "./acoes";
import {
  ehPagina,
  criarEstudo,
  doEstudo,
  ehInicio,
  estaNaPasta,
  estudo,
  estudosEmOrdem,
  iconeDaPasta,
  iconeDoItem,
  itensIlegiveis,
  itens,
  lugares,
  mudarEstudo,
  nomeDaPasta,
  normalizar,
  descreverLugar,
  paiDaPasta,
  podeExcluirEstudo,
  formatarQuando,
  referencias,
  retomada,
  trocarEstudo,
  useEstudo,
  useLista,
  useVersaoTexto,
  type Item,
  temTempo,
  usadoEm,
  idDaPasta,
} from "./acervo";
import { coresDe } from "./cores";
import {
  selecionarNaLista,
  selecionadosNaLista,
  useSelecaoDaLista,
} from "./selecao-da-lista";
import { definirDestino } from "./previa-do-arraste";
import { excluirEspaco, SimboloDoEspaco } from "./espacos";
import { Icone } from "./icones";
import {
  alternarBiblioteca,
  alternarFoco,
  aparencia,
  preferencias,
} from "./preferencias";
import { menus } from "./menus";
import { comTecla } from "./atalhos";
import { criarNotaNaPasta } from "./modelos";
import { Deslizar } from "./animacoes";
import {
  apagar,
  montarArvore,
  chaveDaPasta,
  excluirPasta,
  moverParaFavoritos,
  moverNotas,
  moverPasta,
  renomearItem,
  novaPasta,
  ordemDaPasta,
  pastaVazia,
  removerPasta,
  renomearPasta,
} from "./pastas";
import { criarQuadro } from "./quadros";
import { alternar } from "./som";

/** Até este tanto de notas, as pastas começam abertas. Acima disso, só a pasta em que se está. */
const LIMITE_DE_NOTAS_ABERTAS = 40;
/** Os dois-pontos evitam confusão com uma pasta de mesmo nome. */
const SEM_PASTA = "sem parte:",
  FAVORITOS = "favoritos:",
  AUDIOS = "áudios:",
  IMAGENS = "imagens:",
  VIDEOS = "vídeos:";
const GRUPO_DO_TIPO: Partial<Record<Item["tipo"], string>> = {
  audio: AUDIOS,
  imagem: IMAGENS,
  video: VIDEOS,
};

export const novaNota = (pasta?: string) =>
  criarNotaNaPasta(pasta, (id) =>
    acoes.abrir(id, { como: destinoDaNotaNova() }),
  );
/** Um quadro precisa de espaço, então ganha uma aba em vez de dividir a janela. */
export const novoQuadro = (pasta?: string) =>
  acoes.abrir(criarQuadro(pasta).id, {
    como: mostraSoInicio(estudo().abertas) ? "aqui" : "aba",
  });
/** O arquivo é copiado para o acervo. O de fora continua onde está. */
export const adicionarPdf = (pasta?: string) =>
  escolherArquivos((arquivos) => {
    const novos = importarPdfs(arquivos, pasta);
    if (novos.length)
      acoes.abrir(novos[0].id, {
        como: mostraSoInicio(estudo().abertas) ? "aqui" : "aba",
      });
  }, ".pdf,application/pdf");
/** A partir do início, a nota nova toma o lugar dele. */
export const destinoDaNotaNova = () =>
  mostraSoInicio(estudo().abertas) ? "aqui" : preferencias.ler().notaNova;

const abrirPasta = (chave: string, aberta: boolean) =>
  mudarEstudo({ desdobradas: { ...estudo().desdobradas, [chave]: aberta } });
/** Abre esta pasta e as que estão em volta dela. */
const abrirPastasAte = (pasta: string) => {
  const abrir: Record<string, boolean> = { [SEM_PASTA]: true };
  for (let p = pasta; p; p = paiDaPasta(p)) abrir[p] = true;
  mudarEstudo({ desdobradas: { ...estudo().desdobradas, ...abrir } });
};
/** Troca o nome na barra lateral, de onde quer que se tenha pedido. */
export function nomear(o: { id: string } | { pasta: string }) {
  if (!aparencia.ler().biblioteca) alternarBiblioteca();
  if ("pasta" in o) {
    abrirPastasAte(paiDaPasta(o.pasta));
    return menus.mudar({ nomeando: `p:${o.pasta}` });
  }
  const i = itens.get(o.id)!;
  if (ehPagina(i)) abrirPastasAte(lugares(i)[estudo().id] ?? "");
  else abrirPasta(GRUPO_DO_TIPO[i.tipo]!, true);
  menus.mudar({ nomeando: `n:${o.id}` });
}
/** Mostra onde a nota está na barra lateral. */
export function mostrarNaLateral(id: string) {
  const { biblioteca, foco } = aparencia.ler();
  if (!biblioteca) alternarBiblioteca();
  else if (foco) alternarFoco();
  abrirPastasAte(lugares(itens.get(id)!)[estudo().id] ?? "");
  menus.mudar({ achar: `n:${id}` });
}
const soLetras = (s: string) => normalizar(s).replace(/[^\p{L}\p{N}]+/gu, " ");
/** Abre a pasta. A nota de mesmo nome que houver dentro dela serve de página dela. */
export function irParaPasta(pasta: string, origem: string, como: Como) {
  const nome = soLetras(nomeDaPasta(pasta)),
    pagina = [...itens.values()].find(
      (i) =>
        ehPagina(i) &&
        lugares(i)[estudo().id] === pasta &&
        soLetras(i.titulo) === nome,
    )?.id;
  acoes.abrir(pagina ?? idDaPasta(pasta), { como, origem });
  if (aparencia.ler().biblioteca && como !== "espiar") {
    abrirPastasAte(pasta);
    menus.mudar({ achar: `p:${pasta}` });
  }
}
export const criarPasta = (pai = "") => nomear({ pasta: novaPasta(pai) });

/** Campo que aparece no lugar do nome. Enter ou clicar fora guarda, Esc desiste. Pelo teclado, o foco volta para o nome. */
function Nome({
  valor,
  rotulo,
  aoGuardar,
  aoFim,
}: {
  valor: string;
  rotulo: string;
  aoGuardar: (nome: string) => void;
  aoFim: () => void;
}) {
  return (
    <input
      autoFocus
      defaultValue={valor}
      aria-label={rotulo}
      spellCheck={false}
      onFocus={(ev) => {
        ev.target.select();
        ev.target.scrollIntoView({ block: "nearest" });
      }}
      onBlur={(ev) => {
        const nome = ev.target.value.trim();
        if (nome && nome !== valor) aoGuardar(nome);
        aoFim();
      }}
      onKeyDown={(ev) => {
        if (ev.key !== "Enter" && ev.key !== "Escape") return;
        const campo = ev.currentTarget,
          lugar = campo.parentElement;
        ev.stopPropagation();
        if (ev.key === "Escape") campo.value = valor;
        campo.blur();
        requestAnimationFrame(() => lugar?.querySelector("button")?.focus());
      }}
    />
  );
}

/** Onde cairia o que se arrasta. "marca" é o que se vê: "dentro:pasta", ou "antes:" e "depois:" de uma linha. */
interface Alvo {
  marca: string;
  pasta?: string;
  soltar: () => string[] | undefined;
}

export function Biblioteca({ ativa }: { ativa?: string }) {
  useLista();
  useVersaoTexto();
  const { ondeParou, mostrarAudios, mostrarImagens, mostrarVideos } =
      preferencias.useEstado(),
    { nomeando, achar } = menus.useEstado();
  const e = useEstudo(),
    [filtro, setFiltro] = useState(""),
    listas = useRef<HTMLDivElement>(null);
  const [levada, setLevada] = useState<string | null>(null),
    [sobre, setSobre] = useState<string | null>(null),
    [chegou, setChegou] = useState<string[]>([]),
    escolhidas = useSelecaoDaLista();
  const { notas, materiais } = doEstudo(e.id),
    tudo = montarArvore(),
    q = normalizar(filtro.trim()),
    passaNoFiltro = (i: Item) => !q || normalizar(i.titulo).includes(q);
  const pastaDe = (id?: string) => {
    const i = id === undefined ? undefined : itens.get(id);
    return i && lugares(i)[e.id];
  };
  const minha = pastaDe(ativa),
    soltas = tudo.get("")!.notas.filter(passaNoFiltro),
    temPastas = tudo.size > 1;
  const deFora = e.abertas
    .map((id) => itens.get(id))
    .filter(
      (i) =>
        i !== undefined &&
        !(e.id in lugares(i)) &&
        e.inicio !== i.id &&
        passaNoFiltro(i),
    ) as Item[];
  const audios = materiais.filter(
      (i) => i.tipo === "audio" && passaNoFiltro(i),
    ),
    imagens = materiais.filter((i) => i.tipo === "imagem" && passaNoFiltro(i)),
    // Um link do YouTube só reproduzido, sem entrar em nenhuma nota, não vira parte do acervo à vista.
    videos = materiais.filter(
      (i) =>
        i.tipo === "video" &&
        passaNoFiltro(i) &&
        (!i.conteudo.youtube || usadoEm(i.id).length > 0),
    );
  const favoritos = (e.favoritos ?? [])
    .map((id) => itens.get(id))
    .filter((i) => i !== undefined && passaNoFiltro(i)) as Item[];
  const muitas = notas.length > LIMITE_DE_NOTAS_ABERTAS,
    padrao = (chave: string) =>
      [AUDIOS, IMAGENS, VIDEOS].includes(chave)
        ? false
        : chave === FAVORITOS ||
          !muitas ||
          (minha !== undefined &&
            (chave === SEM_PASTA ? !minha : estaNaPasta(minha, chave)));
  const estaAberta = (chave: string) =>
    !!q || (e.desdobradas?.[chave] ?? padrao(chave));
  /** Contando as pastas de dentro. */
  const quantas = (p: string): number => {
    const c = tudo.get(p)!;
    return (
      c.notas.filter(passaNoFiltro).length +
      c.pastas.reduce((t, f) => t + quantas(f), 0)
    );
  };
  const algumaAberta = [...tudo.keys()].some((p) => p && estaAberta(p));
  const recolherTudo = () =>
    mudarEstudo({
      desdobradas: {
        ...e.desdobradas,
        ...Object.fromEntries(
          [...tudo.keys()].filter(Boolean).map((p) => [p, !algumaAberta]),
        ),
        [FAVORITOS]: !algumaAberta,
        ...(algumaAberta
          ? { [AUDIOS]: false, [IMAGENS]: false, [VIDEOS]: false }
          : {}),
      },
    });

  // Ao ir para uma nota, a lista mostra onde ela está, mesmo que a pasta estivesse recolhida.
  const antes = useRef({ ativa, estudo: e.id });
  useEffect(() => {
    if (
      antes.current.estudo === e.id &&
      antes.current.ativa !== ativa &&
      minha !== undefined
    ) {
      const fechada = !minha
        ? muitas && !estaAberta(SEM_PASTA)
        : [...tudo.keys()].some(
            (p) => p && estaNaPasta(minha, p) && !estaAberta(p),
          );
      if (fechada) abrirPastasAte(minha);
    }
    antes.current = { ativa, estudo: e.id };
    requestAnimationFrame(() => {
      const l = listas.current,
        r = l?.querySelector("li.ativa, h2.ativa")?.getBoundingClientRect(),
        a = l?.getBoundingClientRect();
      if (l && r && a && (r.top < a.top || r.bottom > a.bottom))
        l.scrollTop += (r.top + r.bottom - a.top - a.bottom) / 2;
    });
    // Só quando se vai para outra nota. O que se abre ou recolhe à mão fica como está.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativa, e.id]);
  // O filtro esconderia a linha que está ganhando nome.
  useAoMudar(nomeando, (chave) => {
    if (chave) setFiltro("");
  });

  // ---------- selecionar ----------
  /** De onde parte o Shift+clique. Sem outra, é a nota aberta. */
  const ancora = useRef<string | null>(null);
  const linhas = () => [
    ...listas.current!.querySelectorAll<HTMLElement>("li[data-chave]"),
  ];
  const idsDe = (ls: HTMLElement[]) => [
    ...new Set(ls.map((l) => l.dataset.item!)),
  ];
  const limparSelecao = () => {
    ancora.current = null;
    selecionarNaLista([]);
  };
  const selecionarAte = (chave: string) => {
    const ls = linhas(),
      fim = ls.findIndex((l) => l.dataset.chave === chave),
      de = ls.findIndex((l) =>
        ancora.current
          ? l.dataset.chave === ancora.current
          : l.matches(".ativa"),
      ),
      inicio = de < 0 ? fim : de;
    ancora.current = ls[inicio].dataset.chave!;
    selecionarNaLista(
      idsDe(ls.slice(Math.min(inicio, fim), Math.max(inicio, fim) + 1)),
    );
  };
  const alternarNaSelecao = (chave: string, id: string) => {
    ancora.current = chave;
    selecionarNaLista(
      escolhidas.includes(id)
        ? escolhidas.filter((x) => x !== id)
        : idsDe(linhas()).filter((x) => x === id || escolhidas.includes(x)),
    );
  };
  useEffect(limparSelecao, [e.id]);
  // Clicar em outra parte da janela desfaz a seleção, menos no menu dela.
  const haEscolhidas = escolhidas.length > 0;
  useEffect(() => {
    if (!haEscolhidas) return;
    const fora = (ev: PointerEvent) => {
      if (!(ev.target as Element).closest?.(".biblioteca, .flutuante"))
        limparSelecao();
    };
    addEventListener("pointerdown", fora, true);
    return () => removeEventListener("pointerdown", fora, true);
  }, [haEscolhidas]);

  // ---------- arrastar ----------
  /** No meio de uma pasta, entra nela. Na beirada, fica antes ou depois. Entre notas, muda a ordem. No vazio, sai de todas as pastas. */
  const alvo = (ev: React.DragEvent): Alvo | null => {
    const a = lerArrastado(),
      notas = idsArrastados(a).filter((id) => ehPagina(itens.get(id))),
      nota = notas.at(0),
      pasta = a?.tipo === "pasta" ? a.pasta : undefined;
    if (nota === undefined && pasta === undefined) return null;
    const linhaMaisProxima = () =>
      [...listas.current!.querySelectorAll<HTMLElement>("[data-linha]")].find(
        (l) => {
          const r = l.getBoundingClientRect();
          return ev.clientY >= r.top - 5 && ev.clientY <= r.bottom + 5;
        },
      );
    const linha =
        (ev.target as HTMLElement).closest<HTMLElement>("[data-linha]") ??
        linhaMaisProxima(),
      secao = (linha ?? (ev.target as HTMLElement)).closest<HTMLElement>(
        "section",
      );
    const r = linha?.getBoundingClientRect(),
      altura = r ? (ev.clientY - r.top) / r.height : 0,
      tipo = linha?.dataset.linha![0],
      qual = linha?.dataset.linha!.slice(2) ?? "";
    if (secao?.dataset.chave === FAVORITOS) {
      if (nota === undefined || notas.includes(qual)) return null;
      return {
        marca:
          tipo === "f"
            ? `${altura > 0.5 ? "depois" : "antes"}:f:${qual}`
            : `dentro:${FAVORITOS}`,
        soltar: () => {
          moverParaFavoritos(
            notas,
            tipo === "f" ? { de: qual, depois: altura > 0.5 } : undefined,
          );
          return notas.map((n) => `f:${n}`);
        },
      };
    }
    const alvoDentro = (p: string): Alvo | null => {
      if (nota !== undefined)
        return notas.every((n) => pastaDe(n) === p)
          ? null
          : {
              marca: `dentro:${p}`,
              pasta: p,
              soltar: () => {
                moverNotas(notas, p);
                return notas.map((n) => `n:${n}`);
              },
            };
      if (paiDaPasta(pasta!) === p || estaNaPasta(p, pasta!)) return null;
      return {
        marca: `dentro:${p}`,
        pasta: p,
        soltar: () => {
          const c = moverPasta(pasta!, p);
          return c ? [`p:${c}`] : undefined;
        },
      };
    };
    const alvoEntre = (
      p: string,
      outra: string,
      depois: boolean,
    ): Alvo | null => {
      const c = tudo.get(p)!,
        lista = nota !== undefined ? c.notas.map((n) => n.id) : c.pastas,
        eu = nota ?? pasta!,
        para = lista.indexOf(outra) + (depois ? 1 : 0),
        de = lista.indexOf(eu);
      // Ao lado de onde já está, nada mudaria.
      if (
        notas.length > 1
          ? notas.includes(outra)
          : de >= 0 && (para === de || para === de + 1)
      )
        return null;
      const junto = {
        de: nota !== undefined ? outra : chaveDaPasta(outra),
        depois,
      };
      return {
        marca: `${depois ? "depois" : "antes"}:${nota !== undefined ? "n" : "p"}:${outra}`,
        pasta: p,
        soltar: () => {
          if (nota !== undefined) {
            moverNotas(notas, p, junto);
            return notas.map((n) => `n:${n}`);
          }
          const c = moverPasta(pasta!, p, junto);
          return c ? [`p:${c}`] : undefined;
        },
      };
    };
    if (tipo === "p") {
      if (pasta !== undefined && !q && !estaNaPasta(qual, pasta)) {
        const aberta = estaAberta(qual) && !pastaVazia(qual);
        if (altura < 0.28) return alvoEntre(paiDaPasta(qual), qual, false);
        if (altura > 0.72 && !aberta)
          return alvoEntre(paiDaPasta(qual), qual, true);
      }
      return alvoDentro(qual);
    }
    const onde = secao ? secao.dataset.parte : "";
    if (onde === undefined) return null;
    // Entre as notas de outra pasta só há um ponto a escolher se a ordem é manual. Senão, a nota vai para o lugar dela na ordem.
    if (
      tipo === "n" &&
      nota !== undefined &&
      !q &&
      (pastaDe(nota) === onde || ordemDaPasta(onde) === "manual")
    )
      return alvoEntre(onde, qual, altura > 0.5);
    if (secao || q) return alvoDentro(onde);
    // No vazio da lista, o que já está fora de todas as pastas vai para o fim.
    const { pastas, notas: aqui } = tudo.get("")!,
      ultima = aqui.findLast((n) => !notas.includes(n.id));
    return (
      alvoDentro("") ??
      (nota !== undefined
        ? ultima
          ? alvoEntre("", ultima.id, true)
          : null
        : pastas.length
          ? alvoEntre("", pastas.at(-1)!, true)
          : null)
    );
  };
  const espera = useRef({ pasta: "", relogio: 0, abertas: [] as string[] });
  const parar = () => {
    clearTimeout(espera.current.relogio);
    espera.current.pasta = "";
  };
  const passar = (a: Alvo | null) => {
    setSobre(a?.marca ?? null);
    // Parar em cima de uma pasta fechada abre a pasta.
    const p =
      a?.marca.startsWith("dentro:") && a.pasta && !estaAberta(a.pasta)
        ? a.pasta
        : "";
    if (p === espera.current.pasta) return;
    parar();
    if (p) {
      espera.current.pasta = p;
      espera.current.relogio = window.setTimeout(() => {
        abrirPasta(p, true);
        espera.current.abertas.push(p);
      }, 500);
    }
  };
  const comecar = (chave: string) => {
    espera.current.abertas = [];
    setLevada(chave);
  };
  /** As pastas abertas só de passagem se fecham, menos aquela em que se soltou. */
  const terminar = (onde?: string) => {
    parar();
    definirArrastado(null);
    setLevada(null);
    setSobre(null);
    const fechar = espera.current.abertas.filter(
      (p) => onde === undefined || !estaNaPasta(onde, p),
    );
    espera.current.abertas = [];
    if (fechar.length)
      mudarEstudo({
        desdobradas: {
          ...estudo().desdobradas,
          ...Object.fromEntries(fechar.map((p) => [p, false])),
        },
      });
  };
  const destacar = (
    chaves?: string[],
    bloco: ScrollLogicalPosition = "nearest",
  ) => {
    if (!chaves) return;
    setChegou(chaves);
    definirDestino(() => listas.current?.querySelector(".chegou"));
    requestAnimationFrame(() =>
      listas.current
        ?.querySelector(".chegou")
        ?.scrollIntoView({ block: bloco }),
    );
    setTimeout(() => setChegou((c) => (c === chaves ? [] : c)), 900);
  };
  useAoMudar(achar, (id) => {
    if (id) setFiltro("");
  });
  useEffect(() => {
    if (!achar) return;
    menus.mudar({ achar: null });
    // De uma pasta interessa o que tem dentro, que vem embaixo.
    // O destaque depende de a linha já estar na tela.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    destacar([achar], achar.startsWith("p:") ? "start" : "nearest");
  }, [achar]);
  const classesDeArraste = (chave: string) =>
    `${levada === chave ? " levada" : ""}${chegou.includes(chave) ? " chegou" : ""}${sobre === `antes:${chave}` ? " antes" : sobre === `depois:${chave}` ? " depois" : ""}`;

  // ---------- linhas ----------
  const cores = coresDe(),
    aoNomear = (chave: string | null) => menus.mudar({ nomeando: chave });
  const linha = (i: Item, grupo: "n" | "f" = "n") => {
    const chave = `${grupo}:${i.id}`,
      escolhida = escolhidas.includes(i.id);
    return (
      <Linha
        key={i.id}
        i={i}
        chave={chave}
        sinais={
          classesDeArraste(chave) +
          (escolhida && levada && escolhidas.length > 1 && levada !== chave
            ? " levada"
            : "")
        }
        escolhida={escolhida}
        aoEscolher={(junto) =>
          junto ? selecionarAte(chave) : alternarNaSelecao(chave, i.id)
        }
        aoAbrir={() => {
          selecionarNaLista([]);
          ancora.current = chave;
        }}
        ativa={ativa === i.id}
        aberta={e.abertas.includes(i.id)}
        nomeando={nomeando === chave}
        aoNomear={(sim) => aoNomear(sim ? chave : null)}
        aoLevar={() => comecar(chave)}
        aoLargar={() => terminar()}
        // Nos favoritos, cada nota continua com a cor da pasta dela.
        cor={
          grupo === "f" ? (cores.get(lugares(i)[e.id] ?? "") ?? "") : undefined
        }
      />
    );
  };
  const Seta = (
    <svg
      className="seta"
      viewBox="0 0 10 10"
      width="9"
      height="9"
      aria-hidden="true"
    >
      <path
        d="M3 1l4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.500"
      />
    </svg>
  );
  const grupo = (
    chave: string,
    nome: string,
    icone: string,
    lista: Item[],
    parte?: string,
  ) => {
    const aberta = estaAberta(chave);
    return (
      <section
        key={chave}
        data-chave={chave}
        data-parte={parte}
        data-pasta=""
        className={`${aberta ? "" : "recolhida"}${sobre === `dentro:${parte ?? chave}` ? " recebe" : ""}`}
      >
        <h2
          data-chave={chave}
          className={
            !aberta && ondeParou && lista.some((i) => i.id === retomada?.item)
              ? "parada"
              : ""
          }
        >
          <button
            type="button"
            aria-expanded={aberta}
            onClick={() => {
              if (!q) abrirPasta(chave, !aberta);
            }}
          >
            {Seta}
            <Icone nome={icone} tamanho={18} />
            <span>{nome}</span>
            {!aberta && <small>{lista.length}</small>}
          </button>
        </h2>
        {aberta && (
          <div className="dentro">
            <ul>
              {lista.map((i) => linha(i, chave === FAVORITOS ? "f" : "n"))}
            </ul>
          </div>
        )}
      </section>
    );
  };
  const pasta = (p: string): ReactNode => {
    const { pastas, notas: aqui } = tudo.get(p)!,
      aberta = estaAberta(p),
      nome = nomeDaPasta(p),
      chave = `p:${p}`,
      total = quantas(p),
      mudando = nomeando === chave;
    if (q && !total) return null;
    const opcoes = (x: number, y: number) =>
      menus.mudar({ lista: { parte: p, x, y } });
    return (
      <section
        key={p}
        data-chave={p}
        data-parte={p}
        data-pasta={cores.get(p) ?? ""}
        className={`${aberta ? "" : "recolhida"}${sobre === `dentro:${p}` ? " recebe" : ""}`}
      >
        <h2
          data-linha={chave}
          className={`${!aberta && ondeParou && retomada && pastaDe(retomada.item) !== undefined && estaNaPasta(pastaDe(retomada.item)!, p) ? "parada" : ""}${ativa === idDaPasta(p) ? " ativa" : ""}${classesDeArraste(chave)}`}
          onContextMenu={(ev) => {
            if (mudando) return;
            ev.preventDefault();
            opcoes(ev.clientX, ev.clientY);
          }}
        >
          {mudando ? (
            <Nome
              valor={nome}
              rotulo={t("Novo nome da pasta")}
              aoGuardar={(novo) => renomearPasta(p, novo)}
              aoFim={() => aoNomear(null)}
            />
          ) : (
            <button
              type="button"
              draggable
              aria-expanded={aberta}
              title={nome}
              onDragStart={(ev) => {
                limparSelecao();
                iniciarArraste(ev, { tipo: "pasta", pasta: p }, nome);
                comecar(chave);
              }}
              onDragEnd={() => terminar()}
              onClick={() => {
                if (!q) abrirPasta(p, !aberta);
              }}
              onKeyDown={(ev) => {
                if (ev.key === "F2") aoNomear(chave);
                if (ev.key === "Delete") {
                  if (pastaVazia(p)) removerPasta(p);
                  else excluirPasta(p);
                }
              }}
            >
              {Seta}
              <Icone nome={iconeDaPasta(p, e)} tamanho={18} />
              <span>{nome}</span>
              {!aberta && <small>{total}</small>}
            </button>
          )}
          {!mudando && (
            <button
              type="button"
              className="lateral"
              aria-label={t("Opções da pasta “{0}”", nome)}
              title={t("Opções")}
              onClick={(ev) => {
                const r = ev.currentTarget.getBoundingClientRect();
                opcoes(r.left, r.bottom + 4);
              }}
            >
              <Icone nome="mais" tamanho={15} />
            </button>
          )}
        </h2>
        {aberta && (
          <div className="dentro">
            {pastas.map(pasta)}
            <ul>{aqui.filter(passaNoFiltro).map((i) => linha(i))}</ul>
          </div>
        )}
      </section>
    );
  };
  const menuDaLista = (
    x: number,
    y: number,
    secao?: "mostrarAudios" | "mostrarImagens" | "mostrarVideos",
  ) =>
    menus.mudar({
      lista: {
        vazio: "lista",
        secao,
        recolher: temPastas
          ? {
              nome: algumaAberta ? t("Recolher tudo") : t("Expandir tudo"),
              fazer: recolherTudo,
            }
          : undefined,
        x,
        y,
      },
    });
  const teclas = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    const aqui = ev.target as HTMLElement;
    if (aqui.matches("input")) return;
    if (ev.key === "Escape" && escolhidas.length) {
      ev.preventDefault();
      ev.stopPropagation();
      return limparSelecao();
    }
    if (ev.key === "a" && ev.ctrlKey && !ev.altKey) {
      ev.preventDefault();
      return selecionarNaLista(idsDe(linhas()));
    }
    if (ev.shiftKey && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) {
      const ls = linhas(),
        l =
          ls[
            ls.indexOf(aqui.closest("li")!) + (ev.key === "ArrowDown" ? 1 : -1)
          ],
        de = aqui.closest("li")?.dataset.chave;
      ev.preventDefault();
      if (!l || !de) return;
      if (!escolhidas.length) ancora.current = de;
      l.querySelector("button")!.focus();
      selecionarAte(l.dataset.chave!);
      return;
    }
    if (/^Arrow/.test(ev.key) && !ev.altKey) limparSelecao();
    if (!/^Arrow/.test(ev.key) || ev.altKey) return;
    const bs = [
        ...ev.currentTarget.querySelectorAll<HTMLButtonElement>(
          "h2 > button:first-child, li > button:first-child",
        ),
      ],
      b = aqui.closest("h2, li")?.querySelector("button") as HTMLButtonElement,
      i = bs.indexOf(b),
      aberta = b.getAttribute("aria-expanded");
    ev.preventDefault();
    if (ev.key === "ArrowDown") bs[i + 1]?.focus();
    else if (ev.key === "ArrowUp") bs[i - 1]?.focus();
    // Para a direita, abre e depois entra. Para a esquerda, fecha e depois sai para a pasta de cima.
    else if (ev.key === "ArrowRight") {
      if (aberta === "false") b.click();
      else if (
        aberta === "true" &&
        b.closest("section")!.contains(bs[i + 1] ?? null)
      )
        bs[i + 1].focus();
    } else if (aberta === "true") b.click();
    else
      (aberta === null
        ? b.closest("section")
        : b.closest("section")!.parentElement!.closest("section")
      )
        ?.querySelector<HTMLButtonElement>("h2 > button")
        ?.focus();
  };
  return (
    <nav
      className="biblioteca"
      aria-label={t("Notas")}
      onContextMenu={(ev) => {
        if (
          ev.defaultPrevented ||
          ev.shiftKey ||
          (ev.target as HTMLElement).matches("input")
        )
          return;
        ev.preventDefault();
        const s = (ev.target as HTMLElement).closest("section")?.dataset.chave;
        menuDaLista(
          ev.clientX,
          ev.clientY,
          s === AUDIOS
            ? "mostrarAudios"
            : s === IMAGENS
              ? "mostrarImagens"
              : s === VIDEOS
                ? "mostrarVideos"
                : undefined,
        );
      }}
    >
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
            aria-label={t("Filtrar notas")}
            spellCheck={false}
          />
        </label>
        <button
          type="button"
          aria-label={t("Nova nota")}
          title={comTecla(t("Nova nota (Ctrl+N ou Alt+N)"))}
          onClick={() => novaNota()}
        >
          <Icone nome="notaNova" tamanho={19} />
        </button>
        <button
          type="button"
          aria-label={t("Nova pasta")}
          title={t("Nova pasta")}
          onClick={() => criarPasta()}
        >
          <Icone nome="pastaNova" tamanho={19} />
        </button>
        <button
          type="button"
          className="estreito"
          aria-label={t("Opções da lista")}
          title={t("Opções da lista")}
          onClick={(ev) => {
            const r = ev.currentTarget.getBoundingClientRect();
            menuDaLista(r.right - 230, r.bottom + 4);
          }}
        >
          <Icone nome="mais" tamanho={17} />
        </button>
      </div>
      <Deslizar
        dentro={listas}
        itens="li[data-chave], h2"
        lista={`${e.id} ${q}`}
      >
        <div
          ref={listas}
          className={`listas${sobre === "dentro:" ? " recebe" : ""}`}
          onKeyDown={teclas}
          onDragOver={(ev) => {
            const a = alvo(ev);
            if (a) {
              ev.preventDefault();
              ev.dataTransfer.dropEffect = "move";
            }
            passar(a);
          }}
          onDragLeave={(ev) => {
            if (!ev.currentTarget.contains(ev.relatedTarget as Node | null))
              passar(null);
          }}
          onDrop={(ev) => {
            const a = alvo(ev);
            if (!a) return terminar();
            ev.preventDefault();
            terminar(a.pasta);
            destacar(a.soltar());
            limparSelecao();
          }}
          onClick={(ev) => {
            if (!(ev.target as HTMLElement).closest("li, button"))
              limparSelecao();
          }}
        >
          {favoritos.length > 0 &&
            grupo(FAVORITOS, t("Favoritos"), "estrela", favoritos)}
          {deFora.length > 0 && (
            <section data-chave="fora:">
              <h2 data-chave="fora:">
                <span>{t("De outro espaço")}</span>
              </h2>
              <ul>{deFora.map((i) => linha(i))}</ul>
            </section>
          )}
          {tudo.get("")!.pastas.map(pasta)}
          {/* Com poucas notas, as que não têm pasta ficam à vista, sem título. */}
          {soltas.length > 0 &&
            (muitas && temPastas ? (
              grupo(SEM_PASTA, t("Sem pasta"), "nota", soltas, "")
            ) : (
              <section data-parte="">
                <ul>{soltas.map((i) => linha(i))}</ul>
              </section>
            ))}
          {/* Ao filtrar, o que está oculto também aparece. */}
          {audios.length > 0 &&
            (mostrarAudios || !!q) &&
            grupo(AUDIOS, t("Áudios"), "onda", audios)}
          {imagens.length > 0 &&
            (mostrarImagens || !!q) &&
            grupo(IMAGENS, t("Imagens"), "imagem", imagens)}
          {videos.length > 0 &&
            (mostrarVideos || !!q) &&
            grupo(VIDEOS, t("Vídeos"), "video", videos)}
          {!notas.length && !q && (
            <p className="nada">{t("Este espaço ainda não tem notas.")}</p>
          )}
          {!!q &&
            !deFora.length &&
            !notas.some(passaNoFiltro) &&
            !materiais.some(passaNoFiltro) && (
              <p className="nada">
                {t("Nenhum título com “{0}” neste espaço.", filtro.trim())}
                <button
                  type="button"
                  onClick={() => menus.mudar({ busca: filtro.trim() })}
                >
                  {t("Buscar em todas as notas")}
                </button>
              </p>
            )}
          {!!itensIlegiveis.length && (
            <p className="nada">
              {itensIlegiveis.length === 1
                ? t(
                    "{0} arquivo não pôde ser lido em dados: {1}",
                    itensIlegiveis.length,
                    itensIlegiveis.join(", "),
                  )
                : t(
                    "{0} arquivos não puderam ser lidos em dados: {1}",
                    itensIlegiveis.length,
                    itensIlegiveis.join(", "),
                  )}
            </p>
          )}
        </div>
      </Deslizar>
    </nav>
  );
}

interface PropsDaLinha {
  i: Item;
  chave: string;
  sinais: string;
  ativa: boolean;
  aberta: boolean;
  nomeando: boolean;
  escolhida: boolean;
  cor?: number | "";
  aoEscolher: (junto: boolean) => void;
  aoAbrir: () => void;
  aoNomear: (sim: boolean) => void;
  aoLevar: () => void;
  aoLargar: () => void;
}
function Linha({
  i,
  chave,
  sinais,
  ativa,
  aberta,
  nomeando,
  escolhida,
  cor,
  aoEscolher,
  aoAbrir,
  aoNomear,
  aoLevar,
  aoLargar,
}: PropsDaLinha) {
  const nota = ehPagina(i),
    parou =
      !aberta && preferencias.ler().ondeParou && retomada?.item === i.id
        ? retomada
        : undefined,
    daqui = estudo().id in lugares(i);
  const abrir = (ev: { altKey: boolean; ctrlKey: boolean }) => {
    aoAbrir();
    const como = ev.altKey
      ? "espiar"
      : ev.ctrlKey
        ? "lado"
        : nota
          ? preferencias.ler().aoClicar
          : "aqui";
    if (como !== "aba" || !irParaAbaDe(i.id)) acoes.abrir(i.id, { como });
  };
  const clicar = (ev: React.MouseEvent<HTMLElement>) => {
    if (!ev.shiftKey && !ev.altKey) return abrir(ev);
    ev.currentTarget.focus();
    aoEscolher(ev.shiftKey);
  };
  const variosSelecionados = () =>
    escolhida && selecionadosNaLista().length > 1
      ? selecionadosNaLista()
      : undefined;
  const opcoes = (x: number, y: number) => {
    const v = variosSelecionados();
    if (!v) selecionarNaLista([]);
    menus.mudar({
      lista: {
        ...(v
          ? { ids: v.map((x) => x.id) }
          : { id: i.id, naLateral: chave.startsWith("n:") }),
        x,
        y,
      },
    });
  };
  const dica = t(
    "{0}{1} Arraste para pôr numa página{2}.",
    parou ? t("Você parou aqui ({0}). ", formatarQuando(parou.quando)) : "",
    nota
      ? t(
          "{0}Ctrl+clique abre ao lado. Shift+clique e Alt+clique selecionam.",
          daqui ? "" : t("Fica em {0}. ", descreverLugar(i)),
        )
      : t("{0}. O clique leva até a nota onde está.", i.titulo),
    nota ? t(" ou em outra pasta") : "",
  );
  return (
    <li
      data-linha={nota ? chave : undefined}
      data-chave={chave}
      data-item={i.id}
      data-pasta={cor}
      className={`${aberta ? "aberta" : ""}${escolhida ? " escolhida" : ""}${ativa ? " ativa" : ""}${parou ? " parada" : ""}${sinais}`}
      onContextMenu={(ev) => {
        if (nomeando) return;
        ev.preventDefault();
        opcoes(ev.clientX, ev.clientY);
      }}
    >
      {nomeando ? (
        <Nome
          valor={i.titulo}
          rotulo={t("Novo nome")}
          aoGuardar={(t) => renomearItem(i, t)}
          aoFim={() => aoNomear(false)}
        />
      ) : (
        <button
          type="button"
          draggable
          title={dica}
          aria-pressed={escolhida || undefined}
          onDragStart={(ev) => {
            const v = variosSelecionados();
            if (!v) selecionarNaLista([]);
            iniciarArraste(
              ev,
              { tipo: "item", id: i.id, ids: v?.map((x) => x.id) },
              v ? t("{0} itens", v.length) : i.titulo || t("Sem título"),
            );
            aoLevar();
          }}
          onDragEnd={aoLargar}
          onMouseDown={(ev) => {
            if (ev.button === 1) ev.preventDefault();
          }}
          onAuxClick={(ev) => {
            if (ev.button === 1)
              acoes.abrir(i.id, { como: nota ? "aba" : "aqui" });
          }}
          onClick={clicar}
          onKeyDown={(ev) => {
            if (ev.key === "Enter") {
              ev.preventDefault();
              abrir(ev);
            }
            if (ev.key === "F2") aoNomear(true);
            if (ev.key === "Delete") {
              const v = variosSelecionados() ?? [i];
              selecionarNaLista([]);
              apagar(...v);
            }
          }}
        >
          {(i.tipo !== "nota" || i.icone || ehInicio(i.id)) && (
            <Icone
              nome={!i.icone && ehInicio(i.id) ? "inicio" : iconeDoItem(i)}
              tamanho={16}
            />
          )}
          <span>{i.titulo}</span>
        </button>
      )}
      {!nomeando &&
        nota &&
        referencias(i).some((x) => itens.get(x)?.tipo === "audio") && (
          <span className="tem-audio" title={t("Tem gravação")}>
            <Icone nome="onda" tamanho={14} />
          </span>
        )}
      {!nomeando && (
        <span className="laterais">
          {nota ? (
            <button
              type="button"
              className="lateral"
              aria-label={t("Abrir “{0}” ao lado", i.titulo)}
              title={t("Abrir ao lado")}
              onClick={() => acoes.abrir(i.id, { como: "lado" })}
            >
              <Icone nome="lado" tamanho={15} />
            </button>
          ) : (
            temTempo(i.id) && (
              <button
                type="button"
                className="lateral"
                aria-label={t("Reproduzir “{0}”", i.titulo)}
                title={t("Reproduzir")}
                onClick={() => alternar(i.id)}
              >
                <Icone nome="tocar" tamanho={15} />
              </button>
            )
          )}
          <button
            type="button"
            className="lateral"
            aria-label={t("Opções de “{0}”", i.titulo)}
            title={t("Opções")}
            onClick={(ev) => {
              const r = ev.currentTarget.getBoundingClientRect();
              opcoes(r.left, r.bottom + 4);
            }}
          >
            <Icone nome="mais" tamanho={15} />
          </button>
        </span>
      )}
    </li>
  );
}

// ---------- espaços ----------
export function MenuDeEspacos() {
  useLista();
  const e = useEstudo(),
    [aberto, setAberto] = useState(false),
    [nome, setNome] = useState(""),
    caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (ev: PointerEvent) => {
      if (!caixa.current?.contains(ev.target as Node)) setAberto(false);
    };
    addEventListener("pointerdown", fora, true);
    return () => removeEventListener("pointerdown", fora, true);
  }, [aberto]);
  const editar = (id: string, b: Element) => {
    const r = b.getBoundingClientRect();
    setAberto(false);
    menus.mudar({ espaco: { id, x: r.left, y: r.bottom + 4 } });
  };
  return (
    <div
      className="estudos"
      ref={caixa}
      onKeyDown={(ev) => {
        if (ev.key === "Escape") setAberto(false);
      }}
    >
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto(!aberto)}
        onContextMenu={(ev) => {
          ev.preventDefault();
          editar(e.id, ev.currentTarget);
        }}
      >
        <SimboloDoEspaco e={e} />
        <span>{e.nome}</span>
        <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true">
          <path
            d="M1 1l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.500"
          />
        </svg>
      </button>
      {aberto && (
        <div className="flutuante menu">
          {estudosEmOrdem().map((x) => (
            <div key={x.id} className="um-estudo">
              <button
                type="button"
                aria-current={x.id === e.id}
                onClick={() => {
                  setAberto(false);
                  if (x.id !== e.id) trocarEstudo(x.id);
                }}
              >
                <SimboloDoEspaco e={x} />
                <span>
                  <strong>{x.nome}</strong>
                  <small>
                    {formatarQuando(x.alterado)}
                    {x.proximo && ` · ${x.proximo}`}
                  </small>
                </span>
              </button>
              <button
                type="button"
                className="lateral"
                aria-label={t("Editar “{0}”", x.nome)}
                title={t("Editar")}
                onClick={(ev) => editar(x.id, ev.currentTarget)}
              >
                <Icone nome="caneta" tamanho={14} />
              </button>
              {podeExcluirEstudo(x.id) && (
                <button
                  type="button"
                  className="lateral"
                  aria-label={t("Excluir o espaço “{0}”", x.nome)}
                  title={t("Excluir espaço vazio")}
                  onClick={() => excluirEspaco(x.id)}
                >
                  <Icone nome="fechar" tamanho={13} />
                </button>
              )}
            </div>
          ))}
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const n = nome.trim();
              if (!n) return;
              setNome("");
              setAberto(false);
              criarEstudo(n);
            }}
          >
            <input
              value={nome}
              onChange={(ev) => setNome(ev.target.value)}
              placeholder={t("Novo espaço")}
              aria-label={t("Nome do novo espaço")}
              spellCheck={false}
            />
            <button type="submit" disabled={!nome.trim()}>
              {t("Criar")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
