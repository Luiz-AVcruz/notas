// O que toca um vídeo ou um áudio longo: o elemento do navegador, para um arquivo do computador, ou a moldura do YouTube. Quem manda tocar e parar é o som.ts.
import { enderecoDe, gravarTudo, itens } from "./acervo";
import { criarLoja } from "./preferencias";

/** O que o vídeo conta a quem o comanda. */
export interface Avisos {
  /** Começou ou parou por fora do Notas, como numa tecla do teclado de mídia. */
  mudou: (tocando: boolean) => void;
  terminou: () => void;
  andou: () => void;
  leu: (dados: {
    duracao: number;
    largura?: number;
    altura?: number;
    titulo?: string;
  }) => void;
}
export interface Reprodutor {
  readonly el: HTMLElement;
  levarPara: (lugar: HTMLElement) => void;
  tocar: (de: number) => Promise<void>;
  pausar: () => void;
  ir: (t: number) => void;
  posicao: () => number;
  velocidade: (v: number) => void;
  /** De 0 a 1, como na régua. */
  volume: (v: number) => void;
  soltar: () => void;
}
/** Por que um vídeo não abriu. */
export const falhas = criarLoja<
  Record<
    string,
    "ausente" | "formato" | "parou" | "rede" | "proibido" | "removido" | null
  >
>({});

class DoComputador implements Reprodutor {
  readonly el: HTMLVideoElement;
  private tentativas = 0;
  /** Se já tentou de novo por conta própria. Depois de abrir, tem direito a mais uma vez. */
  private tentou = false;
  /** Já mostrou alguma imagem ou som, então o formato não é o problema. */
  private abriu = false;
  /** Onde estava quando parou por um erro. Vale até voltar a tocar ou mudar de ponto. */
  private parouEm: number | null = null;
  /** O navegador avisa de toda parada. Só interessam as que não partiram daqui. */
  private pedido = false;
  constructor(
    private id: string,
    private avisos: Avisos,
  ) {
    const som = itens.get(id)!.tipo === "audio",
      // Uma gravação do microfone não diz quanto dura. Ir muito além do fim faz o navegador procurar onde ela acaba.
      acharFim = () => {
        const { currentTime } = el;
        el.addEventListener(
          "durationchange",
          () => (el.currentTime = currentTime),
          { once: true },
        );
        el.currentTime = 1e101;
      };
    const el = (this.el = document.createElement("video"));
    el.preload = "metadata";
    el.playsInline = true;
    el.addEventListener("loadedmetadata", () => {
      falhas.mudar({ [id]: null });
      if (som && el.duration === Infinity) acharFim();
      avisos.leu({
        duracao: Number.isFinite(el.duration) ? el.duration : 0,
        largura: el.videoWidth,
        altura: el.videoHeight,
      });
    });
    el.addEventListener("loadeddata", () => {
      if (!this.abriu) this.tentou = false;
      this.abriu = true;
    });
    // O aviso chega depois. Se nesse meio tempo ele já voltou a tocar, ou a parar, não vale mais.
    el.addEventListener("play", () => {
      if (!this.pedido && !el.paused) avisos.mudou((this.pedido = true));
    });
    el.addEventListener("pause", () => {
      if (this.pedido && el.paused && !el.ended)
        avisos.mudou((this.pedido = false));
    });
    el.addEventListener("ended", () => {
      this.pedido = false;
      avisos.terminou();
    });
    el.addEventListener("playing", () => (this.parouEm = null));
    el.addEventListener("timeupdate", avisos.andou);
    el.addEventListener("seeked", avisos.andou);
    el.addEventListener("error", () => void this.falhou());
    this.carregar();
  }
  private endereco() {
    const i = itens.get(this.id);
    return i?.tipo === "audio"
      ? enderecoDe(i.conteudo.arquivo)
      : `/api/video/${this.id}`;
  }
  private carregar() {
    const e = this.endereco();
    this.el.src = e.startsWith("blob:") ? e : `${e}?${this.tentativas}`;
  }
  private async falhou() {
    // Um vídeo que acabou de entrar pode ainda não ter chegado ao disco, de onde o servidor tira o caminho.
    if (!this.tentou) {
      this.tentou = true;
      this.tentativas++;
      const t = this.parouEm ?? this.el.currentTime;
      await gravarTudo();
      this.carregar();
      if (t) this.el.currentTime = t;
      if (this.abriu && this.pedido) this.el.play().catch(() => {});
      return;
    }
    this.parouEm ??= this.el.currentTime;
    const r = await fetch(this.endereco(), { method: "HEAD" }).catch(
      () => null,
    );
    falhas.mudar({
      [this.id]: !r?.ok ? "ausente" : this.abriu ? "parou" : "formato",
    });
    if (this.abriu && this.pedido) this.avisos.mudou((this.pedido = false));
  }
  levarPara(lugar: HTMLElement) {
    lugar.prepend(this.el);
  }
  async tocar(de: number) {
    // Depois de parar por um erro, tocar é pedir para abrir de novo.
    if (this.parouEm !== null) {
      this.parouEm = de;
      this.tentou = false;
      this.tentativas++;
      this.carregar();
    }
    if (Math.abs(this.el.currentTime - de) > 0.05) this.el.currentTime = de;
    this.pedido = true;
    await this.el.play();
  }
  pausar() {
    this.pedido = false;
    this.el.pause();
  }
  ir(t: number) {
    this.parouEm = null;
    this.el.currentTime = t;
  }
  posicao() {
    return this.parouEm ?? this.el.currentTime;
  }
  velocidade(v: number) {
    this.el.defaultPlaybackRate = this.el.playbackRate = v;
  }
  volume(v: number) {
    this.el.volume = v * v;
  }
  soltar() {
    this.pausar();
    this.el.removeAttribute("src");
    this.el.load();
    this.el.remove();
  }
}

