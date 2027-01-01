// A ligação entre o que se escreve e o segundo do áudio: acentos, ritmos, troca de lugar e saltos.
import { afirmar, dorme, noFim, rodar } from "./comum.mjs";
const MORTA = {
  á: ["´", "a"],
  é: ["´", "e"],
  í: ["´", "i"],
  ó: ["´", "o"],
  ú: ["´", "u"],
  ã: ["~", "a"],
  õ: ["~", "o"],
  ê: ["^", "e"],
  â: ["^", "a"],
  à: ["`", "a"],
};
/** Digita como num ABNT2, com teclas mortas de verdade em cada navegador. */
const escrever = async (n, texto, espera = 0) => {
  for (const ch of texto) {
    const morta = MORTA[ch];
    if (morta && n.compor) {
      await n.c("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: "Dead",
        code: "Quote",
        windowsVirtualKeyCode: 222,
      });
      if (espera) await dorme(espera);
      await n.compor([morta[0]], ch);
    } else await n.tecla(ch === " " ? " " : ch);
    if (espera) await dorme(espera);
  }
  await dorme(60);
};
/** O último parágrafo que casa, como lista de [texto, segundo ou nulo]. */
const pedacos = (n, k = 1) =>
  n.ev(
    `const d=notas.documentos.notaAberta(notas.foco.ler().editor.id).mestre.doc, ps=[]; d.forEach(p=>{ if(p.isTextblock&&p.content.size) ps.push(p) }); const p=ps.at(-${k}), s=[]; p.forEach(x=>{ const m=x.marks.find(m=>m.type.name==='momento'); s.push([x.text??'?', m?m.attrs.t:null, m?m.attrs.audio:null]) }); return s`,
  );
const agora = (n) =>
  n.ev(`const s=notas.som.som.ler(); return notas.som.posicao(s.audio)`);
const linha = async (n) => {
  await noFim(n);
  await n.tecla("Enter");
};
const frase = "não é só ação à toa, está também lá";
const inteira = (p, texto) =>
  p.length === 1 && p[0][0] === texto && p[0][1] !== null;
