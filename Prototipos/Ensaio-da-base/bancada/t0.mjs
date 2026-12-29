import { abrir, construir, servir } from "./bancada.mjs";
const dist = construir();
console.log("build", dist);
const s = await servir({ dist });
for (const motor of ["chromium", "firefox"]) {
  const n = await abrir({ motor, url: s.url });
  await new Promise((r) => setTimeout(r, 900));
  await n.foto(`fotos/inicio-${motor}.png`);
  console.log(motor, "erros:", n.erros.slice(0, 8));
  await n.fechar();
}
s.parar();
process.exit(0);
