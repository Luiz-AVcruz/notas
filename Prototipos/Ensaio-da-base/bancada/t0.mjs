import { abrir, construir, servir } from "./bancada.mjs";
const dist = construir();
console.log("build", dist);
const s = await servir({ dist });
let falhas = 0;
for (const motor of ["chromium", "firefox"]) {
  const n = await abrir({ motor, url: s.url });
  await new Promise((r) => setTimeout(r, 900));
  await n.foto(`fotos/inicio-${motor}.png`);
  console.log(motor, "erros:", n.erros.slice(0, 8));
  falhas += n.erros.length;
  await n.fechar();
}
s.parar();
process.exit(falhas ? 1 : 0);
