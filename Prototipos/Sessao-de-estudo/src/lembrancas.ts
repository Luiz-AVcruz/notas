// As escolhas que ficam neste computador. O navegador as guarda no perfil dele, e uma cópia vai para junto das notas.
const NOMES = [
  "notas:preferencias",
  "notas:idioma",
  "notas:tema",
  "notas:biblioteca",
  "notas:detalhes",
  "notas:volume",
];
/** Diz que este perfil já se acertou com a cópia. Sem isto, ele é novo. */
const ACERTADO = "notas:acertado";

let enviar: ((tudo: string) => void) | null = null,
  avisarSemEspaco: (() => void) | null = null,
  espera = 0;
const todas = () =>
  Object.fromEntries(
    NOMES.flatMap((nome) => {
      const valor = localStorage.getItem(nome);
      return valor === null ? [] : [[nome, valor]];
    }),
  );
/** Guarda neste computador e diz se coube. O espaço do navegador tem limite, e enchê-lo não pode impedir o Notas de abrir. */
export function guardarAqui(nome: string, valor: string): boolean {
  try {
    localStorage.setItem(nome, valor);
    return true;
  } catch (e) {
    console.warn("não coube no navegador", nome, e);
    return false;
  }
}
export function lembrar(nome: string, valor: string | null) {
  if (valor === null) localStorage.removeItem(nome);
  else if (!guardarAqui(nome, valor)) return avisarSemEspaco?.();
  if (!enviar) return;
  clearTimeout(espera);
  espera = window.setTimeout(() => enviar?.(JSON.stringify(todas())), 800);
}
/** Num perfil novo, traz de volta o que estava com as notas, e diz se trouxe algo. Nos outros, vale o que está aqui. */
export function acertarLembrancas(
  guardadas: Record<string, string> | null,
  mandar: (tudo: string) => void,
  semEspaco: () => void,
): boolean {
  const novo =
    !localStorage.getItem(ACERTADO) &&
    !localStorage.getItem("notas:preferencias");
  let trouxe = false;
  if (novo)
    for (const nome of NOMES)
      if (guardadas?.[nome] && localStorage.getItem(nome) === null) {
        trouxe = guardarAqui(nome, guardadas[nome]) || trouxe;
      }
  guardarAqui(ACERTADO, "1");
  enviar = mandar;
  avisarSemEspaco = semEspaco;
  const daqui = todas();
  if (
    NOMES.some((nome) => daqui[nome] !== guardadas?.[nome]) &&
    Object.keys(daqui).length
  )
    mandar(JSON.stringify(daqui));
  return trouxe;
}
