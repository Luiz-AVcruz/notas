// Copiar o link de uma nota, mostrá-la na barra lateral, dar ícones e ordenar uma pasta só.
import {
  abrirNota,
  afirmar,
  desdobrar,
  dorme,
  noFim,
  rodar,
} from "./comum.mjs";
const js = JSON.stringify;
/** Botão direito numa linha da barra lateral, de nota ou de pasta. */
const direito = async (
  n,
  nome,
  onde = ".biblioteca li > button:first-child, .biblioteca h2 > button:first-child",
) => {
  await n.ev(
    `const b=[...document.querySelectorAll(${js(onde)})].find(x=>(x.querySelector(':scope > span')??x).textContent.startsWith(${js(nome)})), r=b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+9,clientY:r.top+9}))`,
  );
  await dorme(200);
  return n.ev(
    `return [...document.querySelectorAll('.flutuante.menu > button, .flutuante.menu > .com-submenu > button')].map(b=>b.textContent)`,
  );
};
const escolher = async (n, ...nomes) => {
  for (const x of nomes) {
    await n.ev(
      `[...document.querySelectorAll('.flutuante.menu button')].findLast(b=>b.textContent===${js(x)}||b.getAttribute('aria-label')===${js(x)}).click()`,
    );
    await dorme(200);
  }
  await dorme(250);
};
/** Com o mouse: o WebKit só deixa copiar depois de um clique de verdade. */
const clicarEm = async (n, nome) => {
  const [x, y] = await n.ev(
    `const r=[...document.querySelectorAll('.flutuante.menu button')].findLast(b=>b.textContent===${js(nome)}).getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]`,
  );
  await n.clicar(x, y);
  await dorme(450);
};
const naPasta = (n, p) =>
  n.ev(
    `return [...document.querySelectorAll('.biblioteca section[data-parte="${p}"] li > button:first-child > span')].map(x=>x.textContent).join()`,
  );
const desenho = (n, seletor) =>
  n.ev(`return document.querySelector(${js(seletor)})?.innerHTML`);
