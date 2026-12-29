// Um só tocador e um só gravador para a página inteira.
import { idioma, regiao, t } from "./idiomas";
import {
  alterar,
  antesDeFechar,
  continuarMidia,
  criar,
  enviarMidia,
  itens,
  midiaLocal,
} from "./acervo";
import { avisarUsuario } from "./acoes";
import { criarLoja } from "./preferencias";

/** Um ponto, ou um trecho, de um áudio. "exato" é falso quando a ligação foi feita sozinha, enquanto se escrevia. */
export interface Momento {
  audio: string;
  t: number;
  fim: number | null;
  exato: boolean;
}

let contexto: AudioContext | null = null;
const ctx = () => (contexto ??= new AudioContext());
const buffers = new Map<string, Promise<AudioBuffer>>(),
  duracoes = new Map<string, number>();
export const duracaoDe = (id: string): number =>
  duracoes.get(id) ?? itens.get(id)?.conteudo.duracao ?? 0;

export const som = criarLoja<{
  audio: string | null;
  tocando: boolean;
  gravando: boolean;
  laco: [number, number] | null;
}>({ audio: null, tocando: false, gravando: false, laco: null });
export const correndo = () => som.ler().tocando || som.ler().gravando;
export const tiques = new Set<() => void>();
const avisarTique = () => {
  for (const f of [...tiques]) f();
};
let quadro = 0;
function girar() {
  cancelAnimationFrame(quadro);
  const passo = () => {
    avisarTique();
    if (correndo()) quadro = requestAnimationFrame(passo);
  };
  passo();
}

