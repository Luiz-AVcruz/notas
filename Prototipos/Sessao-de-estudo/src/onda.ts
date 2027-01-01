// O desenho de um áudio: 480 alturas, da mais baixa à mais alta que ele tem.
export interface Onda {
  duracao: number;
  picos: number[];
}
const QUANTOS = 480,
  MENOR = 0.02;
const emProporcao = (picos: number[], maior = Math.max(MENOR, ...picos)) =>
  picos.map((p) => Math.round((p / maior) * 100) / 100);
export function calcularPicos(b: AudioBuffer, n = QUANTOS): number[] {
  const canais = Array.from({ length: b.numberOfChannels }, (_, i) =>
      b.getChannelData(i),
    ),
    passo = b.length / n,
    saida: number[] = [];
  let maior = MENOR;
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
  return emProporcao(saida, maior);
}
/** O que o microfone mediu enquanto gravava, sem precisar abrir a gravação. */
export function picosDosNiveis(niveis: number[]): number[] {
  const passo = niveis.length / QUANTOS;
  return emProporcao(
    Array.from({ length: QUANTOS }, (_, i) =>
      Math.max(
        0,
        ...niveis.slice(
          Math.floor(i * passo),
          Math.max(Math.floor(i * passo) + 1, Math.floor((i + 1) * passo)),
        ),
      ),
    ),
  );
}

/** Acima disto, nem o arquivo ainda fechado cabe bem na memória. */
const MAIOR_ARQUIVO = 200e6,
  /** Uma linha reta, para o áudio que toca sem ter a onda desenhada. */
  SEM_DESENHO = Array.from({ length: QUANTOS }, () => 0.05);
/** A onda de um áudio longo, sem o abrir inteiro. A duração só vem quando foi lida aqui. Um WAV é lido enquanto passa. Os outros são abertos com menos amostras por segundo. */
export async function picosDoArquivo(
  arquivo: string,
  local?: Blob,
): Promise<Onda> {
  let fluxo: ReadableStream<Uint8Array>, tamanho: number;
  if (local) {
    fluxo = local.stream();
    tamanho = local.size;
  } else {
    const r = await fetch(`/api/midia/${arquivo}`);
    if (!r.ok || !r.body) throw new Error("arquivo ausente");
    fluxo = r.body;
    // Sem o tamanho, vale o que o próprio WAV diz.
    tamanho = Number(r.headers.get("content-length")) || Infinity;
  }
  if (arquivo.endsWith(".wav"))
    return {
      duracao: 0,
      picos: (await picosDoWav(fluxo, tamanho)) ?? SEM_DESENHO,
    };
  if (tamanho > MAIOR_ARQUIVO && tamanho !== Infinity) {
    await fluxo.cancel();
    return { duracao: 0, picos: SEM_DESENHO };
  }
  const dados = await new Response(fluxo).arrayBuffer();
  try {
    const b = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(dados);
    return { duracao: b.duration, picos: calcularPicos(b) };
  } catch {
    // O elemento do navegador pode tocar o que não se consegue abrir aqui.
    return { duracao: 0, picos: SEM_DESENHO };
  }
}

interface FormatoDoWav {
  /** Onde começam as amostras e quantos bytes elas têm. */
  de: number;
  bytes: number;
  canais: number;
  porAmostra: number;
  decimal: boolean;
}
/** Nada, enquanto o cabeçalho não chegou inteiro. */
function lerCabecalho(b: Uint8Array, tamanho: number): FormatoDoWav | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength),
    nome = (p: number) => String.fromCharCode(...b.subarray(p, p + 4));
  if (b.length >= 12 && (nome(0) !== "RIFF" || nome(8) !== "WAVE"))
    throw new Error("não é um WAV");
  let formato: Pick<FormatoDoWav, "canais" | "porAmostra" | "decimal"> | null =
    null;
  for (let p = 12; p + 8 <= b.length;) {
    const quantos = v.getUint32(p + 4, true);
    if (nome(p) === "fmt ") {
      if (p + 34 > b.length) return null;
      // No formato estendido, o tipo verdadeiro vem mais adiante.
      const tipo = v.getUint16(p + 8, true),
        real = tipo === 0xfffe ? v.getUint16(p + 32, true) : tipo;
      if (real !== 1 && real !== 3) throw new Error("WAV comprimido");
      formato = {
        canais: v.getUint16(p + 10, true),
        porAmostra: v.getUint16(p + 22, true) / 8,
        decimal: real === 3,
      };
    } else if (nome(p) === "data") {
      if (!formato) throw new Error("WAV sem formato");
      const resto = tamanho - p - 8;
      // Um programa que grava sem saber o fim deixa zero ou o maior número no lugar do tamanho.
      return {
        ...formato,
        de: p + 8,
        bytes: quantos ? Math.min(quantos, resto) : resto,
      };
    }
    p += 8 + quantos + (quantos % 2);
  }
  return null;
}
const CABECALHO_MAXIMO = 1 << 20;
async function picosDoWav(
  fluxo: ReadableStream<Uint8Array>,
  tamanho: number,
): Promise<number[] | null> {
  const leitor = fluxo.getReader(),
    picos = Array.from({ length: QUANTOS }, () => 0);
  let formato: FormatoDoWav | null = null,
    sobra = new Uint8Array(0),
    amostra = 0;
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      let b = value;
      if (sobra.length) {
        b = new Uint8Array(sobra.length + value.length);
        b.set(sobra);
        b.set(value, sobra.length);
      }
      if (!formato) {
        formato = lerCabecalho(b, tamanho);
        if (!formato) {
          if (b.length > CABECALHO_MAXIMO) return null;
          sobra = b.slice();
          continue;
        }
        b = b.subarray(formato.de);
      }
      const { porAmostra, decimal, canais, bytes } = formato,
        v = new DataView(b.buffer, b.byteOffset, b.byteLength),
        ler = {
          1: (p: number) => v.getUint8(p) / 128 - 1,
          2: (p: number) => v.getInt16(p, true) / 0x8000,
          3: (p: number) => v.getInt16(p + 1, true) / 0x8000,
          4: decimal
            ? (p: number) => v.getFloat32(p, true)
            : (p: number) => v.getInt32(p, true) / 0x80000000,
          8: (p: number) => v.getFloat64(p, true),
        }[porAmostra];
      if (!ler || !canais || bytes === Infinity) return null;
      const total = Math.floor(bytes / porAmostra),
        cabem = Math.min(Math.floor(b.length / porAmostra), total - amostra),
        // Uma a cada poucas basta para o desenho. O passo ímpar alterna entre os canais.
        passo = Math.floor(total / 4e6) * 2 + 1;
      for (let k = (passo - (amostra % passo)) % passo; k < cabem; k += passo) {
        const i = Math.floor(((amostra + k) / total) * QUANTOS);
        picos[i] = Math.max(picos[i], Math.abs(ler(k * porAmostra)));
      }
      amostra += cabem;
      if (amostra >= total) break;
      sobra = b.slice(cabem * porAmostra);
    }
  } catch (erro) {
    console.error(erro);
    return null;
  } finally {
    void leitor.cancel().catch(() => {});
  }
  return formato && emProporcao(picos);
}
