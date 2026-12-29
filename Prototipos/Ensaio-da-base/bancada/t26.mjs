// O trecho que abre e fecha: nada se perde, nada se escreve às escondidas e o que se procura aparece.
import { abrirNota, afirmar, desdobrar, dorme, rodar } from "./comum.mjs";
const p = (t, ...m) => ({
    type: "paragraph",
    ...(t
      ? {
          content: [
            { type: "text", text: t, ...(m.length ? { marks: m } : {}) },
          ],
        }
      : {}),
  }),
  h = (t) => ({
    type: "heading",
    attrs: { level: 2 },
    content: [{ type: "text", text: t }],
  }),
  som = (id = "audio-lento") => ({ type: "material", attrs: { id } });
const dobra = (nome, aberta, ...corpo) => ({
  type: "dobra",
  attrs: { aberta },
  content: [
    {
      type: "resumo",
      ...(nome ? { content: [{ type: "text", text: nome }] } : {}),
    },
    ...corpo,
  ],
});
/** Abre uma nota nova com estes blocos. */
const nota = async (n, ...blocos) => {
  const id = await n.ev(
    `const i=notas.acervo.criar('nota','Teste',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Teste'}]},...${JSON.stringify(blocos)}]}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); await new Promise(r=>setTimeout(r,450)); return i.id`,
  );
  return id;
};
/** Cada trecho: nome, se está aberto e quantos blocos do conteúdo se veem. */
const trechos = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.paginas .dobra')].map(d=>d.querySelector('.resumo').textContent+(d.classList.contains('aberta')?' aberto ':' fechado ')+[...d.querySelector('.dobra-dentro').children].slice(1).filter(c=>c.offsetHeight).length).join(' | ')`,
  );
/** Espera um pouco, porque o Chromium só avisa a mudança do cursor no quadro seguinte. */
const onde = (n) =>
  n.ev(
    `await new Promise(r=>setTimeout(r,45)); const s=notas.foco.ler().editor.vista.state.selection, $h=s.$head; return s.toJSON().type+':'+$h.parent.type.name+':'+$h.parent.textContent.slice(0,14)+':'+$h.parentOffset`,
  );
