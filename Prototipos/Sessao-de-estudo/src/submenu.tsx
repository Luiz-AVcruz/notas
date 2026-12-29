// Um item que abre outro menu ao lado, ao passar o mouse, clicar ou com a seta para a direita.
import { useLayoutEffect, useRef, useState } from "react";
import { Icone, IconeDaOpcao } from "./icones";

export function Submenu({
  nome,
  children,
}: {
  nome: string;
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false),
    linha = useRef<HTMLDivElement>(null),
    caixa = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!aberto || !caixa.current) return;
    const r = linha.current!.getBoundingClientRect(),
      { offsetWidth: l, offsetHeight: a } = caixa.current;
    Object.assign(caixa.current.style, {
      left: `${r.right + l + 8 > innerWidth ? r.left - l + 2 : r.right - 2}px`,
      top: `${Math.max(8, Math.min(r.top - 5, innerHeight - a - 8))}px`,
    });
  }, [aberto]);
  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight" && !aberto) {
      setAberto(true);
      requestAnimationFrame(() =>
        caixa.current
          ?.querySelector<HTMLElement>("button:not(:disabled)")
          ?.focus(),
      );
    } else if (e.key === "ArrowLeft" && aberto) {
      setAberto(false);
      linha.current!.querySelector("button")!.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div
      className="com-submenu"
      ref={linha}
      onPointerEnter={() => setAberto(true)}
      onPointerLeave={() => setAberto(false)}
      onKeyDown={tecla}
    >
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto(true)}
      >
        <IconeDaOpcao nome={nome} />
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
