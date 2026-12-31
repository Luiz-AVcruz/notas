// O quadro livre: criar, desenhar, soltar itens da biblioteca, abrir dos cartões, buscar, incorporar, versões e exclusão.
import fs from "node:fs";
import path from "node:path";
import { afirmar, dorme, rodar } from "./comum.mjs";

const oQuadro = `[...notas.acervo.itens.values()].find(i=>i.tipo==='quadro')`;
const Q = (n) => n.ev(`return ${oQuadro}`);
const linhaDe = (titulo) =>
  `[...document.querySelectorAll('.biblioteca li')].find(l=>l.firstChild.textContent===${JSON.stringify(titulo)})`;
const menuVazio = async (n, nome) => {
  await n.ev(
    `document.querySelector('.biblioteca [aria-label="Opções da lista"]').click(); return 1`,
  );
  await dorme(150);
  await clicarNoMenu(n, nome);
};
const clicarNoMenu = async (n, nome) => {
  const achou = await n.ev(
    `const b=[...document.querySelectorAll('.flutuante.menu button')].findLast(b=>b.textContent===${JSON.stringify(nome)}); b?.click(); return !!b`,
  );
  if (!achou) throw Error(`sem "${nome}" no menu`);
  await dorme(250);
};
async function comQuadro(n) {
  await menuVazio(n, "Novo quadro");
  for (let i = 0; i < 40; i++) {
    await dorme(150);
    if (
      await n.ev(
        `return !!document.querySelector('.quadro-livre canvas.interactive')`,
      )
    )
      break;
  }
  await dorme(500);
}
const area = (n) => n.caixa(".quadro-livre canvas.interactive");
/** Leva uma linha da biblioteca até o ponto, com os eventos que o navegador mandaria. */
const levar = (n, titulo, x, y) =>
  n.ev(
    `const b=${linhaDe(titulo)}.querySelector('button'), d=new DataTransfer(), v=(tipo,alvo,x,y)=>alvo.dispatchEvent(new DragEvent(tipo,{bubbles:true,cancelable:true,dataTransfer:d,clientX:x,clientY:y})); v('dragstart',b,5,5); const alvo=document.elementFromPoint(${x},${y}); const aceito=!v('dragover',alvo,${x},${y}); v('drop',alvo,${x},${y}); v('dragend',b,5,5); await new Promise(r=>setTimeout(r,900)); return aceito`,
  );
const desenharCaixa = async (n, dx, dy) => {
  const a = await area(n);
  await n.tecla("r");
  await n.mover(a.x + dx, a.y + dy);
  await n.apertar();
  await n.mover(a.x + dx + 60, a.y + dy + 40);
  await n.mover(a.x + dx + 140, a.y + dy + 90);
  await n.largar();
  await dorme(900);
};

