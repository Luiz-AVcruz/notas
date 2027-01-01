// Um só tocador e um só gravador para a página inteira.
import { lembrar } from "./lembrancas";
import { idioma, regiao, t } from "./idiomas";
import {
  alterar,
  antesDeFechar,
  continuarMidia,
  criar,
  enviarMidia,
  itens,
  midiaLocal,
  relogio,
} from "./acervo";
import { avisarUsuario } from "./acoes";
import { criarLoja } from "./preferencias";
import {
  calcularPicos,
  picosDoArquivo,
  picosDosNiveis,
  type Onda,
} from "./onda";
import {
  reprodutorAberto,
  reprodutorDe,
  soltarReprodutor,
  type Reprodutor,
} from "./reprodutor";

/** Um ponto, ou um trecho, de um áudio ou de um vídeo. "audio" é o id de qualquer um dos dois. "exato" é falso quando a ligação foi feita sozinha, enquanto se escrevia. */
export interface Momento {
  audio: string;
  t: number;
  fim: number | null;
  exato: boolean;
}

let contexto: AudioContext | null = null;
const obterContexto = () => (contexto ??= new AudioContext());
/** Um volume só para tudo que o Notas toca. Fica guardado neste computador. */
const lerVolume = () => {
  const v = parseFloat(localStorage.getItem("notas:volume") ?? "");
  return v >= 0 && v <= 1 ? v : 1;
};
export const volume = criarLoja<{ valor: number }>({ valor: lerVolume() });
/** O ouvido percebe o som em proporção, e não em diferença. Com o quadrado, a metade da régua soa como metade. */
const ganhoDo = (valor: number) => valor * valor;
let saida: GainNode | null = null;
function obterSaida() {
  if (!saida) {
    saida = obterContexto().createGain();
    saida.gain.value = ganhoDo(volume.ler().valor);
    saida.connect(obterContexto().destination);
  }
  return saida;
}
let antesDoMudo = volume.ler().valor || 1;
export function mudarVolume(novo: number) {
  const valor = Math.round(Math.max(0, Math.min(1, novo)) * 100) / 100;
  if (valor) antesDoMudo = valor;
  volume.mudar({ valor });
  lembrar("notas:volume", String(valor));
  // Em alguns centésimos, para não estalar.
  saida?.gain.setTargetAtTime(ganhoDo(valor), saida.context.currentTime, 0.015);
  const { audio } = som.ler();
  if (audio) reprodutorAberto(audio)?.volume(valor);
}
export const alternarMudo = () =>
  mudarVolume(volume.ler().valor ? 0 : antesDoMudo);
const buffers = new Map<string, Promise<AudioBuffer>>(),
  duracoes = new Map<string, number>();
export const duracaoDe = (id: string): number =>
  duracoes.get(id) ?? itens.get(id)?.conteudo.duracao ?? 0;

export const som = criarLoja<{
  audio: string | null;
  tocando: boolean;
  gravando: boolean;
  laco: [number, number] | null;
  velocidade: number;
}>({
  audio: null,
  tocando: false,
  gravando: false,
  laco: null,
  velocidade: 1,
});
export const emAndamento = () => som.ler().tocando || som.ler().gravando;
export const ouvintesDoTempo = new Set<() => void>();
const avisarTempo = () => {
  for (const f of [...ouvintesDoTempo]) f();
};
let quadro = 0;
function acompanharTempo() {
  cancelAnimationFrame(quadro);
  const passo = () => {
    repetirVideo();
    avisarTempo();
    if (emAndamento()) quadro = requestAnimationFrame(passo);
  };
  passo();
}

