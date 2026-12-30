// Tabelas: criar, andar com Tab, menu de linhas e colunas, larguras, células escolhidas, Markdown e a mesma nota em duas páginas.
import { abrirNota, afirmar, dorme, noFim, rodar } from "./comum.mjs";
const grade = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.painel:first-child .tabela tr')].map(l=>[...l.children].map(c=>(c.tagName==='TH'?'*':'')+c.innerText.trim().replace(/\\n+/g,'/')).join('|')).join(' ; ')`,
  );
const nova = async (
  n,
  textos = ["nota", "hz", "oitava", "lá", "440", "4", "dó", "261", "4"],
) => {
  await abrirNota(n, "lfo");
  await noFim(n);
  await n.digitar("/tabe");
  await dorme(150);
  await n.tecla("Enter");
  await dorme(150);
  for (const [i, x] of textos.entries()) {
    if (i) await n.tecla("Tab");
    await n.digitar(x);
  }
};
const celula = async (n, texto) => {
  const p = await n.ev(
    `const c=[...document.querySelectorAll('.tabela td, .tabela th')].find(c=>c.innerText.trim()===${JSON.stringify(texto)}); if(!c) return null; c.scrollIntoView({block:'nearest'}); await new Promise(r=>setTimeout(r,120)); const r=c.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}`,
  );
  if (!p) throw Error("sem a célula " + texto);
  return p;
};
const menu = async (n, texto, grupo, nome) => {
  const p = await celula(n, texto);
  await n.ev(
    `const e=document.elementFromPoint(${p.x + 16},${p.y + 16}); e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:${p.x + 16},clientY:${p.y + 16}})); await new Promise(r=>setTimeout(r,120))`,
  );
  const ok = await n.ev(
    `const por=(s,t)=>[...document.querySelectorAll(s)].find(b=>(b.getAttribute('aria-label')??b.querySelector('span')?.textContent)===t); if(${JSON.stringify(grupo)}){ por('.com-submenu > button',${JSON.stringify(grupo)}).click(); await new Promise(r=>setTimeout(r,80)) } const b=por('.do-texto button',${JSON.stringify(nome)}); if(!b||b.disabled) return false; b.click(); await new Promise(r=>setTimeout(r,150)); return true`,
  );
  return ok;
};
const colar = (n, dados) =>
  n.ev(
    `const d=new DataTransfer(); for (const [t,x] of Object.entries(${JSON.stringify(dados)})) d.setData(t,x); notas.foco.ler().editor.vista.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,150))`,
  );
const larguras = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.tabela tr:first-child > *')].map(c=>c.getBoundingClientRect().width/document.querySelector('.tabela').getBoundingClientRect().width)`,
  );
