// Regressão do primeiro relatório de revisão (olhar de fora)
import {
  abrirNota,
  afirmar,
  dorme,
  fim,
  noFim,
  rodar,
  topo,
} from "./comum.mjs";
const S = (n) =>
    n.ev(
      `const s=notas.som.som.ler(); return {...s, pos: s.audio?notas.som.posicao(s.audio):null}`,
    ),
  sel = (n) =>
    n.ev(
      `const s=notas.foco.ler().editor.vista.state.selection; return s.toJSON().type+(s.node?':'+s.node.type.name:'')`,
    );
const estreita = async (n) => {
  await abrirNota(n, "filtros", "lado");
  await dorme(300);
  const p = await n.ev(
    `return [...document.querySelectorAll('.painel')].map(e=>{const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.right)]}).concat([[innerWidth]])`,
  );
  afirmar(
    p.slice(0, -1).every(([a, b]) => a >= 0 && b <= p.at(-1)[0]) &&
      p[0][0] === p[1][0],
    "numa janela pequena, as páginas ficam inteiras, uma embaixo da outra",
    p,
  );
  const e = await n.ev(`return [...notas.paginas].map(p=>p.escala)`);
  afirmar(
    e.every((x) => x > 0.8),
    "e a letra encolhe pouco",
    e,
  );
  await n.foto(`fotos/estreita-${n.motor}.png`);
};
estreita.op = { largura: 1100, altura: 700 };
const semCorte = async (n) => {
  await abrirNota(n, "filtros", "lado");
  await n.ev(
    `notas.som.prepararSom('audio-lento', 1); await new Promise(r=>setTimeout(r,300)); return 1`,
  );
  const fora = () =>
    n.ev(
      `const m=document.querySelector('main').getBoundingClientRect(); return [...document.querySelectorAll('.cabecalho button, .faixa button, .barras button, .status button')].filter(b=>{const r=b.getBoundingClientRect(); return r.width && (r.right>m.right+1 || r.left<m.left-1)}).map(b=>b.ariaLabel || b.textContent)`,
    );
  const aberta = await fora();
  await n.ev(
    `notas.preferencias.mudar({ferramentas:false}); await new Promise(r=>setTimeout(r,200)); return 1`,
  );
  afirmar(
    !aberta.length && !(await fora()).length,
    "nenhum botão fica cortado na janela estreita",
    aberta,
  );
};
semCorte.op = { largura: 640, altura: 700 };
const semCorteLarga = (n) => semCorte(n);
semCorteLarga.op = { largura: 1260, altura: 700 };
await rodar({
  semCorte,
  semCorteLarga,
  async ondaEscolhe(n) {
    await topo(n);
    const p = await n.ondeTexto("o tempo até");
    await n.clicar(p.cx, p.cy);
    const onda = await n.ev(
        `const r=document.querySelector('.onda').getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width}`,
      ),
      antes = await n.doc();
    await n.clicar(onda.x + onda.w * 0.3, onda.y + 20);
    afirmar(
      (await sel(n)) === "node:material",
      "clicar na onda escolhe o áudio",
      await sel(n),
    );
    await n.tecla(" ");
    await dorme(200);
    afirmar((await S(n)).tocando, "espaço toca");
    await n.tecla(" ");
    await dorme(60);
    afirmar(
      !(await S(n)).tocando && (await n.doc()) === antes,
      "e pausa, sem escrever no texto",
    );
    await n.tecla("Control+j");
    let d = await n.doc();
    afirmar(
      /tempo até[^{]*"\{momento/.test(d) ||
        /\{[^}]*momento/.test(d.slice(0, 330)),
      "Ctrl+J liga o parágrafo em que eu estava",
      d.slice(0, 330),
    );
    await n.tecla("Control+z");
    await n.clicar(onda.x + onda.w * 0.3, onda.y + 20);
    await n.digitar("X");
    d = await n.doc();
    afirmar(
      /o t?e?m?p?o? ?X|X/.test(d.slice(0, 260)) &&
        !/material#audio-rapido paragraph\("X/.test(d),
      "digitar volta para onde eu escrevia",
      d.slice(90, 260),
    );
    await n.tecla("Control+z");
    await n.clicar(onda.x + onda.w * 0.3, onda.y + 20);
    await n.tecla("Delete");
    afirmar(
      !(await n.doc()).includes("material#audio-rapido"),
      "Delete tira o áudio escolhido",
    );
    await n.tecla("Control+z");
    afirmar((await n.doc()) === antes, "e Ctrl+Z devolve");
    // sem lugar lembrado, não liga o áudio nele mesmo
    const t = await n.caixa(".tempo");
    await n.clicar(t.cx, t.cy);
    await n.tecla("Control+j");
    afirmar((await n.doc()) === antes, "um áudio não se liga a ele mesmo");
  },
  outroPainel: Object.assign(
    async (n) => {
      await abrirNota(n, "lfo", "lado");
      await dorme(300);
      const l = await n.ondeTexto("Ele serve");
      await n.clicar(l.x + 3, l.cy);
      await n.tecla("End");
      const o = await n.ev(
        `const w=document.querySelector('.painel .onda'); w.scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,200)); const r=w.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width}`,
      );
      await n.clicar(o.x + o.w * 0.5, o.y + 15);
      await dorme(60);
      await n.tecla("Control+j");
      afirmar(
        (await n.doc("lfo")).includes("{momento"),
        "ouvindo numa página, Ctrl+J liga o texto da outra",
        (await n.doc("lfo")).slice(0, 200),
      );
      await n.digitar(" ok");
      afirmar(
        /ok/.test(await n.doc("lfo")),
        "e digitar continua na outra",
        (await n.doc("lfo")).slice(0, 220),
      );
    },
    { op: { largura: 1600, altura: 860 } },
  ),
  async cursorAoAbrir(n) {
    const b = await n.caixa(".estudos > button");
    await n.clicar(b.cx, b.cy);
    const c = await n.caixa(".estudos form input");
    await n.clicar(c.cx, c.cy);
    await n.digitar("Canto");
    await n.tecla("Enter");
    await dorme(450);
    await n.tecla("Control+n");
    await dorme(450);
    await n.digitar("Apoio");
    await n.tecla("Enter");
    await n.digitar("Primeira");
    afirmar(
      (await n.doc()).startsWith('doc(titulo("Apoio") paragraph("Primeira")'),
      "nota nova: Enter no título leva ao corpo",
      (await n.doc()).slice(0, 80),
    );
    await n.ev(
      `notas.acervo.definirLugares('osciladores',{exemplo:'Síntese',[notas.acervo.estudo().id]:''})`,
    );
    await dorme(80);
    await abrirNota(n, "osciladores", "lado");
    await dorme(200);
    await n.digitar(" Fim");
    afirmar(
      (await n.doc("osciladores")).includes("engrossa o som. Fim"),
      "nota aberta: cursor no fim",
      (await n.doc("osciladores")).slice(-60),
    );
    await n.tecla("Control+k");
    await n.digitar("melodia");
    await dorme(120);
    await n.tecla("Enter");
    await dorme(600);
    await n.digitar("!");
    afirmar(
      (await n.doc("filtros")).includes("uma melodia.!"),
      "busca: cursor no trecho achado",
      (await n.doc("filtros")).slice(230, 420),
    );
  },
  estreita,
  async desfazerBiblioteca(n) {
    await noFim(n);
    await n.digitar(" Amanhã.");
    await n.ev(
      `[...document.querySelectorAll('.biblioteca li button')].find(x=>x.textContent==='LFO').focus()`,
    );
    await n.tecla("Delete");
    await dorme(80);
    afirmar(
      !(await n.ev(`return notas.acervo.itens.has('lfo')`)),
      "Delete na biblioteca tira a nota",
    );
    await n.tecla("Control+z");
    await dorme(80);
    afirmar(
      (await n.ev(`return notas.acervo.itens.has('lfo')`)) &&
        (await n.doc("ataque")).includes("Amanhã"),
      "Ctrl+Z traz a nota de volta, sem mexer no texto",
    );
    await n.tecla("Control+z");
    afirmar(
      !(await n.doc("ataque")).includes("Amanhã"),
      "e o próximo desfaz o texto",
    );
  },
  async etiquetaDeTraco(n) {
    await topo(n);
    const o = await n.ev(
        `const r=document.querySelectorAll('.onda')[1].getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width}`,
      ),
      w = await n.ondeTexto("Aqui interessa");
    const f = await n.ev(
      `const r=[...document.querySelectorAll('.barra button')].find(b=>b.ariaLabel==='Elipse').getBoundingClientRect(); return [r.left+10,r.top+10]`,
    );
    await n.clicar(...f);
    await n.riscar([
      [w.x - 6, w.y - 4],
      [w.x + w.w + 6, w.y + w.h + 4],
    ]);
    await n.tecla("Escape");
    await n.clicar(o.x + o.w / 2, o.y + 15);
    await n.tecla("Control+j");
    await dorme(150);
    const r = await n.ev(
      `const e=[...document.querySelectorAll('.etiquetas-de-traco .etiqueta')].at(-1).getBoundingClientRect(), t=document.querySelector('.ProseMirror > p').getBoundingClientRect(); return {fim:e.right, texto:t.left, y:e.top, linha:${w.y}}`,
    );
    afirmar(
      r.fim <= r.texto && Math.abs(r.y - r.linha) < 14,
      "a etiqueta de um traço sobre texto fica na margem, na altura da linha",
      r,
    );
    await n.foto(`fotos/etiqueta-margem-${n.motor}.png`);
  },
  async corDoDesenho(n) {
    await topo(n);
    const e = await n.caixa(".espaco");
    await n.clicar(e.x + 430, e.y + 60);
    await n.foto(`fotos/desenho-escolhido-${n.motor}.png`);
    const b = await n.caixa(".cores button", 3);
    await n.clicar(b.cx, b.cy);
    const c = await n.ev(
      `let r; notas.documentos.notaAberta('ataque').mestre.doc.descendants(x=>{if(x.type.name==='espaco') r=[...new Set(x.attrs.tracos.map(t=>t.strokeColor))]}); return r`,
    );
    afirmar(
      c.join() === "#2b8a3e",
      "a cor vale para o desenho inteiro quando ele está escolhido",
      c,
    );
  },
  async atrasDaBarra(n) {
    const o = await n.ev(
      `const r=document.querySelector('.onda').getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width}`,
    );
    await n.clicar(o.x + 40, o.y + 15);
    await noFim(n);
    for (let i = 0; i < 14; i++) await n.tecla("Enter");
    await n.digitar("linha do fim");
    await dorme(150);
    const r = await n.ev(
      `const v=notas.foco.ler().editor.vista, c=v.coordsAtPos(v.state.selection.head), b=Math.min(...[...document.querySelectorAll('.barra')].map(x=>x.getBoundingClientRect().top)); return {fim:c.bottom, barra:b}`,
    );
    afirmar(
      r.fim < r.barra,
      "a linha em que se escreve nunca fica atrás das barras",
      r,
    );
  },
  async telaCheia(n) {
    await topo(n);
    const e = await n.caixa(".espaco");
    await n.mover(e.x + 300, e.y + 100);
    await dorme(80);
    const b = await n.caixa(".abrir-quadro");
    await n.clicar(b.cx, b.cy);
    for (let i = 0; i < 40 && !(await n.caixa(".quadro canvas")); i++)
      await dorme(120);
    await dorme(700);
    await n.foto(`fotos/tela-cheia-${n.motor}.png`);
    await n.tecla("Escape");
    await dorme(250);
    afirmar(
      !(await n.caixa(".quadro")),
      "Esc volta do Excalidraw quando nada está escolhido",
    );
  },
});
