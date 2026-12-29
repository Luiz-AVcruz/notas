// Abas do estudo e o caminho percorrido em cada uma. Uma aba guarda as páginas que estavam lado a lado.
import { avisarUsuario } from "./acoes";
import { t } from "./idiomas";
import {
  eInicio,
  estudo,
  garantirInicio,
  itens,
  mudarEstudo,
  novoId,
  type Aba,
  type Estudo,
} from "./acervo";

/** Todas as abas, já com o que está na tela agora. */
export function abasDe(e: Estudo): { lista: Aba[]; atual: number } {
  const lista = e.abas?.length
      ? e.abas
      : [{ id: "primeira", abertas: [], ativa: 0 }],
    atual = Math.min(e.aba ?? 0, lista.length - 1);
  return {
    lista: lista.with(atual, {
      ...lista[atual],
      abertas: e.abertas,
      ativa: e.ativa,
    }),
    atual,
  };
}
/** Troca só o que se diz sobre a aba: se está fixada e como ficam as páginas dela. */
export function mudarAba(i: number, m: Pick<Aba, "fixa" | "empilhada">) {
  const { lista } = abasDe(estudo());
  if (lista[i]) mudarEstudo({ abas: lista.with(i, { ...lista[i], ...m }) });
}
export const abaAtual = () => {
  const { lista, atual } = abasDe(estudo());
  return lista[atual];
};
const mostrar = (lista: Aba[], atual: number) =>
  mudarEstudo({
    abas: lista,
    aba: atual,
    abertas: lista[atual].abertas.filter((id) => itens.has(id)),
    ativa: lista[atual].ativa,
  });

export function irParaAba(i: number) {
  const { lista, atual } = abasDe(estudo());
  if (i !== atual && lista[i]) mostrar(lista, i);
}
export function andarNasAbas(passo: number) {
  const { lista, atual } = abasDe(estudo());
  irParaAba((atual + passo + lista.length) % lista.length);
}
/** Sem nada a mostrar, mostra o início. */
export function abrirAba(abertas: string[] = [garantirInicio()]) {
  const { lista, atual } = abasDe(estudo());
  mostrar(
    lista.toSpliced(atual + 1, 0, { id: novoId(), abertas, ativa: 0 }),
    atual + 1,
  );
}
/** Se só o início está aberto, ou nada, que é como uma aba fica se a nota dela é excluída. */
export const soInicio = (abertas: string[]) => {
  const ha = abertas.filter((id) => itens.has(id));
  return !ha.length || (ha.length === 1 && eInicio(ha[0]));
};
/** Mostra o início nesta aba. Voltar traz de novo o que estava aberto. */
export function irParaInicio() {
  const id = garantirInicio();
  if (estudo().abertas.length !== 1 || estudo().abertas[0] !== id)
    mudarEstudo({ abertas: [id], ativa: 0 });
}
/** Mostra o início sem tirar nada de onde está: numa aba vazia que já exista ou numa nova. */
export function abrirInicio() {
  const { lista, atual } = abasDe(estudo()),
    vazia = lista.findIndex((a) => soInicio(a.abertas));
  if (vazia < 0) abrirAba();
  else if (vazia !== atual) irParaAba(vazia);
}
export function fecharAba(i = abasDe(estudo()).atual) {
  const { lista, atual } = abasDe(estudo());
  if (lista.length < 2 || !lista[i]) return;
  if (lista[i].fixa)
    return avisarUsuario(t("Esta aba está fixada. Desafixe antes de fechar."));
  if (!soInicio(lista[i].abertas))
    fechadas.push({ estudo: estudo().id, aba: lista[i], onde: i });
  caminhos.delete(`${estudo().id}:${lista[i].id}`);
  mostrar(
    lista.toSpliced(i, 1),
    i < atual ? atual - 1 : Math.min(atual, lista.length - 2),
  );
}

const fechadas: { estudo: string; aba: Aba; onde: number }[] = [];
export const podeReabrir = () => fechadas.some((f) => f.estudo === estudo().id);
export function reabrirAba() {
  const i = fechadas.findLastIndex((f) => f.estudo === estudo().id);
  if (i < 0) return;
  const [{ aba, onde }] = fechadas.splice(i, 1),
    { lista } = abasDe(estudo()),
    lugar = Math.min(onde, lista.length);
  mostrar(lista.toSpliced(lugar, 0, { ...aba, id: novoId() }), lugar);
}
/** Fecha todas menos esta. Com "aDireita", só as que vêm depois dela. */
export function fecharOutras(i: number, aDireita = false) {
  const { lista, atual } = abasDe(estudo()),
    fica = (n: number) => n === i || (aDireita && n < i) || !!lista[n].fixa;
  lista.forEach((aba, onde) => {
    if (!fica(onde) && !soInicio(aba.abertas))
      fechadas.push({ estudo: estudo().id, aba, onde });
  });
  const resto = lista.filter((_, n) => fica(n)),
    minha = resto.findIndex((a) => a.id === lista[fica(atual) ? atual : i].id);
  mostrar(resto, minha);
}
export function moverAba(de: number, para: number) {
  const { lista, atual } = abasDe(estudo()),
    aba = lista[de];
  if (!aba || de === para) return;
  const nova = lista.toSpliced(de, 1).toSpliced(para, 0, aba),
    aqui = lista[atual].id;
  mostrar(
    nova,
    nova.findIndex((a) => a.id === aqui),
  );
}
/** Vai para a aba em que a nota já está. */
export function irParaAbaDe(id: string) {
  const { lista } = abasDe(estudo()),
    i = lista.findIndex((a) => a.abertas.includes(id));
  if (i < 0) return false;
  irParaAba(i);
  return true;
}

// ---------- voltar e avançar ----------
type Lugar = Pick<Aba, "abertas" | "ativa">;
const caminhos = new Map<
  string,
  { atras: Lugar[]; frente: Lugar[]; agora: Lugar }
>();
const daqui = () => {
  const e = estudo(),
    { lista, atual } = abasDe(e);
  return `${e.id}:${lista[atual].id}`;
};
const nota = (l: Lugar) => l.abertas[l.ativa];
/** Chamado a cada mudança na tela. Só trocar de nota conta como passo; passar o foco entre duas páginas abertas não. */
export function anotarPasso() {
  const { abertas, ativa } = estudo(),
    chave = daqui(),
    agora = { abertas, ativa },
    c = caminhos.get(chave);
  if (!c) {
    caminhos.set(chave, { atras: [], frente: [], agora });
    return;
  }
  if (c.agora.abertas.join() !== abertas.join()) {
    if (nota(c.agora)) {
      c.atras.push(c.agora);
      c.frente = [];
    }
  }
  c.agora = agora;
}
const existe = (l: Lugar) => l.abertas.some((id) => itens.has(id));
export function podeAndar(paraTras: boolean) {
  const c = caminhos.get(daqui());
  return !!c && (paraTras ? c.atras : c.frente).some(existe);
}
export function andar(paraTras: boolean) {
  const c = caminhos.get(daqui());
  if (!c) return;
  const de = paraTras ? c.atras : c.frente;
  let l = de.pop();
  while (l && !existe(l)) l = de.pop();
  if (!l) return;
  (paraTras ? c.frente : c.atras).push(c.agora);
  c.agora = {
    abertas: l.abertas.filter((id) => itens.has(id)),
    ativa: l.ativa,
  };
  mudarEstudo(c.agora);
}
