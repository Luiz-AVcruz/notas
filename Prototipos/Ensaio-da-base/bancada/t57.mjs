// Os níveis do caminho no alto da nota.
import { abrirNota, afirmar, dorme, rodar } from "./comum.mjs";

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
});
