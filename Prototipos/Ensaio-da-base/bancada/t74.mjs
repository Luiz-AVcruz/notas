// O que cabe na janela estreita, as telas sem conteúdo e a alça quando a largura muda.
import { afirmar, dorme, rodar } from "./comum.mjs";

const mudar = (n, m) =>
  n.ev(
    `notas.menus.mudar(${m}); await new Promise(r => setTimeout(r, 400)); return 1`,
  );
/** O que passa da borda da janela, entre os elementos do seletor. */
const fora = (n, seletor) =>
  n.ev(
    `return [...document.querySelectorAll(${JSON.stringify(seletor)})].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1) }).map(e => e.ariaLabel || e.textContent || e.className)`,
  );
const selecionar = (n) =>
  n.ev(
    `const v = notas.foco.ler().editor.vista, T = v.state.selection.constructor; let a; v.state.doc.descendants((x, q) => { if (a == null && x.isText && x.text.length > 30) a = q }); v.focus(); v.dispatch(v.state.tr.setSelection(T.create(v.state.doc, a + 2, a + 24)).scrollIntoView()); await new Promise(r => setTimeout(r, 700)); return 1`,
  );

const estreita = async (n) => {
  for (const config of ["geral", "aparencia", "barras", "editor", "atalhos"]) {
    await mudar(n, `{ config: '${config}' }`);
    const r = await n.ev(
      `const s = document.querySelector('.secao'); return { janela: innerWidth, sobra: s.scrollWidth - s.clientWidth, nomes: [...s.querySelectorAll('.ajuste strong')].filter(e => e.getBoundingClientRect().height > 50).map(e => e.textContent) }`,
    );
    afirmar(
      r.sobra <= 1 && !r.nomes.length,
      `as configurações cabem em ${config} (${r.janela} px)`,
      r,
    );
  }
  await mudar(n, `{ config: null }`);
  await selecionar(n);
  const barra = await n.ev(
    `return document.querySelectorAll('.na-selecao-de-texto button').length`,
  );
  const cortados = await fora(n, ".na-selecao-de-texto button");
  afirmar(
    barra > 8 && !cortados.length,
    "a barra de formatação fica inteira na janela",
    { barra, cortados },
  );
  await n.tecla("Control+h");
  await dorme(300);
  const caixa = await n.ev(
    `const c = document.querySelector('.localizar'), p = c.closest('.painel').getBoundingClientRect(); return [...c.querySelectorAll('button, input')].filter(e => { const r = e.getBoundingClientRect(); return r.left < p.left || r.right > p.right + 1 || r.width < 20 }).map(e => e.ariaLabel || e.textContent)`,
  );
  afirmar(!caixa.length, "Localizar e substituir cabe no painel", caixa);
};
// Na janela própria, o tamanho é o da tela: `medir/tela.mjs --largura 560`.
estreita.op = { largura: 560, altura: 700 };

