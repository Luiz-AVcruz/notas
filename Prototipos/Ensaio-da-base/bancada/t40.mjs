// Os dois idiomas: o inglês de quem abre pela primeira vez, nada em português no meio dele, e a troca.
import fs from "node:fs";
import { abrirNota, afirmar, dorme, noFim, rodar } from "./comum.mjs";

const INGLES = new Function(
  "return " +
    fs
      .readFileSync(
        new URL("../../Sessao-de-estudo/src/ingles.ts", import.meta.url),
        "utf8",
      )
      .replace(/^[\s\S]*?INGLES = /, ""),
)();
const pecas = (s) =>
  s
    .split(/\{\d\}/)
    .map((x) => x.trim())
    .filter((x) => x.length > 3);
/** Textos em português que não existem iguais em inglês. */
const deFora = Object.keys(INGLES).filter(
  (k) => !/\{\d/.test(k) && k.length > 3 && !Object.values(INGLES).includes(k),
);
const naTela = (n) =>
  n.ev(`const achados = new Set(), fora = e => e.closest('.ProseMirror, .biblioteca li, .biblioteca h2, .aba, .caminho, option[lang]')
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let no
  while (no = w.nextNode()) if (no.data.trim() && !['SCRIPT', 'STYLE'].includes(no.parentElement.tagName) && !fora(no.parentElement)) achados.add(no.data.trim())
  for (const e of document.querySelectorAll('[title], [aria-label], [placeholder], [data-nome]')) for (const a of ['title', 'aria-label', 'placeholder', 'data-nome']) if (e.getAttribute(a)) achados.add(e.getAttribute(a).trim())
  return [...achados]`);
const abre = (n, m) =>
  n.ev(
    `notas.menus.mudar(${JSON.stringify(m)}); await new Promise(r => setTimeout(r, 350)); return 1`,
  );

async function emIngles(n, s) {
  const lang = await n.ev("return document.documentElement.lang");
  afirmar(
    lang === "en" && !!(await n.caixa('[aria-label="New note"]')),
    "abre em inglês quando nada foi escolhido",
    lang,
  );
  const vistos = new Set(),
    olhar = async () => {
      for (const x of await naTela(n)) vistos.add(x);
    };
  await olhar();
  for (const c of ["geral", "aparencia", "barras", "editor", "atalhos"]) {
    await abre(n, { config: c });
    await olhar();
  }
  await abre(n, { config: null, busca: ">" });
  await olhar();
  await abre(n, { busca: false, lixeira: true });
  await olhar();
  await abre(n, { lixeira: false, espaco: { x: 100, y: 100 } });
  await olhar();
  await abre(n, { espaco: null });
  for (const lista of [
    { id: "ataque" },
    { parte: "Síntese" },
    { aba: 0 },
    { vazio: "lista" },
    { vazio: "abas" },
    { barra: "ferramentas" },
    { barra: "direito" },
  ]) {
    await abre(n, { lista: { ...lista, x: 60, y: 60 } });
    await olhar();
  }
  await abre(n, { lista: null });
  await n.ev(
    `document.querySelector('.painel-direito').getAttribute('aria-pressed') === 'true' || document.querySelector('.painel-direito').click(); notas.som.prepararSom('audio-lento', 0); await new Promise(r => setTimeout(r, 300)); return 1`,
  );
  await olhar();
  await noFim(n);
  await n.digitar("/");
  await dorme(250);
  await olhar();
  afirmar(
    vistos.has("Collapsible block"),
    "o menu de inserir está em inglês",
    [...vistos].slice(-20),
  );
  await n.tecla("Backspace");
  const restos = [...vistos].filter(
    (x) =>
      deFora.includes(x) ||
      Object.keys(INGLES).some(
        (k) =>
          /\{\d/.test(k) &&
          pecas(k).some(
            (p) =>
              p.length > 9 &&
              x.includes(p) &&
              !Object.values(INGLES).some((v) => v.includes(p)),
          ),
      ),
  );
  afirmar(
    !restos.length && vistos.size > 200,
    `nada em português na interface (${vistos.size} textos)`,
    restos,
  );
  await n.ev(`notas.menus.mudar({ busca: true }); return 1`);
  await dorme(200);
  await n.digitar("lixeira");
  await dorme(250);
  afirmar(
    await n.ev(
      `return document.querySelector('.busca').textContent.includes('Trash')`,
    ),
    "a busca de comandos também aceita o nome em português",
  );
  await n.tecla("Escape");
  await abre(n, { lista: { vazio: "lista", x: 60, y: 60 } });
  const icones = await n.ev(
    `const d = [...document.querySelectorAll('.menu button')].map(b => b.querySelector('svg')?.innerHTML); return [d.length, new Set(d).size]`,
  );
  afirmar(icones[1] > 5, "as opções mantêm os ícones delas", icones);
  await abre(n, { lista: null });
  const antes = await n.doc("ataque");
  await noFim(n);
  await n.digitar(" antes da troca");
  await abre(n, { config: "geral" });
  await n.ev(
    `const s = document.querySelector('select[aria-label="Language"]'); s.value = 'pt'; s.dispatchEvent(new Event('change', { bubbles: true })); return 1`,
  );
  await dorme(900);
  await n.pronto();
  afirmar(
    (await n.ev("return document.documentElement.lang")) === "pt-BR" &&
      !!(await n.caixa('[aria-label="Nova nota"]')),
    "troca para português",
  );
  afirmar(
    (await n.ev(`return document.querySelector('.secao h2')?.textContent`)) ===
      "Geral",
    "e volta para as configurações",
  );
  const depois = await n.doc("ataque");
  afirmar(
    depois.includes("antes da troca") &&
      depois !== antes &&
      JSON.stringify(s.item("ataque")).includes("antes da troca"),
    "o que se escreveu logo antes é salvo",
  );
  await n.recarregarPronto();
  afirmar(
    (await n.ev("return document.documentElement.lang")) === "pt-BR",
    "continua depois de reabrir",
  );
}
emIngles.op = { idioma: null };
await rodar({ emIngles });
