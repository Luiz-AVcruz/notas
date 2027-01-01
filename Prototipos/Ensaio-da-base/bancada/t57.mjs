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
    const quantas = () => n.ev(`return notas.acervo.itens.size`);
    const havia = await quantas();
    const linhas = () =>
      n.ev(
        `return [...document.querySelectorAll('.pasta-aberta li strong')].map(x=>x.textContent)`,
      );
    await clicar("Alfa");
    afirmar(
      (await titulo()) === "Alfa" && (await linhas()).join() === "Beta,Rasa",
      "sem essa nota, abre a pasta com o que há nela",
      await linhas(),
    );
    afirmar((await quantas()) === havia, "e nenhuma nota é criada");
    afirmar(
      await n.ev(
        `const certo=()=>document.querySelector('[data-linha="p:Alfa"]').classList.contains('ativa') && document.title.startsWith('Alfa'); for (let k=0; k<40 && !certo(); k++) await new Promise(r=>setTimeout(r,50)); return certo()`,
      ),
      "a barra lateral e o título da janela dizem que é ela",
    );
    await n.foto(`fotos/pasta-aberta-${n.motor}.png`);
    // Aqui reabre uma pasta, sem editor nenhum por que esperar. A página de antes ainda pode responder.
    await n.ev(`window.__velha=1; return 1`);
    await n.recarregar();
    const voltou = () =>
      n
        .ev(
          `return !window.__velha && document.querySelectorAll('.pasta-aberta li strong').length === 2`,
        )
        .catch(() => false);
    for (let k = 0; k < 40 && !(await voltou()); k++) await dorme(250);
    afirmar(
      (await titulo()) === "Alfa" && (await linhas()).length === 2,
      "continua aberta depois de recarregar",
    );
    await n.ev(
      `document.querySelector('[data-linha="p:Alfa"] .lateral').click(); await new Promise(r=>setTimeout(r,250)); [...document.querySelectorAll('[role^=menuitem]')].find(b=>b.textContent.startsWith('Renomear')).click(); await new Promise(r=>setTimeout(r,250)); return 1`,
    );
    // Logo depois de recarregar, o Chromium às vezes descarta as primeiras teclas.
    for (let k = 0; k < 20; k++) {
      await n.tecla("Control+a");
      await n.digitar("Gama");
      if (await n.ev(`return document.activeElement.value === 'Gama'`)) break;
      await dorme(100);
    }
    await n.tecla("Enter");
    await dorme(400);
    afirmar(
      (await titulo()) === "Gama" && (await linhas()).length === 2,
      "acompanha a pasta que muda de nome",
      await titulo(),
    );
    const naLinha = (nome) =>
      n.ev(
        `[...document.querySelectorAll('.pasta-aberta li button')].find(b=>b.textContent.startsWith('${nome}')).click(); await new Promise(r=>setTimeout(r,400)); return 1`,
      );
    await naLinha("Rasa");
    afirmar((await titulo()) === "Rasa", "clicar numa nota da lista a abre");
    await n.tecla("Alt+ArrowLeft");
    await dorme(350);
    afirmar((await titulo()) === "Gama", "e voltar traz a pasta de novo");
    await n.ev(
      `document.querySelector('.pasta-aberta .nova').click(); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    afirmar(
      await n.ev(
        `const A=notas.acervo; return [...A.itens.values()].some(i=>i.titulo==='Sem título' && Object.values(i.em??{}).includes('Gama'))`,
      ),
      "a nota nova nasce na pasta aberta",
    );
    await n.ev(
      `const f=[...notas.acervo.itens.values()].find(i=>i.titulo==='Funda'); notas.acervo.mudarEstudo({abertas:[f.id],ativa:0}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    const antes = await abas();
    await n.ev(
      `document.querySelector('.caminho button').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true})); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    const comCtrl = await abas();
    afirmar(
      comCtrl[0] === antes[0] + 1 && (await titulo()) === "Gama",
      "Ctrl+clique abre em nova aba",
      [antes, comCtrl],
    );
    await n.tecla("Control+k");
    await dorme(300);
    await n.digitar(">");
    await dorme(300);
    await n.tecla("Escape");
    await n.ev(
      `notas.acervo.mudarEstudo({detalhes:true}); document.querySelector('.cabecalho [title="Opções"]').click(); await new Promise(r=>setTimeout(r,250)); return 1`,
    );
    afirmar(
      /Excluir pasta e notas/.test(
        await n.ev(
          `return document.querySelector('[role=menu]')?.textContent ?? ''`,
        ),
      ),
      "as opções no alto são as da pasta",
    );
    await n.tecla("Escape");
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
  /** Com a pasta aberta numa aba, mudar o nome dela e desfazer. */
  async renomearAberta(n) {
    await n.ev(
      `const A=notas.acervo, e=A.estudo().id; for (const p of ['Alfa','Alfa/Beta','Outra']) A.criar('nota','n '+p,A.notaVazia('n '+p),{[e]:p}); A.mudarEstudo({abertas:[A.idDaPasta('Alfa')],ativa:0,abas:[{abertas:[A.idDaPasta('Alfa')],ativa:0},{abertas:[A.idDaPasta('Alfa/Beta')],ativa:0}],aba:0}); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    const ver = () =>
        n.ev(
          `const e=notas.acervo.estudo(); return [e.abertas, (e.abas??[]).map(a=>a.abertas), !!document.querySelector('.pasta-aberta'), notas.acervo.pastasDe(e.id)]`,
        ),
      ends = (v) =>
        [v[0], ...v[1]]
          .flat()
          .map((x) => x.replace("pasta:", ""))
          .join();
    const antes = await ver();
    const mudar = async (codigo) => {
      await n.ev(`${codigo}; return 1`);
      await dorme(400);
      return ver();
    };
    for (const [nome, codigo, esperado] of [
      ["renomear", `notas.pastas.renomearPasta('Alfa','Gama')`, "Gama"],
      ["mover", `notas.pastas.moverPasta('Alfa','Outra')`, "Outra/Alfa"],
    ]) {
      const depois = await mudar(codigo);
      await n.tecla("Control+z");
      await dorme(400);
      const volta = await ver();
      await n.tecla("Control+Shift+z");
      await dorme(400);
      const refeito = await ver();
      await n.tecla("Control+z");
      await dorme(400);
      afirmar(
        ends(depois).startsWith(esperado) &&
          JSON.stringify(volta) === JSON.stringify(antes) &&
          JSON.stringify(refeito) === JSON.stringify(depois) &&
          volta[2] &&
          refeito[2],
        `${nome} uma pasta aberta, desfazer e refazer: as abas vão junto`,
        { antes, depois, volta, refeito },
      );
    }
    const junta = await mudar(`notas.pastas.renomearPasta('Alfa','Outra')`);
    await n.tecla("Control+z");
    await dorme(400);
    const volta = await ver();
    afirmar(
      junta[2] && volta[2],
      "juntar a uma pasta que já existe não perde a aba",
      { junta, volta },
    );
  },
});
