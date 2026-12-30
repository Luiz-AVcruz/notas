// Os níveis do caminho no alto da nota, e o volume.
import { abrirNota, afirmar, dorme, rodar, topo } from "./comum.mjs";

const volume = (n) =>
  n.ev(
    `return {valor: notas.som.volume.ler().valor, guardado: localStorage.getItem('notas:volume')}`,
  );
/** O pico do que sai para as caixas, medido na ligação com o destino. */
const ouvirSaida = (n) =>
  n.ev(
    `const c=AudioNode.prototype.connect; AudioNode.prototype.connect=function(d,...r){ if (d===this.context.destination && this instanceof GainNode) window.__saida=this; return c.call(this,d,...r) }; return 1`,
  );
await rodar({
  async caminho(n) {
    await n.ev(
      `const A=notas.acervo, e=A.estudo().id; const por=(t,p)=>A.criar('nota',t,A.notaVazia(t),{[e]:p}).id; por('Funda','Alfa/Beta'); por('Beta','Alfa/Beta'); por('Rasa','Alfa'); await new Promise(r=>setTimeout(r,200)); const f=[...A.itens.values()].find(i=>i.titulo==='Funda'); A.mudarEstudo({abertas:[f.id],ativa:0,desdobradas:{Alfa:false}}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    const niveis = () =>
      n.ev(
        `return [...document.querySelectorAll('.caminho button')].map(b=>b.textContent)`,
      );
    afirmar(
      (await niveis()).join() === "Alfa,Beta",
      "cada pasta do caminho é um botão",
      await niveis(),
    );
    const clicar = async (nome) => {
      const c = await n.ev(
        `const r=[...document.querySelectorAll('.caminho button')].find(b=>b.textContent===${JSON.stringify(nome)}).getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]`,
      );
      await n.clicar(...c);
      await dorme(350);
    };
    const titulo = () =>
      n.ev(`return document.querySelector('.caminho b').textContent`);
    const aberta = (p) =>
      n.ev(
        `return document.querySelector('[data-linha="p:${p}"] button')?.ariaExpanded`,
      );
    const abas = () =>
      n.ev(
        `return [document.querySelectorAll('.aba').length, document.querySelectorAll('.painel').length]`,
      );
    await clicar("Beta");
    afirmar(
      (await titulo()) === "Beta" && (await aberta("Alfa/Beta")) === "true",
      "clicar vai para a nota de mesmo nome da pasta",
      await titulo(),
    );
    await clicar("Alfa");
    const lista = await n.ev(
      `return document.querySelector('.consulta')?.textContent ?? ''`,
    );
    afirmar(
      (await titulo()) === "Alfa" && /Rasa/.test(lista) && /Funda/.test(lista),
      "sem essa nota, a página da pasta é criada e lista o que há nela",
      lista,
    );
    await n.foto(`fotos/pagina-da-pasta-${n.motor}.png`);
    await n.ev(
      `const f=[...notas.acervo.itens.values()].find(i=>i.titulo==='Funda'); notas.acervo.mudarEstudo({abertas:[f.id],ativa:0}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    const antes = await abas();
    const com = (tecla) =>
      n.ev(
        `[...document.querySelectorAll('.caminho button')][0].dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,${tecla}:true})); await new Promise(r=>setTimeout(r,400)); return 1`,
      );
    await com("ctrlKey");
    const comCtrl = await abas();
    afirmar(
      comCtrl[0] === antes[0] + 1 && (await titulo()) === "Alfa",
      "Ctrl+clique abre em nova aba",
      [antes, comCtrl],
    );
    afirmar(
      (await n.ev(
        `return [...notas.acervo.itens.values()].filter(i=>i.titulo==='Alfa').length`,
      )) === 1,
      "e a página não é criada de novo",
    );
  },
  async volume(n) {
    await ouvirSaida(n);
    await topo(n);
    const b = await n.caixa(".audio .volume button");
    await n.clicar(b.cx, b.cy);
    await dorme(150);
    afirmar((await volume(n)).valor === 0, "o botão no áudio silencia");
    await n.clicar(b.cx, b.cy);
    await dorme(250);
    afirmar((await volume(n)).valor === 1, "e devolve o volume de antes");
    const r = await n.caixa(".audio .volume .regua > div");
    await n.clicar(r.x + r.w / 2, r.cy);
    await dorme(150);
    const meio = await volume(n);
    afirmar(
      Math.abs(meio.valor - 0.5) < 0.04 && meio.guardado === String(meio.valor),
      "a régua que aparece com o mouse muda o volume e guarda",
      meio,
    );
    await n.foto(`fotos/volume-${n.motor}.png`);
    await n.ev(
      `notas.som.tocar('audio-lento'); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    const ganho = await n.ev(`return window.__saida?.gain.value`);
    afirmar(
      Math.abs(ganho - meio.valor ** 2) < 0.02,
      "o som sai pelo volume escolhido",
      ganho,
    );
    const s = await n.caixa(".barras .regua > div");
    await n.clicar(s.x + s.w * 0.2, s.cy);
    await dorme(300);
    const g = await n.ev(
      `return [window.__saida.gain.value, notas.som.volume.ler().valor]`,
    );
    afirmar(
      g[1] < 0.3 && Math.abs(g[0] - g[1] ** 2) < 0.02,
      "a régua da barra muda na hora, sem parar o som",
      g,
    );
    await n.foto(`fotos/volume-barra-${n.motor}.png`);
    await n.recarregarPronto();
    afirmar(
      (await volume(n)).valor === g[1],
      "continua depois de reabrir",
      await volume(n),
    );
  },
});
