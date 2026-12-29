import {
  abrirNota,
  afirmar,
  dorme,
  fim,
  noFim,
  rodar,
  topo,
} from "./comum.mjs";
await rodar(
  Object.fromEntries(
    Object.entries({
      async escuro(n) {
        await topo(n);
        afirmar(
          (await n.ev(`return document.documentElement.dataset.tema`)) ===
            "escuro",
          "segue o tema do sistema",
        );
        await n.tecla("Alt+m");
        const p = await n.ondeTexto("volume muda");
        await n.riscar([
          [p.x + 4, p.cy],
          [p.x + p.w - 6, p.cy],
        ]);
        const e = await n.caixa(".espaco");
        await n.riscar([
          [e.x + 300, e.y + 90],
          [e.x + 460, e.y + 90],
        ]);
        await n.tecla("Escape");
        await n.clicar(e.x + 45, e.y + 47);
        await n.ev(`notas.som.repetir('audio-lento',[0.3,0.9])`);
        await dorme(200);
        await n.foto(`fotos/escuro-${n.motor}.png`);
      },
    }).map(([k, f]) => {
      f.op = { tema: "escuro" };
      return [k, f];
    }),
  ),
);