const YOUTUBE = "https://www.youtube-nocookie.com",
  DEMORA = 12000;
/** A conversa é por mensagens, sem trazer código do YouTube para a página. */
class DoYouTube implements Reprodutor {
  readonly el = document.createElement("iframe");
  private pronto = false;
  /** Antes de tocar pela primeira vez, o YouTube diz que está no zero, e não onde se parou. */
  private comecou = false;
  private espera: [string, unknown[]][] = [];
  private lido = { t: 0, quando: 0, tocando: false };
  private ritmo = 1;
  private altura = 1;
  private pedido = false;
  private prazo = 0;
  constructor(
    private id: string,
    private codigo: string,
    private avisos: Avisos,
  ) {
    this.el.allow = "autoplay; encrypted-media; fullscreen";
    this.el.referrerPolicy = "strict-origin-when-cross-origin";
    this.el.title = "YouTube";
    this.el.addEventListener("load", this.ouvir);
    addEventListener("message", this.receber);
  }
  /** Uma moldura que muda de lugar na página recarrega, então volta já no ponto em que estava. */
  levarPara(lugar: HTMLElement) {
    const t = this.posicao(),
      tocava = this.pedido;
    this.pronto = this.comecou = false;
    this.espera = [];
    this.lido = { t, quando: 0, tocando: false };
    const p = new URLSearchParams({
      enablejsapi: "1",
      origin: location.origin,
      autoplay: tocava ? "1" : "0",
      rel: "0",
      playsinline: "1",
      start: String(Math.floor(t)),
    });
    this.el.src = `${YOUTUBE}/embed/${this.codigo}?${p}`;
    lugar.prepend(this.el);
    if (this.ritmo !== 1) this.mandar("setPlaybackRate", this.ritmo);
    this.mandarVolume();
    clearTimeout(this.prazo);
    this.prazo = window.setTimeout(() => {
      falhas.mudar({ [this.id]: "rede" });
      if (this.pedido) this.avisos.mudou((this.pedido = false));
    }, DEMORA);
  }
  private ouvir = () =>
    this.el.contentWindow?.postMessage(
      JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
      YOUTUBE,
    );
  private receber = (e: MessageEvent) => {
    if (e.origin !== YOUTUBE || e.source !== this.el.contentWindow) return;
    let dito: { event?: string; info?: any };
    try {
      dito = JSON.parse(e.data);
    } catch {
      return;
    }
    if (!this.pronto) {
      this.pronto = true;
      clearTimeout(this.prazo);
      if (falhas.ler()[this.id]) falhas.mudar({ [this.id]: null });
      for (const [f, args] of this.espera.splice(0)) this.mandar(f, ...args);
    }
    // Pode chegar antes de se pedir para tocar. 101 e 150: o dono só deixa ver no YouTube. 2 e 100: não existe mais, ou é privado.
    if (dito.event === "onError") {
      const n = Number(dito.info);
      falhas.mudar({
        [this.id]:
          n === 101 || n === 150
            ? "proibido"
            : n === 2 || n === 100
              ? "removido"
              : "rede",
      });
      if (this.pedido) this.avisos.mudou((this.pedido = false));
      return;
    }
    const { info } = dito;
    if (!info || typeof info !== "object") return;
    // 0 terminou, 1 toca, 2 parado. Os outros são espera.
    const estado = info.playerState;
    if (estado === 1) this.comecou = true;
    if (typeof info.currentTime === "number" && this.comecou)
      this.lido = {
        ...this.lido,
        t: info.currentTime,
        quando: performance.now(),
      };
    if (info.duration || info.videoData?.title)
      this.avisos.leu({
        duracao: Number(info.duration) || 0,
        titulo: info.videoData?.title || undefined,
      });
    if ([0, 1, 2].includes(estado) && this.comecou) {
      const tocando = estado === 1;
      this.lido.tocando = tocando;
      if (estado === 0) {
        this.pedido = false;
        this.avisos.terminou();
      } else if (tocando !== this.pedido)
        this.avisos.mudou((this.pedido = tocando));
      // Depois de um clique no vídeo, o teclado volta para o Notas.
      if (document.activeElement === this.el) this.el.blur();
    }
    this.avisos.andou();
  };
  private mandar(func: string, ...args: unknown[]) {
    if (!this.pronto) return void this.espera.push([func, args]);
    this.el.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args }),
      YOUTUBE,
    );
  }
  async tocar(de: number) {
    if (/proibido|removido/.test(falhas.ler()[this.id] ?? ""))
      throw Error("o YouTube recusou o vídeo");
    this.pedido = true;
    if (Math.abs(this.posicao() - de) > 0.3 || (!this.comecou && de))
      this.irPara(de);
    this.mandar("playVideo");
  }
  pausar() {
    this.pedido = false;
    this.lido = { t: this.posicao(), quando: 0, tocando: false };
    this.mandar("pauseVideo");
  }
  private irPara(t: number) {
    this.lido = { ...this.lido, t, quando: performance.now() };
    this.mandar("seekTo", t, true);
  }
  ir(t: number) {
    // Antes de tocar, pedir um ponto ao YouTube já o faria começar.
    if (this.comecou) this.irPara(t);
    else this.lido = { t, quando: 0, tocando: false };
  }
  posicao() {
    const { t, quando, tocando } = this.lido;
    return tocando && quando
      ? t + ((performance.now() - quando) / 1000) * this.ritmo
      : t;
  }
  velocidade(v: number) {
    if (v === this.ritmo) return;
    this.ritmo = v;
    this.mandar("setPlaybackRate", v);
  }
  volume(v: number) {
    if (v === this.altura) return;
    this.altura = v;
    this.mandarVolume();
  }
  /** O YouTube guarda o último volume e o mudo dele, que podem ser outros. */
  private mandarVolume() {
    this.mandar("setVolume", Math.round(this.altura * 100));
    this.mandar(this.altura ? "unMute" : "mute");
  }
  soltar() {
    clearTimeout(this.prazo);
    removeEventListener("message", this.receber);
    this.el.remove();
  }
}

const abertos = new Map<string, Reprodutor>();
export const reprodutorAberto = (id: string) => abertos.get(id);
export function reprodutorDe(id: string, avisos: Avisos): Reprodutor {
  let r = abertos.get(id);
  if (!r) {
    const { youtube } = itens.get(id)!.conteudo;
    r = youtube
      ? new DoYouTube(id, youtube, avisos)
      : new DoComputador(id, avisos);
    abertos.set(id, r);
  }
  return r;
}
export function soltarReprodutor(id: string) {
  abertos.get(id)?.soltar();
  abertos.delete(id);
  falhas.mudar({ [id]: null });
}
