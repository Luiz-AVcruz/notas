// Configurações e temas, localizar e substituir, tamanho da nota, favoritos, pastas, lixeira, abas fechadas, links da web e Markdown.
import {
  abrirNota,
  afirmar,
  desdobrar,
  dorme,
  noFim,
  opcao,
  rodar,
  topo,
} from "./comum.mjs";
const raiz = (n) => n.ev(`return {...document.documentElement.dataset}`);
const lista = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.biblioteca section')].map(s=>{ const h=s.querySelector('h2'), nome=h?.querySelector('span')?.textContent ?? ''; return (nome?nome+': ':'')+(s.querySelector('ul')?[...s.querySelectorAll('li')].map(l=>l.firstChild.textContent).join(', '):'('+h.querySelector('small').textContent+')') }).join(' | ')`,
  );
const abas = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.aba')].map(a=>(a.classList.contains('atual')?'*':'')+a.firstChild.textContent).join('|')`,
  );
const telas = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.paginas > .painel')].map(p=>p.dataset.painel).join()`,
  );
const clicarEm = async (n, seletor, texto) => {
  const r = await n.ev(
    `const e=[...document.querySelectorAll(${JSON.stringify(seletor)})].find(b=>${texto ? `b.textContent.startsWith(${JSON.stringify(texto)})` : "true"}); if(!e) return false; e.click(); await new Promise(r=>setTimeout(r,200)); return true`,
  );
  if (!r) throw Error(`sem ${seletor} ${texto ?? ""}`);
};
const colar = (n, texto) =>
  n.ev(
    `const d=new DataTransfer(); d.setData('text/plain',${JSON.stringify(texto)}); notas.foco.ler().editor.vista.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,150))`,
  );
