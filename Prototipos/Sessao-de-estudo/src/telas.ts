// Em que lugar da janela cada vídeo aparece. O elemento é um só: vai para a nota que está à vista e, se ele toca fora dela, para o canto da janela.
import { itens } from "./acervo";
import { criarLoja } from "./preferencias";
import { reprodutorAberto } from "./reprodutor";
import { deixarDeMostrar, pausar, som, videoDe } from "./som";

/** As molduras de cada vídeo. A última é a preferida. */
const molduras = new Map<string, HTMLElement[]>(),
  aVista = new WeakSet<HTMLElement>();
export const flutuando = criarLoja<{ id: string | null }>({ id: null });
let canto: HTMLElement | null = null;

export function acomodar(id: string) {
  const lista = molduras.get(id) ?? [],
    visivel = lista.findLast((m) => aVista.has(m));
  // Uma nota com muitos vídeos só abre os que aparecem.
  if (visivel && itens.has(id)) videoDe(id);
  const r = reprodutorAberto(id);
  if (!r) return;
  const { audio, tocando } = som.ler(),
    flutua = !visivel && audio === id && (tocando || flutuando.ler().id === id),
    destino = visivel ?? (flutua ? canto : lista.at(-1));
  if (destino && r.el.parentElement !== destino) destino.prepend(r.el);
  if (flutua !== (flutuando.ler().id === id))
    flutuando.mudar({ id: flutua ? id : null });
  if (!destino) deixarDeMostrar(id);
}
const observador = new IntersectionObserver(
  (vistas) => {
    for (const { target, intersectionRatio } of vistas) {
      const m = target as HTMLElement;
      if (intersectionRatio > 0.2) aVista.add(m);
      else aVista.delete(m);
      acomodar(m.dataset.video!);
    }
  },
  { threshold: [0, 0.2, 0.21] },
);
let ultimo: string | null = null;
som.ouvir(() => {
  const { audio } = som.ler();
  for (const id of new Set([ultimo, audio])) if (id) acomodar(id);
  ultimo = audio;
});

export function mostrarEm(m: HTMLElement) {
  const id = m.dataset.video!;
  molduras.set(id, [...(molduras.get(id) ?? []), m]);
  observador.observe(m);
}
/** Precisa acontecer antes de a moldura sair da página: um vídeo que fica um instante fora dela para de tocar. */
export function tirarTelas(dentro: HTMLElement) {
  const saem = dentro.matches("[data-video]")
    ? [dentro]
    : dentro.querySelectorAll<HTMLElement>("[data-video]");
  for (const m of saem) {
    const id = m.dataset.video!,
      lista = molduras.get(id);
    if (!lista?.includes(m)) continue;
    observador.unobserve(m);
    aVista.delete(m);
    molduras.set(
      id,
      lista.filter((x) => x !== m),
    );
    acomodar(id);
  }
}
/** Traz o vídeo para a moldura em que se clicou, quando ele está em outra. */
export function preferir(m: HTMLElement) {
  const id = m.dataset.video!,
    lista = molduras.get(id) ?? [];
  molduras.set(id, [...lista.filter((x) => x !== m), m]);
  acomodar(id);
}
export function definirCanto(m: HTMLElement | null) {
  canto = m;
}
export function fecharFlutuante() {
  const { id } = flutuando.ler();
  if (!id) return;
  pausar();
  flutuando.mudar({ id: null });
  acomodar(id);
}
