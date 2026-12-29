import fs from "node:fs";
import { afirmar, dorme, fim, noFim, rodar, topo } from "./comum.mjs";
const S = (n) =>
  n.ev(
    `const s=notas.som.som.ler(); return {...s, pos: s.audio?notas.som.posicao(s.audio):null}`,
  );
await rodar({
  async estudoNovo(n, s) {
    const b = await n.caixa(".estudos > button");
    await n.clicar(b.cx, b.cy);
    await dorme(80);
    const c = await n.caixa(".estudos form input");
    await n.clicar(c.cx, c.cy);
    await n.digitar("Apoio no agudo");
    await n.tecla("Enter");
    await dorme(500);
    afirmar(
      (await n.ev(`return document.querySelector('.titulo').textContent`)) ===
        "Apoio no agudo",
      "o espaço novo abre no início dele",
    );
    await n.tecla("Control+n");
    await dorme(500);
    await n.digitar("Apoio no agudo");
    await n.tecla("Enter");
    await dorme(100);
    await n.foto(`fotos/novo-${n.motor}.png`);
    const conv = await n.ev(
      `return [...document.querySelectorAll('.convite')].map(e=>e.dataset.convite)`,
    );
    afirmar(
      conv.join().includes("Digite / para inserir"),
      "a página em branco diz o que dá para fazer",
      conv,
    );
    await n.digitar("Primeira tomada");
    await n.tecla("Enter");
    await n.tecla("Alt+g");
    await dorme(1700);
    await n.digitar("entrei sem ar");
    await dorme(700);
    await n.tecla("Alt+g");
    await dorme(800);
    let d = await n.doc();
    afirmar(
      /^doc\(titulo\("Apoio no agudo"\) paragraph\("Primeira tomada"\) material#\w+ paragraph\("entrei sem ar"\{momento:[12][^}]*~\}\) ?/.test(
        d,
      ),
      "gravar e anotar sai na ordem, sem linhas vazias no meio",
      d,
    );
    // desenha ao lado, na margem
    const p = await n.ondeTexto("entrei sem ar");
    await n.tecla("Alt+c");
    await n.riscar([
      [p.x + p.w + 40, p.cy - 6],
      [p.x + p.w + 70, p.cy + 8],
      [p.x + p.w + 110, p.cy - 10],
    ]);
    await n.tecla("Escape");
    d = await n.doc();
    afirmar(
      /"entrei sem"\{momento[^}]*\} "ar"\{risco×1,momento|"entrei sem ar"\{risco×1|"ar"\{risco×1/.test(
        d.replace(/" "/g, ""),
      ) || /risco×1/.test(d),
      "desenho ao lado fica preso à frase",
      d,
    );
    // toca pela etiqueta e segue escrevendo
    const e = await n.caixa(".etiquetas.na-margem .etiqueta");
    await n.clicar(e.cx, e.cy);
    await dorme(350);
    let st = await S(n);
    afirmar(
      st.tocando && st.pos < 1.2,
      "a etiqueta toca um pouco antes do que foi anotado",
      st,
    );
    await n.foto(`fotos/novo-tocando-${n.motor}.png`);
    await n.tecla("Alt+t");
    // segunda tomada e comparação
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar("Segunda tomada");
    await n.tecla("Enter");
    await n.tecla("Alt+g");
    await dorme(1300);
    await n.tecla("Alt+g");
    await dorme(700);
    const ids = await n.ev(`return notas.foco.ler().editor.pagina.audios()`);
    await n.tecla("Alt+a");
    await dorme(250);
    const a = await S(n);
    await n.tecla("Alt+a");
    await dorme(250);
    const z = await S(n);
    afirmar(
      ids.length === 2 && a.audio !== z.audio && a.tocando && z.tocando,
      "Alt+A alterna entre as duas tomadas",
      { ids, a: a.audio, z: z.audio },
    );
    await n.tecla("Alt+t");
    await dorme(1800);
    const e2 = s.estudos();
    afirmar(
      e2.length === 2 && e2[0].nome === "Apoio no agudo",
      "o espaço fica guardado",
      e2.map((x) => x.nome),
    );
    await n.clicar(b.cx, b.cy);
    await dorme(80);
    await n.foto(`fotos/estudos-${n.motor}.png`);
    await n.tecla("Escape");
  },
  async biblioteca(n) {
    const li = await n.ev(
      `const l=[...document.querySelectorAll('.biblioteca li')].find(x=>x.textContent==='LFO'); const r=l.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}`,
    );
    await n.mover(li.x + 30, li.y + 10);
    const x = await n.ev(
      `const l=[...document.querySelectorAll('.biblioteca li')].find(x=>x.textContent==='LFO'); const r=[...l.querySelectorAll('.lateral')].at(-1).getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2]`,
    );
    await n.clicar(...x);
    await dorme(120);
    const m = await n.ev(
      `const r=[...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent==='Excluir').getBoundingClientRect(); return [r.left+20,r.top+12]`,
    );
    await n.clicar(...m);
    await dorme(150);
    afirmar(
      !(await n.ev(`return notas.acervo.itens.has('lfo')`)),
      "tira do acervo",
    );
    await n.ev(`document.querySelector('.avisos button').click()`);
    await dorme(100);
    afirmar(
      await n.ev(`return notas.acervo.itens.has('lfo')`),
      "e traz de volta pelo aviso",
    );
    await n.tecla("Control+/");
    await dorme(120);
    await n.foto(`fotos/ajuda-${n.motor}.png`);
    afirmar(
      /Atalhos de teclado/.test(
        await n.ev(
          `return document.querySelector('.secao h2')?.textContent ?? ''`,
        ),
      ),
      "Ctrl+/ mostra os atalhos",
    );
    await n.tecla("Escape");
    await dorme(80);
    afirmar(!(await n.caixa(".configuracoes")), "e fecha com Esc");
  },
  async mudo(n) {
    if (n.motor === "webkit") return; // este motor não deixa trocar o microfone por um falso mudo

    // microfone sem sinal: avisa depois de 3 segundos
    await n.ev(
      `const c=new AudioContext(), d=c.createMediaStreamDestination(); navigator.mediaDevices.getUserMedia=async()=>d.stream`,
    );
    await noFim(n);
    await n.tecla("Alt+g");
    await dorme(3600);
    const t = await n.ev(
      `return document.querySelector('.avisos')?.textContent`,
    );
    afirmar(/Quase nenhum som/.test(t), "avisa quando a gravação está muda", t);
    await n.tecla("Alt+g");
    await dorme(400);
  },
});