const tamanhosEmMemoria = new Map<string, number>();
/** Som aberto ocupa muita memória. Ficam os usados por último, até uns 250 MB. */
function guardarSom(id: string, b: Promise<AudioBuffer>) {
  buffers.set(id, b);
  b.then(
    (x) => {
      duracoes.set(id, x.duration);
      tamanhosEmMemoria.delete(id);
      tamanhosEmMemoria.set(id, x.length * x.numberOfChannels * 4);
      let total = [...tamanhosEmMemoria.values()].reduce((s, p) => s + p, 0);
      for (const [outro, peso] of tamanhosEmMemoria)
        if (total > 250e6 && outro !== id && outro !== som.ler().audio) {
          tamanhosEmMemoria.delete(outro);
          buffers.delete(outro);
          total -= peso;
        }
    },
    () => {
      if (buffers.get(id) === b) buffers.delete(id);
    },
  );
  return b;
}
async function bytesDe(nome: string): Promise<ArrayBuffer> {
  const local = midiaLocal(nome);
  if (local) return local.arrayBuffer();
  const r = await fetch(`/api/midia/${nome}`);
  if (!r.ok) throw new Error("arquivo ausente");
  return r.arrayBuffer();
}
export const carregarSom = (id: string): Promise<AudioBuffer> =>
  buffers.get(id) ??
  guardarSom(
    id,
    bytesDe(itens.get(id)!.conteudo.arquivo).then((d) =>
      obterContexto().decodeAudioData(d),
    ),
  );

// ---------- áudio longo ----------
/** Um minuto aberto na memória ocupa uns 23 MB. Acima disto, o áudio toca direto do arquivo, como um vídeo. */
const LIMITE_NA_MEMORIA = 600,
  /** Quando o arquivo não diz quanto dura. Um áudio comum tem pelo menos isto por segundo. */
  BYTES_POR_SEGUNDO = 12_000,
  /** Mais que isto por segundo, a duração lida está errada. O WebKit diz só o tamanho do primeiro pedaço de uma gravação. */
  BYTES_DEMAIS = 4_000_000;
/** Os que não dizem quanto duram, mas são grandes demais para serem curtos. */
const semDuracao = new Set<string>();
const ehVideo = (id: string) => itens.get(id)?.tipo === "video";
/** Quem já tem um reprodutor continua nele, mesmo que a duração lida depois seja outra.
 * Fora da velocidade normal, só ele mantém o tom. A fonte de áudio deixaria a voz mais grave ou mais aguda. */
const tocaDoArquivo = (id: string) =>
  ehVideo(id) ||
  som.ler().velocidade !== 1 ||
  !!reprodutorAberto(id) ||
  semDuracao.has(id) ||
  duracaoDe(id) > LIMITE_NA_MEMORIA;
/** Descobre quanto dura um áudio que ainda não foi aberto, lendo só o que for preciso dele. */
async function medirAudio(id: string) {
  if (duracaoDe(id) || semDuracao.has(id)) return;
  const { arquivo } = itens.get(id)!.conteudo,
    local = midiaLocal(arquivo),
    endereco = local ? URL.createObjectURL(local) : `/api/midia/${arquivo}`,
    el = new Audio();
  const duracao = await new Promise<number>((pronto) => {
    el.preload = "metadata";
    el.onloadedmetadata = el.ondurationchange = () => {
      if (Number.isFinite(el.duration)) pronto(el.duration);
      // Uma gravação do microfone não diz quanto dura. Ir muito além do fim faz o navegador procurar onde ela acaba.
      else if (el.currentTime < 1e9) el.currentTime = 1e101;
    };
    el.onerror = () => pronto(0);
    setTimeout(() => pronto(0), 8000);
    el.src = endereco;
  });
  el.onerror = null;
  el.removeAttribute("src");
  el.load();
  if (local) URL.revokeObjectURL(endereco);
  const tamanho =
    local?.size ??
    Number(
      (await fetch(`/api/midia/${arquivo}`, { method: "HEAD" })).headers.get(
        "content-length",
      ),
    );
  if (duracao > 0 && tamanho / duracao < BYTES_DEMAIS)
    duracoes.set(id, duracao);
  else if (tamanho / BYTES_POR_SEGUNDO > LIMITE_NA_MEMORIA) semDuracao.add(id);
}
let filaDasOndas: Promise<unknown> = Promise.resolve();
/** Um áudio por vez, para uma nota com muitos não os abrir todos juntos. Nada, se deixou de ser preciso enquanto esperava. */
export function lerOnda(id: string, aindaQuer: () => boolean) {
  const vez = filaDasOndas.then(async (): Promise<Onda | null> => {
    if (!aindaQuer()) return null;
    await medirAudio(id);
    if (!tocaDoArquivo(id)) {
      const b = await carregarSom(id);
      return { duracao: b.duration, picos: calcularPicos(b) };
    }
    const { arquivo } = itens.get(id)!.conteudo;
    const onda = await picosDoArquivo(arquivo, midiaLocal(arquivo));
    if (onda.duracao) duracoes.set(id, onda.duracao);
    return { ...onda, duracao: duracaoDe(id) };
  });
  filaDasOndas = vez.catch(() => {});
  return vez;
}

