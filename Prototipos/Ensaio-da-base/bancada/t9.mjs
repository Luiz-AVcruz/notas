import fs from "node:fs";
import { abrir, servir } from "./bancada.mjs";
import {
  abrirNota,
  afirmar,
  dorme,
  fim,
  noFim,
  rodar,
  topo,
} from "./comum.mjs";
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAMgAAABkCAIAAABM5OhcAAAA/0lEQVR4nO3SQQ0AIBDAsAP/nuGNAvZoFSzZOjNH2PZ7AH9iLBJjkRiLxFgkxiIxFomxSIxFYiwSY5EYi8RYJMYiMRaJsUiMRWIsEmORGIvEWCTGIjEWibFIjEViLBJjkRiLxFgkxiIxFomxSIxFYiwSY5EYi8RYJMYiMRaJsUiMRWIsEmORGIvEWCTGIjEWibFIjEViLBJjkRiLxFgkxiIxFomxSIxFYiwSY5EYi8RYJMYiMRaJsUiMRWIsEmORGIvEWCTGIjEWibFIjEViLBJjkRiLxFgkxiIxFomxSIxFYiwSY5EYi8RYJMYiMRaJsUiMRWIsEhfPBQHHk0Z0YQAAAABJRU5ErkJggg==";
await rodar({
  async quadro(n) {
    await topo(n);
    const antes = await n.doc(),
      e = await n.caixa(".espaco");
    await n.mover(e.x + 300, e.y + 100);
    await dorme(80);
    const b = await n.caixa(".abrir-quadro");
    await n.clicar(b.cx, b.cy);
    for (let i = 0; i < 40 && !(await n.caixa(".quadro canvas")); i++)
      await dorme(150);
    await dorme(700);
    await n.foto(`fotos/quadro-${n.motor}.png`);
    const c = await n.caixa(".quadro");
    await n.tecla("r");
    await n.riscar([
      [c.cx + 120, c.cy - 40],
      [c.cx + 260, c.cy + 40],
    ]);
    await dorme(200);
    const v = await n.ev(
      `const b=[...document.querySelectorAll('.quadro .voltar')][0]; const r=b.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}`,
    );
    await n.clicar(v.x, v.y);
    await dorme(500);
    let d = await n.doc();
    afirmar(
      /espaco<line,line,line,line,text,text,text,rectangle>/.test(d),
      "o que se faz no Excalidraw volta para a página",
      d.match(/espaco<[^>]*>/)?.[0],
    );
    await n.foto(`fotos/quadro-volta-${n.motor}.png`);
    await n.tecla("Control+z");
    afirmar(
      (await n.doc()) === antes,
      "como um passo só do desfazer",
      (await n.doc()).match(/espaco<[^>]*>/)?.[0],
    );
  },
  async imagem(n) {
    await noFim(n);
    await n.tecla("Enter");
    await n.ev(
      `const b=atob('${png}'); const u=Uint8Array.from(b,c=>c.charCodeAt(0)); const f=new File([u],'print da tela.png',{type:'image/png'}); notas.foco.ler().editor.inserirArquivos([f])`,
    );
    await dorme(700);
    const i = await n.ev(
      `const i=document.querySelector('.imagem img'); return i && {w:i.naturalWidth, src:i.src.slice(0,5)}`,
    );
    afirmar(i?.w === 200, "imagem aparece na hora", i);
    const t = await n.caixa(".imagem");
    await n.tecla("Alt+c");
    await n.riscar([
      [t.x + 20, t.y + 20],
      [t.x + 120, t.y + 70],
    ]);
    await n.tecla("Escape");
    await dorme(150);
    afirmar(
      /material<freedraw>#\w+ paragraph/.test(await n.doc()),
      "dá para riscar em cima dela",
      (await n.doc()).slice(-90),
    );
    await dorme(1200);
    await n.recarregarPronto();
    await dorme(700);
    await fim(n);
    const j = await n.ev(
      `const i=document.querySelector('.imagem img'); return i && {w:i.naturalWidth, src:i.src.includes('/api/midia/')}`,
    );
    afirmar(j?.w === 200 && j.src, "e continua lá depois de recarregar", j);
    await n.foto(`fotos/imagem-${n.motor}.png`);
  },
  async queda(n, s) {
    await noFim(n);
    await n.digitar("antes da queda");
    await dorme(1600);
    s.parar();
    await dorme(300);
    await n.digitar(" durante a queda");
    await dorme(1800);
    const a = await n.ev(
      `return document.querySelector('.situacao').textContent`,
    );
    afirmar(/Erro ao salvar/.test(a), "avisa que não salvou", a);
    // volta no mesmo endereço e com os mesmos dados
    s.voltar();
    await dorme(5200);
    const f = s.item("ataque");
    const b = await n.ev(
      `return document.querySelector('.situacao').textContent`,
    );
    afirmar(
      JSON.stringify(f).includes("durante a queda"),
      "e grava sozinho quando o servidor volta",
      { b, ok: JSON.stringify(f).includes("antes da queda") },
    );
    n.erros.length = 0;
  },
  async duasJanelas(n, s) {
    if (n.motor === "webkit") return; // com teclado de verdade, só a janela da frente recebe as teclas

    await noFim(n);
    await n.digitar("janela um");
    await dorme(1500);
    const m = await abrir({ motor: n.motor, url: s.url });
    await dorme(900);
    await noFim(m);
    await m.digitar(" janela dois");
    await dorme(1500);
    await n.digitar(" atrasada");
    await dorme(1500);
    const t = await n.ev(
      `return document.querySelector('.janela-antiga')?.textContent`,
    );
    afirmar(
      /aberto em outra janela/.test(t ?? ""),
      "a janela antiga avisa em vez de sobrescrever",
      t,
    );
    const f = JSON.stringify(s.item("ataque")),
      r = fs.readdirSync(s.dados + "/resgate");
    afirmar(
      f.includes("janela dois") && !f.includes("atrasada"),
      "o mais novo fica intacto",
    );
    afirmar(
      r.some((x) =>
        fs.readFileSync(`${s.dados}/resgate/${x}`, "utf8").includes("atrasada"),
      ),
      "e o que sobrou vai para o resgate",
      r,
    );
    n.erros.length = 0;
    m.erros.length = 0;
    await m.fechar();
  },
});
