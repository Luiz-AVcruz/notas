// Regressão dos dados: desfazer entre notas, trazer de volta, sair com o servidor fora, gravação interrompida, arquivos estranhos
import fs from "node:fs";
import { abrir } from "./bancada.mjs";
import { afirmar, dorme, noFim, opcao, rodar, topo } from "./comum.mjs";
const nota = (n, content, nome = "Teste") =>
  n.ev(
    `const it=notas.acervo.criar('nota',${JSON.stringify(nome)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${JSON.stringify(nome)}}]},...${JSON.stringify(content)}]}); notas.acervo.mudarEstudo({abertas:[it.id],ativa:0}); await new Promise(r=>setTimeout(r,450)); return it.id`,
  );
const p = (t) =>
  t
    ? { type: "paragraph", content: [{ type: "text", text: t }] }
    : { type: "paragraph" };
const avisos = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.avisos > *')].map(e=>e.textContent)`,
  );
await rodar({
  async entreNotas(n) {
    const A = await nota(n, [p("origem"), p("bloco levado")], "Origem"),
      B = await nota(n, [p("destino")], "Destino");
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['${A}','${B}'],ativa:1}); await new Promise(r=>setTimeout(r,450)); return 1`,
    );
    const ed = (id) =>
        `[...notas.paginas].flatMap(p=>[...p.editores]).find(e=>e.id==='${id}')`,
      txt = () =>
        n.ev(
          `return ['${A}','${B}'].map(i=>notas.documentos.notaAberta(i).mestre.doc.textContent)`,
        );
    await n.ev(
      `const a=${ed(A)}, b=${ed(B)}, no=a.vista.state.doc.child(2), pos=a.vista.state.doc.content.size-no.nodeSize; notas.documentos.agruparNumPasso(()=>{ b.vista.dispatch(notas.documentos.iniciarPasso(b.vista.state.tr.insert(b.vista.state.doc.content.size,no))); a.vista.dispatch(notas.documentos.iniciarPasso(a.vista.state.tr.delete(pos,pos+no.nodeSize))) }); a.vista.dispatch(notas.documentos.iniciarPasso(a.vista.state.tr.insertText('depois ',9))); return 1`,
    );
    const levado = await txt();
    await n.ev(
      `const b=${ed(B)}; b.vista.focus(); b.pagina.desfazer(); return 1`,
    );
    await dorme(60);
    const t = await txt(),
      av = await avisos(n);
    afirmar(
      t.join() === levado.join() && av.join().includes("Desfaça lá primeiro"),
      "desfazer no destino não some com o bloco quando a origem mudou depois",
      { t, av },
    );
    await n.ev(
      `const a=${ed(A)}; a.pagina.desfazer(); a.pagina.desfazer(); return 1`,
    );
    let u = await txt();
    afirmar(
      u[0] === "Origemorigembloco levado" && u[1] === "Destinodestino",
      "e pela origem volta tudo",
      u,
    );
    await n.ev(`const b=${ed(B)}; b.pagina.refazer(); return 1`);
    u = await txt();
    afirmar(
      u[1].includes("bloco levado") && !u[0].includes("bloco levado"),
      "refazer leva de novo, dos dois lados",
      u,
    );
  },
  async trazerDeVolta(n, s) {
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['lfo','filtros'],ativa:0}); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    const l = await n.ondeTexto("Um LFO");
    await n.clicar(l.x + 3, l.cy);
    await opcao(n, "LFO", "Excluir");
    const b = await n.ev(
      `const b=document.querySelector('.avisos button'); b?.click(); await new Promise(r=>setTimeout(r,400)); return !!b && notas.acervo.itens.has('lfo')`,
    );
    afirmar(b, "o aviso traz a nota de volta");
    const k = await n.ondeTexto("Um LFO");
    await n.clicar(k.x + 3, k.cy);
    await n.tecla("End");
    await n.digitar(" novidade");
    for (let i = 0; i < 1; i++) await n.tecla("Control+z");
    await n.tecla("Control+Shift+z");
    await dorme(1300);
    const d = s.item("lfo");
    afirmar(
      JSON.stringify(d).includes("novidade"),
      "e o que se escreve depois fica em disco",
    );
    for (let i = 0; i < 4; i++) await n.tecla("Control+z");
    for (let i = 0; i < 6; i++) await n.tecla("Control+Shift+z");
    await dorme(100);
    afirmar(
      await n.ev(
        `return notas.acervo.itens.has('lfo') && notas.documentos.notaAberta('lfo').mestre.doc.textContent.includes('novidade')`,
      ),
      "e desfazer e refazer depois não tira a nota de novo",
    );
  },
  async excluirAberta(n) {
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['lfo'],ativa:0}); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    const l = await n.ondeTexto("Um LFO");
    await n.clicar(l.x + 3, l.cy);
    await opcao(n, "LFO", "Excluir");
    await n.tecla("Control+z");
    await dorme(200);
    afirmar(
      await n.ev(`return notas.acervo.itens.has('lfo')`),
      "excluir a única nota aberta: Ctrl+Z desfaz",
    );
  },
  async servidorFora(n, s) {
    await noFim(n);
    s.parar();
    await dorme(250);
    await n.digitar(" sem servidor");
    await dorme(1500);
    const r = await n.ev(
      `const e=new Event('beforeunload',{cancelable:true}); dispatchEvent(e); return [e.defaultPrevented, document.querySelector('.situacao').textContent]`,
    );
    afirmar(r[0], "com o servidor fora, sair da página avisa", r);
    n.erros.length = 0;
  },
  async soltoAberto(n, s) {
    await topo(n);
    const w = await n.ondeTexto("Aqui interessa");
    await n.tecla("Alt+x");
    await n.clicar(w.x + 20, w.y - 40);
    await dorme(80);
    await n.digitar("rascunho solto");
    await n.ev(
      `dispatchEvent(new Event('beforeunload',{cancelable:true})); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    afirmar(
      JSON.stringify(s.item("ataque")).includes("rascunho solto"),
      "um texto solto ainda em edição é guardado ao sair",
    );
  },
  async gravacaoCurta(n, s) {
    await nota(n, [p("")]);
    await n.tecla("Alt+g");
    await dorme(3300);
    const id = await n.ev(`return notas.som.som.ler().audio`);
    await n.recarregarPronto();
    await dorme(600);
    const arq = fs
        .readdirSync(s.dados + "/midia")
        .find((x) => x.startsWith(id)),
      it = s.item(id),
      d = await n.ev(
        `return notas.som.carregarSom('${id}').then(b=>b.duration,e=>String(e))`,
      );
    afirmar(
      !!arq && it.conteudo.arquivo && d > 1,
      "uma gravação de 3 s interrompida não se perde",
      { arq, conteudo: it.conteudo.arquivo, d },
    );
  },
  async titulo(n) {
    await nota(n, [p("corpo")], "Ataque da nota");
    const w = await n.ev(
      `const t=document.querySelector('.titulo'), r=document.createRange(), x=t.firstChild; r.setStart(x,10); r.setEnd(x,14); const c=r.getBoundingClientRect(); return {x:c.left,y:c.top,w:c.width,h:c.height}`,
    );
    await n.tecla("Alt+c");
    await n.riscar([
      [w.x + 2, w.y + w.h],
      [w.x + w.w - 2, w.y + w.h + 1],
    ]);
    await n.tecla("Escape");
    await n.clicar(w.x + 1, w.y + w.h / 2);
    await n.ev(
      `const v=notas.foco.ler().editor.vista, S=v.state.selection.constructor; v.dispatch(v.state.tr.setSelection(S.near(v.state.doc.resolve(11)))); v.focus(); return 1`,
    );
    await n.tecla("Enter");
    const d = await n.doc();
    afirmar(
      /titulo\("Ataque da ?"\) paragraph\("nota"\{risco/.test(d),
      "dividir o título com Enter leva o risco junto",
      d,
    );
  },
  async arquivosEstranhos(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    for (const [f, t] of [
      ["nulo", "null"],
      ["vazio", "{}"],
      ["lista", "[]"],
      ["quebrado", '{"id":'],
    ])
      fs.writeFileSync(`${s.dados}/itens/${f}.json`, t);
    fs.writeFileSync(
      s.dados + "/itens/semconteudo.json",
      '{"id":"semconteudo","tipo":"nota","titulo":"Sem conteúdo","conteudo":null}',
    );
    await n.recarregarPronto();
    await dorme(700);
    const r = await n.ev(
      `return [document.querySelectorAll('.ProseMirror').length, document.body.innerText.includes('Sem conteúdo'), document.body.innerText.match(/[^\\n]*não pude?ram? ser lid[^\\n]*|[^\\n]*pôde ser lido[^\\n]*/)?.[0]]`,
    );
    afirmar(
      r[0] > 0 && r[1],
      "arquivos estranhos na pasta não impedem de abrir",
      r,
    );
  },
  async ligarLista(n) {
    const a = await n.ev(
      `return [...notas.acervo.itens.values()].find(i=>i.tipo==='audio').id`,
    );
    await nota(n, [
      { type: "material", attrs: { id: a } },
      {
        type: "bullet_list",
        content: ["um", "dois"].map((t) => ({
          type: "list_item",
          content: [p(t)],
        })),
      },
      p("fim"),
    ]);
    const o = await n.caixa(".onda");
    await n.clicar(o.x + o.w / 2, o.y + 15);
    const c = await n.ondeTexto("um");
    await n.clicar(c.cx, c.cy);
    await n.ev(
      `const v=notas.foco.ler().editor.vista, T=v.state.selection.constructor; let i, f; v.state.doc.descendants((x,q)=>{ if(x.text==='um') i=q; if(x.text==='dois') f=q+4 }); v.focus(); v.dispatch(v.state.tr.setSelection(T.create(v.state.doc,i,f)))`,
    );
    await dorme(80);
    const u = await n.ondeTexto("um");
    await n.mover(u.x + 10, u.cy);
    await dorme(120);
    const h = await n.caixa(".alca");
    await n.clicar(h.cx, h.cy);
    await dorme(120);
    const b = await n.ev(
      `const b=[...document.querySelectorAll('.menu button')].find(x=>x.textContent.startsWith('Marcar tempo')); if(!b) return null; const r=b.getBoundingClientRect(); return [r.left+10,r.top+8]`,
    );
    if (b) await n.clicar(...b);
    await dorme(100);
    let d = await n.doc();
    afirmar(
      /"um"\{momento/.test(d) && /"dois"\{momento/.test(d),
      "com os itens selecionados, o menu liga o texto deles ao áudio",
      { b, d },
    );
    await n.digitar("X");
    d = await n.doc();
    afirmar(
      d.includes("um") && d.includes("dois"),
      "e digitar depois não apaga a lista",
      d,
    );
  },
  async extrairDesfazer(n) {
    const id = await nota(n, [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Parte separável" }],
        },
        p("conteúdo dela"),
        p("mais"),
      ]),
      t = await n.ondeTexto("Parte separável");
    await n.mover(t.x + 10, t.cy);
    await dorme(120);
    const h = await n.caixa(".alca");
    await n.clicar(h.cx, h.cy);
    await dorme(120);
    const b = await n.ev(
      `const b=[...document.querySelectorAll('.menu button')].find(x=>x.textContent.startsWith('Extrair')); const r=b.getBoundingClientRect(); return [r.left+10,r.top+8]`,
    );
    await n.clicar(...b);
    await dorme(300);
    const tem = () =>
      n.ev(
        `return [...notas.acervo.itens.values()].filter(i=>i.titulo==='Parte separável').length`,
      );
    const antes = await tem();
    await n.tecla("Control+z");
    await dorme(150);
    const d = await n.doc(),
      depois = await tem();
    afirmar(
      antes === 1 && depois === 0 && d.includes("conteúdo dela"),
      "desfazer “transformar em nota” não deixa a nota sobrando",
      { antes, depois, d },
    );
    await n.tecla("Control+Shift+z");
    await dorme(250);
    afirmar(
      (await tem()) === 1 && (await n.doc()).includes("material"),
      "refazer traz as duas coisas",
    );
  },
  async moverGravando(n) {
    // A parte que está gravando não sai da nota. Então ela também não pode aparecer em outra.
    const id = await nota(n, [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Seção gravada" }],
        },
        p("Vibrato"),
      ]),
      alca = async (x, y) => {
        await n.mover(x, y);
        await dorme(250);
        return n.caixa(".alca");
      },
      arrastar = async (de, ate) => {
        if (n.arrastarHtml) return n.arrastarHtml([de, [...ate, 150], ate]);
        await n.mover(...de);
        await n.apertar();
        for (let k = 1; k <= 12; k++) {
          await n.mover(...de.map((x, c) => x + ((ate[c] - x) * k) / 12));
          await dorme(25);
        }
        await dorme(200);
        await n.largar();
      },
      onde = () =>
        n.ev(
          `notas.documentos.gravarAlteradas?.(); return [...notas.acervo.itens.values()].filter(i=>i.tipo==='nota'&&JSON.stringify(i.conteudo).includes(notas.som.som.ler().audio)).map(i=>i.titulo)`,
        );
    await noFim(n);
    await n.tecla("Alt+g");
    await dorme(900);
    const t = await n.ondeTexto("Seção gravada"),
      h = await alca(t.x + 10, t.cy);
    await n.clicar(h.cx, h.cy);
    await dorme(200);
    await n.ev(
      `[...document.querySelectorAll('.menu button')].find(x=>x.textContent.startsWith('Extrair')).click(); return 1`,
    );
    await dorme(500);
    afirmar(
      JSON.stringify(await onde()) === '["Teste"]' &&
        (await n.ev(
          `return [...notas.acervo.itens.values()].filter(i=>i.titulo==='Seção gravada').length`,
        )) === 0,
      "extrair a seção que está gravando não cria uma cópia dela",
      await onde(),
    );
    afirmar(
      (await avisos(n)).some((x) => /Pare a gravação/.test(x)) &&
        !(await avisos(n)).some((x) => /nova nota/.test(x)),
      "e o aviso pede para parar a gravação, sem dizer que deu certo",
      await avisos(n),
    );
    await n.ev(
      `const A=notas.acervo, b=A.criar('nota','Destino',A.notaVazia('Destino')).id; A.mudarEstudo({abertas:[${JSON.stringify(id)},b],ativa:0}); await new Promise(r=>setTimeout(r,700)); return 1`,
    );
    const m = await n.caixa(".material"),
      g = await alca(m.x + 20, m.cy),
      d = await n.ev(
        `const r=[...document.querySelectorAll('.painel')].at(-1).querySelector('.ProseMirror > p').getBoundingClientRect(); return [r.left+40,r.bottom-4]`,
      );
    await arrastar([g.cx, g.cy], d);
    await dorme(500);
    afirmar(
      JSON.stringify(await onde()) === '["Teste"]',
      "arrastar a gravação em curso para outra nota não a deixa nas duas",
      await onde(),
    );
    await n.tecla("Alt+g");
    await dorme(700);
    // Parada, ela pode ir.
    const m2 = await n.caixa(".material"),
      g2 = await alca(m2.x + 20, m2.cy);
    await arrastar([g2.cx, g2.cy], d);
    await dorme(500);
    afirmar(
      JSON.stringify(await onde()) === '["Destino"]',
      "depois de parar, arrastar leva a gravação",
      await onde(),
    );
  },
  async estudosRuins(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    fs.writeFileSync(s.dados + "/estudos.json", '{"quebrado":');
    await n.recarregarPronto();
    await dorme(600);
    const r = await n.ev(
        `return [document.querySelectorAll('.ProseMirror').length, notas.acervo.itens.size]`,
      ),
      // Ao recarregar, a página ainda pode gravar os espaços dela por cima. O arquivo estragado fica guardado do mesmo jeito.
      g = fs
        .readdirSync(s.dados + "/resgate")
        .filter((x) =>
          fs
            .readFileSync(`${s.dados}/resgate/${x}`, "utf8")
            .includes("quebrado"),
        );
    afirmar(
      r[0] > 0 && r[1] > 5 && g.length > 0,
      "a lista de estudos estragada não impede de abrir, e fica guardada",
      { r, g },
    );
  },
  async gravandoEmDuas(n, s) {
    await nota(n, [p("")]);
    await n.tecla("Alt+g");
    await dorme(1500);
    const id = await n.ev(`return notas.som.som.ler().audio`);
    const m = await abrir({ motor: n.motor, url: s.url });
    await dorme(900);
    await noFim(m);
    await m.digitar("outra janela");
    await dorme(1500);
    // Na janela própria, o teclado é da que está na frente. Fechada a outra, a vez de gravar continua sendo dela.
    m.erros.length = 0;
    await m.fechar();
    await dorme(500);
    // A outra janela pode assumir antes ou depois de se digitar aqui.
    const avisou = () =>
        n.ev(`return !!document.querySelector('.janela-antiga')`),
      inicio = Date.now();
    await n.digitar("escrevo aqui");
    while (Date.now() - inicio < 8000 && !(await avisou())) await dorme(100);
    await dorme(1500);
    const g = await n.ev(
        `return [notas.som.som.ler().gravando, !!document.querySelector('.janela-antiga')]`,
      ),
      arq = fs.readdirSync(s.dados + "/midia").find((x) => x.startsWith(id));
    await dorme(600);
    const tam = arq ? fs.statSync(`${s.dados}/midia/${arq}`).size : 0,
      res = fs.readdirSync(s.dados + "/resgate");
    afirmar(
      !g[0] && g[1] && tam > 20000 && res.some((x) => x.includes(id)),
      "se outra janela assume, a gravação para e fica guardada",
      { g, tam, res },
    );
    n.erros.length = 0;
  },
  async servidorCaiGravando(n, s) {
    await nota(n, [p("")]);
    await n.tecla("Alt+g");
    await dorme(2600);
    const id = await n.ev(`return notas.som.som.ler().audio`);
    await n.digitar("antes da falha");
    s.parar();
    await dorme(2600);
    await n.digitar(" durante");
    await dorme(1200);
    s.voltar();
    for (let i = 0; i < 80; i++) {
      if (
        await fetch(s.url).then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      await dorme(100);
    }
    await dorme(2600);
    await n.digitar(" depois");
    await n.tecla("Alt+g");
    for (
      let i = 0;
      i < 100 &&
      (await n.ev(`return document.querySelector('.situacao').textContent`)) !==
        "salvo";
      i++
    )
      await dorme(100);
    await dorme(1500);
    const c = s.item(id).conteudo,
      tam = fs.statSync(`${s.dados}/midia/${c.arquivo}`).size,
      local = await n.ev(
        `return (await (await fetch(notas.acervo.enderecoDe('${c.arquivo}'))).arrayBuffer()).byteLength`,
      ),
      achou = s
        .notas()
        .some((x) =>
          JSON.stringify(s.item(x)).includes("antes da falha durante depois"),
        );
    n.erros.length = 0;
    afirmar(
      c.duracao > 8 && tam === local && achou,
      "o servidor cai e volta durante a gravação: áudio e texto chegam inteiros",
      { duracao: c.duracao, tam, local, achou },
    );
  },
});