/** Corta no décimo, como o relógio corta no segundo. Assim "0:01" e "0:01,9" nunca discordam. */
const arredondar = (n: number) => Math.floor(n * 10 + 1e-6) / 10;
export const formatarTempo = relogio;
/** O ponto exato de uma ligação, com o décimo. */
export const formatarInstante = (t: number) => {
  const decimos = Math.floor(t * 10 + 1e-6);
  return `${formatarTempo(Math.floor(decimos / 10))}${idioma === "pt" ? "," : "."}${decimos % 10}`;
};

// ---------- tocar ----------
let fonte: AudioBufferSourceNode | null = null,
  inicioDaFonte = 0,
  posicaoInicial = 0,
  fimDaRepeticao = 0,
  pedidoAtual = 0;
/** De onde cada áudio continua, onde começou da última vez e que trecho está repetindo. */
const posicoesSalvas = new Map<string, number>(),
  inicios = new Map<string, number>(),
  lacos = new Map<string, [number, number]>();
/** O que se pode ligar com o áudio parado: onde se pausou ou clicou, ou o trecho que acabou de tocar. Voltar ao começo sozinho não conta. */
let referencia: { audio: string; t: number; fim: number | null } | null = null;

export function posicao(id: string): number {
  const s = som.ler();
  if (s.audio !== id) return posicoesSalvas.get(id) ?? 0;
  if (s.gravando) return obterContexto().currentTime - inicioDaFonte;
  if (!s.tocando) return posicoesSalvas.get(id) ?? 0;
  if (tocaDoArquivo(id)) return reprodutorAberto(id)?.posicao() ?? 0;
  // O que se ouve vem uns centésimos depois disto. Não corrigir com outputLatency: no Firefox, essa leitura pode congelar a página.
  const t =
    posicaoInicial + Math.max(0, obterContexto().currentTime - inicioDaFonte);
  if (s.laco && t >= s.laco[1])
    return s.laco[0] + ((t - s.laco[0]) % (s.laco[1] - s.laco[0]));
  return Math.min(t, fimDaRepeticao);
}
/** O vídeo não repete um trecho sozinho, como faz a fonte de áudio. */
function repetirVideo() {
  const { audio, tocando, laco } = som.ler();
  if (!audio || !tocando || !laco || !tocaDoArquivo(audio)) return;
  const r = reprodutorAberto(audio);
  if (r && r.posicao() >= laco[1]) r.ir(laco[0]);
}
/** Cria o reprodutor na primeira vez, já no ponto em que o vídeo parou. */
export function videoDe(id: string): Reprodutor {
  const aberto = reprodutorAberto(id);
  if (aberto) return aberto;
  const meu = () => som.ler().audio === id;
  const r = reprodutorDe(id, {
    mudou: (tocando) => {
      if (!tocando) {
        if (meu()) pausar();
      } else if (som.ler().gravando) r.pausar();
      else if (!(meu() && som.ler().tocando)) {
        if (som.ler().tocando) pausar();
        som.mudar({ audio: id, tocando: true, laco: lacos.get(id) ?? null });
        acompanharTempo();
      }
    },
    terminou: () => {
      posicoesSalvas.set(id, 0);
      if (!meu()) return;
      referencia = null;
      som.mudar({ tocando: false });
      avisarTempo();
    },
    andou: () => {
      if (!meu()) return;
      repetirVideo();
      avisarTempo();
    },
    leu: ({ duracao, largura, altura, titulo }) => {
      const i = itens.get(id);
      if (!i) return;
      const { conteudo } = i,
        novo = { ...conteudo };
      // De uma gravação, o WebKit só sabe o que já leu.
      if (duracao && (ehVideo(id) || duracao > duracaoDe(id))) {
        duracoes.set(id, duracao);
        novo.duracao = duracao;
      }
      if (largura && altura) Object.assign(novo, { largura, altura });
      const nome =
        titulo && i.titulo === t("Vídeo do YouTube") ? { titulo } : {};
      if (
        "titulo" in nome ||
        Math.abs((conteudo.duracao ?? 0) - (novo.duracao ?? 0)) > 0.5 ||
        conteudo.largura !== novo.largura ||
        conteudo.altura !== novo.altura
      )
        alterar(id, { ...nome, conteudo: novo }, true);
      avisarTempo();
    },
  });
  r.velocidade(som.ler().velocidade);
  r.volume(volume.ler().valor);
  const parou = posicoesSalvas.get(id);
  if (parou) r.ir(parou);
  return r;
}
/** Ninguém mais mostra o vídeo. Se ele toca, continua, como o áudio de uma nota fechada. */
export function deixarDeMostrar(id: string) {
  const r = reprodutorAberto(id),
    s = som.ler();
  if (!r || (s.audio === id && s.tocando)) return;
  soltarReprodutor(id);
}
export const VELOCIDADES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
export function mudarVelocidade(velocidade: number) {
  const { audio, tocando, gravando } = som.ler();
  if (gravando) return;
  // O que toca da memória passa para o arquivo, do ponto em que está.
  const daMemoria = tocando && !!fonte;
  if (daMemoria) pausar();
  som.mudar({ velocidade });
  if (!audio) return;
  if (daMemoria) void tocar(audio);
  else reprodutorAberto(audio)?.velocidade(velocidade);
}
function pararFonte() {
  const { audio } = som.ler();
  if (audio) reprodutorAberto(audio)?.pausar();
  if (fonte) {
    fonte.onended = null;
    try {
      fonte.stop();
    } catch {
      /* já parou */
    }
    fonte.disconnect();
    fonte = null;
  }
}

