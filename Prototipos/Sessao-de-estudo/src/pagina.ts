// Uma página aberta: o editor principal e as notas incorporadas nele, na mesma escala e com o mesmo desfazer.
import type { EditorVivo } from "./editor";
import { noWebKit } from "./arraste-proprio";
import { mostrarCursor } from "./recolher";
import { momentosDe, type TrechoLigado } from "./extensoes";
import { criarLoja, preferencias } from "./preferencias";
import { inicioDe, type Momento } from "./som";
import { desfazerOuRefazer } from "./documentos";

/** A largura normal da folha. O texto começa depois da margem, onde ficam as etiquetas e as alças. */
export const LARGURA = 760,
  MARGEM = 72;
/** Aumenta a página inteira, e não só a letra, para os riscos continuarem no lugar em relação ao texto. */
const TAMANHO = 1.18;
/** O mínimo a mostrar de cada lado do texto quando falta espaço: à esquerda cabem as etiquetas, à direita só um respiro. */
const MARGEM_MINIMA = { esquerda: 58, direita: 20 };
export const TEXTO = LARGURA - MARGEM - 56;
/** O WebKit mede a letra em 1/64 de pixel. Ampliada só em passos de 1/32, ela não perde nada no arredondamento, e o texto quebra
    sempre no mesmo lugar. */
const emPassos = (z: number, arredondar: (x: number) => number) =>
  z > 1 ? Math.max(1, arredondar(z * 32) / 32) : z;
/** O texto de uma página larga ocupa o espaço que houver entre estas duas larguras. */
export const LARGURA_DA_PAGINA_LARGA = 1180,
  MENOR_TEXTO = 480;
/** O editor onde se agiu por último. A barra e os atalhos agem nele. */
export const foco = criarLoja<{ editor: EditorVivo | null; pulso: number }>({
  editor: null,
  pulso: 0,
});
export const avisarMudancaDeFoco = () =>
  foco.mudar({ pulso: foco.ler().pulso + 1 });
export const paginas = new Set<Pagina>();

/** Um ponto da página ligado a um áudio, seja texto, bloco ou traço. */
export interface LigacaoNaPagina extends Momento {
  ed: EditorVivo;
  texto: string;
  trecho?: TrechoLigado;
  traco?: string;
}

/** Muda o tamanho sem sair do trecho que se está lendo. */
let medidaAntes = "";
preferencias.ouvir(() => {
  const { fonteDaNota, fonteDoCodigo, larguraDoTexto } = preferencias.ler(),
    medida = `${fonteDaNota}|${fonteDoCodigo}|${larguraDoTexto}`,
    mudou = medida !== medidaAntes;
  medidaAntes = medida;
  for (const p of paginas) {
    const antes = p.escala,
      alto = p.area.scrollTop;
    p.ajustar();
    if (p.escala !== antes) p.area.scrollTop = (alto * p.escala) / antes;
    // Outra fonte ou outra largura quebra as linhas em outro lugar, e os riscos acompanham o texto.
    if (mudou || p.escala !== antes)
      for (const e of p.editores) e.camada.posicionar();
  }
});

/** Os arquivos de uma fonte podem chegar só depois de ela ser escolhida. */
document.fonts.addEventListener("loadingdone", () => {
  for (const p of paginas) for (const e of p.editores) e.camada.posicionar();
});

export class Pagina {
  readonly editores = new Set<EditorVivo>();
  readonly mudou = new Set<() => void>();
  /** Quem fica por cima da página, num ponto dela, e precisa acompanhar quando o tamanho muda. */
  readonly aoMudarEscala = new Set<() => void>();
  escala = 1;
  private observador = new ResizeObserver(() => this.ajustar());
  private chaveDosDestaques = "";

  /** "palco" ocupa o tamanho já reduzido; "folha" é desenhada sempre na largura cheia, para o texto quebrar sempre no mesmo lugar. */
  constructor(
    readonly area: HTMLElement,
    readonly palco: HTMLElement,
    readonly folha: HTMLElement,
  ) {
    this.observador.observe(area);
    this.observador.observe(folha);
    paginas.add(this);
  }
  destruir() {
    this.observador.disconnect();
    paginas.delete(this);
    if (foco.ler().editor?.pagina === this) foco.mudar({ editor: null });
  }
  get raiz(): EditorVivo | undefined {
    return [...this.editores].find((e) => !e.caminho.length);
  }
  get notas(): Set<string> {
    return new Set([...this.editores].map((e) => e.id));
  }

