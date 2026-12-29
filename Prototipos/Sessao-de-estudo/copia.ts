// Uma cópia compactada de dados/ por dia de uso, fora da pasta do projeto.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const rodar = promisify(execFile);
const NOME = /^Notas-(\d{4}-\d{2})-\d{2}\.tar\.zst$/;
/** Além destas, fica a primeira de cada mês. */
const DIAS = 14;

/** Com NOTAS_DADOS, o acervo é de teste e só é copiado se NOTAS_COPIAS disser para onde. */
const destino = () =>
  process.env.NOTAS_COPIAS ??
  (process.env.NOTAS_DADOS
    ? undefined
    : path.join(homedir(), ".local/share/notas/copias"));

const hoje = () => {
  const d = new Date(),
    dois = (n: number) => String(n).padStart(2, "0");
  return `Notas-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.tar.zst`;
};

async function copiar(
  raiz: string,
  pasta: string,
  semGravar: (tarefa: () => Promise<void>) => Promise<void>,
) {
  const final = path.join(pasta, hoje()),
    parcial = `${final}.parcial`,
    // No mesmo disco, para usar o mesmo conteúdo sem copiar.
    retrato = path.join(path.dirname(raiz), `.${path.basename(raiz)}-copia`);
  if (existsSync(final)) return;
  await mkdir(pasta, { recursive: true });
  try {
    // Sobras de uma cópia interrompida.
    await rm(retrato, { recursive: true, force: true });
    for (const a of await readdir(pasta))
      if (a.endsWith(".tar.zst.parcial")) await rm(path.join(pasta, a));
    // Cada gravação troca o arquivo por outro, então o retrato continua como estava enquanto é compactado.
    await semGravar(async () => {
      await rodar("cp", ["-al", raiz, retrato]);
    });
    const leve = (comando: string, ...args: string[]) =>
      rodar("nice", ["-n", "19", comando, ...args], { maxBuffer: 1 << 26 });
    // O tar devolve 1 quando uma nota é gravada enquanto ele lê. O que ele leu continua inteiro.
    await leve(
      "tar",
      "--zstd",
      `--transform=s,^\\.${path.basename(raiz)}-copia,dados,`,
      "-cf",
      parcial,
      "-C",
      path.dirname(retrato),
      path.basename(retrato),
    ).catch((erro) => {
      if (erro.code !== 1) throw erro;
    });
    // Ler o arquivo inteiro confere a compactação e a lista.
    await leve("tar", "--zstd", "-tf", parcial);
    await rename(parcial, final);
  } finally {
    await rm(retrato, { recursive: true, force: true });
    await rm(parcial, { force: true });
  }
  const copias = (await readdir(pasta)).filter((a) => NOME.test(a)).sort(),
    meses = new Set<string>();
  for (const a of copias.slice(0, -DIAS)) {
    const mes = NOME.exec(a)![1];
    if (meses.has(mes)) await rm(path.join(pasta, a));
    meses.add(mes);
  }
}

export function copiarTodoDia(
  raiz: string,
  semGravar: (tarefa: () => Promise<void>) => Promise<void>,
) {
  const pasta = destino();
  if (!pasta) return;
  let avisou = false;
  const tentar = () =>
    copiar(raiz, pasta, semGravar).catch((erro) => {
      console.error("cópia não feita", erro);
      if (avisou) return;
      avisou = true;
      execFile(
        "notify-send",
        [
          "--app-name=Notas",
          "Notas",
          `Não foi possível fazer a cópia de hoje das notas em ${pasta}.`,
        ],
        () => {},
      );
    });
  // Espera a janela abrir. Depois confere de hora em hora, para quem passa da meia-noite.
  setTimeout(tentar, 5000).unref();
  setInterval(tentar, 3_600_000).unref();
}