const escolher = async (n, trecho) => {
  const p = await n.ondeTexto(trecho);
  await n.riscar([
    [p.x + 1, p.cy],
    [p.x + p.w / 2, p.cy],
    [p.x + p.w, p.cy],
  ]);
  await dorme(250);
};
await rodar({
  async configuracoes(n) {
    await n.tecla("Control+,");
    await dorme(150);
    afirmar(
      !!(await n.caixa(".configuracoes")),
      "Ctrl+, abre as configurações",
    );
    await clicarEm(n, ".configuracoes nav button", "Aparência");
    await clicarEm(n, ".temas button", "Nord");
    await clicarEm(n, ".segmentos button", "Escuro");
    let r = await raiz(n);
    afirmar(
      r.paleta === "nord" && r.tema === "escuro",
      "o tema vale na hora",
      r,
    );
    const cor = await n.ev(
      `return getComputedStyle(document.querySelector('.painel')).backgroundColor`,
    );
    afirmar(cor === "rgb(46, 52, 64)", "e muda as cores da tela", cor);
    await clicarEm(n, '.interruptor[aria-label="Cores das pastas"]');
    afirmar((await raiz(n)).cores === "uma", "as cores das pastas desligam");
    await n.foto(`fotos/configuracoes-${n.motor}.png`);
    await n.tecla("Escape");
    await dorme(100);
    afirmar(!(await n.caixa(".configuracoes")), "Esc fecha");
    await n.recarregarPronto();
    r = await raiz(n);
    afirmar(
      r.paleta === "nord" && r.tema === "escuro" && r.cores === "uma",
      "e tudo continua ao abrir de novo",
      r,
    );
  },
  async preferencias(n) {
    await n.ev(
      `notas.preferencias.mudar({aoClicar:'aba',notaNova:'aqui',barrinha:false,ondeParou:false})`,
    );
    await abrirNota(n, "ataque");
    const antes = (await abas(n)).split("|").length;
    await abrirNota(n, "lfo");
    afirmar(
      (await abas(n)).split("|").length === antes + 1,
      "o clique abre em nova aba",
      await abas(n),
    );
    await abrirNota(n, "ataque");
    afirmar(
      (await abas(n)).split("|").length === antes + 1 &&
        /\*Ataque/.test(await abas(n)),
      "e vai para a que já tem a nota",
      await abas(n),
    );
    await topo(n);
    await escolher(n, "vibrato").catch(() => {});
    await dorme(300);
    afirmar(
      !(await n.caixa(".na-selecao-de-texto")),
      "sem a barra de formatação",
    );
    await n.tecla("Control+n");
    await dorme(500);
    afirmar(
      (await telas(n)).split(",").length === 1,
      "nota nova abre na aba atual",
      await telas(n),
    );
    afirmar(!(await n.caixa(".biblioteca .parada")), "sem marcador na lista");
  },
  async localizar(n) {
    await abrirNota(n, "filtros");
    await topo(n);
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    const antes = await n.doc();
    await n.tecla("Control+f");
    await dorme(150);
    await n.digitar("RESSONANCIA");
    await dorme(150);
    const conta = () =>
        n.ev(`return document.querySelector('.localizar .conta')?.textContent`),
      c1 = await conta(),
      total = Number(c1?.split(" de ")[1]);
    afirmar(
      total > 1 &&
        (await n.ev(
          `return document.querySelectorAll('.achado-na-nota').length`,
        )) >= total,
      "acha sem diferenciar maiúsculas nem acentos",
      c1,
    );
    await n.tecla("Enter");
    await dorme(80);
    const c2 = await conta();
    await n.tecla("Shift+Enter");
    await dorme(80);
    afirmar(c2 !== c1 && (await conta()) === c1, "Enter e Shift+Enter andam", [
      c1,
      c2,
    ]);
    const v = await n.ev(
      `const r=document.querySelector('.achado-na-nota.atual').getBoundingClientRect(); return r.top>40&&r.bottom<innerHeight-40`,
    );
    afirmar(v, "e o achado fica à vista");
    await n.foto(`fotos/localizar-${n.motor}.png`);
    await n.tecla("Control+h");
    await dorme(100);
    await n.ev(
      `document.querySelector('[aria-label="Substituir por"]').focus()`,
    );
    await n.digitar("contorno");
    await clicarEm(n, ".localizar button", "Tudo");
    let d = await n.doc();
    afirmar(
      !/ressonância/i.test(d) && d.split("contorno").length === total + 1,
      "substitui tudo",
      d.slice(0, 200),
    );
    afirmar((await conta()) === "Nenhum", "e a conta acompanha", await conta());
    await n.tecla("Escape");
    await dorme(80);
    afirmar(
      !(await n.caixa(".localizar")) && !(await n.caixa(".achado-na-nota")),
      "Esc fecha e limpa",
    );
    await n.tecla("Control+z");
    await dorme(100);
    afirmar(
      (await n.doc()) === antes,
      "um Ctrl+Z desfaz a troca inteira",
      (await n.doc()).slice(0, 200),
    );
  },
  async dentroDoRecolhido(n) {
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar(">> resumo");
    await n.tecla("Enter");
    await n.digitar("jabuticaba");
    await dorme(100);
    await n.ev(
      `const {vista}=notas.foco.ler().editor; vista.state.doc.descendants((x,p)=>{ if(x.type.name==='dobra'&&x.attrs.aberta) vista.dispatch(vista.state.tr.setNodeMarkup(p,null,{...x.attrs,aberta:false})) })`,
    );
    await dorme(150);
    await n.tecla("Control+f");
    await dorme(100);
    await n.digitar("jabutic");
    await dorme(250);
    afirmar(
      (await n.caixa(".achado-na-nota.atual"))?.h > 8,
      "abre o bloco recolhido em que o achado está",
      await n.caixa(".achado-na-nota.atual"),
    );
  },
  async tamanho(n) {
    const letra = () =>
        n.ev(
          `return document.querySelector('.ProseMirror > p').getBoundingClientRect().width / document.querySelector('.ProseMirror > p').offsetWidth`,
        ),
      a = await letra();
    await n.tecla("Control+=");
    await n.tecla("Control+=");
    await dorme(200);
    const b = await letra();
    afirmar(b > a * 1.1 || b > a, "Ctrl+= aumenta", [a, b]);
    afirmar(
      /^1[1-3]\d%$/.test(
        await n.ev(`return document.querySelector('.zoom')?.textContent ?? ''`),
      ),
      "e mostra quanto",
    );
    await n.tecla("Control+-");
    await n.tecla("Control+0");
    await dorme(200);
    afirmar(
      Math.abs((await letra()) - a) < 0.001 && !(await n.caixa(".zoom")),
      "Ctrl+0 volta ao normal",
      await letra(),
    );
    await n.ev(
      `document.querySelector('.area').dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,deltaY:120,bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,200))`,
    );
    afirmar((await letra()) < a, "Ctrl e a roda também", await letra());
  },
  async listaDeNotas(n, s) {
    await clicarEm(n, '[aria-label="Nova pasta"]');
    await dorme(100);
    await n.digitar("Teoria");
    await n.tecla("Enter");
    await dorme(200);
    afirmar(
      /Teoria: /.test(await lista(n)),
      "cria uma pasta vazia",
      await lista(n),
    );
    await opcao(n, "LFO", "Adicionar aos favoritos");
    afirmar(
      (await lista(n)).startsWith("Favoritos: LFO |"),
      "favorito vai para o alto",
      await lista(n),
    );
    await n.ev(
      `[...document.querySelectorAll('.biblioteca section:nth-of-type(2) li button, .biblioteca li button')].filter(b=>b.textContent==='Filtros').at(-1).focus()`,
    );
    await n.tecla("F2");
    await dorme(100);
    await n.digitar("Filtros e ressonância");
    await n.tecla("Enter");
    await dorme(300);
    afirmar(
      /Filtros e ressonância/.test(await lista(n)) &&
        (await n.doc("filtros")).startsWith(
          'doc(titulo("Filtros e ressonância")',
        ),
      "F2 renomeia a nota, na lista e na página",
      [await lista(n), (await n.doc("filtros")).slice(0, 80)],
    );
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(200);
    afirmar(
      !/ressonância,|ressonância \|/.test(await lista(n)),
      "e Ctrl+Z devolve o nome",
      await lista(n),
    );
    await opcao(n, "Osciladores", "Duplicar");
    await dorme(400);
    afirmar(
      /Osciladores \(cópia\)/.test(await lista(n)),
      "duplica na mesma pasta",
      await lista(n),
    );
    const [x, y] = [await n.doc("osciladores"), await n.doc()];
    afirmar(
      y.replace(/ \(cópia\)|#\w+|risco×\d+/g, "").length ===
        x.replace(/#\w+|risco×\d+/g, "").length,
      "com o mesmo conteúdo",
      [x.slice(0, 200), y.slice(0, 200)],
    );
    await clicarEm(n, '[aria-label="Opções da lista"]');
    await clicarEm(n, ".menu button", "Ordenar por");
    await clicarEm(n, ".menu button", "Última alteração");
    afirmar(
      /Síntese: Osciladores \(cópia\)/.test(await lista(n)),
      "ordena pela última alteração",
      await lista(n),
    );
    await clicarEm(n, '[aria-label="Opções da lista"]');
    await clicarEm(n, ".menu button", "Recolher tudo");
    afirmar(
      /Síntese: \(\d\)/.test(await lista(n)),
      "recolhe tudo",
      await lista(n),
    );
    await dorme(1200);
    await n.recarregarPronto();
    await dorme(400);
    afirmar(
      /Favoritos: \(1\).*Teoria: \(0\)/.test(await lista(n)),
      "e fica guardado",
      await lista(n),
    );
  },
  async setas(n) {
    await n.ev(`document.querySelector('.biblioteca h2 > button').focus()`);
    await n.tecla("ArrowDown");
    const a = await n.ev(`return document.activeElement.textContent`);
    await n.tecla("ArrowUp");
    const b = await n.ev(`return document.activeElement.closest('h2')!==null`);
    afirmar(a && b, "as setas andam pela lista", [a, b]);
  },
  async lixeira(n, s) {
    if (s.banco) return;
    await opcao(n, "LFO", "Excluir");
    await dorme(300);
    await n.recarregarPronto();
    await dorme(300);
    await clicarEm(n, '[aria-label="Lixeira"]');
    await dorme(400);
    const t = await n.ev(
      `return [...document.querySelectorAll('.lixeira li strong')].map(x=>x.textContent).join()`,
    );
    afirmar(
      t === "LFO",
      "mostra o que foi excluído, mesmo depois de reabrir",
      t,
    );
    await n.foto(`fotos/lixeira-${n.motor}.png`);
    await clicarEm(n, ".lixeira li button");
    await dorme(400);
    afirmar(
      (await telas(n)) === "lfo" && /Síntese: .*LFO/.test(await lista(n)),
      "restaurar devolve à pasta e abre",
      [await telas(n), await lista(n)],
    );
    await dorme(400);
    await clicarEm(n, '[aria-label="Lixeira"]');
    await dorme(400);
    afirmar(
      /está vazia/.test(
        await n.ev(`return document.querySelector('.lixeira').textContent`),
      ),
      "e sai da lixeira",
    );
  },
  async abasFechadas(n) {
    await abrirNota(n, "ataque");
    await n.ev(
      `for (const id of ['lfo','filtros']) { [...document.querySelectorAll('.biblioteca li > button:first-child')].find(x=>x.textContent===notas.acervo.itens.get(id).titulo).dispatchEvent(new MouseEvent('auxclick',{bubbles:true,button:1})); await new Promise(r=>setTimeout(r,300)) }`,
    );
    await n.tecla("Control+2");
    await dorme(250);
    afirmar(
      (await abas(n)) === "Ataque da nota|*LFO|Filtros",
      "Ctrl+2 vai para a segunda aba",
      await abas(n),
    );
    await n.tecla("Control+w");
    await dorme(250);
    await n.tecla("Control+Shift+t");
    await dorme(300);
    afirmar(
      (await abas(n)) === "Ataque da nota|*LFO|Filtros",
      "Ctrl+Shift+T reabre no lugar",
      await abas(n),
    );
    await n.ev(
      `document.querySelectorAll('.aba')[1].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:600,clientY:20}))`,
    );
    await dorme(100);
    await clicarEm(n, ".menu button", "Fechar outras");
    afirmar(
      (await abas(n)) === "*LFO",
      "o menu da aba fecha as outras",
      await abas(n),
    );
    if (n.arrastarHtml) {
      await n.tecla("Control+Shift+t");
      await dorme(250);
      const a = await n.caixa(".aba", 0),
        b = await n.caixa(".aba", 1),
        l = await abas(n);
      await n.arrastarHtml([
        [a.cx, a.cy],
        [b.x + b.w - 8, b.cy],
      ]);
      await dorme(250);
      afirmar(
        (await abas(n)).replaceAll("*", "") ===
          l.replaceAll("*", "").split("|").reverse().join("|"),
        "arrastar troca a ordem",
        [l, await abas(n)],
      );
    }
  },
  async links(n) {
    await topo(n);
    await escolher(n, "envelope");
    await colar(n, "https://exemplo.test/adsr");
    let d = await n.doc();
    afirmar(
      /"envelope"\{link/.test(d),
      "colar um endereço sobre um texto vira link",
      d.slice(0, 160),
    );
    await n.tecla("ArrowRight");
    await n.tecla("ArrowLeft");
    await n.tecla("ArrowLeft");
    await n.tecla("Control+Shift+k");
    await dorme(150);
    const v = await n.ev(
      `return document.querySelector('.campo-do-link input')?.value`,
    );
    afirmar(
      v === "https://exemplo.test/adsr",
      "Ctrl+Shift+K edita o que está ali",
      v,
    );
    await n.tecla("Control+a");
    await n.digitar("outro.test");
    await n.tecla("Enter");
    await dorme(150);
    const href = await n.ev(
      `return document.querySelector('.ProseMirror a[href*="outro"]')?.getAttribute('href')`,
    );
    afirmar(href === "https://outro.test", "e completa o endereço", href);
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar("ver https://exemplo.test/x agora");
    await dorme(100);
    d = await n.doc();
    afirmar(
      /"https:\/\/exemplo\.test\/x"\{link[^}]*\} ?" agora"/.test(d),
      "endereço digitado vira link, e o texto seguinte não",
      d.slice(-160),
    );
  },
  async markdown(n) {
    await noFim(n);
    await n.tecla("Enter");
    await colar(
      n,
      "## Plano\n\n- [x] pronto\n- [ ] falta **isto**\n\n> uma citação com [link](https://exemplo.test)\n\nver [[LFO]]",
    );
    let d = await n.doc();
    afirmar(
      /heading\d\("Plano"\)/.test(d) &&
        /"isto"\{strong\}/.test(d) &&
        /citacao\(/.test(d) &&
        /vinculo/.test(d),
      "colar Markdown vira o que ele descreve",
      d.slice(-420),
    );
    const m = await n.ev(
      `const {paraMarkdown}=notas.exportar, v=notas.documentos.notaAberta(notas.foco.ler().editor.id); return paraMarkdown(v.mestre.doc.toJSON())`,
    );
    afirmar(
      /^### Plano$|^## Plano$/m.test(m) &&
        /- \[x\] pronto/.test(m) &&
        /\[ \] falta \*\*isto\*\*/.test(m) &&
        /> uma citação com \[link\]\(https:\/\/exemplo\.test\)/.test(m) &&
        /\[\[LFO\]\]/.test(m),
      "e copiar como Markdown escreve de volta",
      m.slice(-400),
    );
    const antes = await n.doc();
    await colar(n, "só um texto, sem nada");
    afirmar(
      /só um texto, sem nada/.test(await n.doc()) &&
        (await n.doc()).length < antes.length + 60,
      "texto comum entra como texto",
    );
  },
  async janela(n) {
    await n.tecla("Control+\\");
    await dorme(200);
    afirmar(
      !(await n.caixa(".barra-lateral")),
      "Ctrl+\\ esconde a barra lateral",
    );
    await n.tecla("Control+\\");
    await dorme(200);
    const d = await n.caixa(".divisa.a-direita"),
      a = (await n.caixa(".barra-lateral")).w;
    await n.riscar([
      [d.cx, d.cy],
      [d.cx + 40, d.cy],
      [d.cx + 80, d.cy],
    ]);
    await dorme(200);
    const b = (await n.caixa(".barra-lateral")).w;
    afirmar(Math.abs(b - a - 80) < 6, "arrastar a divisa muda a largura", [
      a,
      b,
    ]);
    await n.tecla("Alt+f");
    await dorme(250);
    afirmar(
      (await n.caixa(".barra-lateral"))?.w === 0 ||
        !(await n.caixa(".barra-lateral")),
      "o modo foco deixa só a nota",
      await n.caixa(".barra-lateral"),
    );
    await n.tecla("Escape");
    await dorme(250);
    afirmar((await n.caixa(".barra-lateral"))?.w > 200, "e Esc sai dele");
  },
});