/** Pedir um ponto fora do trecho que repete desfaz a repetição. */
function deOndeTocar(id: string, de: number | undefined, duracao: number) {
  let inicio = de ?? posicoesSalvas.get(id) ?? 0,
    laco = lacos.get(id) ?? null;
  if (laco && de !== undefined && (de < laco[0] - 0.02 || de >= laco[1])) {
    lacos.delete(id);
    laco = null;
  }
  if (laco && (inicio < laco[0] || inicio >= laco[1])) inicio = laco[0];
  if (duracao && inicio >= duracao - 0.03) inicio = 0;
  return { inicio, laco };
}
async function tocarDoArquivo(id: string, de?: number) {
  if (som.ler().tocando) pausar();
  const meu = ++pedidoAtual,
    r = videoDe(id),
    { inicio, laco } = deOndeTocar(id, de, duracaoDe(id));
  inicios.set(id, inicio);
  posicoesSalvas.set(id, inicio);
  r.velocidade(som.ler().velocidade);
  r.volume(volume.ler().valor);
  som.mudar({ audio: id, tocando: true, laco });
  try {
    await r.tocar(inicio);
  } catch {
    // Pausar antes de o vídeo carregar também cai aqui.
    if (meu !== pedidoAtual) return;
    pausar();
    return avisarUsuario(
      ehVideo(id)
        ? t("Não foi possível abrir esse vídeo.")
        : t("Não foi possível abrir esse áudio."),
    );
  }
  if (meu === pedidoAtual) acompanharTempo();
}
export async function tocar(id: string, de?: number) {
  if (som.ler().gravando)
    return avisarUsuario(t("Pare a gravação para ouvir."));
  if (!itens.has(id)) return avisarUsuario(t("Esse áudio foi excluído."));
  if (tocaDoArquivo(id)) return tocarDoArquivo(id, de);
  const meu = ++pedidoAtual;
  let b: AudioBuffer;
  try {
    if (!buffers.has(id)) await medirAudio(id);
    if (meu !== pedidoAtual) return;
    if (tocaDoArquivo(id)) return tocarDoArquivo(id, de);
    b = await carregarSom(id);
    await obterContexto().resume();
  } catch {
    return avisarUsuario(t("Não foi possível abrir esse áudio."));
  }
  if (meu !== pedidoAtual || som.ler().gravando) return;
  if (som.ler().tocando) pausar();
  pedidoAtual = meu;
  const { inicio, laco } = deOndeTocar(id, de, b.duration);
  const no = obterContexto().createBufferSource();
  no.buffer = b;
  no.connect(obterSaida());
  if (laco) {
    no.loop = true;
    no.loopStart = laco[0];
    no.loopEnd = laco[1];
  }
  fimDaRepeticao = b.duration;
  posicaoInicial = inicio;
  inicioDaFonte = obterContexto().currentTime;
  no.start(0, inicio);
  no.onended = () => {
    posicoesSalvas.set(id, 0);
    referencia = null;
    fonte = null;
    som.mudar({ tocando: false });
    avisarTempo();
  };
  fonte = no;
  inicios.set(id, inicio);
  som.mudar({ audio: id, tocando: true, laco });
  acompanharTempo();
}
export function pausar() {
  const s = som.ler();
  if (s.gravando || !s.audio) return;
  pedidoAtual++;
  if (s.tocando) {
    const t = posicao(s.audio);
    posicoesSalvas.set(s.audio, t);
    referencia = { audio: s.audio, t, fim: null };
  }
  pararFonte();
  som.mudar({ tocando: false });
  avisarTempo();
}
export const alternar = (id: string) =>
  som.ler().tocando && som.ler().audio === id ? pausar() : tocar(id);
