import { abrir, afirmar, construir, dorme, servir } from "./bancada.mjs";
import { escala } from "./comum.mjs";
const dist = process.env.DIST ?? construir();
const motores = (process.env.SO ?? "chromium,firefox").split(","),
  so = process.argv[2];
const testes = {
  async som(n) {
    const r = await n.ev(
      `const id='audio-rapido'; try { const b = await notas.som.carregarSom(id); return {d:b.duration, estado:'ok'} } catch(e) { return {erro:String(e)} }`,
    );
    afirmar(r.d > 2, "áudio decodifica", r);
    await dorme(300);
    const pintado = await n.ev(
      `const c=document.querySelector('.onda canvas'); const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let k=0; for(let i=3;i<d.length;i+=4) if(d[i]) k++; return {k,w:c.width,h:c.height}`,
    );
    afirmar(pintado.k > 500, "onda desenhada", pintado);
  },
  async digitar(n) {
    await dorme(900);
    await n.ev(`document.querySelector('.area').scrollTop = 900`);
    await dorme(150);
    const f = await n.ondeTexto("Falta testar com 80 ms.");
    await n.clicar(f.x + f.w + 30, f.cy);
    await n.digitar(" E com 40.");
    afirmar(
      (await n.doc()).includes("Falta testar com 80 ms. E com 40."),
      "digita no fim do parágrafo",
      await n.doc(),
    );
    await n.tecla("Control+z");
    afirmar(!(await n.doc()).includes("E com 40"), "Ctrl+Z desfaz a digitação");
    await n.tecla("Control+Shift+z");
    afirmar((await n.doc()).includes("E com 40"), "Ctrl+Shift+Z refaz");
    await n.tecla("Control+z");
  },
  async riscarPalavra(n) {
    await n.ev(`document.querySelector('.area').scrollTop = 0`);
    await dorme(100);
    const antes = await n.doc();
    await n.tecla("Alt+c");
    afirmar(
      (await n.ev(`return notas.ferramentaAtiva.ler().ferramenta`)) ===
        "caneta",
      "Alt+C pega a caneta",
    );
    const p = await n.ondeTexto("volume chegar");
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * 2 * Math.PI - Math.PI / 2;
      pts.push([p.cx + (p.w / 2 + 8) * Math.cos(a), p.cy + 17 * Math.sin(a)]);
    }
    await n.riscar(pts, { passos: 2 });
    const d = await n.doc();
    afirmar(
      /"volume chegar"\{risco×1\}/.test(d),
      'círculo preso às palavras "volume chegar"',
      d.slice(0, 420),
    );
    await dorme(200);
    const c1 = await n.ev(
        `const e=[...document.querySelectorAll('.traco')].at(-1).querySelector('path'); const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}`,
      ),
      w1 = await n.ondeTexto("volume chegar");
    await n.foto(`fotos/circulo-${n.motor}.png`);
    // escreve antes da palavra: o círculo tem de acompanhar
    const o = await n.ondeTexto("Aqui interessa");
    await n.tecla("Escape");
    await n.clicar(o.x + 1, o.cy);
    await n.digitar("Por enquanto, a");
    await n.tecla("Delete");
    await dorme(150);
    const c2 = await n.ev(
        `const e=[...document.querySelectorAll('.traco')].at(-1).querySelector('path'); const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}`,
      ),
      w2 = await n.ondeTexto("volume chegar");
    const dx1 = c1.cx - w1.cx,
      dx2 = c2.cx - w2.cx,
      dy1 = c1.cy - w1.cy,
      dy2 = c2.cy - w2.cy;
    afirmar(
      Math.abs(w2.cx - w1.cx) > 30 || Math.abs(w2.cy - w1.cy) > 10,
      "o texto mudou de lugar",
      { w1, w2 },
    );
    afirmar(
      Math.abs(dx1 - dx2) < 2 && Math.abs(dy1 - dy2) < 2,
      "o círculo acompanhou a palavra",
      { dx1, dx2, dy1, dy2 },
    );
    await n.foto(`fotos/circulo-depois-${n.motor}.png`);
    let passos = 0;
    while ((await n.doc()) !== antes && passos < 8) {
      await n.tecla("Control+z");
      passos++;
    }
    afirmar(
      (await n.doc()) === antes,
      `desfazer volta ao começo em ${passos} passos`,
      await n.doc(),
    );
  },
  async espaco(n) {
    await n.ev(
      `const a=document.querySelector('.area'); a.scrollTop = a.scrollHeight`,
    );
    await dorme(150);
    const antes = await n.doc(),
      fim = await n.caixa(".ProseMirror > :last-child");
    await n.tecla("Alt+c");
    await n.riscar([
      [fim.x + 40, fim.y + fim.h + 60],
      [fim.x + 140, fim.y + fim.h + 130],
      [fim.x + 260, fim.y + fim.h + 50],
    ]);
    let d = await n.doc();
    afirmar(
      /espaco<freedraw>/.test(d),
      "riscar abaixo do fim abre um espaço",
      d.slice(-260),
    );
    afirmar(
      /espaco<freedraw> paragraph\)$/.test(d),
      "sobra uma linha de texto depois do desenho",
      d.slice(-120),
    );
    await n.digitar("legenda");
    d = await n.doc();
    afirmar(
      /espaco<freedraw> paragraph\("legenda"\)\)$/.test(d),
      "digitar com a caneta na mão escreve logo abaixo",
      d.slice(-160),
    );
    afirmar(
      (await n.ev(`return notas.ferramentaAtiva.ler().ferramenta`)) ===
        "escrever",
      "e larga a caneta",
    );
    await n.foto(`fotos/espaco-${n.motor}.png`);
    await n.tecla("Control+z");
    await n.tecla("Control+z");
    afirmar(
      (await n.doc()) === antes,
      "dois Ctrl+Z tiram a legenda e o desenho",
      (await n.doc()).slice(-200),
    );
  },
  async apagar(n) {
    await n.ev(`document.querySelector('.area').scrollTop = 0`);
    await dorme(100);
    const antes = await n.doc(),
      esp = await n.caixa(".espaco");
    await n.tecla("Alt+b");
    await n.riscar([
      [esp.x + 60, esp.y + 200],
      [esp.x + 110, esp.y + 200],
    ]);
    let d = await n.doc();
    afirmar(
      d !== antes && d.match(/espaco<([^>]*)>/)?.[1].split(",").length === 6,
      "borracha tira só o risco tocado",
      d.match(/espaco<[^>]*>/)?.[0],
    );
    await n.tecla("Escape");
    await n.tecla("Control+z");
    afirmar((await n.doc()) === antes, "e volta com Ctrl+Z");
  },
  async escolher(n) {
    const antes = await n.doc(),
      esp = await n.caixa(".espaco");
    await n.clicar(esp.x + 45, esp.y + 47);
    const s = await n.ev(
      `const s=notas.foco.ler().editor.vista.state.selection; return {t:s.constructor.name, ids:s.ids?[...s.ids]:null, tipo:s.toJSON().type}`,
    );
    afirmar(
      s.tipo === "tracos" && s.ids.length === 1,
      "clicar num traço o escolhe",
      s,
    );
    await n.foto(`fotos/escolhido-${n.motor}.png`);
    await n.tecla("Delete");
    afirmar(
      (await n.doc()).match(/espaco<([^>]*)>/)[1].split(",").length === 6,
      "Delete apaga o traço",
      (await n.doc()).match(/espaco<[^>]*>/)?.[0],
    );
    await n.tecla("Control+z");
    afirmar((await n.doc()) === antes, "Ctrl+Z desfaz");
    const s2 = await n.ev(
      `const s=notas.foco.ler().editor.vista.state.selection; return s.toJSON().type`,
    );
    afirmar(s2 === "tracos", "e ele volta escolhido", s2);
    const z = await escala(n);
    await n.riscar([
      [esp.x + 45 * z, esp.y + 47 * z],
      [esp.x + 95 * z, esp.y + 77 * z],
    ]);
    const t = await n.ev(
      `const e=notas.documentos.notaAberta('ataque').mestre.doc; let r; e.descendants(x=>{if(x.type.name==='espaco') r=x.attrs.tracos.filter(t=>t.type==='text').map(t=>[t.text,Math.round(t.x),Math.round(t.y)])}); return r`,
    );
    afirmar(
      t.some(
        ([x, a, b]) =>
          x === "5 ms" && Math.abs(a - 76) < 2 && Math.abs(b - 64) < 2,
      ),
      "arrastar move o traço",
      t,
    );
    await n.tecla("Control+z");
    afirmar((await n.doc()) === antes, "Ctrl+Z desfaz o movimento");
    await n.tecla("Escape");
  },
};
for (const motor of motores) {
  console.log("\n== " + motor);
  const s = await servir({ dist }),
    n = await abrir({ motor, url: s.url });
  for (const [nome, f] of Object.entries(testes)) {
    if (so && nome !== so) continue;
    console.log(" " + nome);
    try {
      await f(n);
    } catch (e) {
      afirmar(false, nome + " lançou erro", e.stack?.slice(0, 600));
    }
  }
  const e = n.erros.filter((x) => !x.includes("Electron Security"));
  if (e.length) console.log("  erros no console:", e.slice(0, 6));
  await n.fechar();
  s.parar();
}
console.log(`\n${afirmar.total - afirmar.falhas.length}/${afirmar.total}`);
process.exit(0);
