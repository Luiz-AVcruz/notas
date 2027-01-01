// A velocidade do áudio e a passagem de uma nota para a vizinha da pasta.
import { afirmar, dorme, rodar } from "./comum.mjs";

const estado = (n) =>
  n.ev(
    `const {audio,tocando,velocidade}=notas.som.som.ler(); return {audio,tocando,velocidade,pos:audio?notas.som.posicao(audio):0,tom:window.__el?.preservesPitch,ritmo:window.__el?.playbackRate}`,
  );
const escolher = (n, v) =>
  n.ev(
    `const s=document.querySelector('.tocador .velocidade'); s.value='${v}'; s.dispatchEvent(new Event('change',{bubbles:true})); return 1`,
  );
/** Quanto o áudio anda em um segundo. */
const ritmo = async (n) => {
  const medir = `const f=()=>notas.som.posicao(notas.som.som.ler().audio); const a=f(), t=performance.now(); await new Promise(r=>setTimeout(r,1500)); return (f()-a)/(performance.now()-t)*1000`;
  return n.ev(medir);
};
/** Um tom de 30 segundos, para sobrar tempo de medir. */
const TOM = `const p=HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play=function(){window.__el=this; return p.call(this)};
      const hz=8000,s=30,d=new DataView(new ArrayBuffer(44+hz*s*2)),w=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));
      w(0,'RIFF');d.setUint32(4,36+hz*s*2,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,hz,true);d.setUint32(28,hz*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,hz*s*2,true);
      for(let i=0;i<hz*s;i++)d.setInt16(44+i*2,Math.sin(i*2*Math.PI*440/hz)*4000,true);
      window.__onda=d.buffer; const tom=notas.acervo.importarArquivo(new File([d.buffer],'tom.wav',{type:'audio/wav'})); window.__tom=tom.id; await notas.som.tocar(tom.id); await new Promise(r=>setTimeout(r,500));`;
