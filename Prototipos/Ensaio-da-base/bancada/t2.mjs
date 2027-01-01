import {
  abrir,
  afirmar,
  construir,
  dorme,
  encerrar,
  servir,
} from "./bancada.mjs";
const dist = process.env.DIST ?? construir();
const motores = (process.env.SO ?? "chromium,firefox").split(","),
  so = process.argv[2];
const fim = async (n) => {
  await n.ev(
    `const a=document.querySelector('.area'); a.scrollTop=a.scrollHeight`,
  );
  await dorme(120);
};
const noFim = async (n) => {
  await fim(n);
  const u = await n.caixa(".ProseMirror > :last-child");
  await n.clicar(u.x + 300, u.y + u.h + 30);
};
const S = (n) =>
  n.ev(
    `const s=notas.som.som.ler(); return {...s, pos: s.audio?notas.som.posicao(s.audio):null}`,
  );
const testes = {
  async gravar(n) {
    await dorme(900);
    await noFim(n);
    await n.tecla("Enter");
    await n.tecla("Alt+g");
    await dorme(700);
    let s = await S(n);
    afirmar(s.gravando, "Alt+G começa a gravar", s);
    afirmar(
      (await n.ev(
        `return document.querySelectorAll('.barras .gravar').length`,
      )) === 1 &&
        (await n.ev(
          `notas.preferencias.mudar({ferramentas:false}); await new Promise(r=>setTimeout(r,120)); const q=document.querySelectorAll('.tocador .gravar').length; notas.preferencias.mudar({ferramentas:true}); await new Promise(r=>setTimeout(r,120)); return q`,
        )) === 1,
      "há um só botão de parar, também sem a barra de ferramentas",
    );
    const id = s.audio;
    afirmar(
      new RegExp(`material#${id} paragraph\\)$`).test(await n.doc()),
      "a gravação entra onde estava o cursor, com uma linha depois",
      (await n.doc()).slice(-140),
    );
    await dorme(900);
    await n.digitar("entrou cedo");
    await n.foto(`fotos/gravando-${n.motor}.png`);
    let d = await n.doc();
    afirmar(
      /"entrou cedo"\{momento:[12](\.\d)?~\}/.test(d),
      "o que se escreve gravando fica ligado ao segundo",
      d.slice(-140),
    );
    await n.digitar("\nficou melhor");
    d = await n.doc();
    afirmar(
      /"ficou melhor"\{momento:[1-4](\.\d)?~\}/.test(d),
      "parágrafo seguinte ganha o próprio segundo",
      d.slice(-140),
    );
    const u = await n.caixa(".ProseMirror > :last-child");
    await n.tecla("Alt+c");
    await n.riscar([
      [u.x + 20, u.y + u.h + 40],
      [u.x + 120, u.y + u.h + 80],
      [u.x + 200, u.y + u.h + 40],
    ]);
    const m = await n.ev(
      `const ed=notas.foco.ler().editor; return [...ed.camada.pecas.values()].map(p=>p.tracos[0].customData?.momento).filter(Boolean)`,
    );
    afirmar(
      m.length === 1 && m[0].audio === id && !m[0].exato,
      "o desenho feito gravando também",
      m,
    );
    // Ctrl+Z durante a gravação não tira a gravação
    for (let i = 0; i < 6; i++) await n.tecla("Control+z");
    afirmar(
      (await n.doc()).includes("material#" + id),
      "Ctrl+Z não tira a gravação em curso",
      (await n.doc()).slice(-160),
    );
    for (let i = 0; i < 6; i++) await n.tecla("Control+Shift+z");
    afirmar(
      (await n.doc()).includes("ficou melhor"),
      "refazer traz tudo de volta",
      (await n.doc()).slice(-200),
    );
    await n.tecla("Escape");
    await n.tecla("Alt+g");
    await dorme(900);
    s = await S(n);
    afirmar(!s.gravando, "Alt+G para");
    const item = await n.ev(
      `const i=notas.acervo.itens.get('${id}'); return {arq:i.conteudo.arquivo, dur:i.conteudo.duracao, picos:i.conteudo.picos?.length, max:Math.max(...(i.conteudo.picos??[0]))}`,
    );
    afirmar(
      item.arq && item.dur > 2 && item.picos === 480 && item.max > 0.5,
      "arquivo, duração e onda guardados",
      item,
    );
    await dorme(300);
    await n.foto(`fotos/gravado-${n.motor}.png`);
    n.gravacao = id;
  },
  async tocar(n) {
    const id = n.gravacao;
    const inst = await n.ev(`return notas.som.instante()`);
    afirmar(
      inst === null,
      "logo depois de gravar não há ponto escolhido (não liga a 0:00 sozinho)",
      inst,
    );
    const o = await n.ev(
      `const o=document.querySelector('.audio[data-audio="${id}"] .onda'); o.scrollIntoView({block:'center'}); const r=o.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}`,
    );
    await n.clicar(o.x + o.w / 2, o.y + 20);
    let s = await S(n),
      dur = await n.ev(`return notas.som.duracaoDe('${id}')`);
    afirmar(
      Math.abs(s.pos - dur / 2) < 0.15 && !s.tocando,
      "clicar na onda vai ao ponto, sem tocar",
      { s, dur },
    );
    await n.tecla("Alt+t");
    await dorme(500);
    s = await S(n);
    afirmar(s.tocando && s.pos > dur / 2, "Alt+T toca dali", s);
    await n.tecla("Alt+t");
    await dorme(80);
    const p1 = (await S(n)).pos;
    await dorme(200);
    const p2 = (await S(n)).pos;
    afirmar(p1 === p2, "e pausa", { p1, p2 });
    await n.riscar([
      [o.x + o.w * 0.2, o.y + 28],
      [o.x + o.w * 0.5, o.y + 28],
    ]);
    s = await S(n);
    afirmar(
      s.laco &&
        Math.abs(s.laco[0] - dur * 0.2) < 0.1 &&
        Math.abs(s.laco[1] - dur * 0.5) < 0.1,
      "arrastar escolhe um trecho para repetir",
      { s, dur },
    );
    await n.tecla("Alt+t");
    await dorme(Math.round(dur * 0.3 * 1000) + 500);
    s = await S(n);
    afirmar(
      s.tocando && s.pos >= s.laco[0] - 0.05 && s.pos <= s.laco[1] + 0.05,
      "e fica repetindo",
      s,
    );
    await n.foto(`fotos/laco-${n.motor}.png`);
    await n.tecla("Alt+t");
    // liga a seleção ao trecho
    await n.ev(`const v=notas.foco.ler().editor.vista; v.focus()`);
    const t = await n.ondeTexto("Falta testar");
    if (t) {
      await n.clicar(t.x + 40, t.cy);
    }
    await n.tecla("Control+j");
    const d = await n.doc();
    afirmar(
      /"Falta testar com 80 ms\."\{momento:[\d.]+-[\d.]+\}/.test(d),
      "Ctrl+J liga o parágrafo ao trecho",
      d.slice(-330),
    );
    await n.tecla("Control+j");
    afirmar(
      /"Falta testar com 80 ms\."\)/.test(await n.doc()),
      "Ctrl+J de novo solta",
    );
    await n.tecla("Control+z");
    afirmar(
      /"Falta testar com 80 ms\."\{momento/.test(await n.doc()),
      "Ctrl+Z recupera a ligação",
    );
  },
  async etiqueta(n) {
    const e = await n.ev(
      `const e=[...document.querySelectorAll('.etiqueta')].map(b=>({r:b.dataset.rotulo,t:b.title,c:b.parentElement.className, x:b.getBoundingClientRect().left, y:b.getBoundingClientRect().top})); return e`,
    );
    afirmar(
      e.some((x) => x.c.includes("na-margem")),
      "etiqueta fica na margem",
      e,
    );
    const i = e.findIndex((x) => /A? ?partir|Ouvir a partir/.test(x.t));
    void i;
    const alvo = await n.ev(
      `const p=[...document.querySelectorAll('.ProseMirror > p')].find(p=>p.textContent.includes('entrou cedo')); p.scrollIntoView({block:'center'}); const b=p.querySelector('.etiqueta').getBoundingClientRect(); return {x:b.left+b.width/2,y:b.top+b.height/2}`,
    );
    await n.clicar(alvo.x, alvo.y);
    await dorme(350);
    const s = await S(n);
    afirmar(s.tocando, "clicar na etiqueta toca", s);
    const aceso = await n.ev(
      `return [...document.querySelectorAll('.ProseMirror .soando')].map(e=>e.textContent)`,
    );
    afirmar(
      aceso.join("").includes("entrou cedo"),
      "o texto ligado acende",
      aceso,
    );
    // Com o som tocando, a captura de tela às vezes trava o Chromium sem janela. Só com FOTOS=1.
    if (process.env.FOTOS) await n.foto(`fotos/tocando-${n.motor}.png`);
    await n.tecla("Alt+t");
    // Home e End não caem dentro da etiqueta
    const p = await n.ondeTexto("entrou cedo");
    await n.clicar(p.cx, p.cy);
    await n.tecla("Home");
    await n.digitar("ela ");
    afirmar(
      /ela |"ela /.test(await n.doc()),
      "Home e digitar escreve no começo do parágrafo",
      (await n.doc()).slice(-260),
    );
    await n.tecla("End");
    await n.digitar(" sim");
    afirmar(
      /entrou cedo.* sim/.test(await n.doc()),
      "End e digitar escreve no fim",
      (await n.doc()).slice(-260),
    );
  },
  async continuar(n) {
    // texto depois da ligação, com áudio parado, é comum
    const d = await n.doc();
    afirmar(
      /"entrou cedo"\{momento[^}]*\} " sim"/.test(d),
      "texto escrito depois, com o áudio parado, não entra na ligação",
      d.slice(-260),
    );
  },
  async acento(n) {
    if (!n.compor) return;
    await noFim(n);
    await n.tecla("Enter");
    await n.ev(`notas.som.tocar('audio-lento', 0)`);
    await dorme(200);
    await n.c("Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "Dead",
      code: "Quote",
      windowsVirtualKeyCode: 222,
    });
    await n.compor(["´"], "é");
    await n.digitar(" lento");
    await dorme(200);
    const d = await n.doc();
    afirmar(
      /"é lento"\{momento:[\d.]+~\}/.test(d),
      "primeira letra acentuada já nasce ligada",
      d.slice(-160),
    );
    await n.ev(`notas.som.pausar()`);
  },
  async guardar(n, s) {
    await dorme(2200);
    const antes = await n.doc();
    await n.recarregarPronto();
    await dorme(500);
    afirmar((await n.doc("ataque")) === antes, "recarregar traz tudo igual", [
      (await n.doc("ataque")).slice(-300),
      antes.slice(-300),
    ]);
    const ok = await n.ev(
      `const a=[...document.querySelectorAll('.audio')].at(-1); const c=a.querySelector('canvas'); await new Promise(r=>setTimeout(r,500)); const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let k=0; for(let i=3;i<d.length;i+=4) if(d[i]) k++; return k`,
    );
    afirmar(ok > 400, "a onda gravada reaparece", ok);
  },
};
for (const motor of motores) {
  console.log("\n== " + motor);
  const s = await servir({ dist }),
    n = await abrir({ motor, url: s.url });
  for (const [nome, f] of Object.entries(testes)) {
    if (so && !so.split(",").includes(nome)) continue;
    console.log(" " + nome);
    try {
      await f(n, s);
    } catch (e) {
      afirmar(false, nome + " lançou erro", e.stack?.slice(0, 700));
    }
  }
  const e = n.erros.filter((x) => !x.includes("Electron Security"));
  if (e.length) afirmar(false, "erros no console", e.slice(0, 6));
  await n.fechar();
  s.parar();
}
encerrar();