await rodar({
  async criarEDesenhar(n, s) {
    await comQuadro(n);
    let q = await Q(n);
    afirmar(
      q?.titulo === "Quadro sem título" &&
        (await n.ev(`return !!${linhaDe("Quadro sem título")}`)),
      "o quadro novo aparece na barra lateral",
      q,
    );
    afirmar(
      await n.ev(
        `return !!document.querySelector('.quadro-vazio') && !document.querySelector('.barra[role=toolbar]')`,
      ),
      "vazio, diz o que fazer, e a barra de desenho da nota sai da frente",
    );
    await desenharCaixa(n, 400, 250);
    q = await Q(n);
    afirmar(
      q.conteudo.elementos.length === 1 &&
        q.conteudo.elementos[0].type === "rectangle",
      "o que se desenha é guardado",
      q.conteudo,
    );
    await n.tecla("Control+z");
    await dorme(900);
    afirmar(
      (await Q(n)).conteudo.elementos.length === 0,
      "Ctrl+Z desfaz no quadro",
    );
    await n.tecla("Control+Shift+z");
    await dorme(900);
    afirmar((await Q(n)).conteudo.elementos.length === 1, "e refaz");
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    const noDisco = JSON.parse(
      fs.readFileSync(path.join(s.dados, "itens", `${q.id}.json`), "utf8"),
    );
    afirmar(
      noDisco.conteudo.elementos.length === 1,
      "vai para o arquivo do quadro",
    );
    await n.recarregar();
    await dorme(2500);
    afirmar(
      (await n.ev(
        `return document.querySelectorAll('.quadro-livre').length`,
      )) === 1 && (await Q(n)).conteudo.elementos.length === 1,
      "continua aberto e igual depois de recarregar",
    );
  },
  async cartoes(n) {
    await comQuadro(n);
    const a = await area(n);
    afirmar(
      await levar(n, "Filtros", a.x + 320, a.y + 120),
      "o quadro aceita uma nota da barra lateral",
    );
    await n.ev(
      `const b=[...document.querySelectorAll('.biblioteca h2 > button[aria-expanded=false]')].find(b=>b.textContent.startsWith('Áudios')); b?.click(); await new Promise(r=>setTimeout(r,250)); return 1`,
    );
    const audio = await n.ev(
      `return [...notas.acervo.itens.values()].find(i=>i.tipo==='audio')`,
    );
    await levar(n, audio.titulo, a.x + 320, a.y + 380);
    const cartoes = await n.ev(
      `return [...document.querySelectorAll('.cartao-do-quadro')].map(c=>c.dataset.tipo+':'+c.querySelector('strong').textContent)`,
    );
    afirmar(
      cartoes.length === 2 &&
        cartoes.includes("nota:Filtros") &&
        cartoes.includes(`audio:${audio.titulo}`),
      "nota e áudio viram cartões",
      cartoes,
    );
    await dorme(700);
    await n.foto(`fotos/quadro-${n.motor}.png`);
    const usos = await n.ev(
      `const f=[...notas.acervo.itens.values()].find(i=>i.titulo==='Filtros'); return notas.acervo.usadoEm(f.id).map(i=>i.tipo)`,
    );
    afirmar(
      usos.includes("quadro"),
      "o quadro conta como backlink da nota",
      usos,
    );
    const t = await n.caixa(".cartao-do-quadro .tocar");
    await n.clicar(t.cx, t.cy);
    await dorme(300);
    afirmar(
      (await n.ev(`return notas.som.som.ler().audio`)) === audio.id,
      "o áudio toca no cartão",
    );
    const c = await n.caixa('.cartao-do-quadro[data-tipo="nota"]');
    await n.clicar(c.cx, c.cy);
    await n.clicar(c.cx, c.cy, { cliques: 2 });
    await n.ev(
      `const r=document.querySelector('.cartao-do-quadro[data-tipo="nota"]').getBoundingClientRect(); if (!notas.acervo.estudo().abertas.some(id=>notas.acervo.itens.get(id).titulo==='Filtros')) document.querySelector('.quadro-livre canvas.interactive').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2})); await new Promise(r=>setTimeout(r,600)); return 1`,
    );
    const abertas = await n.ev(
      `return notas.acervo.estudo().abertas.map(id=>notas.acervo.itens.get(id).titulo)`,
    );
    afirmar(
      abertas.includes("Filtros") && abertas.includes("Quadro sem título"),
      "dois cliques no cartão abrem a nota ao lado",
      abertas,
    );
  },
  async buscarEIncorporar(n) {
    await comQuadro(n);
    const q = await Q(n);
    await n.ev(
      `const i=${oQuadro}; notas.acervo.alterar(i.id,{conteudo:{elementos:[{id:'a1',type:'text',x:900,y:700,width:200,height:25,text:'Ressonância vocal',originalText:'Ressonância vocal',fontSize:20,fontFamily:2,textAlign:'left',verticalAlign:'top',version:1,versionNonce:1,strokeColor:'#1e1e1e',backgroundColor:'transparent',opacity:100}]}}); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    await n.tecla("Control+k");
    await dorme(300);
    await n.digitar("ressonancia vocal");
    await dorme(300);
    afirmar(
      await n.ev(
        `return document.querySelector('.busca [role=option]')?.textContent.includes('Quadro sem título')`,
      ),
      "a busca acha o texto do quadro",
    );
    await n.tecla("Escape");
    await dorme(200);
    await n.tecla("Alt+n");
    await dorme(500);
    await n.digitar("Mapa");
    await n.tecla("Enter");
    await n.digitar("![[Quadro sem");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(700);
    afirmar(
      await n.ev(
        `return document.querySelector('.quadro-dentro .mi-quadro')?.textContent.includes('Ressonância vocal')`,
      ),
      "incorporado numa nota, mostra o desenho",
    );
    await n.foto(`fotos/quadro-na-nota-${n.motor}.png`);
    await n.ev(
      `await notas.acervo.gravarTudo(); document.querySelector('.quadro-dentro button').click(); await new Promise(r=>setTimeout(r,900)); return 1`,
    );
    afirmar(
      (await n.ev(`return notas.acervo.estudo().abertas`)).includes(q.id),
      "e abre ao lado",
    );
  },
  async excluirERestaurar(n) {
    await comQuadro(n);
    await desenharCaixa(n, 400, 250);
    const { id } = await Q(n);
    await n.ev(
      `${linhaDe("Quadro sem título")}.querySelector('[aria-label^="Opções"]').click(); return 1`,
    );
    await dorme(150);
    const itens = await n.ev(
      `return [...document.querySelectorAll('.flutuante.menu button')].map(b=>b.textContent)`,
    );
    afirmar(
      !itens.some((x) => /Mesclar|modelo|Página larga/.test(x)),
      "o menu do quadro não oferece o que só vale para nota",
      itens,
    );
    await clicarNoMenu(n, "Duplicar");
    await dorme(600);
    const copias = await n.ev(
      `return [...notas.acervo.itens.values()].filter(i=>i.tipo==='quadro').map(i=>i.conteudo.elementos.length)`,
    );
    afirmar(copias.join() === "1,1", "duplicar copia o desenho", copias);
    await n.ev(
      `const b=${linhaDe("Quadro sem título")}.querySelector('button'); b.focus(); return 1`,
    );
    await n.tecla("Delete");
    await dorme(500);
    afirmar(
      !(await n.ev(`return notas.acervo.itens.has('${id}')`)),
      "Del leva para a lixeira",
    );
    await n.tecla("Control+z");
    await dorme(500);
    afirmar(
      (await n.ev(
        `return notas.acervo.itens.get('${id}')?.conteudo.elementos.length`,
      )) === 1,
      "Ctrl+Z traz de volta com o desenho",
    );
  },
  async versoesDoQuadro(n) {
    await comQuadro(n);
    await desenharCaixa(n, 400, 250);
    const { id } = await Q(n);
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    await desenharCaixa(n, 650, 420);
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    const versoes = await n.ev(
      `return (await (await fetch('/api/versoes/${id}')).json()).map(v=>v.conteudo.elementos.length)`,
    );
    afirmar(versoes.length > 0, "o servidor guarda versões do quadro", versoes);
    const antes = versoes[0];
    await n.ev(`notas.menus.mudar({versoes:'${id}'}); return 1`);
    await dorme(700);
    afirmar(
      (await n.ev(
        `return document.querySelector('.versoes small').textContent`,
      )) === `${antes} elementos`,
      "o histórico diz quantos elementos havia",
    );
    await n.ev(
      `document.querySelector('.versoes .principal').click(); await new Promise(r=>setTimeout(r,1200)); return 1`,
    );
    afirmar(
      (await Q(n)).conteudo.elementos.length === antes,
      "restaurar troca o desenho, com o quadro aberto",
    );
    await n.ev(
      `document.activeElement.blur(); await new Promise(r=>setTimeout(r,100)); return 1`,
    );
    await n.tecla("Control+z");
    await dorme(800);
    afirmar(
      (await Q(n)).conteudo.elementos.length === 2,
      "e desfazer volta ao de agora",
      (await Q(n)).conteudo.elementos.length,
    );
  },
  /** Desfazer a restauração não leva junto o que se desenhou depois dela. */
  async desfazerDepoisDeDesenhar(n) {
    await comQuadro(n);
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    await desenharCaixa(n, 400, 250);
    await desenharCaixa(n, 650, 420);
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    const { id, conteudo } = await Q(n),
      primeiros = conteudo.elementos.map((e) => e.id);
    await n.ev(`notas.menus.mudar({versoes:'${id}'}); return 1`);
    await dorme(700);
    await n.ev(
      `[...document.querySelectorAll('.versoes li button')].at(-1).click(); await new Promise(r=>setTimeout(r,150)); document.querySelector('.versoes .principal').click(); await new Promise(r=>setTimeout(r,1000)); return 1`,
    );
    const vazio = (await Q(n)).conteudo.elementos.length;
    // Clicar no quadro devolve a ele o teclado, que estava nas versões.
    const q = await area(n);
    await n.clicar(q.x + 80, q.y + q.h - 80);
    await desenharCaixa(n, 480, 480);
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    const novo = (await Q(n)).conteudo.elementos.map((e) => e.id);
    await n.ev(
      `[...document.querySelectorAll('.avisos button')].find(b=>b.textContent==='Desfazer').click(); await new Promise(r=>setTimeout(r,800)); return 1`,
    );
    const fim = (await Q(n)).conteudo.elementos.map((e) => e.id);
    afirmar(
      vazio === 0 &&
        novo.length === 1 &&
        [...primeiros, ...novo].every((x) => fim.includes(x)) &&
        fim.length === 3,
      "desfazer a restauração devolve o de antes e mantém o desenho novo",
      { vazio, primeiros, novo, fim },
    );
  },
  async slashNaNota(n) {
    await n.tecla("Alt+n");
    await dorme(450);
    await n.digitar("Aula");
    await n.tecla("Enter");
    await n.digitar("/quadro livre");
    await dorme(250);
    await n.tecla("Enter");
    await dorme(2500);
    afirmar(
      await n.ev(
        `return !!document.querySelector('.quadro-dentro') && !!document.querySelector('.quadro-livre canvas')`,
      ),
      "/quadro cria o quadro na nota e o abre ao lado",
    );
  },
});