const pesos = new Map<string, number>();
/** Som aberto ocupa muita memória. Ficam os usados por último, até uns 250 MB. */
function guardarSom(id: string, b: Promise<AudioBuffer>) {
  buffers.set(id, b);
  b.then(
    (x) => {
      duracoes.set(id, x.duration);
      pesos.delete(id);
      pesos.set(id, x.length * x.numberOfChannels * 4);
      let total = [...pesos.values()].reduce((s, p) => s + p, 0);
      for (const [outro, peso] of pesos)
        if (total > 250e6 && outro !== id && outro !== som.ler().audio) {
          pesos.delete(outro);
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
      ctx().decodeAudioData(d),
    ),
  );

export function calcularPicos(b: AudioBuffer, n = 480): number[] {
  const canais = Array.from({ length: b.numberOfChannels }, (_, i) =>
      b.getChannelData(i),
    ),
    passo = b.length / n,
    saida: number[] = [];
  let maior = 0.02;
  for (let i = 0; i < n; i++) {
    let p = 0;
    for (const c of canais)
      for (
        let j = Math.floor(i * passo), fim = Math.floor((i + 1) * passo);
        j < fim;
        j += 3
      )
        p = Math.max(p, Math.abs(c[j]));
    maior = Math.max(maior, p);
    saida.push(p);
  }
  return saida.map((p) => Math.round((p / maior) * 100) / 100);
}
/** Corta no décimo, como o relógio corta no segundo. Assim "0:01" e "0:01,9" nunca discordam. */
const arredondar = (n: number) => Math.floor(n * 10 + 1e-6) / 10;
export const relogio = (t: number) =>
  `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** O ponto exato de uma ligação, com o décimo. */
export const instanteDe = (t: number) => {
  const decimos = Math.floor(t * 10 + 1e-6);
  return `${relogio(Math.floor(decimos / 10))}${idioma === "pt" ? "," : "."}${decimos % 10}`;
};

// ---------- tocar ----------
let fonte: AudioBufferSourceNode | null = null,
  partida = 0,
  base = 0,
  limite = 0,
  pedido = 0;
/** De onde cada áudio continua, onde começou da última vez e que trecho está repetindo. */
const pontos = new Map<string, number>(),
  inicios = new Map<string, number>(),
  lacos = new Map<string, [number, number]>();
/** O que se pode ligar com o áudio parado: onde se pausou ou clicou, ou o trecho que acabou de tocar. Voltar ao começo sozinho não conta. */
let referencia: { audio: string; t: number; fim: number | null } | null = null;

export function posicao(id: string): number {
  const s = som.ler();
  if (s.audio !== id) return pontos.get(id) ?? 0;
  if (s.gravando) return ctx().currentTime - partida;
  if (!s.tocando) return pontos.get(id) ?? 0;
  // O que se ouve vem uns centésimos depois disto. Não corrigir com outputLatency: no Firefox, essa leitura pode congelar a página.
  const t = base + Math.max(0, ctx().currentTime - partida);
  if (s.laco && t >= s.laco[1])
    return s.laco[0] + ((t - s.laco[0]) % (s.laco[1] - s.laco[0]));
  return Math.min(t, limite);
}
function calar() {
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

export async function tocar(id: string, de?: number) {
  if (som.ler().gravando)
    return avisarUsuario(t("Pare a gravação para ouvir."));
  if (!itens.has(id)) return avisarUsuario(t("Esse áudio foi excluído."));
  const meu = ++pedido;
  let b: AudioBuffer;
  try {
    b = await carregarSom(id);
    await ctx().resume();
  } catch {
    return avisarUsuario(t("Não foi possível abrir esse áudio."));
  }
  if (meu !== pedido || som.ler().gravando) return;
  if (som.ler().tocando) pausar();
  pedido = meu;
  let inicio = de ?? pontos.get(id) ?? 0,
    laco = lacos.get(id) ?? null;
  if (laco && de !== undefined && (de < laco[0] - 0.02 || de >= laco[1])) {
    lacos.delete(id);
    laco = null;
  }
  if (laco && (inicio < laco[0] || inicio >= laco[1])) inicio = laco[0];
  if (inicio >= b.duration - 0.03) inicio = 0;
  const no = ctx().createBufferSource();
  no.buffer = b;
  no.connect(ctx().destination);
  if (laco) {
    no.loop = true;
    no.loopStart = laco[0];
    no.loopEnd = laco[1];
  }
  limite = b.duration;
  base = inicio;
  partida = ctx().currentTime;
  no.start(0, inicio);
  no.onended = () => {
    pontos.set(id, 0);
    referencia = null;
    fonte = null;
    som.mudar({ tocando: false });
    avisarTique();
  };
  fonte = no;
  inicios.set(id, inicio);
  som.mudar({ audio: id, tocando: true, laco });
  girar();
}
export function pausar() {
  const s = som.ler();
  if (s.gravando || !s.audio) return;
  pedido++;
  if (s.tocando) {
    const t = posicao(s.audio);
    pontos.set(s.audio, t);
    referencia = { audio: s.audio, t, fim: null };
  }
  calar();
  som.mudar({ tocando: false });
  avisarTique();
}
export const alternar = (id: string) =>
  som.ler().tocando && som.ler().audio === id ? pausar() : tocar(id);
export function irAoInstante(id: string, ponto: number) {
  if (som.ler().gravando)
    return avisarUsuario(t("Pare a gravação para ouvir."));
  const tocava = som.ler().tocando && som.ler().audio === id;
  if (som.ler().tocando) pausar();
  const laco = lacos.get(id);
  if (laco && (ponto < laco[0] || ponto >= laco[1])) lacos.delete(id);
  pontos.set(id, ponto);
  referencia = { audio: id, t: ponto, fim: null };
  som.mudar({ audio: id, laco: lacos.get(id) ?? null });
  if (tocava) tocar(id, ponto);
  else avisarTique();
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
    pontos.set(id, laco[0]);
  } else lacos.delete(id);
  som.mudar({ audio: id, laco });
  if (tocava || comecar) tocar(id);
  else avisarTique();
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
export function alternarTomada(ids: string[]) {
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
  if (correndo())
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
export function largarSom(id?: string) {
  const s = som.ler();
  if (s.gravando || !s.audio || (id && s.audio !== id)) return;
  pausar();
  referencia = null;
  som.mudar({ audio: null, laco: null });
  avisarTique();
}
export function prepararSom(id: string, t: number) {
  if (itens.has(id) && !som.ler().audio) {
    pontos.set(id, t);
    som.mudar({ audio: id });
  }
}

// ---------- gravar ----------
let gravador: MediaRecorder | null = null,
  encerrada: Promise<void> | null = null;
export const niveis: number[] = [];

let pedindo = false;
export async function comecarGravacao(): Promise<string | null> {
  if (som.ler().gravando || pedindo) return null;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    avisarUsuario(t("Este navegador não permite gravar aqui."));
    return null;
  }
  let trilha: MediaStream;
  pedindo = true;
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
    pedindo = false;
  }
  pedido++;
  const partes: Blob[] = [];
  let enviadas = 0,
    bytes = 0,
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
    await ctx().resume();
    const formato =
      ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(
        (f) => MediaRecorder.isTypeSupported(f),
      ) ?? "";
    const g = new MediaRecorder(trilha, {
      ...(formato ? { mimeType: formato } : {}),
      audioBitsPerSecond: 160_000,
    });
    const analise = ctx().createAnalyser(),
      amostra = new Float32Array(1024);
    analise.fftSize = 1024;
    entrada = ctx().createMediaStreamSource(trilha);
    entrada.connect(analise);
    let encerrar = () => {};
    encerrada = new Promise((r) => {
      encerrar = r;
    });
    g.start(1000);
    gravador = g;
    partida = ctx().currentTime;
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
          const novas = partes.slice(enviadas),
            pedaco = new Blob(novas);
          if (!novas.length || !(await continuarMidia(nome, pedaco, bytes)))
            return;
          enviadas += novas.length;
          bytes += pedaco.size;
          if (!itens.get(item.id)?.conteudo.arquivo)
            alterar(item.id, { conteudo: { arquivo: nome } });
        });
    };
    g.onstop = async () => {
      const duracao = ctx().currentTime - partida,
        inteiro = new Blob(partes, { type: tipo });
      soltar();
      // O último pedaço pode ainda estar a caminho, e o arquivo inteiro precisa chegar depois dele.
      await remessa;
      gravador = null;
      pontos.set(item.id, 0);
      referencia = null;
      // O arquivo entra na mesma fila do texto: se o servidor cair, continua tentando. A onda sai do que já está aqui.
      enviarMidia(nome, inteiro);
      duracoes.set(item.id, duracao);
      const lido = guardarSom(
        item.id,
        inteiro.arrayBuffer().then((d) => ctx().decodeAudioData(d)),
      );
      alterar(item.id, { conteudo: { arquivo: nome, duracao } });
      som.mudar({ gravando: false });
      encerrar();
      try {
        const b = await lido;
        alterar(item.id, {
          conteudo: {
            arquivo: nome,
            duracao: b.duration,
            picos: calcularPicos(b),
          },
        });
      } catch {
        avisarUsuario(
          t("O áudio foi gravado, mas não foi possível desenhar a onda."),
        );
      }
      avisarTique();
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
    girar();
    return item.id;
  } catch (e) {
    console.error(e);
    soltar();
    gravador = encerrada = null;
    avisarUsuario(t("Não foi possível começar a gravar."));
    return null;
  }
}
export function pararGravacao() {
  if (gravador?.state === "recording") gravador.stop();
}
antesDeFechar.add(() => {
  pararGravacao();
  return encerrada;
});
addEventListener("beforeunload", (e) => {
  if (som.ler().gravando) e.preventDefault();
});
