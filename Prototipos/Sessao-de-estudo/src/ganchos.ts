// Ganchos do React usados em mais de um lugar.
import { useLayoutEffect, useRef, useState } from "react";

/** Ajusta o estado quando um valor muda, antes de a tela ser desenhada com o estado antigo. Não roda na montagem. */
export function useAoMudar<T>(valor: T, ajustar: (valor: T) => void) {
  const [anterior, setAnterior] = useState<T>(() => valor);
  if (!Object.is(anterior, valor)) {
    setAnterior(() => valor);
    ajustar(valor);
  }
}

/** O valor do último desenho, para quem é chamado bem depois dele. */
export function useUltimo<T>(valor: T) {
  const ultimo = useRef(valor);
  useLayoutEffect(() => {
    ultimo.current = valor;
  });
  return ultimo;
}