const desfazer = async (n) => {
  await n.ev(`document.activeElement?.blur()`);
  await n.tecla("Control+z");
  await dorme(300);
};
await rodar({
  async link(n) {
    const m = await direito(n, "Osciladores");
    afirmar(
      m.includes("Copiar") &&
        !m.includes("Mostrar na barra lateral") &&
        m.length <= 14,
      "copiar fica num submenu, e mostrar na barra não aparece nela mesma",
      m,
    );
    await clicarEm(n, "Copiar");
    await clicarEm(n, "Link da nota");
    const aviso = await n.ev(
      `return document.querySelector('.avisos')?.textContent`,
    );
    afirmar(/Link copiado/.test(aviso ?? ""), "avisa que copiou", aviso);
    await abrirNota(n, "lfo");
    await noFim(n);
    await n.digitar("ver ");
    await n.tecla("Control+v");
    await dorme(500);
    afirmar(
      /"id":"osciladores"|vinculo/.test(
        await n.ev(
          `return JSON.stringify(notas.foco.ler().editor.vista.state.doc.toJSON())`,
        ),
      ) &&
        (await n.ev(
          `return [...document.querySelectorAll('.paginas .vinculo')].some(v=>v.textContent==='Osciladores')`,
        )),
      "colado numa nota, é um link para ela",
      await n.doc(),
    );
    await n.tecla("Control+k");
    await dorme(300);
    await n.tecla("Control+v");
    await dorme(300);
    const fora = await n.ev(
      `return document.querySelector('.busca input').value`,
    );
    afirmar(fora === "Osciladores", "e fora de uma nota é o título", fora);
  },
  async mostrar(n) {
    await n.ev(`document.querySelector('[aria-label="Início"]').click()`);
    await dorme(600);
    await n.ev(
      `const e=notas.acervo.estudo(); notas.acervo.mudarEstudo({desdobradas:{...e.desdobradas,'Síntese':false}})`,
    );
    await dorme(200);
    afirmar((await naPasta(n, "Síntese")) === "", "com a pasta fechada");
    const abrir = async () => {
      await n.ev(
        `const l=[...document.querySelectorAll('.paginas .cartoes li')].find(l=>l.querySelector('.legenda strong').textContent==='Filtros'), b=l.firstChild, r=b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+9,clientY:r.top+9}))`,
      );
      await dorme(200);
      await escolher(n, "Mostrar na barra lateral");
    };
    await abrir();
    afirmar(
      (await naPasta(n, "Síntese")).includes("Filtros") &&
        (await n.ev(
          `return !!document.querySelector('.biblioteca li.chegou[data-item="filtros"]')`,
        )),
      "abre a pasta em que a nota está e a destaca",
      await naPasta(n, "Síntese"),
    );
    await n.ev(
      `if(document.querySelector('.biblioteca')) document.querySelector('[aria-label*="ocultar a barra lateral"], [title*="ocultar a barra lateral"]')?.click()`,
    );
    await dorme(300);
    const sem = await n.ev(`return !document.querySelector('.biblioteca')`);
    await abrir();
    afirmar(
      sem &&
        (await n.ev(
          `return !!document.querySelector('.biblioteca li[data-item="filtros"]')`,
        )),
      "e traz a barra de volta, se estiver oculta",
      sem,
    );
  },
  async icones(n, s) {
    await abrirNota(n, "filtros");
    const alterada = await n.ev(
      `return notas.acervo.itens.get('filtros').alterado`,
    );
    await direito(n, "Filtros");
    await escolher(n, "Ícone");
    await n.foto(`fotos/icones-${n.motor}.png`);
    await escolher(n, "Fones");
    const linha = '.biblioteca li[data-item="filtros"] > button > svg',
      fones = await desenho(n, linha);
    afirmar(
      !!fones &&
        (await desenho(n, ".aba.atual svg")) === fones &&
        (await desenho(n, ".caminho > svg:nth-last-of-type(1)")) === fones,
      "o ícone vale na barra, na aba e no alto da nota",
      [fones?.length, (await desenho(n, ".aba.atual svg"))?.length],
    );
    afirmar(
      (await n.ev(`return notas.acervo.itens.get('filtros').alterado`)) ===
        alterada,
      "e não conta como alteração da nota",
    );
    await desfazer(n);
    afirmar(!(await desenho(n, linha)), "Ctrl+Z tira");
    await n.tecla("Control+Shift+z");
    await dorme(300);
    await direito(n, "Filtros");
    await escolher(n, "Duplicar");
    afirmar(
      (await desenho(n, ".biblioteca li.ativa > button > svg")) === fones &&
        (await n.ev(
          `return document.querySelector('.biblioteca li.ativa').textContent.startsWith('Filtros (cópia)')`,
        )),
      "a cópia leva o ícone",
    );
    // Pelo teclado: do menu à grade, uma linha para baixo e de volta.
    await direito(n, "Filtros (cópia)");
    const rotulo = () =>
      n.ev(
        `return document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent`,
      );
    for (let i = 0; i < 12 && (await rotulo()) !== "Ícone"; i++)
      await n.tecla("ArrowDown");
    const passos = [await rotulo()];
    for (const k of [
      "ArrowRight",
      "ArrowDown",
      "ArrowRight",
      "ArrowUp",
      "ArrowLeft",
      "ArrowLeft",
      "ArrowDown",
    ]) {
      await n.tecla(k);
      await dorme(80);
      passos.push(await rotulo());
    }
    afirmar(
      passos.join() ===
        "Ícone,Padrão,Código,Terminal,Livro,Padrão,Ícone,Espaço",
      "as setas andam na grade e voltam ao menu",
      passos,
    );
    await n.tecla("Escape");
    await dorme(200);
    const pasta =
        '.biblioteca section[data-parte="Síntese"] > h2 svg:nth-of-type(2)',
      comum = await desenho(n, pasta);
    await direito(n, "Síntese");
    await escolher(n, "Cor e ícone", "Onda");
    const onda = await desenho(n, pasta);
    afirmar(onda !== comum, "uma pasta também tem ícone");
    await n.ev(
      `const b=[...document.querySelectorAll('.biblioteca h2 > button')].find(b=>b.textContent.startsWith('Síntese')); b.focus()`,
    );
    await n.tecla("F2");
    await dorme(150);
    await n.digitar("Som");
    await n.tecla("Enter");
    await dorme(400);
    afirmar(
      (await desenho(n, pasta.replace("Síntese", "Som"))) === onda,
      "que acompanha o novo nome",
    );
    await dorme(1200);
    await n.recarregarPronto();
    await dorme(400);
    afirmar(
      (await desenho(n, linha)) === fones &&
        (await desenho(n, pasta.replace("Síntese", "Som"))) === onda,
      "e tudo fica guardado",
    );
    await direito(n, "Som");
    await escolher(n, "Cor e ícone", "Padrão");
    afirmar(
      (await desenho(n, pasta.replace("Síntese", "Som"))) === comum,
      "Padrão volta ao comum",
    );
  },
  async ordem(n) {
    await desdobrar(n);
    await n.ev(
      `const {criar,notaVazia,estudo}=notas.acervo; for (const t of ['Zinco','Bário']) { criar('nota',t,notaVazia(t),{[estudo().id]:'Mixagem'}); await new Promise(r=>setTimeout(r,20)) }`,
    );
    await dorme(300);
    const [s0, m0] = [await naPasta(n, "Síntese"), await naPasta(n, "Mixagem")];
    afirmar(
      m0 === "Bário,Compressor na caixa,Zinco",
      "começa pela ordem geral",
      m0,
    );
    await direito(n, "Mixagem");
    await escolher(n, "Ordenar por", "Data de criação");
    afirmar(
      (await naPasta(n, "Mixagem")) === "Bário,Zinco,Compressor na caixa" &&
        (await naPasta(n, "Síntese")) === s0,
      "só esta pasta muda",
      await naPasta(n, "Mixagem"),
    );
    await n.ev(`notas.acervo.mudarEstudo({manual:true})`);
    await dorme(200);
    afirmar(
      (await naPasta(n, "Mixagem")) === "Bário,Zinco,Compressor na caixa",
      "e não segue a ordem geral quando ela muda",
    );
    await n.ev(`notas.acervo.mudarEstudo({manual:false})`);
    await dorme(200);
    await desfazer(n);
    afirmar(
      (await naPasta(n, "Mixagem")) === m0,
      "Ctrl+Z desfaz",
      await naPasta(n, "Mixagem"),
    );
    await direito(n, "Mixagem");
    await escolher(n, "Ordenar por", "Manual");
    afirmar(
      (await naPasta(n, "Mixagem")) === m0,
      "manual parte do que está na tela",
    );
    const p = (t, dy) =>
        n.ev(
          `const r=[...document.querySelectorAll('.biblioteca li')].find(l=>l.textContent.startsWith(${js(t)})).getBoundingClientRect(); return [r.left+40, r.top+r.height*${dy}]`,
        ),
      a = await p("Zinco", 0.5),
      b = await p("Bário", 0.15);
    if (n.motor === "chromium")
      await n.arrastarHtml([
        a,
        [a[0] + 4, a[1] - 8],
        [...b, 300],
        [b[0] + 1, b[1]],
      ]);
    else {
      await n.mover(...a);
      await n.apertar();
      for (let i = 1; i <= 8; i++) {
        await n.mover(
          a[0] + ((b[0] - a[0]) * i) / 8,
          a[1] + ((b[1] - a[1]) * i) / 8,
        );
        await dorme(40);
      }
      await dorme(200);
      await n.largar();
    }
    await dorme(500);
    afirmar(
      (await naPasta(n, "Mixagem")) === "Zinco,Bário,Compressor na caixa" &&
        (await n.ev(`return !notas.acervo.estudo().manual`)) &&
        (await naPasta(n, "Síntese")) === s0,
      "arrastar nela muda só a ordem dela",
      [
        await naPasta(n, "Mixagem"),
        await n.ev(`return notas.acervo.estudo().manual ?? null`),
      ],
    );
    await direito(n, "Mixagem");
    await escolher(n, "Ordenar por");
    const marcada = await n.ev(
      `return document.querySelector('.submenu [aria-checked=true]')?.textContent`,
    );
    afirmar(marcada === "Manual", "o menu mostra a que vale", marcada);
    await escolher(n, "Igual à barra lateral");
    afirmar(
      (await naPasta(n, "Mixagem")) === m0,
      "e volta a seguir a barra lateral",
    );
  },
});
