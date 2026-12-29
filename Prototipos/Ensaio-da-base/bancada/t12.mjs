import { afirmar, dorme, fim, noFim, rodar, topo } from "./comum.mjs";
const sel = (n) =>
  n.ev(`return notas.foco.ler().editor.vista.state.selection.toJSON().type`);
await rodar({
  async depoisDoRisco(n) {
    await topo(n);
    const antes = await n.doc(),
      e = await n.caixa(".espaco");
    await n.tecla("Alt+c");
    await n.riscar([
      [e.x + 350, e.y + 60],
      [e.x + 420, e.y + 90],
      [e.x + 480, e.y + 60],
    ]);
    afirmar((await sel(n)) === "tracos", "o risco recém-feito fica escolhido");
    await n.foto(`fotos/depois-risco-${n.motor}.png`);
    // a cor da barra continua sendo a da caneta
    const c = await n.caixa(".cores button", 1);
    await n.clicar(c.cx, c.cy);
    const cor = await n.ev(
      `let r; notas.documentos.notaAberta('ataque').mestre.doc.descendants(x=>{if(x.type.name==='espaco') r=x.attrs.tracos.at(-1).strokeColor}); return r`,
    );
    afirmar(
      cor === "#1e1e1e",
      "trocar a cor com a caneta na mão não pinta o que já foi feito",
      cor,
    );
    await n.riscar([
      [e.x + 350, e.y + 110],
      [e.x + 480, e.y + 110],
    ]);
    await n.tecla("Backspace");
    let d = await n.doc();
    afirmar(
      /espaco<line,line,line,line,text,text,text,freedraw>/.test(d),
      "Backspace apaga o último risco",
      d.match(/espaco<[^>]*>/)?.[0],
    );
    await n.tecla("Control+z");
    await n.tecla("Alt+c");
    await n.riscar([
      [e.x + 350, e.y + 130],
      [e.x + 480, e.y + 130],
    ]);
    await n.digitar("comentário");
    d = await n.doc();
    afirmar(
      /espaco<[^>]*> paragraph\("comentário"\) heading2\("O mesmo acorde/.test(
        d,
      ),
      "digitar abre uma linha depois do desenho, sem emendar no que já existe",
      d.slice(170, 340),
    );
    let k = 0;
    while ((await n.doc()) !== antes && k++ < 12) await n.tecla("Control+z");
    afirmar((await n.doc()) === antes, "e tudo se desfaz", k);
    // sobre texto: digitar continua no fim daquele parágrafo
    const z = await n.ondeTexto("pico");
    await n.clicar(z.x + z.w - 2, z.cy);
    await n.tecla("End");
    await dorme(60);
    const w = await n.ondeTexto("toque até");
    await n.tecla("Alt+c");
    await n.riscar([
      [w.x, w.y + w.h + 1],
      [w.x + w.w, w.y + w.h + 2],
    ]);
    await n.digitar(" Certo.");
    d = await n.doc();
    afirmar(
      /volume" \{?|chegar ao pico\. Certo\."/.test(d) &&
        d.includes("ao pico. Certo."),
      "depois de sublinhar, digitar continua onde o cursor estava",
      d.slice(0, 260),
    );
  },
  async noMeio(n) {
    // desenho numa linha vazia entre dois parágrafos não deixa sobras
    await fim(n);
    const p = await n.ondeTexto("O ataque lento esconde");
    await n.clicar(p.x + 5, p.cy);
    await n.tecla("End");
    await n.tecla("End");
    await n.ev(
      `const v=notas.foco.ler().editor.vista, s=v.state; const $f=s.selection.$from; v.dispatch(s.tr.setSelection(s.selection.constructor.near(s.doc.resolve($f.end()))))`,
    );
    await n.tecla("Enter");
    await dorme(100);
    const v = await n.ev(
      `const p=[...document.querySelectorAll('.ProseMirror > p')].find(x=>!x.textContent.replace('/','').trim() && x.nextElementSibling); const r=p.getBoundingClientRect(); return {x:r.left,y:r.top,h:r.height}`,
    );
    await n.tecla("Alt+c");
    await n.riscar([
      [v.x + 30, v.y + 8],
      [v.x + 120, v.y + 60],
      [v.x + 210, v.y + 10],
    ]);
    const d = await n.doc();
    afirmar(
      /vinculo#filtros "\."\) espaco<freedraw> paragraph\("Falta testar/.test(
        d,
      ),
      "o desenho ocupa a linha vazia, sem criar outra",
      d.slice(-190),
    );
    await n.tecla("Escape");
  },
});
