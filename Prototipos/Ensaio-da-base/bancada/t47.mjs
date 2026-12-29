// Painéis das laterais, busca que fica aberta, etiquetas, propriedades, abas fixas, layouts, prévia de links e grafo.
import { abrirNota, afirmar, dorme, noFim, rodar } from "./comum.mjs";
const js = JSON.stringify;
export const guia = async (n, id) => {
  await n.ev(`document.querySelector('[data-guia="${id}"]').click()`);
  await dorme(300);
};
const comandar = async (n, nome) => {
  await n.tecla("Control+k");
  await dorme(200);
  await n.digitar(`>${nome}`);
  await dorme(250);
  await n.tecla("Enter");
  await dorme(400);
};
const menuDe = async (n, seletor) => {
  await n.ev(
    `const b=document.querySelector(${js(seletor)}), r=b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+9,clientY:r.top+9}))`,
  );
  await dorme(200);
};
const escolher = async (n, ...nomes) => {
  for (const x of nomes) {
    await n.ev(
      `[...document.querySelectorAll('.flutuante.menu button')].findLast(b=>b.textContent===${js(x)}).click()`,
    );
    await dorme(250);
  }
};
const texto = (n, s) =>
  n.ev(`return document.querySelector(${js(s)})?.textContent ?? null`);
const nova = (n, titulo, corpo, mais = "{}") =>
  n.ev(
    `const {criar,estudo}=notas.acervo; const i=criar('nota',${js(titulo)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${js(titulo)}}]},...${js(corpo)}]},{[estudo().id]:''}); Object.assign(i,${mais}); return i.id`,
  );
