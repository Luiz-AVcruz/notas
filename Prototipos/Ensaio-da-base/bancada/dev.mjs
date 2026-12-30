import { spawn } from "node:child_process";
import fs from "node:fs";
import { abrir, afirmar, dorme, encerrar, PROJETO } from "./bancada.mjs";
const porta = 5391,
  dados = fs.mkdtempSync(import.meta.dirname + "/tmp/dados-dev-"),
  env = { ...process.env, NOTAS_DADOS: dados, NOTAS_PORTA: String(porta) };
const p = spawn("npm", ["run", "dev", "--", "--bypass-lock", "--force"], {
  cwd: PROJETO,
  env,
  detached: true,
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
p.stdout.on("data", (d) => (log += d));
p.stderr.on("data", (d) => (log += d));
process.on("exit", () => {
  try {
    process.kill(-p.pid);
  } catch {}
});
const t0 = Date.now();
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch(`http://127.0.0.1:${porta}/`)).ok) break;
  } catch {}
  await dorme(100);
}
for (const motor of (process.env.SO ?? "firefox").split(",")) {
  const t = Date.now(),
    n = await abrir({ motor, url: `http://127.0.0.1:${porta}/` });
  console.log(motor, "pronto em", Date.now() - t, "ms");
  await dorme(1000);
  let e = await n.caixa(".espaco");
  if (!e) {
    console.log(
      "  sem página:",
      (await n.ev(`return document.body.innerText`)).slice(0, 200),
      "\n",
      log.slice(-900),
    );
    await dorme(2500);
    e = await n.caixa(".espaco");
  }
  await n.mover(e.x + 300, e.y + 100);
  await dorme(100);
  const b = await n.caixa(".abrir-quadro");
  await n.clicar(b.cx, b.cy);
  const q = Date.now();
  for (let i = 0; i < 80 && !(await n.caixa(".quadro canvas")); i++)
    await dorme(150);
  console.log("  Excalidraw completo em", Date.now() - q, "ms");
  await dorme(600);
  afirmar(
    !!(await n.caixa(".quadro .voltar")),
    "Excalidraw abre no modo de desenvolvimento",
  );
  await n.foto(`fotos/dev-${motor}.png`);
  const v = await n.caixa(".quadro .voltar");
  await n.clicar(v.cx, v.cy);
  await dorme(300);
  afirmar(!(await n.caixa(".quadro")), "e volta");
  // trocar de estudo e voltar
  for (const nome of ["Outro", null]) {
    const b = await n.caixa(".estudos > button");
    await n.clicar(b.cx, b.cy);
    await dorme(80);
    if (nome) {
      const c = await n.caixa(".estudos form input");
      await n.clicar(c.cx, c.cy);
      await n.digitar(nome + " " + motor);
      await n.tecla("Enter");
    } else {
      const x = await n.ev(
        `const b=[...document.querySelectorAll('.estudos .menu > button')].find(b=>b.textContent.startsWith('Envelopes')); const r=b.getBoundingClientRect(); return [r.left+20,r.top+10]`,
      );
      await n.clicar(...x);
    }
    await dorme(500);
    console.log(
      "  páginas:",
      await n.ev(
        `return [...document.querySelectorAll('.painel .titulo')].map(e=>e.textContent)`,
      ),
    );
  }
  const er = n.erros.filter((x) => !x.includes("Electron Security"));
  afirmar(!er.length, "sem erros no console", er.slice(0, 5));
  await n.fechar();
}
console.log(
  log
    .split("\n")
    .filter((l) => /error|warn|unsupported|optimi|reload/i.test(l))
    .slice(0, 5)
    .join("\n") || "servidor sem avisos",
);
try {
  process.kill(-p.pid);
} catch {}
encerrar();
