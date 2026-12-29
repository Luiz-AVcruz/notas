// Firefox com janela e mouse de verdade, numa tela virtual própria: clicar e arrastar itens da biblioteca. Sem janela, o Firefox não arrasta.
// uso: DIST=... node mouse-firefox.mjs
import { spawn, spawnSync } from "node:child_process";
import { abrir, afirmar, construir, dorme, servir } from "./bancada.mjs";
if (!process.env.NOTAS_TELA_PROPRIA) {
  const tela = ":" + (70 + (process.pid % 25)),
    x = spawn(
      "Xvfb",
      [tela, "-screen", "0", "1500x1000x24", "-nolisten", "tcp"],
      { stdio: "ignore" },
    );
  await dorme(900);
  const env = {
    ...process.env,
    DISPLAY: tela,
    MOZ_ENABLE_WAYLAND: "0",
    COM_JANELA: "1",
    NOTAS_TELA_PROPRIA: "1",
    PULSE_SERVER: "/dev/null",
    PIPEWIRE_REMOTE: "nenhum",
  };
  delete env.WAYLAND_DISPLAY;
  const r = spawnSync(process.execPath, [import.meta.filename], {
    stdio: "inherit",
    env,
  });
  x.kill();
  process.exit(r.status ?? 1);
}
const s = await servir({ dist: process.env.DIST ?? construir() }),
  n = await abrir({ motor: "firefox", url: s.url, largura: 1280, altura: 800 });
const xd = (...a) => spawnSync("xdotool", a.map(String));
await dorme(800);
const canto = await n.ev(`return {x:mozInnerScreenX,y:mozInnerScreenY}`),
  ponto = (x, y) => [Math.round(canto.x + x), Math.round(canto.y + y)],
  abertas = () => n.ev(`return notas.acervo.estudo().abertas.join()`);
const naLista = async (t) =>
  ponto(
    ...(await n.ev(
      `const r=[...document.querySelectorAll('.biblioteca li > button:first-child')].find(x=>x.textContent===${JSON.stringify(t)}).getBoundingClientRect(); return [r.left+30,r.top+12]`,
    )),
  );
/** Arrasta devagar, como a mão, para o navegador perceber o gesto. */
const arrastar = async ([x, y], [ax, ay]) => {
  xd("mousemove", x, y);
  await dorme(100);
  xd("mousedown", 1);
  for (let i = 1; i <= 12; i++) {
    xd("mousemove", x + i * 4, y + i * 2);
    await dorme(25);
  }
  for (let i = 1; i <= 10; i++) {
    xd(
      "mousemove",
      Math.round(x + 48 + ((ax - x - 48) * i) / 10),
      Math.round(y + 24 + ((ay - y - 24) * i) / 10),
    );
    await dorme(30);
  }
  await dorme(150);
  xd("mouseup", 1);
  await dorme(600);
};
xd("mousemove", ...(await naLista("LFO")));
await dorme(150);
xd("click", 1);
await dorme(500);
afirmar((await abertas()) === "lfo", "um clique abre", await abertas());
const [x, y] = await naLista("Filtros");
xd("mousemove", x, y);
await dorme(100);
xd("mousedown", 1);
xd("mousemove", x + 2, y + 1);
await dorme(60);
xd("mouseup", 1);
await dorme(500);
afirmar(
  (await abertas()) === "filtros",
  "um clique com a mão tremendo também abre",
  await abertas(),
);
await arrastar(await naLista("LFO"), await naLista("Compressor na caixa"));
const lugar = await n.ev(`return notas.acervo.itens.get('lfo').em.exemplo`);
afirmar(
  lugar === "Mixagem" && (await abertas()) === "filtros",
  "arrastar uma nota até outra a leva para a parte dela",
  [lugar, await abertas()],
);
xd("mousemove", ...(await naLista("LFO")));
await dorme(120);
xd("click", 3);
await dorme(300);
const m = await n.ev(
  `return [...document.querySelectorAll('.flutuante.menu button')].map(b=>b.textContent).join()`,
);
afirmar(
  m === "Abrir ao lado,Mover para…,Excluir",
  "o botão direito abre as opções",
  m,
);
xd("key", "Escape");
await dorme(150);
afirmar(!(await n.caixa(".flutuante.menu")), "e Esc fecha");
const p = await n.caixa(".ProseMirror > p", 0);
await arrastar(await naLista("LFO"), ponto(p.x + 60, p.y + p.h - 4));
const d = await n.doc("filtros");
afirmar(
  /material#lfo/.test(d) && (await abertas()) === "filtros",
  "arrastar da biblioteca põe a nota na página, sem abrir",
  [await abertas(), d.slice(0, 160)],
);
const b = await n.caixa(".ProseMirror > p", 0);
await n.ev(`return 1`);
xd("mousemove", ...ponto(b.x + 40, b.y + 10));
await dorme(200);
const alca = await n.caixa(".alca:not([hidden])"),
  antes = await n.doc("filtros");
if (alca) {
  await arrastar(ponto(alca.cx, alca.cy), ponto(b.x + 60, b.y + b.h + 90));
  afirmar(
    (await n.doc("filtros")) !== antes,
    "arrastar a alça move o bloco",
    (await n.doc("filtros")).slice(0, 200),
  );
} else afirmar(false, "a alça aparece ao passar o mouse");
await n.ev(
  `const i=notas.acervo.criar('nota','Teste',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Teste'}]},{type:'dobra',attrs:{aberta:false},content:[{type:'resumo',content:[{type:'text',text:'Trecho'}]},{type:'paragraph',content:[{type:'text',text:'dentro'}]}]},{type:'paragraph'}]}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); await new Promise(r=>setTimeout(r,500))`,
);
const seta = await n.caixa(".abrir-dobra");
xd("mousemove", ...ponto(seta.cx, seta.cy));
await dorme(120);
xd("click", 1);
await dorme(300);
const dentro = await n.ondeTexto("dentro");
afirmar(!!dentro && dentro.h > 5, "clicar na setinha abre o trecho", dentro);
await arrastar(await naLista("LFO"), ponto(dentro.x + 40, dentro.y + dentro.h));
const dt = await n.doc();
afirmar(
  /dobra\(resumo\("Trecho"\) paragraph\("dentro"\) material#lfo\)/.test(dt),
  "e dá para soltar uma nota dentro dele",
  dt,
);
const erros = n.erros;
afirmar(!erros.length, "sem erros no console", erros.slice(0, 3));
console.log(`\n${afirmar.total - afirmar.falhas.length}/${afirmar.total}`);
await n.fechar();
s.parar();
process.exit(0);
