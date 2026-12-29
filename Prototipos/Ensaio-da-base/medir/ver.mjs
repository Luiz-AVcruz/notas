// Mostra as medições em linhas curtas. node ver.mjs arquivo.jsonl [...]
import fs from "node:fs";
const f = (v) =>
  v && typeof v === "object" && "mediana" in v
    ? `${v.media}/${v.mediana}/${v.p95}/${v.max} n${v.n}${v.perdidos === undefined ? "" : " perdidos " + v.perdidos}`
    : JSON.stringify(v);
for (const a of process.argv.slice(2))
  for (const l of fs
    .readFileSync(a, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)) {
    const { app, vez, nome, quando, agente, canto, dpr, ...d } = JSON.parse(l);
    console.log(
      app.padEnd(10),
      nome.padEnd(34),
      "mediana" in d
        ? f(d) + ` · ${d.memoria} MB`
        : Object.entries(d)
            .filter(([k]) => k !== "cpu")
            .map(([k, v]) => `${k} ${f(v)}`)
            .join(" · "),
    );
  }