await rodar({
  estreita,
  async vazias(n) {
    await n.ev(
      `notas.menus.mudar({ versoes: notas.foco.ler().editor.id }); await new Promise(r => setTimeout(r, 700)); return 1`,
    );
    const v = await n.ev(
      `const c = document.querySelector('.versoes'), r = c.getBoundingClientRect(), x = e => c.querySelector(e).getBoundingClientRect().left; return { altura: r.height, opacidade: getComputedStyle(c).opacity, desvio: Math.abs(x('h2') - x('.nada')) }`,
    );
    afirmar(
      v.altura < 200 && v.opacidade === "1" && v.desvio < 1,
      "sem versões, o histórico fica do tamanho do aviso",
      v,
    );
    await mudar(n, `{ versoes: null }`);
    await n.tecla("Control+t");
    await dorme(600);
    const rodape = await n.ev(
      `return document.querySelector('.status')?.textContent ?? ''`,
    );
    afirmar(
      !/(^|\D)0 (palavras|caracteres)/.test(rodape),
      "a página inicial não conta zero palavras",
      rodape,
    );
  },
  async localizar(n) {
    const ver = () =>
      n.ev(
        `const a = document.querySelector('.painel > .area'), f = document.querySelector('.painel > .localizar'), y = e => e.getBoundingClientRect(); return { faixa: f ? y(f).bottom : 0, area: y(a).top, titulo: y(document.querySelector('.ProseMirror > *')).top, rolagem: a.scrollTop }`,
      );
    const rolar = (y) =>
      n.ev(
        `document.querySelector('.painel > .area').scrollTop = ${y}; await new Promise(r => setTimeout(r, 200)); return 1`,
      );
    const tecla = async (t) => {
      await n.tecla(t);
      await dorme(300);
      return ver();
    };
    await n.ev(`notas.foco.ler().editor.vista.focus(); return 1`);
    await rolar(0);
    const antes = await ver(),
      aberta = await tecla("Control+h"),
      fechada = await tecla("Escape");
    afirmar(
      aberta.faixa > antes.area &&
        aberta.area >= aberta.faixa - 1 &&
        aberta.titulo > aberta.faixa,
      "Localizar não cobre o começo da nota",
      { antes, aberta },
    );
    afirmar(
      Math.abs(fechada.titulo - antes.titulo) < 1,
      "ao fechar, a página volta para o lugar",
      { antes, fechada },
    );
    await rolar(300);
    const rolada = await ver(),
      comFaixa = await tecla("Control+f"),
      semFaixa = await tecla("Escape");
    afirmar(
      Math.abs(comFaixa.titulo - rolada.titulo) < 1 &&
        Math.abs(semFaixa.titulo - rolada.titulo) < 1,
      "com a página rolada, o texto não pula ao abrir nem ao fechar",
      { rolada, comFaixa, semFaixa },
    );
  },
  async menus(n) {
    const altos = `[...document.querySelectorAll('.flutuante.menu button')].filter(b => b.getBoundingClientRect().height > 40).map(b => b.textContent)`;
    const mais = await n.caixa(".painel > .cabecalho > button:last-of-type");
    await n.clicar(mais.cx, mais.cy);
    await dorme(400);
    const m = await n.ev(
      `const m = document.querySelector('.flutuante.menu'), r = m?.getBoundingClientRect(); return { itens: m?.querySelectorAll('button').length ?? 0, direita: r ? innerWidth - r.right : -1, altos: ${altos} }`,
    );
    afirmar(
      m.itens > 8 && m.direita >= 0 && !m.altos.length,
      "na borda da janela, o menu não quebra os nomes em duas linhas",
      m,
    );
  },
  async formula(n) {
    await n.ev(
      `const v = notas.foco.ler().editor.vista; v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(v.state.doc.content.size - 1), -1))); return 1`,
    );
    await n.tecla("Enter");
    await n.digitar("/Fórmula");
    await dorme(400);
    await n.tecla("Enter");
    await dorme(400);
    await n.digitar("x^2");
    const antes = await n.ev(
      `return document.activeElement.closest('.campo-da-formula') !== null`,
    );
    await n.tecla("Control+n");
    await dorme(800);
    await n.digitar("Outra");
    await dorme(600);
    const r = await n.ev(
      `const atual = notas.foco.ler().editor; return { campo: !!document.querySelector('.campo-da-formula'), titulo: atual.vista.state.doc.firstChild.textContent, formula: [...notas.paginas].some(p => { let tem = false; p.raiz.vista.state.doc.descendants(x => { if (x.attrs.tex === 'x^2') tem = true }); return tem }) }`,
    );
    afirmar(
      antes && !r.campo && r.formula && r.titulo === "Outra",
      "o campo da fórmula guarda e fecha quando outra nota recebe o foco",
      { antes, r },
    );
  },
  async busca(n) {
    const achados = async (q) => {
      await mudar(n, `{ config: 'geral' }`);
      await n.ev(
        `const i = document.querySelector('.configuracoes nav input'); i.focus(); i.select(); return 1`,
      );
      await n.digitar(q);
      await dorme(300);
      const r = await n.ev(
        `return [...document.querySelectorAll('.secao .ajuste strong')].map(e => e.textContent)`,
      );
      await mudar(n, `{ config: null }`);
      return r;
    };
    const nota = await achados("nota"),
      idioma = await achados("idioma");
    afirmar(
      nota.includes("Nova nota") && !nota.includes("Idioma"),
      'buscar "nota" não traz o que só cita o nome do programa',
      nota,
    );
    afirmar(idioma.includes("Idioma"), "e o idioma continua achável", idioma);
  },
  async alca(n) {
    const c = await n.caixa(".ProseMirror p");
    await n.mover(c.cx, c.cy);
    await dorme(400);
    const alca = () =>
      n.ev(
        `const a = document.querySelector('.alca'), s = getComputedStyle(a), r = a.getBoundingClientRect(); return { some: a.hidden || s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0' || !r.width, x: r.left, largura: a.parentElement.clientWidth }`,
      );
    const antes = await alca();
    await n.ev(
      `document.querySelector('.atividades [aria-label="Barra lateral"]').click(); await new Promise(r => setTimeout(r, 700)); return 1`,
    );
    const depois = await alca();
    afirmar(
      !antes.some && depois.some,
      "a alça não fica para trás quando a largura da nota muda",
      { antes, depois },
    );
  },
});
