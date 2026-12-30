// O elemento que toca um vídeo do computador. Quem manda tocar e parar é o som.ts.
import { gravarTudo } from "./acervo";
import { criarLoja } from "./preferencias";

/** O que o vídeo conta a quem o comanda. */
export interface Avisos {
  /** Começou ou parou por fora do Notas, como numa tecla do teclado de mídia. */
  mudou: (tocando: boolean) => void;
  terminou: () => void;
  andou: () => void;
  leu: (dados: { duracao: number; largura: number; altura: number }) => void;
}
/** Por que um vídeo não abriu. */
export const falhas = criarLoja<Record<string, "ausente" | "formato" | null>>(
  {},
);

export class Reprodutor {
  readonly el = document.createElement("video");
  private tentativas = 0;
  /** O navegador avisa de toda parada. Só interessam as que não partiram daqui. */
  private pedido = false;
  constructor(
    private id: string,
    avisos: Avisos,
  ) {
    const { el } = this;
    el.preload = "metadata";
    el.playsInline = true;
    el.addEventListener("loadedmetadata", () => {
      falhas.mudar({ [id]: null });
      avisos.leu({
        duracao: Number.isFinite(el.duration) ? el.duration : 0,
        largura: el.videoWidth,
        altura: el.videoHeight,
      });
    });
    el.addEventListener("play", () => {
      if (!this.pedido) avisos.mudou((this.pedido = true));
    });
    el.addEventListener("pause", () => {
      if (this.pedido && !el.ended) avisos.mudou((this.pedido = false));
    });
    el.addEventListener("ended", () => {
      this.pedido = false;
      avisos.terminou();
    });
    el.addEventListener("timeupdate", avisos.andou);
    el.addEventListener("seeked", avisos.andou);
    el.addEventListener("error", () => void this.falhou());
    this.carregar();
  }
  private carregar() {
    this.el.src = `/api/video/${this.id}?${this.tentativas}`;
  }
  private async falhou() {
    // Um vídeo que acabou de entrar pode ainda não ter chegado ao disco, de onde o servidor tira o caminho.
    if (!this.tentativas++) {
      const t = this.el.currentTime;
      await gravarTudo();
      this.carregar();
      if (t) this.el.currentTime = t;
      return;
    }
    const r = await fetch(`/api/video/${this.id}`, { method: "HEAD" }).catch(
      () => null,
    );
    falhas.mudar({ [this.id]: r?.ok ? "formato" : "ausente" });
  }
  async tocar(de: number) {
    if (Math.abs(this.el.currentTime - de) > 0.05) this.el.currentTime = de;
    this.pedido = true;
    await this.el.play();
  }
  pausar() {
    this.pedido = false;
    this.el.pause();
  }
  ir(t: number) {
    this.el.currentTime = t;
  }
  posicao() {
    return this.el.currentTime;
  }
  velocidade(v: number) {
    this.el.defaultPlaybackRate = this.el.playbackRate = v;
  }
  soltar() {
    this.pausar();
    this.el.removeAttribute("src");
    this.el.load();
    this.el.remove();
  }
}

const abertos = new Map<string, Reprodutor>();
export const reprodutorAberto = (id: string) => abertos.get(id);
export function reprodutorDe(id: string, avisos: Avisos): Reprodutor {
  let r = abertos.get(id);
  if (!r) abertos.set(id, (r = new Reprodutor(id, avisos)));
  return r;
}
export function soltarReprodutor(id: string) {
  abertos.get(id)?.soltar();
  abertos.delete(id);
  falhas.mudar({ [id]: null });
}
