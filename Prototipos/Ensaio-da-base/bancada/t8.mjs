import {
  abrirNota,
  afirmar,
  dorme,
  fim,
  noFim,
  rodar,
  topo,
  escala,
} from "./comum.mjs";
const tracos = (n, id = "ataque") =>
  n.ev(
    `const r=[]; const {doc}=notas.documentos.notaAberta(${JSON.stringify(id)}).mestre; doc.descendants((x,p)=>{ if(x.attrs.tracos) r.push({em:x.type.name,p,t:x.attrs.tracos.map(t=>({id:t.id,tipo:t.type,texto:t.text,x:Math.round(t.x),y:Math.round(t.y),cor:t.strokeColor,m:t.customData?.momento}))}); for(const m of x.marks) if(m.type.name==='risco') r.push({em:'"'+x.text+'"',margem:m.attrs.margem,t:m.attrs.tracos.map(t=>({id:t.id,tipo:t.type,texto:t.text,cor:t.strokeColor,m:t.customData?.momento}))}) }); return r`,
  );
await rodar({
  async letras(n) {
    // três riscos rápidos e próximos, como letras, sobre a margem direita
    await topo(n);
    const p = await n.ondeTexto("O envelope descreve"),
      par = await n.ev(
        `const r=document.querySelector('.ProseMirror > p').getBoundingClientRect(); return {d:r.right,t:r.top}`,
      );
    await n.tecla("Alt+c");
    for (const k of [0, 14, 28])
      await n.riscar(
        [
          [par.d + 20 + k, par.t + 8],
          [par.d + 24 + k, par.t + 26],
          [par.d + 30 + k, par.t + 10],
        ],
        { passos: 2 },
      );
    const t = await tracos(n),
      g = t.filter((x) => x.margem);
    afirmar(
      g.length === 1 && g[0].t.length === 3,
      "letras escritas em sequência ficam presas juntas, na margem",
      t.slice(0, 3),
    );
    const antes = await n.ev(
      `const e=[...document.querySelectorAll('.traco')].slice(-3).map(x=>x.querySelector('path').getBoundingClientRect()).map(r=>[Math.round(r.left),Math.round(r.top)]); return e`,
    );
    await n.tecla("Escape");
    await n.clicar(p.x + 1, p.cy);
    await n.tecla("Home");
    await n.digitar("Lembrete: ");
    const depois = await n.ev(
      `const e=[...document.querySelectorAll('.traco')].slice(-3).map(x=>x.querySelector('path').getBoundingClientRect()).map(r=>[Math.round(r.left),Math.round(r.top)]); return e`,
    );
    afirmar(
      JSON.stringify(antes) === JSON.stringify(depois),
      "escrever na mesma linha não empurra a anotação da margem",
      { antes, depois },
    );
    await n.foto(`fotos/margem-${n.motor}.png`);
    // apaga um parágrafo inteiro antes
    await n.tecla("Control+z");
    for (let i = 0; i < 3; i++) await n.tecla("Control+z");
    afirmar(
      !(await tracos(n)).some((x) => x.margem),
      "cada letra é um passo do desfazer",
    );
  },
  async solto(n) {
    await topo(n);
    const e = await n.caixa(".espaco");
    await n.tecla("Alt+x");
    await n.clicar(e.x + 330, e.y + 60);
    await dorme(60);
    await n.digitar("sustentação");
    await n.tecla("Enter");
    await dorme(250);
    let t = await tracos(n);
    afirmar(
      t.find((x) => x.em === "espaco").t.some((x) => x.texto === "sustentação"),
      "texto solto entra no desenho",
      t.find((x) => x.em === "espaco").t.at(-1),
    );
    await n.foto(`fotos/solto-${n.motor}.png`);
    // duplo clique edita
    if (n.motor === "chromium") {
      await n.clicar(e.x + 350, e.y + 62, { vezes: 2 });
      await dorme(80);
      await n.tecla("End");
      await n.digitar(" longa");
      await n.tecla("Enter");
      await dorme(150);
      t = await tracos(n);
      afirmar(
        t
          .find((x) => x.em === "espaco")
          .t.some((x) => x.texto === "sustentação longa"),
        "duplo clique edita",
        t.find((x) => x.em === "espaco").t.map((x) => x.texto),
      );
    }
  },
  async copiarTraco(n) {
    await topo(n);
    const e = await n.caixa(".espaco");
    await n.clicar(e.x + 45, e.y + 47);
    await n.tecla("Control+c");
    await noFim(n);
    await n.tecla("Control+v");
    await dorme(200);
    const d = await n.doc(),
      t = await tracos(n),
      ids = t.flatMap((x) => x.t.map((y) => y.id));
    afirmar(
      /espaco<text> paragraph\)$/.test(d) && new Set(ids).size === ids.length,
      "copiar e colar um traço cria outro, com identidade própria",
      d.slice(-120),
    );
    await n.tecla("Control+z");
    // copiar texto circulado leva o círculo
    await topo(n);
    const w = await n.ondeTexto("volume chegar");
    await n.tecla("Alt+c");
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * 2 * Math.PI;
      pts.push([w.cx + (w.w / 2 + 6) * Math.cos(a), w.cy + 15 * Math.sin(a)]);
    }
    await n.riscar(pts, { passos: 2 });
    await n.tecla("Escape");
    await n.clicar(w.x - 30, w.cy);
    await n.tecla("Shift+End");
    await n.tecla("Control+c");
    await noFim(n);
    await n.tecla("Enter");
    await n.tecla("Control+v");
    await dorme(250);
    const u = await tracos(n),
      r = u.filter((x) => x.em === '"volume chegar"');
    afirmar(
      r.length === 2 && r[0].t[0].id !== r[1].t[0].id,
      "copiar o texto circulado leva o círculo junto",
      u.map((x) => [x.em, x.t.length]),
    );
    await n.foto(`fotos/copia-circulo-${n.motor}.png`);
  },
  async ligarTraco(n) {
    await topo(n);
    const o = await n.ev(
      `const o=document.querySelectorAll('.onda')[1].getBoundingClientRect(); return {x:o.left,y:o.top,w:o.width}`,
    );
    await n.clicar(o.x + o.w / 2, o.y + 20);
    const e = await n.caixa(".espaco");
    const z = await escala(n);
    await n.clicar(e.x + 218 * z, e.y + 47 * z);
    await n.tecla("Control+j");
    await dorme(80);
    let t = (await tracos(n))
      .find((x) => x.em === "espaco")
      .t.find((x) => x.texto === "300 ms");
    afirmar(
      t.m && Math.abs(t.m.t - 1.1) < 0.15,
      "Ctrl+J liga o traço escolhido ao ponto do áudio",
      t,
    );
    const l = await n.ev(
      `return document.querySelector('.barra .ligar').textContent`,
    );
    afirmar(
      l === "Remover marcação de tempo",
      "a barra passa a oferecer soltar",
      l,
    );
    await n.foto(`fotos/traco-ligado-${n.motor}.png`);
    await n.tecla("Control+j");
    t = (await tracos(n))
      .find((x) => x.em === "espaco")
      .t.find((x) => x.texto === "300 ms");
    afirmar(!t.m, "e repetir solta", t);
    // riscar em cima da onda aponta para aquele trecho
    await n.tecla("Alt+c");
    await n.riscar([
      [o.x + o.w * 0.4, o.y + 4],
      [o.x + o.w * 0.6, o.y + 50],
    ]);
    const m = (await tracos(n)).find((x) => x.em === "material");
    afirmar(
      m &&
        Math.abs(m.t[0].m.t - 0.88) < 0.1 &&
        Math.abs(m.t[0].m.fim - 1.32) < 0.1,
      "riscar a onda aponta para o trecho",
      m,
    );
    await n.tecla("Escape");
  },
  async mover(n) {
    // leva um traço do desenho para cima de uma palavra
    await topo(n);
    const e = await n.caixa(".espaco"),
      w = await n.ondeTexto("toque até");
    await n.clicar(e.x + 45, e.y + 47);
    await n.riscar(
      [
        [e.x + 45, e.y + 47],
        [w.cx, w.cy + 20],
      ],
      { passos: 8 },
    );
    await dorme(150);
    const t = await tracos(n),
      novo = t.find(
        (x) => x.em.startsWith('"') && x.t.some((y) => y.texto === "5 ms"),
      );
    afirmar(
      !!novo,
      "arrastar o traço para o texto o prende às palavras dali",
      t.map((x) => [x.em, x.t.length]),
    );
    const sel = await n.ev(
      `return notas.foco.ler().editor.vista.state.selection.toJSON().type`,
    );
    afirmar(sel === "tracos", "e ele continua escolhido");
    await n.foto(`fotos/movido-${n.motor}.png`);
  },
  async caneta(n) {
    if (n.motor !== "chromium") return;
    await topo(n);
    const w = await n.ondeTexto("volume muda");
    await n.mover(w.x, w.cy + 14, { pointerType: "pen" });
    await n.apertar({ pointerType: "pen", force: 0.3 });
    for (let i = 1; i < 12; i++)
      await n.mover(w.x + i * 7, w.cy + 14, {
        pointerType: "pen",
        force: 0.2 + i * 0.05,
      });
    await n.largar({ pointerType: "pen" });
    await dorme(120);
    const t = await tracos(n);
    afirmar(
      t.some((x) => x.em.includes("volume")),
      "caneta de mesa risca mesmo no modo de escrever",
      t.map((x) => x.em),
    );
  },
});
