import { afirmar, dorme, rodar, topo } from "./comum.mjs";
await rodar({
  async setas(n) {
    await topo(n);
    for (const espera of [0, 60, 200]) {
      const r = [];
      for (let k = 0; k < 10; k++) {
        const outro = await n.ondeTexto("Aqui interessa");
        await n.clicar(outro.x + 60, outro.cy);
        await dorme(80);
        const p = await n.ondeTexto("envelope");
        await n.clicar(p.x + 1, p.cy);
        await dorme(espera);
        for (let i = 0; i < 8; i++) await n.tecla("Shift+ArrowRight");
        r.push(await n.ev(`return getSelection().toString()`));
      }
      console.log(
        "    espera",
        espera,
        "ms:",
        r.filter((x) => x === "envelope").length + "/10",
        [...new Set(r)].join(" | "),
      );
    }
  },
});