  /** Editores sob o ponto, do mais interno para o mais externo. */
  editoresEm(x: number, y: number): EditorVivo[] {
    return [...this.editores]
      .filter((e) => {
        if (!e.caminho.length) return true;
        const r = e.el.getBoundingClientRect();
        return (
          x >= r.left - 60 && x <= r.right + 60 && y >= r.top && y <= r.bottom
        );
      })
      .sort((a, b) => b.caminho.length - a.caminho.length);
  }
  /** Usa o tamanho normal e encolhe só o necessário para caber com tudo que foi desenhado nas margens. */
  ajustar() {
    if (!this.area.clientWidth) return;
    const [a, b] = this.raiz?.camada.limitesVerticais() ?? [
        Infinity,
        -Infinity,
      ],
      largura = this.area.clientWidth;
    const cheia = emPassos(TAMANHO * preferencias.ler().zoom, Math.round),
      larga = !!this.raiz?.vista.state.doc.attrs.larga,
      pedida = Math.max(
        MENOR_TEXTO,
        Math.min(LARGURA_DA_PAGINA_LARGA, preferencias.ler().larguraDoTexto),
      );
    // Uma coluna mais larga que a normal cede antes de a página inteira encolher.
    const cabe =
      largura / cheia - MARGEM_MINIMA.esquerda - MARGEM_MINIMA.direita;
    const texto = Math.floor(
        Math.max(
          Math.min(TEXTO, larga ? TEXTO : pedida),
          Math.min(larga ? LARGURA_DA_PAGINA_LARGA : pedida, cabe),
        ),
      ),
      folha = texto + LARGURA - TEXTO;
    if (this.folha.style.width !== `${folha}px`)
      this.folha.style.width = `${folha}px`;
    const esquerda = Math.max(
        MARGEM_MINIMA.esquerda,
        Number.isFinite(a) ? 8 - a : 0,
      ),
      direita = Math.max(
        MARGEM_MINIMA.direita,
        Number.isFinite(b) ? b + 8 - texto : 0,
      );
    const escala = Math.min(
      cheia,
      emPassos(
        Math.max(0.35, largura / (esquerda + texto + direita)),
        Math.floor,
      ),
    );
    if (
      Math.abs(escala - this.escala) > 0.004 ||
      (escala === cheia && this.escala !== cheia)
    ) {
      this.escala = escala;
      for (const f of [...this.aoMudarEscala]) requestAnimationFrame(f);
    }
    // A folha fica centralizada. Só sai do centro se algo nas margens ficaria fora da vista.
    const z = this.escala,
      centro = (largura - folha * z) / 2 + MARGEM * z,
      inicio = Math.max(
        esquerda * z,
        Math.min(centro, largura - (texto + direita) * z),
      );
    // Ampliada com "scale", a página fica borrada no WebKit quando tem um vídeo ou uma animação. Reduzida com "zoom", o texto
    // quebra em outro lugar, porque o WebKit não desenha letra com menos de 8 pixels. Os outros navegadores não borram, e com
    // "zoom" o texto deles também quebra em outro lugar.
    const zoom = noWebKit ? Math.max(1, z) : 1;
    this.folha.style.zoom = String(zoom);
    this.folha.style.setProperty("--zoom", String(zoom));
    this.folha.style.transform = `translateX(${Math.round(inicio - MARGEM * z) / zoom}px)${z === zoom ? "" : ` scale(${z / zoom})`}`;
    this.palco.style.height = `${this.folha.offsetHeight * z}px`;
  }
  avisar() {
    for (const f of [...this.mudou]) f();
  }
  focar(editor: EditorVivo) {
    if (foco.ler().editor !== editor) foco.mudar({ editor });
  }

  // ---------- desfazer ----------
  private andar(refazer: boolean) {
    const atual = foco.ler().editor;
    const onde = desfazerOuRefazer(this.notas, refazer, (id) =>
      atual?.id === id && atual.pagina === this
        ? atual
        : [...this.editores].find((e) => e.id === id),
    );
    if (!onde) return false;
    if (onde.ed.pagina === this) {
      onde.ed.vista.focus();
      onde.ed.mostrarMudanca(onde.tr);
    }
    // O que volta pode trazer de novo um trecho fechado em volta do cursor.
    for (const ed of this.editores) mostrarCursor(ed.vista);
    return true;
  }
  desfazer() {
    return this.andar(false);
  }
  refazer() {
    return this.andar(true);
  }

  // ---------- áudio ----------
  /** Tudo que está ligado a um áudio nesta página, na ordem do tempo. */
  ligacoes(audio: string): LigacaoNaPagina[] {
    const saida: LigacaoNaPagina[] = [];
    for (const ed of this.editores) {
      for (const x of momentosDe(ed.vista.state.doc))
        if (x.audio === audio) saida.push({ ...x, ed, trecho: x });
      for (const p of ed.camada.pecas.values()) {
        const m = p.tracos[0].customData?.momento as Momento | undefined;
        if (m?.audio === audio)
          saida.push({
            ...m,
            ed,
            traco: p.id,
            texto: p.tracos.find((e) => e.type === "text")?.text ?? "desenho",
          });
      }
    }
    return saida.sort((a, b) => a.t - b.t);
  }
  /** Acende o que está ligado ao que se ouve agora: desde onde a etiqueta começa a tocar até a próxima ligação, ou por alguns segundos. */
  destacarLigados(audio: string | null, t: number) {
    const comecou = (audio ? this.ligacoes(audio) : []).filter(
        (x) => inicioDe(x) <= t + 0.05,
      ),
      ultimo = Math.max(0, ...comecou.map(inicioDe));
    const vivas = comecou.filter((x) =>
      x.fim ? t <= x.fim + 0.05 : ultimo - inicioDe(x) < 0.6 && t <= x.t + 8,
    );
    const chave = vivas
      .map((x) => x.traco ?? `${x.ed.numero}:${x.trecho!.de}-${x.trecho!.ate}`)
      .join();
    if (chave === this.chaveDosDestaques) return;
    this.chaveDosDestaques = chave;
    for (const ed of this.editores)
      ed.destacarLigados(vivas.filter((x) => x.ed === ed));
  }
  mostraMidia(id: string) {
    return !!this.folha.querySelector(`[data-audio="${id}"]`);
  }
  /** Os áudios da página, na ordem em que aparecem. */
  audios(): string[] {
    return [
      ...new Set(
        [...this.folha.querySelectorAll<HTMLElement>(".audio[data-audio]")].map(
          (e) => e.dataset.audio!,
        ),
      ),
    ];
  }
}