await rodar({
  async criar(n) {
    await nova(n);
    afirmar(
      (await grade(n)) === "*nota|*hz|*oitava ; lá|440|4 ; dó|261|4",
      "/tabela cria e Tab anda pelas células",
      await grade(n),
    );
    await n.foto(`fotos/tabela-${n.motor}.png`);
    await n.tecla("Tab");
    await n.digitar("mi");
    afirmar(
      /; mi\|\|$/.test(await grade(n)),
      "Tab na última célula cria outra linha",
      await grade(n),
    );
    await n.tecla("Shift+Tab");
    await n.digitar("!");
    afirmar(
      /dó\|261\|4! ; mi/.test(await grade(n)),
      "Shift+Tab volta, sem apagar o que estava lá",
      await grade(n),
    );
    await n.tecla("Enter");
    await n.digitar("- item");
    afirmar(
      await n.ev(
        `return document.querySelectorAll('.tabela td li').length === 1`,
      ),
      "Enter e listas funcionam dentro da célula",
      await grade(n),
    );
    await n.recarregarPronto();
    await dorme(300);
    afirmar(
      /^\*nota\|\*hz\|\*oitava ; lá\|440\|4 ; dó\|261\|4!\/item ; mi\|\|$/.test(
        await grade(n),
      ),
      "a tabela continua igual ao abrir de novo",
      await grade(n),
    );
  },
  async dentro(n) {
    await nova(n, ["x", "y", "z", "áudio"]);
    await n.tecla("Tab");
    await n.digitar("/tabela");
    await dorme(150);
    afirmar(
      !(await n.ev(
        `return [...document.querySelectorAll('.sugestoes [role=option]')].some(o=>/Tabela(?! de notas)/.test(o.textContent))`,
      )),
      "não oferece tabela dentro de tabela",
    );
    for (let i = 0; i < 7; i++) await n.tecla("Backspace");
    await n.ev(
      `const ed=notas.foco.ler().editor, i=[...notas.acervo.itens.values()].find(i=>i.tipo==='audio'); ed.inserirBloco(ed.vista.state.schema.nodes.material.create({id:i.id})); await new Promise(r=>setTimeout(r,300))`,
    );
    const a = await n.ev(
      `const c=document.querySelector('.tabela td .material .onda')?.closest('td'); return c && [c.cellIndex, c.scrollWidth<=c.clientWidth+1]`,
    );
    afirmar(a?.[0] === 1 && a[1], "um áudio cabe na célula", a);
    await n.foto(`fotos/tabela-audio-${n.motor}.png`);
    const o = await n.ev(
      `const o=document.querySelector('.tabela td .onda'); o.scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,150)); const r=o.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}`,
    );
    await n.ev(
      `document.elementFromPoint(${o.x},${o.y}).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:${o.x},clientY:${o.y}})); await new Promise(r=>setTimeout(r,150))`,
    );
    const t = await n.ev(
      `const m=document.querySelector('.flutuante.menu:not(.do-texto)'); return m?.textContent ?? ''`,
    );
    afirmar(
      /Duplicar/.test(t) && !/Adicionar coluna/.test(t),
      "e o botão direito nele abre as opções do áudio",
      t,
    );
    await n.ev(
      `[...document.querySelectorAll('.flutuante.menu [role=menuitem]')].find(b=>b.textContent==='Excluir').click(); await new Promise(r=>setTimeout(r,200))`,
    );
    afirmar(
      (await n.ev(
        `return document.querySelectorAll('.tabela td .material').length`,
      )) === 0 && /áudio\|\|/.test(await grade(n)),
      "excluir o áudio deixa a célula vazia",
      await grade(n),
    );
  },
  async menu(n) {
    await nova(n);
    await menu(n, "lá", "Linhas", "Inserir abaixo");
    await n.digitar("si");
    afirmar(
      (await grade(n)) === "*nota|*hz|*oitava ; lá|440|4 ; si|| ; dó|261|4",
      "adiciona linha e já escreve nela",
      await grade(n),
    );
    await menu(n, "hz", "Colunas", "Inserir à direita");
    await n.digitar("cor");
    afirmar(
      (await grade(n)) ===
        "*nota|*hz|*cor|*oitava ; lá|440||4 ; si||| ; dó|261||4",
      "adiciona coluna, com cabeçalho no alto",
      await grade(n),
    );
    await menu(n, "cor", "Colunas", "Excluir coluna");
    await menu(n, "si", "Linhas", "Excluir linha");
    afirmar(
      (await grade(n)) === "*nota|*hz|*oitava ; lá|440|4 ; dó|261|4",
      "exclui coluna e linha",
      await grade(n),
    );
    await menu(n, "nota", "Colunas", "Ordenar de A a Z");
    afirmar(
      (await grade(n)) === "*nota|*hz|*oitava ; dó|261|4 ; lá|440|4",
      "ordena sem mexer no cabeçalho",
      await grade(n),
    );
    await menu(n, "hz", "Colunas", "Ordenar de Z a A");
    afirmar(
      /hz.* ; lá\|440/.test(await grade(n)),
      "números se ordenam pelo valor",
      await grade(n),
    );
    await menu(n, "hz", "Colunas", "Mover para a esquerda");
    afirmar(
      /^\*hz\|\*nota\|/.test(await grade(n)),
      "move a coluna",
      await grade(n),
    );
    await n.digitar("2");
    afirmar(
      /^\*(2hz|hz2)\|\*nota/.test(await grade(n)),
      "e o cursor vai junto",
      await grade(n),
    );
    let p = await celula(n, "dó");
    await n.clicar(p.x + 20, p.y + 18);
    await n.tecla("Alt+ArrowUp");
    await dorme(100);
    afirmar(
      /oitava ; 261\|dó\|4 ; 440/.test(await grade(n)),
      "Alt+↑ sobe a linha",
      await grade(n),
    );
    await n.tecla("Alt+ArrowUp");
    await dorme(100);
    afirmar(
      /^\*(2hz|hz2).* ; 261/.test(await grade(n)),
      "mas ela não passa do cabeçalho",
      await grade(n),
    );
    await menu(n, "261", "Colunas", "Alinhar à direita");
    afirmar(
      await n.ev(
        `return [...document.querySelectorAll('.tabela tr')].every(l=>getComputedStyle(l.firstChild).textAlign==='right')`,
      ),
      "alinha a coluna inteira",
    );
    p = await celula(n, "4");
    await n.ev(`const v=notas.foco.ler().editor.vista`);
    await menu(n, "440", "Linhas", "Inserir abaixo");
    afirmar(
      await n.ev(
        `return getComputedStyle(document.querySelector('.tabela tr:last-child').firstChild).textAlign==='right'`,
      ),
      "e a linha nova segue o alinhamento",
    );
    await menu(n, "nota", "Linhas", "Linha de cabeçalho");
    afirmar(
      !(await grade(n)).includes("*"),
      "tira o cabeçalho",
      await grade(n),
    );
    const antes = await grade(n);
    await menu(n, "nota", "Tabela", "Excluir tabela");
    afirmar((await grade(n)) === "", "exclui a tabela");
    await n.tecla("Control+z");
    await dorme(150);
    afirmar(
      (await grade(n)) === antes,
      "um Ctrl+Z traz ela de volta",
      await grade(n),
    );
  },
  async largura(n) {
    await nova(n);
    const d = await n.ev(
      `const d=document.querySelector('.divisas-de-coluna > div'); d.scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,150)); const r=d.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,w:document.querySelector('.tabela').getBoundingClientRect().width}`,
    );
    await n.riscar([
      [d.x, d.y],
      [d.x - d.w * 0.1, d.y],
      [d.x - d.w * 0.2, d.y],
    ]);
    await dorme(200);
    let l = await larguras(n);
    afirmar(
      Math.abs(l[0] - 0.133) < 0.02 &&
        Math.abs(l[1] - 0.533) < 0.02 &&
        Math.abs(l[2] - 0.333) < 0.01,
      "arrastar a divisa passa largura de uma coluna à outra",
      l,
    );
    await n.recarregarPronto();
    await dorme(300);
    const k = await larguras(n);
    afirmar(
      k.every((x, i) => Math.abs(x - l[i]) < 0.01),
      "e a largura fica",
      k,
    );
    const c = await celula(n, "nota");
    await n.clicar(c.x + c.w / 2, c.y + c.h / 2);
    await menu(n, "nota", "Colunas", "Distribuir colunas");
    l = await larguras(n);
    afirmar(
      l.every((x) => Math.abs(x - 1 / 3) < 0.01),
      "distribuir iguala as colunas",
      l,
    );
  },
  async escolher(n) {
    await nova(n);
    await celula(n, "lá");
    await celula(n, "261");
    const a = await celula(n, "lá"),
      b = await celula(n, "261");
    await n.riscar([
      [a.x + 20, a.y + 15],
      [b.x + 20, b.y + 8],
      [b.x + 25, b.y + 15],
    ]);
    await dorme(200);
    const quantas = () =>
      n.ev(`return document.querySelectorAll('.selectedCell').length`);
    afirmar(
      (await quantas()) === 4,
      "arrastar escolhe as células",
      await quantas(),
    );
    await n.foto(`fotos/tabela-selecao-${n.motor}.png`);
    const copia = await n.ev(
      `const d=new DataTransfer(), v=notas.foco.ler().editor.vista; v.dom.dispatchEvent(new ClipboardEvent('copy',{clipboardData:d,bubbles:true,cancelable:true})); return d.getData('text/plain')`,
    );
    if (n.motor !== "webkit")
      afirmar(
        copia === "lá\t440\ndó\t261",
        "copiam separadas por tabulação",
        copia,
      );
    await n.tecla("Delete");
    await dorme(100);
    afirmar(
      (await grade(n)) === "*nota|*hz|*oitava ; ||4 ; ||4",
      "Delete limpa só elas",
      await grade(n),
    );
    await n.tecla("Control+z");
    await dorme(150);
    await celula(n, "440");
    const c = await celula(n, "lá"),
      e = await celula(n, "440");
    await n.riscar([
      [c.x + 20, c.y + 15],
      [e.x + 10, e.y + 15],
      [e.x + 25, e.y + 15],
    ]);
    await dorme(150);
    await menu(n, "lá", null, "Mesclar células");
    afirmar(
      await n.ev(`return document.querySelector('.tabela td').colSpan===2`),
      "mescla duas células",
      await grade(n),
    );
    const m = await celula(n, "lá\n\n440").catch(() => null);
    if (m) await n.clicar(m.x + 20, m.y + 15);
    await n.ev(
      `const c=document.querySelector('.tabela td[colspan="2"]'), r=c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:r.left+20,clientY:r.top+15})); await new Promise(r=>setTimeout(r,120)); [...document.querySelectorAll('.do-texto button')].find(b=>b.textContent==='Dividir célula').click(); await new Promise(r=>setTimeout(r,150))`,
    );
    afirmar(
      (await n.ev(
        `return document.querySelectorAll('.tabela tr:nth-child(2) > td').length`,
      )) === 3,
      "e divide de novo",
      await grade(n),
    );
  },
  async markdown(n) {
    await abrirNota(n, "lfo");
    await noFim(n);
    await colar(n, {
      "text/plain":
        "| Forma | Hz |\n|:--|--:|\n| **Seno** | 1 |\n| a \\| b | 2 |",
    });
    afirmar(
      (await grade(n)) === "*Forma|*Hz ; Seno|1 ; a | b|2",
      "colar tabela em Markdown vira tabela",
      await grade(n),
    );
    const md = await n.ev(
      `const {paraMarkdown}=notas.exportar; return paraMarkdown(notas.documentos.notaAberta(notas.foco.ler().editor.id).mestre.doc.toJSON())`,
    );
    afirmar(
      md.includes(
        "| Forma | Hz |\n| --- | --: |\n| **Seno** | 1 |\n| a \\| b | 2 |",
      ),
      "e exportar escreve de volta",
      md.slice(-160),
    );
    await noFim(n);
    await colar(n, {
      "text/html":
        '<table><tr><th>um</th><th>dois</th></tr><tr><td colspan="2">junto</td></tr></table>',
      "text/plain": "um dois junto",
    });
    afirmar(
      /\*um\|\*dois ; junto$/.test(await grade(n)),
      "tabela copiada de uma página entra como tabela",
      await grade(n),
    );
  },
  async bordas(n) {
    await nova(n, ["x", "y", "z", "um", "dois", "tres", "a", "b", "c"]);
    await n.tecla("ArrowDown");
    await n.digitar("fora");
    afirmar(
      /tabela\(.*\) paragraph\("fora"\)\)$/.test(await n.doc()),
      "há onde escrever depois da tabela, e ↓ chega lá",
      (await n.doc()).slice(-200),
    );
    for (let i = 0; i < 5; i++) await n.tecla("Backspace");
    afirmar(
      (await grade(n)) === "*x|*y|*z ; um|dois|tres ; a|b|c",
      "segurar apagar logo depois da tabela não exclui a tabela",
      await grade(n),
    );
    await n.digitar("!");
    afirmar(
      /\|c!$/.test(await grade(n)),
      "o cursor entra na última célula",
      await grade(n),
    );
    await n.tecla("Backspace");
    let c = await celula(n, "um");
    await n.clicar(c.x + 20, c.y + 15);
    await n.tecla("Home");
    await n.tecla("Backspace");
    await n.tecla("Backspace");
    afirmar(
      (await grade(n)) === "*x|*y|*z ; um|dois|tres ; a|b|c",
      "no começo da célula, não junta com a de antes",
      await grade(n),
    );
    const r = await n.ev(
      `const ed=notas.foco.ler().editor, v=ed.vista, s=v.state.schema.nodes; let t; v.state.doc.descendants((no,p)=>{ if(no.type.name==='tabela') t=[no,p] }); const [no,p]=t; v.dispatch(v.state.tr.replaceWith(p,p+no.nodeSize,s.dobra.create(null,[s.resumo.create(null,v.state.schema.text('dentro')),no]))); await new Promise(r=>setTimeout(r,200)); let q; v.state.doc.descendants((no,p)=>{ if(no.type.name==='celula'&&q===undefined) q=p }); v.dispatch(v.state.tr.setSelection(notas.TextSelection.near(v.state.doc.resolve(q+1)))); const havia=!!document.querySelector('.tabela'); notas.tabelas.excluirTabela(v.state,v.dispatch); v.state.doc.check(); return [havia, !document.querySelector('.tabela')]`,
    );
    afirmar(
      r.every(Boolean) &&
        /dobra\(resumo\("dentro"\) paragraph\)/.test(await n.doc()),
      "excluir a tabela que é tudo que há num trecho recolhível deixa uma linha",
      [r, (await n.doc()).slice(-200)],
    );
    await n.tecla("Control+z");
    await dorme(150);
    c = await celula(n, "dois");
    await n.clicar(c.x + 20, c.y + 15);
    await n.tecla("Control+Enter");
    await dorme(100);
    await n.recarregarPronto();
    await dorme(300);
    afirmar(
      /dobra\(.*tabela/.test(await n.doc()),
      "dentro do trecho recolhível ela também fica guardada",
      (await n.doc()).slice(-300),
    );
  },
  async duasPaginas(n) {
    await nova(n);
    await n.ev(
      `const A=notas.acervo, id=notas.foco.ler().editor.id, o=A.criar('nota','Com a tabela',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Com a tabela'}]},{type:'material',attrs:{id}},{type:'paragraph'}]}); A.mudarEstudo({abertas:[id,o.id],ativa:0}); await new Promise(r=>setTimeout(r,600))`,
    );
    const r = await n.ev(`
      const { tabelas: T, documentos: V, foco } = notas, C = Object.entries({ l1: T.inserirLinha(true), l0: T.inserirLinha(false), c1: T.inserirColuna(true), c0: T.inserirColuna(false), xl: T.excluirLinha, xc: T.excluirColuna, sobe: T.moverLinhaDaTabela(-1), desce: T.moverLinhaDaTabela(1), esq: T.moverColuna(-1), dir: T.moverColuna(1), az: T.ordenarPelaColuna(1), za: T.ordenarPelaColuna(-1), lado: T.alinhar('right'), cab: T.linhaDeCabecalho, junta: T.mesclar, solta: T.dividir, tab: T.andarNaTabela(1) })
      let x = 7; const azar = (k) => { x = (x * 48271) % 2147483647; return x % k }, eds = () => [...notas.paginas].flatMap((p) => [...p.editores]).filter((e) => e.vista.dom.querySelector('.tabela') && !e.vista.dom.querySelector('.dentro')), falhas = [], usados = new Set()
      if (eds().length < 2) return { falhas: ['a nota não abriu em duas páginas'] }
      for (let i = 0; i < 260 && !falhas.length; i++) {
        const l = eds(), ed = l[azar(l.length || 1)]; if (!ed) { [...notas.paginas][0].desfazer(); continue } const v = ed.vista, celulas = []; let nome = 'escolha'; v.state.doc.descendants((no, p) => { if (/celula|cabecalho/.test(no.type.name)) celulas.push(p) }); 
        try {
          const a = celulas[azar(celulas.length)]; v.dispatch(v.state.tr.setSelection(notas.TextSelection.near(v.state.doc.resolve(a + 1))))
          if (azar(4) === 0) { const b = celulas[azar(celulas.length)]; v.dispatch(v.state.tr.setSelection(notas.CellSelection.create(v.state.doc, a, b))) }
          if (azar(5) === 0) { nome = 'texto'; v.dispatch(v.state.tr.insertText('t' + i)) } else if (azar(5) === 0) { nome = 'desfazer'; const antes = JSON.stringify(V.notaAberta(ed.id).mestre.doc); ed.pagina.desfazer(); ed.pagina.refazer(); if (antes !== JSON.stringify(V.notaAberta(ed.id).mestre.doc)) falhas.push(['ida e volta mudou a nota', i]) } else { const [k, c] = C[azar(C.length)]; nome = k; if (c(v.state, v.dispatch)) usados.add(k) }
          const mestre = V.notaAberta(ed.id).mestre.doc; mestre.check(); for (const e of eds()) if (!e.vista.state.doc.eq(mestre)) falhas.push(['páginas diferentes', nome, i])
          mestre.descendants((no) => { if (no.type.name === 'tabela' && notas.TableMap.get(no).problems) falhas.push(['tabela torta', nome, i, notas.TableMap.get(no).problems]) })
        } catch (e) { falhas.push([nome, i, String(e.stack).slice(0, 500)]) }
      }
      return { falhas, usados: [...usados].length }`);
    afirmar(
      !r.falhas.length && r.usados >= 15,
      `260 ações ao acaso mantêm as duas páginas iguais e a tabela inteira (${r.usados} tipos)`,
      r,
    );
    const antes = await n.ev(
      `return JSON.stringify(notas.documentos.notaAberta('lfo').mestre.doc)`,
    );
    await dorme(700);
    await n.recarregarPronto();
    await dorme(400);
    afirmar(
      (await n.ev(
        `return JSON.stringify(notas.documentos.notaAberta('lfo').mestre.doc)`,
      )) === antes,
      "e o disco guarda o mesmo",
    );
  },
});
