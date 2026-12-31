// Uma cópia compactada de dados/ por dia de uso, fora da pasta do projeto.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, rename, rm, stat, utimes } from "node:fs/promises";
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

/** O que só interessa enquanto uma gravação acontece. */
const FORA = "trocados/";
/** Os arquivos que uma cópia interrompida deixa. Outros com a mesma terminação são de quem usa a pasta. */
const SOBRA = /^Notas-\d{4}-\d{2}-\d{2}\.tar\.zst\.parcial$/;
const leve = (comando: string, ...args: string[]) =>
  rodar("nice", ["-n", "19", comando, ...args], { maxBuffer: 1 << 26 });
/** Ler o arquivo inteiro confere a compactação. A lista tem de ter, com o tamanho certo, tudo o que já existia em "ate", inclusive o histórico, a lixeira e o resgate. */
async function conferir(copia: string, acervo: string, ate: number) {
  const { stdout } = await leve(
      "tar",
      "--zstd",
      "--numeric-owner",
      "--quoting-style=literal",
      "-tvf",
      copia,
    ),
    tem = new Map(
      [...stdout.matchAll(/^-\S+ +\S+ +(\d+) +\S+ +\S+ +dados\/(.+)$/gm)].map(
        (m) => [m[2], Number(m[1])],
      ),
    );
  for (const a of await readdir(acervo, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!a.isFile() || a.name.endsWith(".tmp")) continue;
    const nome = path.relative(acervo, path.join(a.parentPath, a.name));
    if (nome.startsWith(FORA)) continue;
    // O nome de uma versão, do que foi excluído e de um resgate começa com a hora em que foi guardado.
    if (Number(/^\d{13}(?=\D)/.exec(a.name)?.[0] ?? 0) > ate) continue;
    const s = await stat(path.join(acervo, nome)).catch(() => null);
    // Do que mudou depois da cópia, ela só pode ter o de antes.
    if (!s || s.mtimeMs > ate || tem.get(nome) === s.size) continue;
    throw new Error(`falta ${nome} na cópia`);
  }
}
/** A de hoje já lida. As próximas voltas não a leem de novo. */
let conferida = "";

async function copiar(
  raiz: string,
  pasta: string,
  semGravar: (tarefa: () => Promise<void>) => Promise<void>,
) {
  const final = path.join(pasta, hoje()),
    parcial = `${final}.parcial`,
    // No mesmo disco, para usar o mesmo conteúdo sem copiar.
    retrato = path.join(path.dirname(raiz), `.${path.basename(raiz)}-copia`);
  if (existsSync(final)) {
    if (conferida === final) return;
    try {
      await conferir(final, raiz, (await stat(final)).mtimeMs);
      conferida = final;
      return;
    } catch (erro) {
      // A nova só toma o lugar desta depois de pronta e conferida.
      console.error("a cópia de hoje não serve e vai ser refeita", erro);
    }
  }
  await mkdir(pasta, { recursive: true });
  const comeco = new Date();
  try {
    // Sobras de uma cópia interrompida.
    await rm(retrato, { recursive: true, force: true });
    for (const a of await readdir(pasta))
      if (SOBRA.test(a)) await rm(path.join(pasta, a));
    // Cada gravação troca o arquivo por outro, então o retrato continua como estava enquanto é compactado.
    await semGravar(async () => {
      await rodar("cp", ["-al", raiz, retrato]);
    });
    // O tar devolve 1 quando uma nota é gravada enquanto ele lê. O que ele leu continua inteiro.
    await leve(
      "tar",
      "--zstd",
      `--exclude=.${path.basename(raiz)}-copia/${FORA}*`,
      `--transform=s,^\\.${path.basename(raiz)}-copia,dados,`,
      "-cf",
      parcial,
      "-C",
      path.dirname(retrato),
      path.basename(retrato),
    ).catch((erro) => {
      if (erro.code !== 1) throw erro;
    });
    await conferir(parcial, retrato, comeco.getTime());
    // A data dela é a do acervo que ela tem, para se saber depois o que devia estar nela.
    await utimes(parcial, comeco, comeco);
    await rename(parcial, final);
    conferida = final;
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