const virar = async (n, i = 0) => {
  const c = await n.caixa(".abrir-dobra", i);
  await n.clicar(c.cx, c.cy);
  await dorme(120);
};
const noTexto = async (n, t, tecla = "End") => {
  const c = await n.ondeTexto(t);
  await n.clicar(c.cx, c.cy);
  await n.tecla(tecla);
};
await rodar({
  async criar(n) {
    await nota(n, p());
    await noTexto(n, "Teste");
    await n.tecla("Enter");
    await n.digitar(">> Faixa\ngrave primeiro\n\nfora");
    let d = await n.doc();
    afirmar(
      /dobra\(resumo\("Faixa"\) paragraph\("grave primeiro"\)\) paragraph\("fora"\)/.test(
        d,
      ),
      ">> cria, Enter desce para o conteúdo, e Enter numa linha vazia sai",
      d,
    );
    for (let i = 0; i < 12; i++) await n.tecla("Control+z");
    afirmar(
      !(await n.doc()).includes("dobra"),
      "desfazer volta tudo",
      await n.doc(),
    );
    await nota(n, p("já escrito"), p("depois"));
    await noTexto(n, "já escrito", "Home");
    await n.digitar(">> ");
    d = await n.doc();
    afirmar(
      /dobra\(resumo\("já escrito"\) paragraph\) paragraph\("depois"\)/.test(
        d,
      ) && (await onde(n)) === "text:resumo:já escrito:0",
      "numa linha escrita, ela vira o nome",
      [d, await onde(n)],
    );
    await nota(
      n,
      {
        type: "bullet_list",
        content: [{ type: "list_item", content: [p("item")] }],
      },
      p(),
    );
    await noTexto(n, "item");
    await n.digitar(" /recolh");
    await dorme(100);
    await n.tecla("Enter");
    await n.digitar("X");
    d = await n.doc();
    afirmar(
      /list_item\(paragraph\("item "\) dobra\(resumo\("X"\) paragraph\)\)/.test(
        d,
      ),
      "num item de lista, entra embaixo dele",
      d,
    );
    await nota(n, p("um"), p("dois"), p("três"));
    await n
      .ev(
        `const v=notas.foco.ler().editor.vista, T=v.state.selection.constructor; v.focus(); v.dispatch(v.state.tr.setSelection(T.create(v.state.doc, v.state.doc.firstChild.nodeSize+1, v.state.doc.firstChild.nodeSize+7)))`,
      )
      .catch(() => {});
    const u = await n.ondeTexto("dois");
    await n.mover(u.cx, u.cy);
    await dorme(80);
    const a = await n.caixa(".alca:not([hidden])");
    await n.clicar(a.cx, a.cy);
    await dorme(80);
    await n.ev(
      `[...document.querySelectorAll('.menu button')].find(b=>b.textContent==='Transformar em bloco recolhível').click()`,
    );
    await dorme(120);
    await n.digitar("N");
    d = await n.doc();
    afirmar(
      /dobra\(resumo\("N"\) paragraph\("um"\) paragraph\("dois"\)\) paragraph\("três"\)/.test(
        d,
      ),
      "com vários blocos escolhidos, todos entram",
      d,
    );
  },
  async abrirEFechar(n, s) {
    const id = await nota(
      n,
      p("antes"),
      dobra("Nome", true, p("dentro"), som()),
      p("depois"),
    );
    await dorme(1500);
    const data = s.item(id).alterado,
      parada = JSON.stringify(s.estudos()[0].parada);
    await noTexto(n, "dentro");
    await virar(n);
    afirmar(
      (await trechos(n)) === "Nome fechado 0" &&
        (await onde(n)) === "text:resumo:Nome:4",
      "fechar esconde o conteúdo e leva o cursor ao nome",
      [await trechos(n), await onde(n)],
    );
    await n.digitar(" novo");
    afirmar(
      /resumo\("Nome novo"\) paragraph\("dentro"\) material/.test(
        await n.doc(),
      ),
      "e o que se digita vai para o nome",
      await n.doc(),
    );
    await n.tecla("Control+Enter");
    afirmar(
      (await trechos(n)) === "Nome novo aberto 2",
      "Ctrl+Enter no nome abre",
      await trechos(n),
    );
    await n.tecla("Control+Enter");
    await n.tecla("Control+z");
    afirmar(
      (await trechos(n)) === "Nome fechado 0" &&
        /resumo\("Nome"\)/.test(await n.doc()),
      "Ctrl+Z desfaz o que se escreveu, não o abrir e fechar",
      await trechos(n),
    );
    await virar(n);
    await virar(n);
    await n.tecla("Control+Shift+z");
    afirmar(
      /resumo\("Nome novo"\)/.test(await n.doc()),
      "e abrir e fechar não apaga o que dá para refazer",
      await n.doc(),
    );
    await n.tecla("Control+z");
    await dorme(1500);
    const antes = s.item(id).alterado;
    await dorme(50);
    await virar(n);
    await dorme(1500);
    const d = s.item(id);
    afirmar(
      d.alterado === antes &&
        JSON.stringify(d.conteudo).includes('"aberta":true'),
      "abrir fica guardado, mas não conta como mudança na nota",
      [antes, d.alterado],
    );
    await virar(n);
    await dorme(1600);
    await n.recarregarPronto();
    await dorme(500);
    afirmar(
      (await trechos(n)) === "Nome fechado 0",
      "e continua como ficou ao abrir de novo",
      await trechos(n),
    );
  },
  async setasEEnter(n) {
    await nota(
      n,
      p("antes"),
      dobra("Nome", false, som(), p("dentro")),
      p("depois"),
    );
    const cheio = await n.doc();
    await noTexto(n, "antes");
    await n.tecla("ArrowDown");
    afirmar(
      (await onde(n)).startsWith("text:resumo"),
      "seta para baixo chega ao nome",
      await onde(n),
    );
    await n.tecla("End");
    await n.tecla("ArrowDown");
    afirmar(
      (await onde(n)).startsWith("text:paragraph:depois") &&
        (await trechos(n)) === "Nome fechado 0",
      "e passa por fora do que está fechado",
      [await onde(n), await trechos(n)],
    );
    await n.tecla("Home");
    await n.tecla("ArrowLeft");
    afirmar(
      (await onde(n)) === "text:resumo:Nome:4",
      "seta para a esquerda volta ao fim do nome",
      await onde(n),
    );
    await n.tecla("ArrowRight");
    afirmar(
      (await onde(n)) === "text:paragraph:depois:0",
      "e para a direita, ao texto seguinte",
      await onde(n),
    );
    await n.tecla("ArrowUp");
    afirmar(
      (await onde(n)).startsWith("text:resumo") &&
        (await trechos(n)) === "Nome fechado 0",
      "seta para cima também",
      await onde(n),
    );
    afirmar((await n.doc()) === cheio, "sem mudar nada");
    await n.tecla("End");
    await n.tecla("Enter");
    await n.digitar("nova");
    let d = await n.doc();
    afirmar(
      /dobra\(resumo\("Nome"\) material#audio-lento paragraph\("dentro"\)\) paragraph\("nova"\) paragraph\("depois"\)/.test(
        d,
      ),
      "Enter no nome fechado abre uma linha depois dele",
      d,
    );
    await n.tecla("Control+z");
    await n.tecla("Control+z");
    await virar(n);
    await noTexto(n, "Nome", "Home");
    await n.tecla("ArrowRight");
    await n.tecla("ArrowRight");
    await n.tecla("Enter");
    d = await n.doc();
    afirmar(
      /resumo\("No"\) paragraph\("me"\) material/.test(d),
      "Enter no meio do nome aberto leva o resto para o conteúdo",
      d,
    );
    await n.tecla("Control+z");
    await noTexto(n, "Nome", "Home");
    await n.tecla("Enter");
    d = await n.doc();
    afirmar(
      /paragraph\("antes"\) paragraph dobra\(resumo\("Nome"\)/.test(d),
      "no começo do nome, abre uma linha antes",
      d,
    );
    await nota(n, dobra("Só", true, p()), p("fim"));
    await noTexto(n, "Só");
    await n.tecla("ArrowDown");
    await n.tecla("Enter");
    await n.digitar("saiu");
    d = await n.doc();
    afirmar(
      /dobra\(resumo\("Só"\) paragraph\) paragraph\("saiu"\) paragraph\("fim"\)/.test(
        d,
      ),
      "Enter no conteúdo vazio sai do trecho",
      d,
    );
  },
  async apagar(n) {
    const inicio = () =>
      nota(
        n,
        p("antes"),
        dobra("Nome", false, p("dentro"), som()),
        p("depois"),
      );
    await inicio();
    let cheio = await n.doc();
    await noTexto(n, "depois", "Home");
    await n.tecla("Backspace");
    afirmar(
      (await n.doc()) === cheio && (await onde(n)).startsWith("node"),
      "Backspace depois do trecho só o escolhe",
      await onde(n),
    );
    await n.tecla("Backspace");
    afirmar(!(await n.doc()).includes("dobra"), "de novo, tira");
    await n.tecla("Control+z");
    afirmar(
      (await n.doc()) === cheio && (await trechos(n)) === "Nome fechado 0",
      "e Ctrl+Z devolve, ainda fechado",
      await trechos(n),
    );
    await noTexto(n, "antes");
    await n.tecla("Delete");
    afirmar(
      (await n.doc()) === cheio && (await onde(n)).startsWith("node"),
      "Delete antes do trecho também só o escolhe",
      await onde(n),
    );
    await noTexto(n, "Nome");
    await n.tecla("Delete");
    afirmar(
      (await n.doc()) === cheio && (await trechos(n)) === "Nome aberto 2",
      "Delete no fim do nome fechado abre, sem puxar nada",
      await trechos(n),
    );
    await n.tecla("Delete");
    let d = await n.doc();
    afirmar(
      /resumo\("Nomedentro"\) material/.test(d),
      "aberto, puxa a linha para o nome",
      d,
    );
    await n.tecla("Control+z");
    await noTexto(n, "dentro", "Home");
    await n.tecla("Backspace");
    d = await n.doc();
    afirmar(
      /resumo\("Nomedentro"\) material/.test(d) &&
        (await onde(n)).endsWith(":4"),
      "Backspace no começo do conteúdo faz o mesmo",
      [d, await onde(n)],
    );
    await n.tecla("Control+z");
    await virar(n);
    await noTexto(n, "Nome", "Home");
    await n.tecla("Backspace");
    d = await n.doc();
    afirmar(
      /paragraph\("antes"\) paragraph\("Nome"\) paragraph\("dentro"\) material#audio-lento paragraph\("depois"\)/.test(
        d,
      ),
      "Backspace no começo do nome desfaz o trecho e mostra tudo",
      d,
    );
    await n.tecla("Control+z");
    afirmar((await n.doc()) === cheio, "e Ctrl+Z refaz");
    await nota(n, dobra("Nome", false, som()), p(), p("fim"));
    await noTexto(n, "fim", "Home");
    await n.tecla("ArrowUp");
    await n.tecla("Backspace");
    d = await n.doc();
    afirmar(
      /^doc\(titulo\("Teste"\) dobra\(resumo\("Nome"\) material#audio-lento\) paragraph\("fim"\)\)$/.test(
        d,
      ) && (await onde(n)).startsWith("text:resumo"),
      "uma linha vazia depois do trecho só some",
      [d, await onde(n)],
    );
    await nota(n, dobra("Um", true, p("só esta")), p("fim"));
    await noTexto(n, "só esta", "Home");
    await n.tecla("Backspace");
    d = await n.doc();
    afirmar(
      /dobra\(resumo\("Umsó esta"\) paragraph\) paragraph\("fim"\)/.test(d),
      "com uma linha só, o conteúdo continua tendo onde escrever",
      d,
    );
    await nota(n, dobra("Um", true, som()), p("fim"));
    const o = await n.caixa(".onda");
    await n.clicar(o.cx, o.cy);
    await n.tecla("Delete");
    d = await n.doc();
    afirmar(
      /dobra\(resumo\("Um"\) paragraph\) paragraph\("fim"\)/.test(d),
      "tirar o único áudio de dentro também",
      d,
    );
  },
  async acharDentro(n, s) {
    const id = await nota(
      n,
      p("antes"),
      dobra(
        "Fechado",
        false,
        p("palavrarara aqui"),
        dobra("Outro", false, p("maisfundo"), som("audio-rapido")),
      ),
      p("depois"),
    );
    await dorme(500);
    await n.tecla("Control+k");
    await dorme(80);
    await n.digitar("palavrarara");
    await dorme(500);
    await n.tecla("Enter");
    await dorme(500);
    afirmar(
      (await trechos(n)) === "Fechado aberto 2 | Outro fechado 0" &&
        (await onde(n)).startsWith("text:paragraph:palavrarara"),
      "a busca abre o trecho e vai ao texto",
      [await trechos(n), await onde(n)],
    );
    await virar(n);
    await n.tecla("Control+k");
    await dorme(80);
    await n.ev(`const i=document.querySelector('.busca input'); i.select()`);
    await n.digitar("maisfundo");
    await dorme(500);
    await n.tecla("Enter");
    await dorme(500);
    afirmar(
      (await trechos(n)) === "Fechado aberto 2 | Outro aberto 2",
      "e um trecho dentro do outro",
      await trechos(n),
    );
    await virar(n, 1);
    await virar(n);
    await desdobrar(n, "Áudios");
    await n.ev(
      `[...document.querySelectorAll('.biblioteca li > button')].find(b=>b.textContent==='Acorde com ataque de 5 ms').click()`,
    );
    await dorme(500);
    const v = await n.ev(
      `const o=[...document.querySelectorAll('.onda')].find(o=>o.offsetHeight), c=o?.querySelector('canvas'); return {ondas:document.querySelectorAll('.onda').length, visivel:!!o, desenhada:!!c&&c.width>100}`,
    );
    afirmar(
      v.visivel &&
        v.desenhada &&
        (await n.ev(`return notas.acervo.estudo().abertas.includes('${id}')`)),
      "clicar no áudio, na biblioteca, abre até ele, com a onda desenhada",
      v,
    );
    await noTexto(n, "maisfundo");
    await n.digitar("!");
    await virar(n, 1);
    await virar(n);
    await n.tecla("Control+z");
    await dorme(200);
    afirmar(
      (await trechos(n)) === "Fechado aberto 2 | Outro aberto 2" &&
        !(await n.doc()).includes("!"),
      "desfazer algo lá de dentro abre para mostrar o que mudou",
      await trechos(n),
    );
  },
  async retomarFechado(n, s) {
    const id = await nota(
      n,
      p("antes"),
      dobra("Rotina", true, p("parei aqui")),
      p("depois"),
    );
    await noTexto(n, "parei aqui");
    await n.digitar(" hoje");
    await virar(n);
    await dorme(2200);
    const e = s.estudos();
    afirmar(
      e[0].parada.trecho.endsWith("hoje"),
      "fechar não muda onde se parou",
      e[0].parada,
    );
    e[0].parada.quando = new Date(Date.now() - 26 * 3600e3).toISOString();
    s.guardarEstudos(e);
    await n.recarregarPronto();
    await dorme(1000);
    const m = await n.ev(
      `return document.querySelector('.marca-parada')?.className`,
    );
    afirmar(
      (await trechos(n)) === "Rotina fechado 0" &&
        /dobra/.test(m ?? "") &&
        (await onde(n)) === "text:resumo:Rotina:6",
      "no dia seguinte, o trecho continua fechado, com a marca nele",
      [await trechos(n), m, await onde(n)],
    );
    await virar(n);
    const f = await n.ev(`return !!document.querySelector('.marca-parada')`);
    afirmar(f, "abrir não apaga a marca");
  },
  async ligadoAoAudio(n) {
    await nota(
      n,
      som(),
      dobra(
        "Fechado",
        false,
        p("frase ligada", {
          type: "momento",
          attrs: { audio: "audio-lento", t: 1, fim: null, exato: true },
        }),
      ),
      p("fim"),
    );
    await dorme(400);
    const b = await n.ev(
      `const b=document.querySelector('.pontos button, .pontos > *, .ligacoes > *, [class*=ponto]'); return b?.className ?? [...document.querySelectorAll('.audio *')].map(e=>e.className).join()`,
    );
    const c = await n.ev(
      `const b=[...document.querySelectorAll('.audio button, .audio [title]')].find(b=>(b.title||'').includes('frase ligada')); if(!b) return null; b.click(); await new Promise(r=>setTimeout(r,300)); return 1`,
    );
    afirmar(
      c === 1 && (await trechos(n)) === "Fechado aberto 1",
      "clicar na ligação do áudio abre o trecho da frase",
      [b, await trechos(n)],
    );
  },
  async tracos(n) {
    await nota(
      n,
      p("antes"),
      dobra("Nome", true, p("palavra riscada"), p("outra")),
      p("depois"),
    );
    const w = await n.ondeTexto("riscada");
    await n.tecla("Alt+c");
    await n.riscar([
      [w.x, w.y + w.h],
      [w.x + w.w, w.y + w.h + 1],
    ]);
    await n.tecla("Escape");
    await dorme(400);
    const t = () =>
        n.ev(
          `const t=document.querySelector('.camada > .traco'), r=t.getBoundingClientRect(); return {vis:!t.hidden&&r.width>0, x:Math.round(r.left), y:Math.round(r.top)}`,
        ),
      a = await t();
    await virar(n);
    const f = await t();
    await virar(n);
    await dorme(150);
    const b = await t();
    afirmar(
      a.vis &&
        !f.vis &&
        b.vis &&
        Math.abs(a.x - b.x) < 2 &&
        Math.abs(a.y - b.y) < 2,
      "o risco some junto com a palavra e volta no mesmo lugar",
      { a, f, b },
    );
  },
  async gravarNoFechado(n) {
    await nota(n, p("antes"), dobra("Aula", false, p("dentro")), p("depois"));
    await noTexto(n, "Aula");
    await n.tecla("Alt+g");
    await dorme(1300);
    await n.digitar("anotação");
    await n.tecla("Alt+g");
    await dorme(600);
    const d = await n.doc();
    afirmar(
      /dobra\(resumo\("Aula"\) material#\w+ paragraph\("anotação"[^)]*\) paragraph\("dentro"\)\)/.test(
        d,
      ) && /^Aula aberto 3/.test(await trechos(n)),
      "gravar com o cursor no nome põe o áudio dentro e abre, para se ver",
      [d, await trechos(n)],
    );
  },
  async duasVistas(n) {
    const id = await nota(
      n,
      p("antes"),
      dobra("Nome", true, p("dentro")),
      p("fim"),
    );
    await n.ev(
      `const i=notas.acervo.criar('nota','Mãe',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Mãe'}]},{type:'material',attrs:{id:'${id}'}},{type:'paragraph'}]}); notas.acervo.mudarEstudo({abertas:['${id}',i.id],ativa:0}); await new Promise(r=>setTimeout(r,700))`,
    );
    await virar(n);
    afirmar(
      (await trechos(n)) === "Nome fechado 0 | Nome fechado 0",
      "a mesma nota em dois lugares abre e fecha junto",
      await trechos(n),
    );
    await virar(n, 1);
    afirmar(
      (await trechos(n)) === "Nome aberto 1 | Nome aberto 1",
      "dos dois lados",
      await trechos(n),
    );
    const d = await n.ondeTexto("dentro");
    await n.clicar(d.cx, d.cy);
    await virar(n, 1);
    afirmar(
      (await onde(n)) === "text:resumo:Nome:4",
      "fechar de um lado tira do escuro o cursor que estava no outro",
      await onde(n),
    );
  },
  async copiar(n) {
    await nota(
      n,
      p("antes"),
      dobra("Nome", false, p("dentro"), som()),
      p("depois"),
    );
    await n.ev(
      `const v=notas.foco.ler().editor.vista; v.focus(); const d=v.state.doc; const S=v.state.selection.constructor; v.dispatch(v.state.tr.setSelection(S.create(d,2,d.content.size-1)))`,
    );
    await n.ev(
      `const v=notas.foco.ler().editor.vista, {dom}=v.serializeForClipboard(v.state.selection.content()); window.__html=dom.innerHTML`,
    );
    const c = await n.ev(`return window.__html`);
    afirmar(
      /<details>.*<summary class="resumo">Nome<\/summary>.*dentro/.test(c),
      "copiado, é um trecho comum da web",
      c.slice(0, 300),
    );
    await nota(n, p());
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await noTexto(n, "Teste");
    await n.tecla("Enter");
    await n.ev(
      `notas.foco.ler().editor.vista.pasteHTML('<details><summary>Da web</summary><p>um</p><p>dois</p></details>')`,
    );
    await dorme(100);
    afirmar(
      /dobra\(resumo\("Da web"\) paragraph\("um"\) paragraph\("dois"\)\)/.test(
        await n.doc(),
      ) && (await trechos(n)) === "Da web aberto 2",
      "e o da web cola como trecho, aberto para se ver o que entrou",
      [await n.doc(), await trechos(n)],
    );
  },
  async moverComTeclado(n) {
    await nota(
      n,
      p("antes"),
      dobra("Nome", true, p("um"), p("dois")),
      p("depois"),
    );
    await noTexto(n, "dois");
    await n.tecla("Alt+ArrowUp");
    let d = await n.doc();
    afirmar(
      /resumo\("Nome"\) paragraph\("dois"\) paragraph\("um"\)/.test(d),
      "Alt+seta troca linhas dentro do trecho",
      d,
    );
    await noTexto(n, "Nome");
    await n.tecla("Alt+ArrowDown");
    d = await n.doc();
    afirmar(
      /paragraph\("antes"\) paragraph\("depois"\) dobra\(resumo\("Nome"\)/.test(
        d,
      ),
      "e no nome, move o trecho inteiro",
      d,
    );
  },
  async recolherSecao(n) {
    await nota(n, h("Segunda"), p("um"), p("dois"), h("Terça"), p("três"));
    const cheio = await n.doc(),
      t = await n.ondeTexto("Segunda");
    await n.mover(t.cx, t.cy);
    await dorme(80);
    const a = await n.caixa(".alca:not([hidden])");
    await n.clicar(a.cx, a.cy);
    await dorme(80);
    await n.ev(
      `[...document.querySelectorAll('.menu button')].find(b=>b.textContent==='Transformar em bloco recolhível').click()`,
    );
    await dorme(150);
    let d = await n.doc();
    afirmar(
      /dobra\(resumo\("Segunda"\) paragraph\("um"\) paragraph\("dois"\)\) heading2?.*"Terça"/.test(
        d,
      ),
      "uma seção vira trecho, até o próximo título",
      d,
    );
    await n.tecla("Control+z");
    afirmar(
      (await n.doc()) === cheio,
      "e Ctrl+Z devolve o título",
      await n.doc(),
    );
  },
  async colunasDentro(n) {
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['ataque'],ativa:0}); await new Promise(r=>setTimeout(r,400))`,
    );
    const cheio = await n.doc("ataque");
    await n.ev(
      `document.querySelector('.area').scrollTop=250; await new Promise(r=>setTimeout(r,1000))`,
    );
    const t = await n.ondeTexto("O mesmo acorde");
    await n.mover(t.cx, t.cy);
    await dorme(80);
    const a = await n.caixa(".alca:not([hidden])");
    await n.clicar(a.cx, a.cy);
    await dorme(80);
    await n.ev(
      `[...document.querySelectorAll('.menu button')].find(b=>b.textContent==='Transformar em bloco recolhível').click()`,
    );
    await dorme(200);
    let d = await n.doc();
    afirmar(
      /dobra\(resumo\("O mesmo acorde, dois ataques"\) colunas\(coluna\(.*material#audio-rapido.*coluna\(.*material#audio-lento/.test(
        d,
      ),
      "uma seção com colunas também se recolhe",
      d.slice(300, 700),
    );
    await virar(n);
    afirmar(
      (await trechos(n)) === "O mesmo acorde, dois ataques fechado 0",
      "e fecha",
      await trechos(n),
    );
    await virar(n);
    await dorme(250);
    const v = await n.ev(
      `return [...document.querySelectorAll('.dobra .onda canvas')].map(c=>c.width>100&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x>0)).join()`,
    );
    afirmar(v === "true,true", "ao abrir, as ondas estão lá", v);
    for (let i = 0; i < 3; i++) await n.tecla("Control+z");
    afirmar((await n.doc("ataque")) === cheio, "e desfazer devolve a seção");
    await nota(n, p("antes"), dobra("Nome", true, p("uma linha")), p("fim"));
    await noTexto(n, "uma linha");
    await n.digitar(" /duas");
    await dorme(100);
    await n.tecla("Enter");
    await dorme(100);
    await n.digitar("ao lado");
    d = await n.doc();
    afirmar(
      /dobra\(resumo\("Nome"\) colunas\(coluna\(paragraph\("uma linha "\)\) coluna\(paragraph\("ao lado"\)\)\)\)/.test(
        d,
      ),
      "duas colunas dentro do trecho dividem só aquela linha",
      d,
    );
    for (let i = 0; i < 8; i++) await n.tecla("Backspace");
    d = await n.doc();
    afirmar(
      /dobra\(resumo\("Nome"\) paragraph\("uma linha "\)\)/.test(d),
      "e apagar a coluna vazia volta a uma linha",
      d,
    );
  },
  async arrastar(n) {
    if (!n.arrastarHtml) return;
    await nota(n, p("solta"), dobra("Nome", true, p("um")), p("depois"));
    const alca = async (t) => {
        const c = await n.ondeTexto(t);
        await n.mover(c.cx, c.cy);
        await dorme(80);
        const a = await n.caixa(".alca:not([hidden])");
        return [a.cx, a.cy];
      },
      ate = async (t, dy) => {
        const c = await n.ondeTexto(t);
        return [c.x + 40, c.cy + dy];
      };
    await n.arrastarHtml([await alca("solta"), await ate("um", 9)]);
    let d = await n.doc();
    afirmar(
      /^doc\(titulo\("Teste"\) dobra\(resumo\("Nome"\) paragraph\("um"\) paragraph\("solta"\)\) paragraph\("depois"\)\)$/.test(
        d,
      ),
      "soltar dentro de um trecho aberto põe lá",
      d,
    );
    await n.arrastarHtml([await alca("solta"), await ate("depois", 9)]);
    await n.arrastarHtml([await alca("um"), await ate("depois", 9)]);
    d = await n.doc();
    afirmar(
      /dobra\(resumo\("Nome"\) paragraph\) paragraph\("depois"\) paragraph\("um"\) paragraph\("solta"\)/.test(
        d,
      ),
      "dá para tirar de dentro, e o trecho não quebra ao esvaziar",
      d,
    );
    await n.tecla("Control+z");
    await n.tecla("Control+z");
    d = await n.doc();
    await n.arrastarHtml([await alca("Nome"), await ate("solta", 4)]);
    afirmar(
      (await n.doc()).split("dobra").length === 2,
      "e um trecho não entra em si mesmo",
      await n.doc(),
    );
  },
});
