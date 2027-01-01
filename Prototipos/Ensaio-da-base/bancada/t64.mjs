// O link que leva a um trecho da nota: escolher, copiar, seguir, renomear, mudar o trecho de nota e trazer do Obsidian.
import fs from "node:fs";
import path from "node:path";
import { PROJETO } from "./bancada.mjs";
import { afirmar, dorme, rodar } from "./comum.mjs";
const { preparar } = await import(PROJETO + "/trazer/trazer.mjs");

const js = JSON.stringify;
/** Uma nota comprida, com dois títulos, e outra vazia, aberta. */
const montar = (n) =>
  n.ev(
    `const A=notas.acervo,e=A.estudo().id,p=(t)=>({type:'paragraph',content:[{type:'text',text:t}]}),h=(t)=>({type:'heading',attrs:{level:1},content:[{type:'text',text:t}]});
    const longo=Array.from({length:30},(_,i)=>p('Linha '+i+' do começo.'));
    const alvo=A.criar('nota','Harmonia',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Harmonia'}]},h('Escalas'),...longo,h('Campo harmônico'),p('O primeiro grau é o repouso da tonalidade.'),...longo]},{[e]:'Curso'}).id;
    const de=A.criar('nota','Resumo',A.notaVazia('Resumo'),{[e]:'Curso'}).id, outra=A.criar('nota','Outra',A.notaVazia('Outra'),{[e]:'Curso'}).id;
    Object.assign(window,{__alvo:alvo,__de:de,__outra:outra}); A.mudarEstudo({abertas:[de],ativa:0}); await new Promise(r=>setTimeout(r,500));
    const v=notas.foco.ler().editor.vista; v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(v.state.doc.content.size-1)))); return 1`,
  );
const sugestoes = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.sugestoes [role=option] .com-icone')].map(x=>x.textContent)`,
  );
const links = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.vinculo')].map(x=>x.textContent)`,
  );
const seguir = async (n, i = 0) => {
  const c = await n.caixa(".vinculo", i);
  await n.clicar(c.cx, c.cy);
  await dorme(700);
};
/** Que nota está aberta ao lado e se o texto está à vista nela. */
const vejo = async (n, nota, texto) => {
  let vi;
  // A rolagem pode demorar com o computador ocupado.
  for (let k = 0; k < 30 && vi !== true; k++) {
    if (k) await dorme(100);
    vi = await n.ev(
      `const p=document.querySelector('[data-painel="'+window.${nota}+'"]'); if(!p) return null; const a=p.querySelector('.area').getBoundingClientRect(), b=[...p.querySelectorAll('.ProseMirror > *')].find(x=>x.textContent.includes(${js(texto)})); if(!b) return 'sem texto'; const r=b.getBoundingClientRect(); return r.top>=a.top-2 && r.bottom<=a.bottom+2`,
    );
  }
  return vi;
};
const colar = (n, html) =>
  n.ev(
    `const v=notas.foco.ler().editor.vista,d=new DataTransfer(); d.setData('text/html',${js(html)}); d.setData('text/plain','x'); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); return 1`,
  );
