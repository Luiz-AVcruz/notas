// Quadro em tela cheia: guarda sozinho, vale um passo só e não deixa nada clicável por baixo
import { afirmar, dorme, rodar, topo } from "./comum.mjs";
const nEspaco = (n) =>
  n.ev(
    `let r; notas.documentos.notaAberta('ataque').mestre.doc.descendants(x=>{if(x.type.name==='espaco') r??=(x.attrs.tracos??[]).length}); return r`,
  );
const abrirQuadro = async (n) => {
  await topo(n);
  const e = await n.caixa(".espaco");
  await n.mover(e.x + 300, e.y + 100);
  await dorme(80);
  const b = await n.caixa(".abrir-quadro");
  await n.clicar(b.cx, b.cy);
  for (let i = 0; i < 50 && !(await n.caixa(".quadro canvas")); i++)
    await dorme(120);
  await dorme(700);
};
await rodar({
  async guardaSozinho(n, s) {
    await abrirQuadro(n);
    const antes = await nEspaco(n);
    await n.tecla("7");
    await n.riscar([
      [600, 640],
      [700, 680],
      [760, 640],
    ]);
    await dorme(200);
    await n.riscar([
      [600, 700],
      [700, 720],
      [760, 700],
    ]);
    await dorme(2200);
    afirmar(
      (await nEspaco(n)) === antes + 2,
      "o desenho vai para a página sem precisar voltar",
      { antes, agora: await nEspaco(n) },
    );
    await n.riscar([
      [800, 640],
      [850, 680],
    ]);
    await dorme(2000);
    const sob = await n.ev(
      `const l=document.querySelector('.biblioteca li button').getBoundingClientRect(); return !!document.elementFromPoint(l.left+8,l.top+8).closest('.quadro')`,
    );
    afirmar(sob, "a biblioteca fica por baixo da tela cheia");
    const v = await n.caixa(".quadro .voltar");
    await n.clicar(v.cx, v.cy);
    await dorme(300);
    afirmar(
      (await nEspaco(n)) === antes + 3 && !(await n.caixa(".quadro")),
      "voltar mantém tudo",
    );
    await n.tecla("Control+z");
    await dorme(150);
    afirmar(
      (await nEspaco(n)) === antes,
      "e um Ctrl+Z desfaz a sessão inteira",
      await nEspaco(n),
    );
    await n.tecla("Control+Shift+z");
    await dorme(150);
    afirmar(
      (await nEspaco(n)) === antes + 3,
      "refazer também",
      await nEspaco(n),
    );
  },
  async trocarDeEstudo(n) {
    // Mesmo que algo tire a página de baixo do quadro, o desenho já feito fica.
    await abrirQuadro(n);
    const antes = await nEspaco(n);
    await n.tecla("7");
    await n.riscar([
      [600, 640],
      [700, 680],
      [760, 640],
    ]);
    await dorme(100);
    await n.ev(`notas.menus?.mudar({quadro:null}); return !!notas.menus`);
    await dorme(400);
    const d = await nEspaco(n);
    afirmar(
      d === antes + 1,
      "tirar o quadro da tela por outro caminho não perde o desenho",
      { antes, d },
    );
  },
  async recarregar(n, s) {
    await abrirQuadro(n);
    const antes = await nEspaco(n);
    await n.tecla("7");
    await n.riscar([
      [600, 640],
      [700, 680],
      [760, 640],
    ]);
    await dorme(120);
    await n.ev(
      `dispatchEvent(new Event('beforeunload',{cancelable:true})); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    const d = await (
      await fetch(s.url + "/api/itens")
    )
      .json()
      .catch(() => null);
    afirmar(
      (await nEspaco(n)) === antes + 1,
      "fechar a janela com o quadro aberto guarda o que estava nele",
      { antes, agora: await nEspaco(n), d: !!d },
    );
  },
  async ordemDoRefazer(n) {
    await n.ev(
      `const mk=(t)=>notas.acervo.criar('nota',t,{type:'doc',content:[{type:'titulo',content:[{type:'text',text:t}]},{type:'paragraph'}]}); const a=mk('Uma'), b=mk('Duas'); notas.acervo.mudarEstudo({abertas:[a.id,b.id],ativa:0}); await new Promise(r=>setTimeout(r,500)); window.ids=[a.id,b.id]; return 1`,
    );
    // três passos em notas diferentes mostradas pela mesma página: a de fora incorpora a de dentro
    await n.ev(
      `const [a,b]=ids; const ed=[...notas.paginas].flatMap(p=>[...p.editores]).find(e=>e.id===a); const {schema,tr}=ed.vista.state; ed.vista.dispatch(tr.insert(ed.vista.state.doc.content.size, schema.nodes.material.create({id:b}))); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    const passo = (dentro, t) =>
      n.ev(
        `const [a,b]=ids, p=[...notas.paginas].find(p=>p.raiz.id===a), ed=[...p.editores].find(e=>e.id===(${dentro}?b:a)); const pos=${dentro}? ed.vista.state.doc.content.size-1 : ed.vista.state.doc.firstChild.nodeSize+1; ed.vista.dispatch(ed.vista.state.tr.insertText('${t}',pos).setMeta('passo',true)); ed.vista.focus(); return 1`,
      );
    const ver = () =>
      n.ev(
        `const [a,b]=ids; return [a,b].map(i=>notas.documentos.notaAberta(i).mestre.doc.child(1).textContent).join('/')`,
      );
    await passo(false, "1");
    await passo(true, "2");
    await passo(false, "3");
    const cheio = await ver(),
      refaz = [],
      pag = `[...notas.paginas].find(p=>p.raiz.id===ids[0])`;
    for (let i = 0; i < 3; i++) await n.ev(`${pag}.desfazer(); return 1`);
    const vazio = await ver();
    for (let i = 0; i < 3; i++) {
      await n.ev(`${pag}.refazer(); return 1`);
      refaz.push(await ver());
    }
    afirmar(
      vazio === "/" &&
        refaz[0] === "1/" &&
        refaz[1] === "1/2" &&
        refaz[2] === cheio,
      "refazer segue a ordem em que as coisas foram feitas, entre notas",
      { vazio, refaz, cheio },
    );
  },
});
