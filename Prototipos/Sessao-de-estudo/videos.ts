// Vídeos do computador. O arquivo fica onde está: o acervo guarda só o caminho, e as cópias de segurança não o levam.
import { execFile } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export const EXT_VIDEO = /\.(mp4|m4v|mov|mkv|webm|ogv|avi)$/i;
export const EXT_MATERIAL =
  /\.(wav|mp3|flac|ogg|opus|m4a|png|jpe?g|webp|gif|avif|pdf)$/i;
export const MIME_DO_VIDEO: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  webm: "video/webm",
  ogv: "video/ogg",
  avi: "video/x-msvideo",
};
/** Começo e fim em segundos, e o que se diz. */
export type Fala = [inicio: number, fim: number, texto: string];

/** Aceita "/pasta/a.mp4" e "file:///pasta/a.mp4". Nada quando não é o caminho inteiro de um arquivo que existe, com uma destas extensões. */
export async function caminhoCom(extensoes: RegExp, escrito: string) {
  let caminho = escrito;
  if (/^file:\/\//i.test(escrito))
    try {
      caminho = decodeURIComponent(new URL(escrito).pathname);
    } catch {
      return null;
    }
  if (!path.isAbsolute(caminho) || !extensoes.test(caminho)) return null;
  caminho = path.normalize(caminho);
  return (await stat(caminho).catch(() => null))?.isFile() ? caminho : null;
}

const segundos = (h: string | undefined, m: string, s: string, ms: string) =>
  Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
/** Lê SRT e WebVTT, que só diferem na vírgula, no cabeçalho e nas marcações. */
export function lerFalas(escrito: string): Fala[] {
  const falas: Fala[] = [];
  for (const bloco of escrito
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)) {
    const linhas = bloco.split("\n"),
      onde = linhas.findIndex((l) => l.includes("-->")),
      m =
        onde >= 0 &&
        /(?:(\d+):)?(\d+):(\d+)[.,](\d{3})\s*-->\s*(?:(\d+):)?(\d+):(\d+)[.,](\d{3})/.exec(
          linhas[onde],
        );
    if (!m) continue;
    const texto = linhas
      .slice(onde + 1)
      .join(" ")
      .replace(/<[^>]*>|\{\\[^}]*\}/g, "")
      .replace(/&(amp|lt|gt|nbsp);/g, (_, x) =>
        x === "amp" ? "&" : x === "lt" ? "<" : x === "gt" ? ">" : " ",
      )
      .replace(/\s+/g, " ")
      .trim();
    // A legenda automática repete a linha anterior enquanto ela rola.
    if (!texto || falas.at(-1)?.[2] === texto) continue;
    falas.push([
      segundos(m[1], m[2], m[3], m[4]),
      segundos(m[5], m[6], m[7], m[8]),
      texto,
    ]);
  }
  return falas;
}
/** A legenda fica ao lado do vídeo, com o mesmo nome. Pode ter o idioma no meio, como em "aula.pt.srt". */
export async function falasDe(caminho: string): Promise<Fala[]> {
  const base = caminho.replace(/\.[^.]+$/, "");
  for (const meio of ["", ".pt-BR", ".pt", ".pt-br", ".en"])
    for (const ext of ["srt", "vtt"]) {
      const bytes = await readFile(`${base}${meio}.${ext}`).catch(() => null);
      if (!bytes) continue;
      let texto: string;
      try {
        texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        texto = new TextDecoder("windows-1252").decode(bytes);
      }
      const falas = lerFalas(texto);
      if (falas.length) return falas;
    }
  return [];
}

/** Abre a janela de escolher arquivos do sistema, que é quem sabe o caminho. Nada escolhido é uma lista vazia. */
export const escolherVideos = (titulo: string, varios: boolean) =>
  new Promise<string[]>((pronto, falha) => {
    execFile(
      "zenity",
      [
        "--file-selection",
        `--title=${titulo}`,
        "--separator=\n",
        ...(varios ? ["--multiple"] : []),
        "--file-filter=*.mp4 *.m4v *.mov *.mkv *.webm *.ogv *.avi *.MP4 *.MOV *.MKV",
      ],
      { maxBuffer: 1 << 22 },
      (erro, saida) => {
        // O zenity sai com 1 quando se cancela.
        if (erro && (erro as { code?: unknown }).code !== 1) return falha(erro);
        pronto(erro ? [] : saida.split("\n").filter(Boolean));
      },
    );
  });