await rodar({
  async escolher(n) {
    await montar(n);
    await n.digitar("[[Harm#");
    await dorme(300);
    afirmar(
      js(await sugestoes(n)) === js(["Escalas", "Campo harmônico"]),
      "depois do # vêm os títulos da nota",
      await sugestoes(n),
    );
    await n.digitar("campo");
    await dorme(250);
    afirmar(
      js(await sugestoes(n)) === js(["Campo harmônico"]),
      "escrevendo, filtra",
      await sugestoes(n),
    );
    const antes = await n.ev(
      `return notas.acervo.itens.get(window.__alvo).alterado`,
    );
    await n.tecla("Enter");
    await dorme(300);
    afirmar(
      js(await links(n)) === js(["Harmonia › Campo harmônico"]),
      "o link diz a nota e o título",
      await links(n),
    );
    afirmar(
      (await n.ev(`return notas.acervo.itens.get(window.__alvo).alterado`)) ===
        antes,
      "receber um link não conta como mudança na nota",
    );
    await n.foto(`fotos/link-trecho-${n.motor}.png`);
    await seguir(n);
    afirmar(
      (await vejo(n, "__alvo", "Campo harmônico")) === true,
      "seguir o link mostra o título",
      await vejo(n, "__alvo", "Campo harmônico"),
    );
    // Renomear o título não quebra o link.
    await n.ev(
      `const v=notas.documentos.vistasDe(window.__alvo)[0].vista; let em; v.state.doc.descendants((x,p)=>{ if(x.type.name==='heading'&&x.textContent==='Campo harmônico') em=p }); v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.between(v.state.doc.resolve(em+1),v.state.doc.resolve(em+6)))); return 1`,
    );
    await n.digitar("Grau");
    await dorme(600);
    afirmar(
      js(await links(n)) === js(["Harmonia › Grau harmônico"]),
      "mudar o título muda o que o link mostra",
      await links(n),
    );
    await n.recarregar();
    await dorme(1600);
    afirmar(
      (await links(n))[0] === "Harmonia › Grau harmônico",
      "continua depois de recarregar",
      await links(n),
    );
  },
  async cliqueDuranteUmaMudanca(n) {
    // O destino pode ser gravado ou mudar de nome entre apertar e soltar o botão.
    const mudancas = {
      "é gravado": `A.alterar(window.__alvo,{})`,
      "ganha texto": `const x=structuredClone(A.itens.get(window.__alvo).conteudo); x.content.push({type:'paragraph',content:[{type:'text',text:'Mais'}]}); A.alterar(window.__alvo,{conteudo:x})`,
      "muda de nome": `A.alterar(window.__alvo,{titulo:'Harmonia tonal'})`,
    };
    for (const [nome, mudar] of Object.entries(mudancas))
      for (const trecho of [false, true]) {
        await montar(n);
        await n.digitar(trecho ? "[[Harm#campo" : "[[Harm");
        await dorme(300);
        await n.tecla("Enter");
        await dorme(500);
        const c = await n.caixa(".vinculo");
        await n.mover(c.cx, c.cy);
        await n.apertar();
        await n.ev(
          `const A=notas.acervo; ${mudar}; await new Promise(r=>setTimeout(r,80)); return 1`,
        );
        await n.largar();
        let abriu = false;
        for (let k = 0; k < 20 && !abriu; k++) {
          await dorme(100);
          abriu = await n.ev(
            `return !!document.querySelector('[data-painel="'+window.__alvo+'"]')`,
          );
        }
        afirmar(
          abriu,
          `o link ${trecho ? "para um trecho " : ""}abre mesmo se o destino ${nome} durante o clique`,
        );
      }
  },
  async mesmaNota(n) {
    await montar(n);
    await n.digitar("[[Harm#repouso");
    await dorme(300);
    afirmar(
      (await sugestoes(n))[0]?.startsWith("O primeiro grau"),
      "o texto de um parágrafo também serve",
      await sugestoes(n),
    );
    await n.tecla("Enter");
    await dorme(200);
    await n.ev(
      `const A=notas.acervo; A.mudarEstudo({abertas:[window.__alvo],ativa:0}); await new Promise(r=>setTimeout(r,500)); const v=notas.foco.ler().editor.vista; v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(v.state.doc.firstChild.nodeSize+3)))); return 1`,
    );
    await n.tecla("End");
    await n.digitar(" [[#campo");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(300);
    afirmar(
      (await links(n))[0] === "Campo harmônico",
      "sem nome antes do #, é um título desta nota",
      await links(n),
    );
    await n.ev(
      `document.querySelector('.area').scrollTop=0; await new Promise(r=>setTimeout(r,200)); return 1`,
    );
    await seguir(n);
    afirmar(
      (await vejo(n, "__alvo", "O primeiro grau")) === true,
      "e o link rola até ele, na mesma página",
    );
  },
  async copiarELevar(n) {
    await montar(n);
    await n.ev(
      `window.__html=null; navigator.clipboard.write=async(l)=>{ window.__html=await (await l[0].getType('text/html')).text() }; const A=notas.acervo; A.mudarEstudo({abertas:[window.__alvo],ativa:0}); await new Promise(r=>setTimeout(r,500)); const v=notas.foco.ler().editor.vista; let em; v.state.doc.descendants((x,p)=>{ if(x.textContent.startsWith('O primeiro grau')&&x.isTextblock) em=p }); v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.create(v.state.doc,em+3,em+16)).scrollIntoView()); await new Promise(r=>setTimeout(r,200)); const c=v.coordsAtPos(em+6); v.dom.dispatchEvent(new MouseEvent('contextmenu',{clientX:c.left,clientY:c.top+5,bubbles:true,cancelable:true,button:2})); await new Promise(r=>setTimeout(r,250)); [...document.querySelectorAll('.menu [role^=menuitem]')].find(b=>b.textContent.startsWith('Copiar link do trecho')).click(); await new Promise(r=>setTimeout(r,300)); return 1`,
    );
    const html = await n.ev(`return window.__html`);
    afirmar(/data-trecho=/.test(html ?? ""), "o menu copia o link", html);
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:[window.__de],ativa:0}); await new Promise(r=>setTimeout(r,500)); notas.foco.ler().editor.vista.focus(); return 1`,
    );
    await colar(n, html);
    await dorme(300);
    afirmar(
      (await links(n))[0] === "Harmonia › primeiro grau",
      "colado, mostra as palavras escolhidas",
      await links(n),
    );
    // O parágrafo recortado vai para outra nota, e o link vai atrás dele.
    const pedaco = await n.ev(
      `const A=notas.acervo; A.mudarEstudo({abertas:[window.__alvo],ativa:0}); await new Promise(r=>setTimeout(r,500)); const v=notas.foco.ler().editor.vista; let em,fim; v.state.doc.descendants((x,p)=>{ if(x.textContent.startsWith('O primeiro grau')&&x.isTextblock){em=p;fim=p+x.nodeSize} }); v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.create(v.state.doc,em+1,fim-1))); const d=new DataTransfer(); v.dom.dispatchEvent(new ClipboardEvent('cut',{clipboardData:d,bubbles:true,cancelable:true})); return d.getData('text/html')`,
    );
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:[window.__outra],ativa:0}); await new Promise(r=>setTimeout(r,500)); const v=notas.foco.ler().editor.vista; v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(v.state.doc.content.size-1)))); return 1`,
    );
    await colar(n, pedaco);
    await colar(n, pedaco);
    await dorme(500);
    const quantas = await n.ev(
      `notas.documentos.gravarAlteradas(); return JSON.stringify(notas.acervo.itens.get(window.__outra).conteudo).split('"ancora"').length-1`,
    );
    afirmar(quantas === 1, "a segunda colagem não repete o ponto", quantas);
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:[window.__de],ativa:0}); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    afirmar(
      (await links(n))[0] === "Outra › primeiro grau",
      "o link acompanha o trecho recortado",
      await links(n),
    );
    await seguir(n);
    afirmar(
      (await vejo(n, "__outra", "O primeiro grau")) === true,
      "e leva à nota em que ele está agora",
    );
    await n.ev(
      `const A=notas.acervo, v=notas.documentos.vistasDe(window.__outra)[0].vista; v.dispatch(v.state.tr.delete(v.state.doc.firstChild.nodeSize,v.state.doc.content.size)); await new Promise(r=>setTimeout(r,500)); A.mudarEstudo({abertas:[window.__de],ativa:0}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    await seguir(n);
    afirmar(
      (await links(n))[0] === "Harmonia" &&
        (await vejo(n, "__alvo", "Escalas")) === true,
      "sem o trecho, o link leva à nota",
      await links(n),
    );
  },
  async obsidian(n) {
    const raiz = fs.mkdtempSync(import.meta.dirname + "/tmp/dados-cofre-");
    for (const [f, c] of Object.entries({
      ".obsidian/app.json": "{}",
      "Teoria.md":
        "# Modos: gregos\n\nTexto\n\n## Dórico\n\nMenor com sexta ^b1x",
      "Aula.md":
        "[[Teoria#Modos gregos]] [[Teoria#Modos gregos#Dórico|dórico]] [[Teoria#^b1x]] [[Teoria#Não há]] [[#Aqui]]\n\n# Aqui\n\nfim",
    })) {
      fs.mkdirSync(path.dirname(path.join(raiz, f)), { recursive: true });
      fs.writeFileSync(path.join(raiz, f), c);
    }
    const t = preparar(raiz, "Teste"),
      por = (x) => t.itens.find((i) => i.titulo === x);
    await n.ev(
      `const A=notas.acervo; for (const i of ${js(t.itens)}) A.itens.set(i.id,{...i,em:{[A.estudo().id]:''}}); A.mudarEstudo({abertas:[${js(por("Aula").id)}],ativa:0}); await new Promise(r=>setTimeout(r,600)); return 1`,
    );
    afirmar(
      js(await links(n)) ===
        js([
          "Teoria › Modos: gregos",
          "dórico",
          "Teoria › Menor com sexta ^b1x",
          "Teoria",
          "Aqui",
        ]),
      "os links do Obsidian vêm com o título ou o bloco",
      await links(n),
    );
    afirmar(
      t.avisos.length === 1 && /não existe/.test(t.avisos[0].o),
      "e avisa do título que não existe",
      t.avisos,
    );
  },
});