await rodar({
  async acentosGravando(n) {
    await linha(n);
    await n.tecla("Alt+g");
    await dorme(1200);
    for (const espera of [0, 15, 45, 110]) {
      const t = await agora(n);
      await escrever(n, frase, espera);
      const p = await pedacos(n);
      afirmar(
        inteira(p, frase) && Math.abs(p[0][1] - t) < 0.7,
        `gravando, com ${espera} ms entre as teclas`,
        [t, p],
      );
      await n.tecla("Enter");
    }
    await escrever(n, "último", 0);
    await n.tecla("Alt+g");
    await dorme(900);
    const p = await pedacos(n);
    afirmar(inteira(p, "último"), "a última palavra, logo antes de parar", p);
  },
  async acentosOuvindo(n) {
    await n.ev(`notas.som.tocar('audio-lento', 0)`);
    await dorme(150);
    for (const w of ["é", "água", "pão", "à", "coração é"]) {
      await n.ev(`notas.som.tocar('audio-lento', 0.2)`);
      await dorme(120);
      await linha(n);
      await escrever(n, w, 20);
      const p = await pedacos(n);
      afirmar(inteira(p, w), `ouvindo, “${w}”`, p);
    }
    await n.ev(`notas.som.pausar()`);
  },
  async outroLugar(n) {
    await linha(n);
    await n.tecla("Alt+g");
    await dorme(900);
    await escrever(n, "primeira");
    await n.tecla("Enter");
    await dorme(2200);
    await escrever(n, "segunda");
    const c = await n.ondeTexto("primeira");
    await n.clicar(c.x + c.w - 1, c.cy);
    await n.tecla("End");
    await dorme(100);
    const t = await agora(n);
    await escrever(n, ", mais isto");
    const p = await pedacos(n, 2);
    afirmar(
      p.length === 2 &&
        p[1][0] === ", mais isto" &&
        Math.abs(p[1][1] - t) < 0.7,
      "voltar a uma frase antiga começa outra ligação",
      [t, p],
    );
    await n.tecla("Alt+g");
    await dorme(700);
  },
  async salto(n) {
    // Só é salto o que passa em mais de um segundo o tempo entre as teclas. Num áudio curto, uma máquina cheia come essa diferença.
    const longo = await n.ev(
      `const hz=8000, s=20, b=new DataView(new ArrayBuffer(44+hz*s)), w=(o,t)=>[...t].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0))); w(0,'RIFF'); b.setUint32(4,36+hz*s,true); w(8,'WAVEfmt '); b.setUint32(16,16,true); b.setUint16(20,1,true); b.setUint16(22,1,true); b.setUint32(24,hz,true); b.setUint32(28,hz,true); b.setUint16(32,1,true); b.setUint16(34,8,true); w(36,'data'); b.setUint32(40,hz*s,true); for(let i=44;i<44+hz*s;i++) b.setUint8(i,128); return notas.acervo.importarArquivo(new File([b],'Longo.wav',{type:'audio/wav'})).id`,
    );
    await linha(n);
    await n.ev(
      `await notas.som.tocar(${JSON.stringify(longo)}, 0.1); return 1`,
    );
    await dorme(150);
    await escrever(n, "um");
    await n.ev(`await notas.som.tocar(${JSON.stringify(longo)}, 12); return 1`);
    await dorme(80);
    await escrever(n, " dois");
    const p = await pedacos(n);
    afirmar(
      p.length === 2 && p[0][1] < 6 && p[1][1] >= 12,
      "saltar no áudio começa outra ligação",
      p,
    );
    await n.ev(`notas.som.pausar()`);
    await dorme(100);
    await escrever(n, " três");
    const q = await pedacos(n);
    afirmar(
      q.at(-1)[1] === null && q.at(-1)[0] === " três",
      "com o áudio parado, nada se liga",
      q,
    );
  },
  async negrito(n) {
    await linha(n);
    await n.tecla("Alt+g");
    await dorme(700);
    await escrever(n, "é ");
    await n.tecla("Control+b");
    await escrever(n, "não é");
    await n.tecla("Control+b");
    await escrever(n, " só");
    const p = await pedacos(n);
    afirmar(
      p.map((x) => x[0]).join("|") === "é |não é| só" &&
        new Set(p.map((x) => x[1])).size === 1 &&
        p[0][1] !== null,
      "negrito no meio não corta a ligação",
      p,
    );
    await n.tecla("Alt+g");
    await dorme(700);
  },
  async corrigir(n) {
    await linha(n);
    await n.tecla("Alt+g");
    await dorme(700);
    await escrever(n, "coraçao");
    await n.tecla("Backspace");
    await n.tecla("Backspace");
    await escrever(n, "ão é");
    const p = await pedacos(n);
    afirmar(
      inteira(p, "coração é"),
      "apagar e corrigir continua na mesma ligação",
      p,
    );
    for (let k = 0; k < 9; k++) await n.tecla("Backspace");
    await dorme(1500);
    const t = await agora(n);
    await escrever(n, "água");
    const q = await pedacos(n);
    afirmar(
      inteira(q, "água") && Math.abs(q[0][1] - t) < 0.7,
      "apagar tudo e recomeçar usa o segundo novo",
      [t, q],
    );
    await n.tecla("Alt+g");
    await dorme(700);
  },
  async pausa(n) {
    await linha(n);
    await n.tecla("Alt+g");
    await dorme(500);
    await escrever(n, "antes");
    await dorme(6300);
    const t = await agora(n);
    await escrever(n, " é depois");
    const p = await pedacos(n);
    afirmar(
      p.length === 2 &&
        p[1][0].trim() === "é depois" &&
        Math.abs(p[1][1] - t) < 0.7,
      "depois de uma pausa, começa outra",
      [t, p],
    );
    await n.tecla("Alt+g");
    await dorme(700);
  },
  async enterDepoisDoAcento(n) {
    for (const espera of [0, 60, 150]) {
      await linha(n);
      await escrever(n, "lá");
      if (espera) await dorme(espera);
      await n.tecla("Enter");
      await escrever(n, "é aqui");
      const d = await n.doc();
      afirmar(
        /paragraph\("lá"\) paragraph\("é aqui"\)\)?/.test(d),
        `Enter logo depois de um acento abre outra linha (${espera} ms)`,
        d.slice(-120),
      );
    }
    await n.tecla("Shift+Enter");
    await escrever(n, "fim");
    const d = await n.doc();
    afirmar(
      /"é aqui" [a-z_]+ "fim"/.test(d),
      "Shift+Enter só quebra a linha",
      d.slice(-120),
    );
    await n.tecla("Enter");
    await n.digitar("- pé");
    await n.tecla("Enter");
    await n.digitar("mão");
    await n.tecla("Enter");
    await n.tecla("Enter");
    await n.digitar("fora");
    const l = await n.doc();
    afirmar(
      /bullet_list\(list_item\(paragraph\("pé"\)\) list_item\(paragraph\("mão"\)\)\) paragraph\("fora"\)/.test(
        l,
      ),
      "numa lista também",
      l.slice(-200),
    );
  },
});