await rodar({
  async velocidade(n) {
    await n.ev(`${TOM} return 1`);
    const normal = await ritmo(n);
    afirmar(Math.abs(normal - 1) < 0.12, "toca na velocidade normal", normal);
    const antes = await estado(n);
    await escolher(n, 0.5);
    await dorme(500);
    const lento = await estado(n);
    afirmar(
      lento.tocando &&
        lento.pos >= antes.pos - 0.1 &&
        lento.pos < antes.pos + 1.5,
      "mudar a velocidade continua do mesmo ponto",
      { antes, lento },
    );
    afirmar(lento.tom === true && lento.ritmo === 0.5, "e mantém o tom", lento);
    const meio = await ritmo(n);
    afirmar(Math.abs(meio - 0.5) < 0.1, "a 0,5× anda na metade do tempo", meio);
    await escolher(n, 1.5);
    await dorme(300);
    const rapido = await ritmo(n);
    afirmar(Math.abs(rapido - 1.5) < 0.2, "a 1,5× anda mais rápido", rapido);
    await n.ev(`notas.som.repetir(window.__tom,[2,3],true); return 1`);
    await dorme(2500);
    const laco = await estado(n);
    afirmar(
      laco.tocando && laco.pos >= 1.9 && laco.pos <= 3.2,
      "o trecho que repete continua repetindo",
      laco,
    );
    await n.ev(`notas.som.pausar(); return 1`);
    await escolher(n, 1);
    await n.ev(`await notas.som.tocar(window.__tom, 5); return 1`);
    await dorme(300);
    const volta = await ritmo(n);
    afirmar(Math.abs(volta - 1) < 0.12, "volta à velocidade normal", volta);
  },
  async erroNoAudio(n) {
    await n.ev(`${TOM} return 1`);
    await escolher(n, 1.5);
    await dorme(600);
    const errar = () =>
      n.ev(
        `window.__el.dispatchEvent(new Event('error')); await new Promise(r=>setTimeout(r,900)); return 1`,
      );
    await errar();
    await errar();
    const parado = await estado(n);
    afirmar(
      !parado.tocando && parado.pos > 0.5,
      "depois de dois erros, o áudio para e guarda onde estava",
      parado,
    );
    await n.ev(
      `await notas.som.tocar(window.__tom); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    const a = await estado(n),
      ouvido = `return window.__el.currentTime`,
      r = await ritmo(n),
      b = await estado(n);
    afirmar(
      a.tocando &&
        a.pos >= parado.pos - 0.2 &&
        a.pos < parado.pos + 3 &&
        Math.abs(r - 1.5) < 0.25,
      "tocar de novo continua dali, e o relógio anda com ele",
      { parado, a, r },
    );
    afirmar(
      Math.abs((await n.ev(ouvido)) - (await estado(n)).pos) < 0.3,
      "o segundo marcado é o que se ouve",
      b,
    );
  },
  async ligarDepoisDeRepetir(n) {
    await n.ev(`${TOM} notas.som.pausar(); return 1`);
    const r = await n.ev(
      `const S=notas.som, i=notas.acervo.importarArquivo(new File([window.__onda],'outro.wav',{type:'audio/wav'})); S.irAoInstante(window.__tom,20); S.repetir(i.id,[3,6]); S.repetir(i.id,null); const m=S.instante(); return {certo:m?.audio===i.id, t:m?.t, pos:S.posicao(i.id)}`,
    );
    afirmar(
      r.certo && Math.abs(r.t - r.pos) < 0.2,
      "depois de parar uma repetição, ligar usa essa gravação, e não a anterior",
      r,
    );
  },
  async vizinhas(n) {
    await n.ev(
      `const A=notas.acervo,e=A.estudo().id; const cria=(t,p)=>A.criar('nota',t,A.notaVazia(t),{[e]:p}).id; const a=cria('Aula 1','Curso'); cria('Aula 2','Curso'); cria('Aula 10','Curso'); cria('Avulsa',''); await new Promise(r=>setTimeout(r,200)); A.mudarEstudo({abertas:[a],ativa:0}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    const titulo = () =>
        n.ev(`return document.querySelector('.caminho b').textContent`),
      lugar = () =>
        n.ev(`return document.querySelector('.vizinhas small')?.textContent`),
      botao = async (qual) => {
        const c = await n.caixa(`.vizinhas button:${qual}-of-type`);
        await n.clicar(c.cx, c.cy);
        await dorme(400);
      };
    const nomeNaOrdem = await n.ev(
      `return [...document.querySelectorAll('.biblioteca li')].map(l=>l.firstChild.textContent).filter(t=>/^Aula/.test(t))`,
    );
    afirmar(
      /^\d de 3$/.test(await lugar()),
      "diz o lugar na pasta",
      await lugar(),
    );
    await n.ev(
      `const A=notas.acervo; const id=t=>[...A.itens.values()].find(i=>i.titulo===t).id; A.mudarEstudo({ordemDe:{Curso:'nome'},abertas:[id('Aula 1')],ativa:0}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    afirmar(
      (await lugar()) === "1 de 3" &&
        (await n.ev(
          `return document.querySelector('.vizinhas button').disabled`,
        )),
      "a primeira não tem anterior",
      nomeNaOrdem,
    );
    await botao("last");
    afirmar(
      (await titulo()) === "Aula 2",
      "o botão vai para a próxima",
      await titulo(),
    );
    await n.tecla("Alt+PageDown");
    await dorme(400);
    afirmar(
      (await titulo()) === "Aula 10" && (await lugar()) === "3 de 3",
      "o atalho também, na ordem da pasta",
      await titulo(),
    );
    await n.ev(`const v=notas.foco.ler().editor.vista; v.focus(); return 1`);
    await n.tecla("Alt+PageDown");
    await dorme(300);
    afirmar((await titulo()) === "Aula 10", "na última não acontece nada");
    await n.foto(`fotos/vizinhas-${n.motor}.png`);
    // Com um texto escolhido e a barrinha dele à vista.
    await n.digitar("palavra");
    await n.tecla("Shift+Home");
    await dorme(500);
    await n.tecla("Alt+PageUp");
    await dorme(400);
    afirmar((await titulo()) === "Aula 2", "e volta para a anterior");
    afirmar(
      (await n.ev(`return document.querySelectorAll('.painel').length`)) === 1,
      "sem abrir outra página",
    );
    await n.ev(
      `const A=notas.acervo; A.mudarEstudo({abertas:[[...A.itens.values()].find(i=>i.titulo==='Avulsa').id],ativa:0}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    afirmar(
      (await lugar()) === undefined || (await lugar()) === null,
      "fora de uma pasta não aparece",
    );
  },
});
