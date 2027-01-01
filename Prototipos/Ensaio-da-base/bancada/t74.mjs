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
