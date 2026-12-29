// Dias escritos do jeito que se fala: "amanhã", "sexta", "30/12", "+3".
import { regiao, t } from "./idiomas";

const semAcentos = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
/** O dia no calendário de quem usa, e não o de Londres. */
export const diaDe = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const dataDe = (dia: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(a, m - 1, d);
};
export const somarDias = (dias: number, de = new Date()) =>
  new Date(de.getFullYear(), de.getMonth(), de.getDate() + dias);
export const hoje = () => diaDe(new Date());
export const ehDia = (x: unknown): x is string =>
  typeof x === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  diaDe(dataDe(x)) === x;
export const distanciaDe = (dia: string) =>
  Math.round((dataDe(dia).getTime() - dataDe(hoje()).getTime()) / 86400000);
export function rotuloDoDia(dia: string): string {
  const longe = distanciaDe(dia),
    d = dataDe(dia);
  if (longe === 0) return t("hoje");
  if (longe === 1) return t("amanhã");
  if (longe === -1) return t("ontem");
  if (longe > 1 && longe < 7)
    return d.toLocaleDateString(regiao, { weekday: "long" });
  return d.toLocaleDateString(regiao, {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() === new Date().getFullYear()
      ? {}
      : { year: "numeric" }),
  });
}
const SEMANA = [
  ["domingo", "sunday"],
  ["segunda", "monday"],
  ["terca", "tuesday"],
  ["quarta", "wednesday"],
  ["quinta", "thursday"],
  ["sexta", "friday"],
  ["sabado", "saturday"],
];
export const nomeDoDia = (n: number) =>
  somarDias((n - new Date().getDay() + 7) % 7 || 7).toLocaleDateString(regiao, {
    weekday: "long",
  });
/** O dia da semana é sempre o próximo. Dia e mês sem ano, também. */
export function lerDia(escrito: string): string | null {
  const s = semAcentos(escrito);
  if (!s) return null;
  if (["hoje", "today"].includes(s)) return hoje();
  if (["amanha", "tomorrow"].includes(s)) return diaDe(somarDias(1));
  if (["ontem", "yesterday"].includes(s)) return diaDe(somarDias(-1));
  const soma = /^\+?(\d{1,3})\s*(d|dias?|days?|s|semanas?|w|weeks?)?$/.exec(s);
  if (soma && (s[0] === "+" || soma[2]))
    return diaDe(
      somarDias(Number(soma[1]) * (/^[sw]/.test(soma[2] ?? "") ? 7 : 1)),
    );
  if (s.length > 2) {
    const n = SEMANA.findIndex((nomes) =>
      nomes.some((x) => x.startsWith(s.replace(/-feira$/, ""))),
    );
    if (n >= 0) return diaDe(somarDias((n - new Date().getDay() + 7) % 7 || 7));
  }
  const inteiro = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s),
    curto = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2}|\d{4}))?$/.exec(s);
  const [a, m, d] = inteiro
    ? inteiro.slice(1).map(Number)
    : curto
      ? [
          curto[3]
            ? Number(curto[3]) + (curto[3].length === 2 ? 2000 : 0)
            : new Date().getFullYear(),
          Number(curto[2]),
          Number(curto[1]),
        ]
      : [];
  if (!a) return null;
  const data = new Date(a, m - 1, d);
  if (data.getMonth() !== m - 1 || data.getDate() !== d) return null;
  return curto && !curto[3] && diaDe(data) < hoje()
    ? diaDe(new Date(a + 1, m - 1, d))
    : diaDe(data);
}
/** AAAA ou YYYY, MM, DD, HH e mm. "dddd" é o dia da semana e "MMMM" o nome do mês. */
export function formatar(d: Date, formato: string): string {
  const n = (x: number) => String(x).padStart(2, "0");
  return formato.replace(
    /AAAA|YYYY|MMMM|dddd|MM|DD|HH|mm/g,
    (x) =>
      ({
        AAAA: String(d.getFullYear()),
        YYYY: String(d.getFullYear()),
        MMMM: d.toLocaleDateString(regiao, { month: "long" }),
        dddd: d.toLocaleDateString(regiao, { weekday: "long" }),
        MM: n(d.getMonth() + 1),
        DD: n(d.getDate()),
        HH: n(d.getHours()),
        mm: n(d.getMinutes()),
      })[x]!,
  );
}
