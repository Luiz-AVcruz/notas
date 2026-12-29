// Monta a página do protótipo com uma diferença: tudo o que mudou vai num pedido só, em vez de um por nota.
// Trabalha numa cópia. O protótipo não é tocado. A página fica em ~/.cache/notas-ensaio/pagina-junta.
// uso: node montar-pagina.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CACHE = path.join(os.homedir(), ".cache/notas-ensaio"),
  copia = path.join(CACHE, "pagina-junta-fonte"),
  saida = path.join(CACHE, "pagina-junta");
const prototipo = path.join(import.meta.dirname, "../../Sessao-de-estudo");
fs.rmSync(copia, { recursive: true, force: true });
fs.mkdirSync(copia, { recursive: true });
const partes = [
  "src",
  "exemplo",
  "index.html",
  "package.json",
  "servidor.ts",
  "tsconfig.json",
  "vite.config.ts",
  "node_modules",
].map((p) => path.join(prototipo, p));
if (
  spawnSync("cp", ["-a", "--reflink=auto", ...partes, copia], {
    stdio: "inherit",
  }).status
)
  process.exit(1);

const alvo = path.join(copia, "src/acervo.ts");
let t = fs.readFileSync(alvo, "utf8");
const trocar = (a, b) => {
  if (t.split(a).length !== 2)
    throw Error("trecho não encontrado: " + a.slice(0, 80));
  t = t.replace(a, () => b);
};
trocar(
  "sessao = '0', emVoo: [string, Envio] | null = null",
  "sessao = '0', emVoo: [string, Envio][] = []",
);
trocar(
  `  gravando = true
  clearTimeout(relogioGravar)
  prazo = Infinity
`,
  `  gravando = true
  // O que ainda está nos editores entra junto. Assim nenhuma ação vai pela metade.
  entregar()
  clearTimeout(relogioGravar)
  prazo = Infinity
`,
);
trocar(
  "  for (const chave of [...pendentes.keys()]) {\n",
  "  // Áudios e imagens vão antes, porque as notas os citam.\n  for (const chave of [...pendentes.keys()].filter((c) => c.startsWith('m:'))) {\n",
);
trocar("    emVoo = [chave, envio]\n", "    emVoo = [[chave, envio]]\n");
trocar(
  `  gravando = false
  emVoo = null
`,
  `  // O áudio ou a imagem que não entrou espera, com a ficha dele. O resto é salvo assim mesmo.
  const lote = [...pendentes].filter(([c]) => !c.startsWith('m:') && !pendentes.has('m:' + itens.get(c.slice(2))?.conteudo?.arquivo))
  if (lote.length) {
    for (const [c] of lote) pendentes.delete(c)
    emVoo = lote
    const devolver = () => { for (const [c, e] of lote) if (!pendentes.has(c)) pendentes.set(c, e) }
    try {
      const r = await enviarLote(lote)
      if (r.status === 409) { devolver(); gravando = false; mudarSituacao('outra-janela'); return resgatar() }
      if (!r.ok) throw new Error(String(r.status))
    } catch { devolver(); falhou = true }
  }
  gravando = false
  emVoo = []
`,
);
trocar(
  `/** O que esta janela ainda não tinha gravado`,
  `const corpoDoLote = (lote: [string, Envio][]) => JSON.stringify({
  itens: lote.filter(([c, e]) => c.startsWith('i:') && e.metodo === 'PUT').map(([c]) => itens.get(c.slice(2))).filter(Boolean),
  apagar: lote.filter(([c, e]) => c.startsWith('i:') && e.metodo === 'DELETE').map(([c]) => c.slice(2)),
  ...(lote.some(([c]) => c === 'estudos') ? { estudos } : {}),
})
const enviarLote = (lote: [string, Envio][], corpo = corpoDoLote(lote), naSaida = false) => fetch('/api/lote', { method: 'PUT', headers: cabecalho(), body: corpo, keepalive: naSaida })
/** O que esta janela ainda não tinha gravado`,
);
const i = t.indexOf("  let sobra = 0, usado = 0\n"),
  j = t.indexOf("addEventListener('visibilitychange'");
if (i < 0 || j < 0) throw Error("despedir mudou");
t =
  t.slice(0, i) +
  `  // O que está a caminho seria interrompido pela saída, então vai de novo.
  const faltam = [...pendentes, ...emVoo.filter(([c]) => !pendentes.has(c))]
  if (faltam.length) {
    const corpo = corpoDoLote(faltam)
    // Limite dos navegadores para envios na saída. Se não cabe, a página pede para esperar.
    if (faltam.some(([c]) => c.startsWith('m:')) || new Blob([corpo]).size > 60_000) return faltam.length
    for (const [c] of faltam) pendentes.delete(c)
    enviarLote(faltam, corpo, true).then((r) => { if (!r.ok) throw new Error() }).catch(() => { for (const [c, e] of faltam) if (!pendentes.has(c)) agendar(c, e) })
  }
  if (!pendentes.size && !gravando) mudarSituacao('salvo')
  return 0
}
` +
  t.slice(j);
fs.writeFileSync(alvo, t);
const roda = (c, a) => {
  const r = spawnSync(path.join(copia, "node_modules/.bin", c), a, {
    cwd: copia,
    env: { ...process.env, NOTAS_DADOS: path.join(CACHE, "nada") },
    encoding: "utf8",
  });
  if (r.status) {
    console.error(r.stdout + r.stderr);
    process.exit(1);
  }
};
roda("tsc", ["--noEmit"]);
roda("vite", [
  "build",
  "--outDir",
  saida,
  "--emptyOutDir",
  "--logLevel",
  "error",
]);
fs.rmSync(copia, { recursive: true, force: true });
fs.rmSync(path.join(CACHE, "nada"), { recursive: true, force: true });
console.log(saida);
