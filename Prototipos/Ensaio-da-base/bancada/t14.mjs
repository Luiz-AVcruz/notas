import { abrirNota, dorme, rodar, topo } from "./comum.mjs";
const f = async (n) => {
  await abrirNota(n, "sintese", "lado");
  await dorme(500);
  await topo(n);
  const w = await n.ondeTexto("ataque lento");
  void w;
  const p = await n.ondeTexto("nota sumir");
  await n.tecla("Alt+c");
  await n.riscar([
    [p.x, p.cy + 14],
    [p.x + p.w / 2, p.cy + 17],
    [p.x + p.w, p.cy + 13],
  ]);
  await n.riscar([
    [p.x + p.w + 60, p.cy + 30],
    [p.x + p.w + 14, p.cy + 18],
  ]);
  await n.tecla("Escape");
  await n.tecla("Escape");
  await dorme(300);
  await n.foto(`fotos/grande-${n.motor}.png`);
};
f.op = { largura: 1920, altura: 1000 };
await rodar({ f });
