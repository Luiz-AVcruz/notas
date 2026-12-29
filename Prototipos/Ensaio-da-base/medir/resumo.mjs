// Junta as rodadas de cada motor. node resumo.mjs arquivo.jsonl
import fs from "node:fs";
const linhas = process.argv.slice(2).flatMap((a) =>
    fs
      .readFileSync(a, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l)),
  ),
  apps = [...new Set(linhas.map((l) => l.app))];
const media = (xs) => {
  const v = xs.filter((x) => typeof x === "number");
  return v.length
    ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10
    : "–";
};
const de = (app, nome, f) =>
  media(
    linhas
      .filter((l) => l.app === app && l.nome === nome)
      .map((l) => {
        try {
          return f(l);
        } catch {
          return undefined;
        }
      }),
  );
const tab = [
  ["abrir o aplicativo (ms)", "abriu", (l) => l.ms],
  ["memória ao abrir (MB)", "parado", (l) => l.memoria],
  [
    "tecla → tela, nota comum: mediana",
    "digitar na nota comum",
    (l) => l.tela.mediana,
  ],
  ["  p95", "digitar na nota comum", (l) => l.tela.p95],
  ["abrir nota de 15 mil palavras (ms)", "abrir a nota pesada", (l) => l.ms],
  [
    "tecla → tela, nota pesada: mediana",
    "digitar na nota pesada",
    (l) => l.tela.mediana,
  ],
  ["  p95", "digitar na nota pesada", (l) => l.tela.p95],
  ["  só o trabalho: média", "digitar na nota pesada", (l) => l.trabalho.media],
  [
    "traço → tela, nota pesada: mediana",
    "riscar na nota pesada",
    (l) => l.ponteiro.mediana,
  ],
  ["  p95", "riscar na nota pesada", (l) => l.ponteiro.p95],
  ["  quadros perdidos", "riscar na nota pesada", (l) => l.quadros.perdidos],
  [
    "rolar nota pesada: quadros perdidos",
    "rolar a nota pesada",
    (l) => l.perdidos,
  ],
  ["memória com a nota pesada (MB)", "rolar a nota pesada", (l) => l.memoria],
  [
    "abrir desenho de 1500 traços (ms)",
    "abrir nota com 1500 traços",
    (l) => l.ms,
  ],
  [
    "abrir o Excalidraw completo (ms)",
    "abrir o Excalidraw completo",
    (l) => l.ms,
  ],
  [
    "mover o quadro: quadros perdidos",
    "mover o quadro com 1500 traços",
    (l) => l.perdidos,
  ],
  [
    "traço → tela, 1500 traços: mediana",
    "riscar no quadro com 1500 traços",
    (l) => l.ponteiro.mediana,
  ],
  ["  p95", "riscar no quadro com 1500 traços", (l) => l.ponteiro.p95],
  [
    "memória com o quadro (MB)",
    "riscar no quadro com 1500 traços",
    (l) => l.memoria,
  ],
];
console.log("".padEnd(40), apps.map((a) => a.padStart(10)).join(""));
for (const [rotulo, nome, f] of tab)
  if (linhas.some((l) => l.nome === nome))
    console.log(
      rotulo.padEnd(40),
      apps.map((a) => String(de(a, nome, f)).padStart(10)).join(""),
    );
