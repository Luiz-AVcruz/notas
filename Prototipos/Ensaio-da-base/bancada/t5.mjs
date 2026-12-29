import { afirmar, dorme, rodar, topo } from "./comum.mjs";
await rodar({
  async corFf(n) {
    await topo(n);
    const p = await n.ondeTexto("envelope");
    await n.clicar(p.cx, p.cy, { vezes: 2 });
    await dorme(100);
    console.log(
      "   dblclick:",
      JSON.stringify(
        await n.ev(
          `const s=notas.foco.ler().editor.vista.state.selection; return {f:s.from,t:s.to,dom:getSelection().toString()}`,
        ),
      ),
    );
    await n.clicar(p.x + 1, p.cy);
    for (let i = 0; i < 8; i++) await n.tecla("Shift+ArrowRight");
    await dorme(60); // o Chromium só avisa a mudança de seleção uma vez por quadro
    console.log(
      "   shift+setas:",
      JSON.stringify(
        await n.ev(
          `const s=notas.foco.ler().editor.vista.state.selection; return {f:s.from,t:s.to,dom:getSelection().toString()}`,
        ),
      ),
    );
    const b = await n.caixa(".cores button", 1);
    await n.clicar(b.cx, b.cy);
    afirmar(
      /"envelope"\{cor\}/.test(await n.doc()),
      "cor no texto escolhido",
      (await n.doc()).slice(0, 160),
    );
  },
});