export function irAoInstante(id: string, ponto: number) {
  if (som.ler().gravando)
    return avisarUsuario(t("Pare a gravação para ouvir."));
  const tocava = som.ler().tocando && som.ler().audio === id,
    laco = lacos.get(id),
    // O vídeo muda de ponto sem parar.
    video = tocaDoArquivo(id) ? videoDe(id) : null;
  if (som.ler().tocando && !(tocava && video)) pausar();
  if (laco && (ponto < laco[0] || ponto >= laco[1])) lacos.delete(id);
  video?.ir(ponto);
  posicoesSalvas.set(id, ponto);
  referencia = { audio: id, t: ponto, fim: null };
  som.mudar({ audio: id, laco: lacos.get(id) ?? null });
  if (tocava && !video) tocar(id, ponto);
  else avisarTempo();
}
export function repetir(
  id: string,
  laco: [number, number] | null,
  comecar = false,
) {
  if (som.ler().gravando) return;
  const tocava = som.ler().tocando && som.ler().audio === id;
  if (som.ler().tocando) pausar();
  if (laco) {
    lacos.set(id, laco);
    posicoesSalvas.set(id, laco[0]);
    if (tocaDoArquivo(id)) videoDe(id).ir(laco[0]);
  } else lacos.delete(id);
  som.mudar({ audio: id, laco });
  referencia = { audio: id, t: posicao(id), fim: null };
  if (tocava || comecar) tocar(id);
  else avisarTempo();
}
/** Volta alguns segundos sem tirar a mão do texto. Num trecho que repete, para no começo dele. */
export function recuar(segundos: number) {
  const { audio } = som.ler();
  if (audio && itens.has(audio))
    irAoInstante(
      audio,
      Math.max(lacos.get(audio)?.[0] ?? 0, posicao(audio) - segundos),
    );
}

/** Quem escreve ouvindo reage depois do som. A etiqueta mostra o segundo em que se escreveu e toca um pouco antes. */
export const inicioDe = (m: Momento) =>
  m.exato || m.fim ? m.t : Math.max(0, m.t - 2);
export const ouvirMomento = (m: Momento) =>
  m.fim ? repetir(m.audio, [m.t, m.fim], true) : tocar(m.audio, inicioDe(m));