const p = (...partes) => ({
  type: "paragraph",
  content: partes.map((x) =>
    typeof x === "string" ? { type: "text", text: x } : x,
  ),
});
await rodar({
  async paineis(n) {
    await abrirNota(n, "filtros");
    if (!(await n.ev(`return !!document.querySelector('.lado-direito')`))) {
      await n.tecla("Alt+p");
      await dorme(300);
    }
    afirmar(
      (await n.ev(
        `return [...document.querySelectorAll('.barra-lateral [data-guia]')].map(b=>b.dataset.guia).join()`,
      )) === "arquivos,busca,etiquetas,recentes",
      "os painéis da esquerda",
    );
    await guia(n, "recentes");
    afirmar(
      (await texto(n, ".painel-de-recentes")).startsWith("Filtros"),
      "a última aberta vem primeiro",
      await texto(n, ".painel-de-recentes"),
    );
    await menuDe(n, '[data-guia="recentes"]');
    await escolher(n, "Mover para o painel direito");
    afirmar(
      await n.ev(
        `return !!document.querySelector('.lado-direito .painel-de-recentes') && !document.querySelector('.barra-lateral [data-guia=recentes]')`,
      ),
      "um painel muda de lado e já aparece nele",
    );
    await n.foto(`fotos/paineis-${n.motor}.png`);
    await n.recarregarPronto();
    await dorme(500);
    afirmar(
      await n.ev(
        `return !!document.querySelector('.lado-direito [data-guia=recentes]')`,
      ),
      "e fica lá",
    );
    const c = async (s) =>
        n.ev(
          `const r=document.querySelector(${js(s)}).getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]`,
        ),
      a = await c("[data-guia=recentes]"),
      b = await c(".barra-lateral [data-guia=busca]");
    if (n.motor === "chromium")
      await n.arrastarHtml([
        a,
        [a[0] + 5, a[1] + 3],
        [b[0] - 8, b[1], 200],
        [b[0] - 9, b[1]],
      ]);
    else {
      await n.mover(...a);
      await n.apertar();
      for (let i = 1; i <= 8; i++) {
        await n.mover(
          a[0] + ((b[0] - 8 - a[0]) * i) / 8,
          a[1] + ((b[1] - a[1]) * i) / 8,
        );
        await dorme(40);
      }
      await dorme(150);
      await n.largar();
    }
    await dorme(400);
    afirmar(
      (await n.ev(
        `return [...document.querySelectorAll('.barra-lateral [data-guia]')].map(b=>b.dataset.guia).join()`,
      )) === "arquivos,recentes,busca,etiquetas",
      "arrastar também leva",
      await n.ev(
        `return [...document.querySelectorAll('[data-guia]')].map(b=>b.dataset.guia).join()`,
      ),
    );
  },
  async busca(n) {
    await nova(n, "Aula de canto", [
      p("Aquecimento com #técnica/apoio e #música"),
    ]);
    await nova(
      n,
      "Lista de compras",
      [p("Cabos e #música")],
      `{propriedades:{situação:'feito',nota:8}}`,
    );
    await dorme(600);
    await n.tecla("Control+Shift+f");
    await dorme(400);
    afirmar(
      await n.ev(
        `return document.activeElement?.closest('.painel-de-busca')!=null`,
      ),
      "Ctrl+Shift+F leva ao campo",
    );
    const achar = async (q) => {
      await n.ev(
        `const c=document.querySelector('.painel-de-busca input'); c.focus(); c.select()`,
      );
      await n.digitar(q);
      await dorme(350);
      return n.ev(
        `return [...document.querySelectorAll('.resultados h3 .nome')].map(b=>b.textContent).sort().join('|')`,
      );
    };
    afirmar(
      (await achar("#música")) === "Aula de canto|Lista de compras",
      "por etiqueta",
    );
    afirmar(
      (await achar("#música -cabos")) === "Aula de canto",
      "sem uma palavra",
    );
    afirmar(
      (await achar("#técnica")) === "Aula de canto",
      "a etiqueta de fora acha a de dentro",
    );
    afirmar(
      (await achar("[situação:feito]")) === "Lista de compras" &&
        (await achar("[nota:>7]")) === "Lista de compras" &&
        (await achar("[nota:>9]")) === "",
      "por propriedade",
    );
    afirmar((await achar('"com #técnica"')) === "Aula de canto", "frase exata");
    afirmar(
      (await achar("titulo:compras OU titulo:canto")) ===
        "Aula de canto|Lista de compras",
      "uma ou outra",
    );
    await n.ev(`document.querySelector('.resultados .nome').click()`);
    await dorme(400);
    afirmar(
      (await n.ev(
        `return document.querySelector('.painel-de-busca input').value`,
      )) === "titulo:compras OU titulo:canto",
      "abrir um resultado não fecha a busca",
    );
    await guia(n, "etiquetas");
    const e = await n.ev(
      `return [...document.querySelectorAll('.painel-de-etiquetas .nome')].map(b=>b.textContent).join()`,
    );
    afirmar(
      e === "#música2,#técnica1,#apoio1",
      "as etiquetas, com quantas notas",
      e,
    );
    await n.foto(`fotos/etiquetas-${n.motor}.png`);
    await n.ev(`document.querySelector('.painel-de-etiquetas .nome').click()`);
    await dorme(400);
    afirmar(
      (await n.ev(
        `return document.querySelector('.painel-de-busca input').value`,
      )) === "#música",
      "clicar numa busca por ela",
    );
  },
  async propriedades(n) {
    await abrirNota(n, "filtros");
    if (!(await n.ev(`return !!document.querySelector('.lado-direito')`))) {
      await n.tecla("Alt+p");
      await dorme(300);
    }
    const alterada = await n.ev(
        `return notas.acervo.itens.get('filtros').alterado`,
      ),
      props = () =>
        n.ev(
          `return JSON.stringify(notas.acervo.itens.get('filtros').propriedades ?? null)`,
        );
    await n.ev(`document.querySelector('.propriedades .adicionar').click()`);
    await dorme(200);
    await n.digitar("artista");
    await n.tecla("Enter");
    await dorme(250);
    await n.digitar("Björk");
    await n.tecla("Enter");
    await dorme(250);
    afirmar(
      (await props()) === '{"artista":"Björk"}',
      "nome, Enter, valor, Enter",
      await props(),
    );
    await n.ev(`document.querySelector('.propriedades .adicionar').click()`);
    await dorme(200);
    await n.digitar("etiquetas");
    await n.tecla("Enter");
    await dorme(250);
    await n.digitar("som, voz");
    await n.tecla("Enter");
    await dorme(300);
    afirmar(
      (await props()) === '{"artista":"Björk","etiquetas":["som","voz"]}',
      "etiquetas já nascem como lista",
      await props(),
    );
    await n.foto(`fotos/propriedades-${n.motor}.png`);
    await n.ev(`document.activeElement?.blur()`);
    await n.ev(`document.querySelector('.varios-valores').click()`);
    afirmar(
      await n.ev(
        `return document.activeElement.matches('.varios-valores input') && document.activeElement.offsetWidth >= 60`,
      ),
      "clicar na linha das etiquetas abre a digitação",
    );
    afirmar(
      (await n.ev(`return notas.acervo.itens.get('filtros').alterado`)) ===
        alterada,
      "não contam como mudança no texto",
    );
    await n.ev(`document.activeElement?.blur()`);
    await n.tecla("Control+z");
    await dorme(250);
    afirmar(
      (await props()) === '{"artista":"Björk","etiquetas":["som"]}',
      "Ctrl+Z desfaz",
      await props(),
    );
  },
  async ligacoes(n) {
    const a = await nova(n, "Acorde diminuto", [p("Tensão.")]),
      b = await nova(n, "Harmonia", [p("Um acorde diminuto pede resolução.")]);
    await dorme(500);
    await abrirNota(n, a);
    if (!(await n.ev(`return !!document.querySelector('.lado-direito')`))) {
      await n.tecla("Alt+p");
      await dorme(300);
    }
    await n.ev(`document.querySelector('.detalhes h2 .abre').click()`);
    await dorme(300);
    afirmar(
      (await texto(n, ".detalhes .mencao")) === "Harmonia",
      "acha a menção",
    );
    await n.ev(`document.querySelector('.ligar-mencao').click()`);
    await dorme(600);
    const conteudo = () =>
      n.ev(`return JSON.stringify(notas.acervo.itens.get(${js(b)}).conteudo)`);
    afirmar(
      (await conteudo()).includes(`"texto":"acorde diminuto"`) &&
        (await n.ev(
          `return [...document.querySelectorAll('.detalhes h2')].some(h=>h.textContent==='Backlinks')`,
        )),
      "vira link com o texto como estava, e a nota passa a backlink",
      await conteudo(),
    );
    afirmar(
      /1 backlink/.test(await texto(n, ".status")),
      "a barra de status conta",
      await texto(n, ".status"),
    );
    await n.ev(`document.activeElement?.blur()`);
    await n.tecla("Control+z");
    await dorme(500);
    afirmar(
      !(await conteudo()).includes("vinculo") &&
        (await conteudo()).includes("Um acorde diminuto pede"),
      "Ctrl+Z devolve o texto",
      await conteudo(),
    );
    await n.tecla("Control+Shift+z");
    await dorme(400);
    await abrirNota(n, b);
    await dorme(300);
    const r = await n.caixa(".paginas .vinculo");
    await n.mover(r.x + 5, r.y + 5);
    await n.mover(r.x + 8, r.y + 6);
    await dorme(900);
    afirmar(
      (await texto(n, ".previa-do-link"))?.includes("Tensão"),
      "parar o mouse no link mostra a nota",
      await texto(n, ".previa-do-link"),
    );
    await n.foto(`fotos/previa-${n.motor}.png`);
    await n.mover(r.x + 5, r.y - 60);
    await dorme(500);
    afirmar((await texto(n, ".previa-do-link")) === null, "e sair a fecha");
  },
  async abas(n) {
    await abrirNota(n, "filtros");
    await n.tecla("Control+t");
    await dorme(300);
    await abrirNota(n, "lfo");
    await dorme(200);
    await menuDe(n, ".aba.atual");
    await escolher(n, "Fixar aba");
    afirmar(
      (await n.ev(`return document.querySelectorAll('.aba').length`)) === 2 &&
        !!(await n.ev(`return !!document.querySelector('.aba.atual.fixa')`)),
      "fixa a aba",
    );
    await abrirNota(n, "osciladores");
    afirmar(
      (await n.ev(`return document.querySelectorAll('.aba').length`)) === 3 &&
        !!(await texto(n, ".aba.fixa")).includes("LFO"),
      "outra nota abre em nova aba",
      await texto(n, ".abas"),
    );
    await n.ev(`document.querySelector('.aba.fixa > button').click()`);
    await dorme(200);
    await n.tecla("Control+w");
    await dorme(300);
    afirmar(
      (await n.ev(`return document.querySelectorAll('.aba').length`)) === 3,
      "e ela não se fecha",
    );
    await n.ev(`document.querySelectorAll('.aba')[0].firstChild.click()`);
    await dorme(200);
    await abrirNota(n, "lfo", "lado");
    await n.ev(`notas.acervo.mudarEstudo({abertas:['filtros','lfo'],ativa:0})`);
    await dorme(400);
    await menuDe(n, ".aba.atual");
    await escolher(n, "Empilhar páginas");
    const alturas = await n.ev(
      `return [...document.querySelectorAll('.painel')].map(p=>Math.round(p.getBoundingClientRect().top))`,
    );
    afirmar(
      alturas.length === 2 && alturas[1] > alturas[0] + 200,
      "as páginas ficam uma embaixo da outra",
      alturas,
    );
    await n.foto(`fotos/empilhadas-${n.motor}.png`);
  },
  async layouts(n) {
    await abrirNota(n, "filtros");
    await comandar(n, "Gerenciar layouts");
    await n.digitar("Estudo");
    await n.tecla("Enter");
    await dorme(300);
    await abrirNota(n, "lfo");
    await n.tecla("Control+t");
    await dorme(200);
    await n.ev(
      `document.querySelector('.barra-lateral') && document.querySelector('.atividades button').click()`,
    );
    await dorme(300);
    const sem = await n.ev(`return !document.querySelector('.barra-lateral')`);
    await comandar(n, "Abrir o layout Estudo");
    afirmar(
      sem &&
        (await n.ev(
          `return !!document.querySelector('.barra-lateral') && document.querySelectorAll('.aba').length===1 && document.querySelector('.aba').textContent.includes('Filtros')`,
        )),
      "volta às abas e aos painéis de antes",
      await texto(n, ".abas"),
    );
  },
  async grafo(n) {
    await abrirNota(n, "filtros");
    await comandar(n, "Abrir o grafo");
    await dorme(900);
    await n.foto(`fotos/grafo-${n.motor}.png`);
    const pinta = await n.ev(
      `const c=document.querySelector('.grafo-grande canvas'), g=c.getContext('2d'), d=g.getImageData(0,0,c.width,c.height).data; let k=0; for(let i=3;i<d.length;i+=4) if(d[i]) k++; return k`,
    );
    afirmar(pinta > 300, "desenha as notas", pinta);
    await n.tecla("Escape");
    await dorme(200);
    afirmar(
      await n.ev(`return !document.querySelector('.grafo-grande')`),
      "Esc fecha",
    );
  },
});
