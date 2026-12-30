// As peças de todo menu: o item, o que abre outro ao lado, a fileira de amostras, e como se fecha e se anda nele.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Icone, IconeDaOpcao } from "./icones";

const MARGEM = 8;
/** Mantém o menu inteiro na tela, qualquer que seja o tamanho dele. */
export function usePosicaoDoMenu(
  caixa: RefObject<HTMLElement | null>,
  onde: { x: number; y: number } | null,
  depende?: unknown,
) {
  useLayoutEffect(() => {
    const c = caixa.current;
    if (!onde || !c) return;
    Object.assign(c.style, {
      left: `${Math.max(MARGEM, Math.min(onde.x, innerWidth - c.offsetWidth - MARGEM))}px`,
      top: `${Math.max(MARGEM, Math.min(onde.y, innerHeight - c.offsetHeight - MARGEM))}px`,
    });
  }, [caixa, onde, depende]);
}
/** Clicar fora ou apertar Esc fecha. */
export function useFecharMenu(
  caixa: RefObject<HTMLElement | null>,
  aberto: unknown,
  fechar: (comTecla: boolean) => void,
  /** O que abre o menu decide sozinho se o fecha. */ menos?: string,
) {
  const ultimo = useRef(fechar);
  useLayoutEffect(() => {
    ultimo.current = fechar;
  });
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as HTMLElement;
      if (!caixa.current?.contains(alvo) && !(menos && alvo.closest?.(menos)))
        ultimo.current(false);
    };
    const sair = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      ultimo.current(true);
    };
    addEventListener("pointerdown", fora, true);
    addEventListener("keydown", sair, true);
    return () => {
      removeEventListener("pointerdown", fora, true);
      removeEventListener("keydown", sair, true);
    };
  }, [aberto, caixa, menos]);
}
/** As setas ficam no menu em que se está. Um grupo de amostras conta como um item só. */
export function andarNoMenu(
  e: {
    key: string;
    preventDefault: () => void;
    stopPropagation: () => void;
  },
  caixa: HTMLElement | null,
): boolean {
  if (!caixa || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key))
    return false;
  // Recém-aberto, o foco está no menu inteiro, e a seta entra no primeiro item.
  const ativo =
      document.activeElement !== caixa && caixa.contains(document.activeElement)
        ? (document.activeElement as HTMLElement)
        : null,
    neste = ativo?.closest(".menu") ?? caixa,
    grupo = ativo?.closest("[role=group]"),
    bs = [
      ...neste.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
    ].filter((b) => {
      const g = b.closest("[role=group]");
      return (
        b.closest(".menu") === neste &&
        (!g || b === g.querySelector("button:not(:disabled)"))
      );
    }),
    i = ativo
      ? bs.findIndex((b) => b === ativo || (grupo && grupo.contains(b)))
      : -1;
  const vai =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? bs.length - 1
        : e.key === "ArrowDown"
          ? (i + 1) % bs.length
          : (i < 0 ? bs.length - 1 : i + bs.length - 1) % bs.length;
  e.preventDefault();
  e.stopPropagation();
  bs[vai]?.focus();
  return true;
}

export interface DadosDoItem {
  nome: string;
  fazer: () => void;
  atalho?: string;
  /** Uma escolha entre várias, ou algo que liga e desliga. */ tipo?:
    "escolha" | "chave";
  marcado?: boolean;
  parado?: boolean;
  /** Apaga alguma coisa. */ perigo?: boolean;
  icone?: string;
}
export function ItemDoMenu({
  nome,
  fazer,
  atalho,
  tipo,
  marcado,
  parado,
  perigo,
  icone,
}: DadosDoItem) {
  return (
    <button
      type="button"
      role={
        tipo === "escolha"
          ? "menuitemradio"
          : tipo === "chave"
            ? "menuitemcheckbox"
            : "menuitem"
      }
      aria-checked={tipo ? !!marcado : undefined}
      className={perigo ? "perigo" : undefined}
      data-atalho={atalho}
      disabled={parado}
      onClick={fazer}
    >
      {icone ? (
        <Icone nome={icone} tamanho={17} />
      ) : (
        <IconeDaOpcao nome={nome} />
      )}
      <span>{nome}</span>
      {tipo && marcado && <Icone nome="feito" tamanho={16} />}
    </button>
  );
}