/** Passa para a próxima gravação da página, do ponto em que ela começou da última vez. Serve para comparar tomadas. */
export function tocarProximaGravacao(ids: string[]) {
  if (!ids.length) return;
  const proximo = ids[(ids.indexOf(som.ler().audio ?? "") + 1) % ids.length];
  tocar(proximo, lacos.get(proximo)?.[0] ?? inicios.get(proximo) ?? 0);
}
/** O momento a que se pode ligar algo agora, ou nada, se nenhum ponto foi escolhido. */
export function instante(): Momento | null {
  const s = som.ler();
  if (!s.audio || !itens.has(s.audio)) return null;
  if (s.laco && !s.gravando)
    return {
      audio: s.audio,
      t: arredondar(s.laco[0]),
      fim: arredondar(s.laco[1]),
      exato: true,
    };
  if (emAndamento())
    return {
      audio: s.audio,
      t: arredondar(posicao(s.audio)),
      fim: null,
      exato: true,
    };
  return referencia && itens.has(referencia.audio)
    ? { ...referencia, t: arredondar(referencia.t), exato: true }
    : null;
}
/** Deixa de lado o áudio em uso, porque saiu do acervo ou porque se mudou de estudo. */
export function fecharSom(id?: string) {
  const s = som.ler();
  if (s.gravando || !s.audio || (id && s.audio !== id)) return;
  pausar();
  referencia = null;
  if (!ehVideo(s.audio)) soltarReprodutor(s.audio);
  som.mudar({ audio: null, laco: null });
  avisarTempo();
}
export function prepararSom(id: string, t: number) {
  if (itens.has(id) && !som.ler().audio) {
    posicoesSalvas.set(id, t);
    som.mudar({ audio: id });
  }
}

// ---------- gravar ----------
let gravador: MediaRecorder | null = null,
  gravacaoEncerrada: Promise<void> | null = null;
export const niveis: number[] = [];