export interface Amostra {
  chave: string;
  nome: string;
  /** Sem fundo nem pasta, é a opção de voltar ao padrão. */ fundo?: string;
  /** O número da cor, entre as das pastas. */ pasta?: number;
}
/** Uma cor por amostra, em linha. As setas para os lados andam nela. */
export function FileiraDeCores({
  nome,
  cores,
  atual,
  aoEscolher,
}: {
  nome: string;
  cores: Amostra[];
  atual?: string;
  aoEscolher: (chave: string) => void;
}) {
  return (
    <div
      className="fileira-de-cores"
      role="group"
      aria-label={nome}
      onKeyDown={(e) => {
        const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key],
          bs = [...e.currentTarget.querySelectorAll("button")],
          i = bs.indexOf(document.activeElement as HTMLButtonElement);
        // Na primeira, a seta para a esquerda fecha o menu.
        if (!passo || !bs[i + passo]) return;
        e.preventDefault();
        e.stopPropagation();
        bs[i + passo].focus();
      }}
    >
      {cores.map((c) => (
        <button
          key={c.chave}
          type="button"
          role="menuitemradio"
          aria-checked={atual === c.chave}
          aria-label={c.nome}
          title={c.nome}
          className="amostra"
          data-pasta={c.pasta}
          style={c.fundo ? { background: c.fundo } : undefined}
          onClick={() => aoEscolher(c.chave)}
        >
          {!c.fundo && c.pasta === undefined && (
            <Icone nome="fechar" tamanho={14} />
          )}
        </button>
      ))}
    </div>
  );
}

/** Passar depressa por cima de outros itens, a caminho do menu ao lado, não o fecha. */
const ESPERA = 140;
export function Submenu({
  nome,
  icone,
  parado,
  children,
}: {
  nome: string;
  icone?: string;
  parado?: boolean;
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false),
    linha = useRef<HTMLDivElement>(null),
    caixa = useRef<HTMLDivElement>(null),
    espera = useRef(0);
  useEffect(() => () => clearTimeout(espera.current), []);
  const mudar = (abrir: boolean, ja = false) => {
    clearTimeout(espera.current);
    if (ja) setAberto(abrir);
    else espera.current = window.setTimeout(() => setAberto(abrir), ESPERA);
  };
  useLayoutEffect(() => {
    if (!aberto || !caixa.current) return;
    const r = linha.current!.getBoundingClientRect(),
      { offsetWidth: l, offsetHeight: a } = caixa.current;
    Object.assign(caixa.current.style, {
      left: `${r.right + l + MARGEM > innerWidth ? r.left - l + 2 : r.right - 2}px`,
      top: `${Math.max(MARGEM, Math.min(r.top - 5, innerHeight - a - MARGEM))}px`,
    });
  }, [aberto]);
  const tecla = (e: React.KeyboardEvent) => {
    const noItem = e.target === linha.current!.firstElementChild;
    if (
      noItem &&
      (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ")
    ) {
      mudar(true, true);
      requestAnimationFrame(() =>
        caixa.current
          ?.querySelector<HTMLElement>("button:not(:disabled)")
          ?.focus(),
      );
    } else if (e.key === "ArrowLeft" && aberto) {
      mudar(false, true);
      linha.current!.querySelector("button")!.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div
      className="com-submenu"
      ref={linha}
      onPointerEnter={() => !parado && mudar(true)}
      onPointerLeave={() => mudar(false)}
      onKeyDown={tecla}
    >
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={aberto}
        disabled={parado}
        onClick={() => mudar(true, true)}
      >
        {icone ? (
          <Icone nome={icone} tamanho={17} />
        ) : (
          <IconeDaOpcao nome={nome} />
        )}
        <span>{nome}</span>
        <Icone nome="direita" tamanho={15} />
      </button>
      {aberto && (
        <div
          className="flutuante menu submenu"
          role="menu"
          aria-label={nome}
          ref={caixa}
        >
          {children}
        </div>
      )}
    </div>
  );
}