let pedindoMicrofone = false;
export async function comecarGravacao(): Promise<string | null> {
  if (som.ler().gravando || pedindoMicrofone) return null;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    avisarUsuario(t("Este navegador não permite gravar aqui."));
    return null;
  }
  let trilha: MediaStream;
  pedindoMicrofone = true;
  try {
    // Sem os filtros de chamada de voz, que estragam canto e instrumento.
    trilha = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
  } catch (e) {
    const { name } = e as Error;
    avisarUsuario(
      name === "NotFoundError"
        ? t("Nenhum microfone encontrado.")
        : name === "NotReadableError"
          ? t(
              "O microfone está ocupado por outro programa, ou o sistema não o liberou.",
            )
          : t("O microfone não foi liberado para esta página."),
    );
    return null;
  } finally {
    pedindoMicrofone = false;
  }
  pedidoAtual++;
  const partes: Blob[] = [];
  let bytes = 0,
    semChegar = 0,
    remessa: Promise<void> = Promise.resolve(),
    escuta = 0,
    entrada: MediaStreamAudioSourceNode | null = null;
  const soltar = () => {
    clearInterval(escuta);
    entrada?.disconnect();
    trilha.getTracks().forEach((t) => t.stop());
  };
  try {
    pausar();
    await obterContexto().resume();
    const formato =
      ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(
        (f) => MediaRecorder.isTypeSupported(f),
      ) ?? "";
    const g = new MediaRecorder(trilha, {
      ...(formato ? { mimeType: formato } : {}),
      audioBitsPerSecond: 160_000,
    });
    const analise = obterContexto().createAnalyser(),
      amostra = new Float32Array(1024);
    analise.fftSize = 1024;
    entrada = obterContexto().createMediaStreamSource(trilha);
    entrada.connect(analise);
    let encerrar = () => {};
    gravacaoEncerrada = new Promise((r) => {
      encerrar = r;
    });
    g.start(1000);
    gravador = g;
    inicioDaFonte = obterContexto().currentTime;
    const agora = new Date(),
      tipo = g.mimeType || formato;
    const base = t(
      "Gravação de {0}, {1}",
      agora.toLocaleDateString(regiao, { day: "numeric", month: "numeric" }),
      agora.toLocaleTimeString(regiao, { hour: "2-digit", minute: "2-digit" }),
    );
    const iguais = [...itens.values()].filter((i) =>
        i.titulo.startsWith(base),
      ).length,
      item = criar("audio", iguais ? `${base} (${iguais + 1})` : base, {
        arquivo: null,
      });
    const nome = `${item.id}.${tipo.includes("webm") ? "webm" : tipo.includes("ogg") ? "ogg" : "m4a"}`;
    g.ondataavailable = (e) => {
      if (!e.data.size) return;
      partes.push(e.data);
      // Guarda a cada poucos segundos, para uma queda não levar a gravação inteira. Só vai o que ainda não foi.
      if (
        (partes.length === 1 || partes.length % 2 === 0) &&
        g.state === "recording"
      )
        remessa = remessa.then(async () => {
          const inteiro = new Blob(partes);
          if (inteiro.size === bytes) return;
          const chegou = await continuarMidia(nome, inteiro, bytes);
          if (chegou === null) {
            if (++semChegar === 2)
              avisarUsuario(
                t(
                  "A gravação não está chegando ao disco. Não feche o Notas antes de parar de gravar.",
                ),
              );
            return;
          }
          semChegar = 0;
          bytes = chegou;
          if (!itens.get(item.id)?.conteudo.arquivo)
            alterar(item.id, { conteudo: { arquivo: nome } });
        });
    };
    g.onstop = async () => {
      const duracao = obterContexto().currentTime - inicioDaFonte,
        inteiro = new Blob(partes, { type: tipo });
      soltar();
      // O último pedaço pode ainda estar a caminho, e o arquivo inteiro precisa chegar depois dele.
      await remessa;
      gravador = null;
      posicoesSalvas.set(item.id, 0);
      referencia = null;
      // O arquivo entra na mesma fila do texto: se o servidor cair, continua tentando. A onda sai do que já está aqui.
      enviarMidia(nome, inteiro);
      duracoes.set(item.id, duracao);
      const lido: Promise<Onda> =
        duracao > LIMITE_NA_MEMORIA
          ? Promise.resolve({ duracao, picos: picosDosNiveis(niveis) })
          : guardarSom(
              item.id,
              inteiro
                .arrayBuffer()
                .then((d) => obterContexto().decodeAudioData(d)),
            ).then((b) => ({ duracao: b.duration, picos: calcularPicos(b) }));
      alterar(item.id, { conteudo: { arquivo: nome, duracao } });
      som.mudar({ gravando: false });
      encerrar();
      try {
        alterar(item.id, { conteudo: { arquivo: nome, ...(await lido) } });
      } catch {
        avisarUsuario(
          t("O áudio foi gravado, mas não foi possível desenhar a onda."),
        );
      }
      avisarTempo();
    };
    niveis.length = 0;
    let maior = 0;
    escuta = window.setInterval(() => {
      analise.getFloatTimeDomainData(amostra);
      let p = 0;
      for (const a of amostra) p = Math.max(p, Math.abs(a));
      niveis.push(p);
      maior = Math.max(maior, p);
      if (niveis.length === 60 && maior < 0.004)
        avisarUsuario(
          t(
            "Quase nenhum som está chegando de “{0}”. Confira a entrada antes de continuar.",
            trilha.getAudioTracks()[0]?.label || t("este microfone"),
          ),
        );
    }, 50);
    som.mudar({ audio: item.id, gravando: true, tocando: false, laco: null });
    acompanharTempo();
    return item.id;
  } catch (e) {
    console.error(e);
    soltar();
    gravador = gravacaoEncerrada = null;
    avisarUsuario(t("Não foi possível começar a gravar."));
    return null;
  }
}
export function pararGravacao() {
  if (gravador?.state === "recording") gravador.stop();
}
antesDeFechar.add(() => {
  pararGravacao();
  return gravacaoEncerrada;
});
addEventListener("beforeunload", (e) => {
  if (som.ler().gravando) e.preventDefault();
});
