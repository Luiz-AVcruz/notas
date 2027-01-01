// Mexer nos blocos da nota: recolher, mover itens e grupos, transformar e destacar. Nada se perde, e nada fica escondido sem aviso.
import { afirmar, dorme, rodar } from "./comum.mjs";
const x = (t) => (t ? [{ type: "text", text: t }] : []),
  p = (t) => ({ type: "paragraph", content: x(t) }),
  h = (t, level = 2, mais = {}) => ({
    type: "heading",
    attrs: { level, ...mais },
    content: x(t),
  });
const li = (t, ...m) => ({ type: "list_item", content: [p(t), ...m] }),
  ul = (...content) => ({ type: "bullet_list", content }),
  tarefa = (t, feito = false) => ({
    type: "list_item",
    attrs: { feito },
    content: [p(t)],
  });
const nota = async (n, ...blocos) => {
  const id = await n.ev(
    `const i=notas.acervo.criar('nota','Teste',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Teste'}]},...${JSON.stringify(blocos)}]}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); return i.id`,
  );
  await dorme(400);
  await n.ev(
    `const e=[...notas.paginas].find(p=>p.raiz?.id==='${id}').raiz; e.vista.focus(); notas.foco.mudar({editor:e}); return 1`,
  );
  return id;
};
/** Só o que se vê, bloco por bloco. */
const vista = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.paginas .ProseMirror :is(p,h2,h3,h4,pre)')].filter(e=>e.offsetHeight && e.textContent).map(e=>e.textContent).join('|')`,
  );
const no = async (n, t, tecla = "End") => {
  const c = await n.ondeTexto(t);
  await n.clicar(c.cx, c.cy);
  await n.tecla(tecla);
};
const alca = async (n, t) => {
  // Um bloco que acabou de mudar de lugar ainda aparece no antigo enquanto desliza.
  await n.ev(
    `const m=()=>document.querySelector('.paginas').getAnimations({subtree:true}).filter(a=>!(a instanceof CSSTransition)&&a.effect.getTiming().iterations!==Infinity); for(let i=0;i<40&&m().length;i++) await new Promise(r=>setTimeout(r,50)); return 1`,
  );
  const c = await n.ondeTexto(t);
  await n.mover(c.x + 6, c.cy + 1);
  await n.mover(c.x + 8, c.cy);
  // Com a máquina ocupada, a alça demora a sair do bloco anterior.
  let a;
  for (let i = 0; i < 25; i++) {
    await dorme(120);
    a = await n.caixa(".alca:not([hidden])");
    if (a && Math.abs(a.cy - c.cy) < c.h) break;
  }
  return [a.cx, a.cy];
};
const seta = async (n, t) => {
  const c = await n.ev(
    `const e=[...document.querySelectorAll('.recolhe:is(h2,h3,h4), .recolhe > p:first-child')].find(e=>e.textContent===${JSON.stringify(t)}); if(!e) return null; const r=e.getBoundingClientRect(), i=e.tagName==='P', z=r.width/e.offsetWidth; return [r.left-(i?35:13)*z, r.top+parseFloat(getComputedStyle(e).lineHeight)*z/2]`,
  );
  if (!c) return false;
  await n.clicar(...c);
  await dorme(280);
  return true;
};
const levar = async (n, de, ate) => {
  if (n.motor === "chromium") {
    await n.arrastarHtml([
      de,
      [(de[0] + ate[0]) / 2, (de[1] + ate[1]) / 2],
      [...ate, 120],
      [ate[0] + 1, ate[1]],
    ]);
    await dorme(400);
    return;
  }
  await n.mover(...de);
  await n.apertar();
  for (let i = 1; i <= 12; i++) {
    await n.mover(
      de[0] + ((ate[0] - de[0]) * i) / 12,
      de[1] + ((ate[1] - de[1]) * i) / 12,
    );
    await dorme(25);
  }
  await dorme(200);
  await n.largar();
  await dorme(450);
};
const beira = async (n, t, onde, dx = 4) => {
  const c = await n.ondeTexto(t);
  return [c.x + dx, onde === "cima" ? c.y + 3 : c.y + c.h - 3];
};
const escolher = (n, a, b) =>
  n.ev(
    `const v=notas.foco.ler().editor.vista, T=v.state.selection.constructor; let i,f; v.state.doc.descendants((x,q)=>{ if(x.isText){ if(x.text===${JSON.stringify(a)}) i=q; if(x.text===${JSON.stringify(b)}) f=q+x.nodeSize } }); v.focus(); v.dispatch(v.state.tr.setSelection(T.create(v.state.doc,i,f))); await new Promise(r=>setTimeout(r,60)); return 1`,
  );
const opcao = async (n, t, ...nomes) => {
  const a = await alca(n, t);
  await n.clicar(...a);
  await dorme(120);
  for (const nome of nomes) {
    const ok = await n.ev(
      `const b=[...document.querySelectorAll('.menu button')].find(b=>b.textContent===${JSON.stringify(nome)}); if(!b) return false; b.click(); await new Promise(r=>setTimeout(r,120)); return true`,
    );
    if (!ok) return false;
  }
  await dorme(250);
  return true;
};

await rodar({
  async recolherTitulos(n, s) {
    const id = await nota(
      n,
      p("antes"),
      h("Um", 1),
      p("a"),
      h("Dentro", 2),
      p("b"),
      h("Dois", 1),
      p("c"),
      p(),
    );
    await seta(n, "Um");
    afirmar(
      (await vista(n)) === "antes|Um|Dois|c",
      "a setinha recolhe a seção até o próximo título do mesmo nível",
      await vista(n),
    );
    await no(n, "Um");
    await n.tecla("ArrowDown");
    afirmar(
      (await vista(n)) === "antes|Um|Dois|c",
      "a seta para baixo passa por fora",
      await vista(n),
    );
    await n.digitar("X");
    afirmar(
      /Dois/.test((await vista(n)).replace("X", "")) &&
        (await vista(n)).includes("X"),
      "e escreve no que se vê",
      await vista(n),
    );
    await n.tecla("Control+z");
    await dorme(1600);
    afirmar(
      JSON.stringify(s.item(id).conteudo).includes('"fechado":true'),
      "fica guardado",
    );
    await n.recarregarPronto();
    await dorme(500);
    afirmar(
      (await vista(n)) === "antes|Um|Dois|c",
      "e continua assim ao abrir de novo",
      await vista(n),
    );
    await no(n, "Um");
    await n.tecla("Enter");
    await n.digitar("novo");
    afirmar(
      (await vista(n)).startsWith("antes|Um|novo|a|Dentro|b"),
      "Enter no título fechado abre antes de escrever",
      await vista(n),
    );
    await n.tecla("Control+z");
    await n.tecla("Control+z");
    await no(n, "Um");
    await n.tecla("Control+Enter");
    await dorme(250);
    afirmar(
      (await vista(n)) === "antes|Um|Dois|c",
      "Ctrl+Enter também recolhe",
      await vista(n),
    );
    await no(n, "Dois", "Home");
    await n.tecla("Backspace");
    await n.tecla("Backspace");
    const d = await n.doc();
    afirmar(
      ["a", "Dentro", "b", "Dois", "c"].every((t) => d.includes(t)),
      "Backspace depois da seção fechada não apaga nada",
      d,
    );
    await nota(n, h("Só", 2), h("Outro", 2), p("fim"));
    afirmar(
      !(await seta(n, "Só")) && (await seta(n, "Outro")),
      "título sem nada embaixo não tem setinha",
    );
  },
  async recolherItens(n) {
    await nota(
      n,
      ul(li("mãe", ul(li("filho"), li("outro"))), tarefa("tarefa")),
      p("fim"),
    );
    const cheio = await n.doc();
    await seta(n, "mãe");
    afirmar(
      (await vista(n)) === "mãe|tarefa|fim",
      "o item recolhe o que tem embaixo",
      await vista(n),
    );
    await no(n, "mãe");
    await n.tecla("Delete");
    afirmar(
      (await vista(n)) === "mãe|filho|outro|tarefa|fim" &&
        (await n.doc()) === cheio,
      "Delete no fim dele abre em vez de puxar o que não se vê",
      await vista(n),
    );
    await seta(n, "mãe");
    await seta(n, "mãe");
    afirmar(
      (await vista(n)) === "mãe|filho|outro|tarefa|fim",
      "e a setinha abre de novo",
      await vista(n),
    );
    const c = await n.ev(
      `const r=document.querySelector('li[data-feito]').getBoundingClientRect(); return [r.left-16, r.top+13]`,
    );
    await n.clicar(...c);
    await dorme(100);
    afirmar(
      (await n.ev(
        `return document.querySelector('li[data-feito]').dataset.feito`,
      )) === "true",
      "a caixinha da tarefa continua marcando",
    );
  },
  async recolherNotaIncorporada(n) {
    const dentro = await n.ev(
      `return notas.acervo.criar('nota','De dentro',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'De dentro'}]},{type:'paragraph',content:[{type:'text',text:'corpo dela'}]}]}).id`,
    );
    await nota(
      n,
      p("antes"),
      { type: "material", attrs: { id: dentro } },
      p("depois"),
    );
    await dorme(300);
    const virar = async () => {
      const m = await n.caixa(".incorporada");
      await n.mover(m.x + 30, m.y + 12);
      await dorme(200);
      const c = await n.caixa(".abrir-nota");
      await n.clicar(c.cx, c.cy);
      await dorme(350);
    };
    const ve = () =>
      n.ev(
        `const i=document.querySelector('.incorporada'); return [i.innerText.includes('De dentro'), i.innerText.includes('corpo dela')].join()`,
      );
    await virar();
    afirmar(
      (await ve()) === "true,false",
      "a nota incorporada recolhe e deixa o título",
      await ve(),
    );
    await virar();
    afirmar((await ve()) === "true,true", "e abre de novo", await ve());
  },
  async moverItens(n) {
    await nota(
      n,
      p("texto"),
      ul(li("um"), li("dois", ul(li("neto"))), li("três")),
      p("fim"),
    );
    const cheio = await n.doc();
    await levar(n, await alca(n, "três"), await beira(n, "um", "cima"));
    let d = await n.doc();
    afirmar(
      /bullet_list\(list_item\(paragraph\("três"\)\) list_item\(paragraph\("um"\)\)/.test(
        d,
      ),
      "um item sobe sozinho",
      d,
    );
    await n.tecla("Control+z");
    afirmar((await n.doc()) === cheio, "Ctrl+Z devolve", await n.doc());
    await levar(n, await alca(n, "dois"), await beira(n, "três", "baixo"));
    d = await n.doc();
    afirmar(
      /"um"\)\) list_item\(paragraph\("três"\)\) list_item\(paragraph\("dois"\) bullet_list\(list_item\(paragraph\("neto"/.test(
        d,
      ),
      "e leva o que tem embaixo",
      d,
    );
    await n.tecla("Control+z");
    await levar(n, await alca(n, "neto"), await beira(n, "um", "cima"));
    d = await n.doc();
    afirmar(
      /bullet_list\(list_item\(paragraph\("neto"\)\) list_item\(paragraph\("um"\)\) list_item\(paragraph\("dois"\)\)/.test(
        d,
      ),
      "um item de dentro sai, sem deixar lista vazia",
      d,
    );
    await n.tecla("Control+z");
    await levar(n, await alca(n, "três"), await beira(n, "um", "baixo", 120));
    d = await n.doc();
    afirmar(
      /list_item\(paragraph\("um"\) bullet_list\(list_item\(paragraph\("três"\)\)\)\)/.test(
        d,
      ),
      "mais à direita, entra no item de cima",
      d,
    );
    await n.tecla("Control+z");
    await levar(n, await alca(n, "um"), await beira(n, "fim", "baixo"));
    d = await n.doc();
    afirmar(
      /paragraph\("fim"\) bullet_list\(list_item\(paragraph\("um"\)\)\)/.test(
        d,
      ),
      "fora da lista, leva o marcador",
      d,
    );
    await n.tecla("Control+z");
    await levar(n, await alca(n, "texto"), await beira(n, "três", "cima"));
    d = await n.doc();
    afirmar(
      /list_item\(paragraph\("texto"\)\) list_item\(paragraph\("três"\)\)/.test(
        d,
      ),
      "e um texto solto na lista vira item",
      d,
    );
    await n.tecla("Control+z");
    await levar(n, await alca(n, "dois"), await beira(n, "neto", "baixo"));
    afirmar((await n.doc()) === cheio, "nada entra em si mesmo", await n.doc());
  },
  async moverGrupos(n) {
    await nota(n, p("alfa"), p("beta"), p("gama"), p("delta"), p("zinco"));
    const cheio = await n.doc();
    await escolher(n, "beta", "gama");
    await levar(n, await alca(n, "gama"), await beira(n, "zinco", "baixo"));
    let d = await n.doc();
    afirmar(
      /"alfa"\) paragraph\("delta"\) paragraph\("zinco"\) paragraph\("beta"\) paragraph\("gama"\)/.test(
        d,
      ),
      "a alça leva os blocos escolhidos juntos",
      d,
    );
    await n.tecla("Control+z");
    afirmar((await n.doc()) === cheio, "num passo só");
    await escolher(n, "beta", "gama");
    await levar(n, await alca(n, "zinco"), await beira(n, "alfa", "cima"));
    d = await n.doc();
    afirmar(
      /"Teste"\) paragraph\("zinco"\) paragraph\("alfa"\) paragraph\("beta"\)/.test(
        d,
      ),
      "fora da escolha, a alça leva só o bloco dela",
      d,
    );
    await n.tecla("Control+z");
    await escolher(n, "beta", "gama");
    await n.tecla("Alt+ArrowDown");
    await n.tecla("Alt+ArrowDown");
    d = await n.doc();
    afirmar(
      /"alfa"\) paragraph\("delta"\) paragraph\("zinco"\) paragraph\("beta"\) paragraph\("gama"\)/.test(
        d,
      ),
      "Alt+↓ move o grupo",
      d,
    );
    await n.tecla("Alt+ArrowUp");
    await n.tecla("Alt+ArrowUp");
    afirmar(
      (await n.doc()).startsWith(cheio.slice(0, -1)),
      "e Alt+↑ volta",
      await n.doc(),
    );
    await escolher(n, "beta", "gama");
    afirmar(await opcao(n, "beta", "Duplicar"), "duplicar");
    d = await n.doc();
    afirmar(
      /"beta"\) paragraph\("gama"\) paragraph\("beta"\) paragraph\("gama"\) paragraph\("delta"\)/.test(
        d,
      ),
      "duplica o grupo",
      d,
    );
    await n.tecla("Control+z");
    await escolher(n, "beta", "gama");
    afirmar(await opcao(n, "beta", "Excluir 2 blocos"), "excluir");
    d = await n.doc();
    afirmar(/"alfa"\) paragraph\("delta"\)/.test(d), "exclui o grupo", d);
    await n.tecla("Control+z");
    await escolher(n, "beta", "gama");
    afirmar(await opcao(n, "beta", "Extrair para nova nota"), "extrair");
    d = await n.doc();
    afirmar(
      /"alfa"\) material#\S+ paragraph\("delta"\)/.test(d),
      "extrai o grupo para uma nota",
      d,
    );
  },
  async moverSecao(n) {
    await nota(n, h("Um", 1), p("a"), h("Dois", 1), p("b"), p("fim"));
    const cheio = await n.doc();
    await seta(n, "Um");
    await levar(n, await alca(n, "Um"), await beira(n, "fim", "baixo"));
    let d = await n.doc();
    afirmar(
      /"fim"\) heading1?\("Um"\) paragraph\("a"\)/.test(d) &&
        (await vista(n)).endsWith("fim|Um"),
      "título fechado leva a seção e continua fechado",
      [d, await vista(n)],
    );
    await n.tecla("Control+z");
    afirmar((await n.doc()) === cheio, "Ctrl+Z devolve", await n.doc());
    await levar(n, await alca(n, "b"), await beira(n, "Um", "baixo"));
    d = await n.doc();
    afirmar(
      /"Um"\) paragraph\("a"\) paragraph\("b"\) heading/.test(d) &&
        (await vista(n)).includes("a|b"),
      "o que se solta numa seção fechada aparece",
      [d, await vista(n)],
    );
    await n.tecla("Control+z");
    if ((await vista(n)).includes("Um|a")) await seta(n, "Um");
    await no(n, "Um");
    await n.tecla("Alt+ArrowDown");
    d = await n.doc();
    afirmar(
      /heading1?\("Dois"\) heading1?\("Um"\) paragraph\("a"\) paragraph\("b"\)/.test(
        d,
      ),
      "Alt+↓ leva a seção fechada inteira",
      d,
    );
  },
  async transformarBlocos(n) {
    await nota(n, p("a"), p("b"), p("c"));
    const cheio = await n.doc();
    await escolher(n, "a", "c");
    afirmar(
      await opcao(n, "a", "Parágrafo", "Lista com marcadores"),
      "o submenu abre",
    );
    let d = await n.doc();
    afirmar(
      /bullet_list\(list_item\(paragraph\("a"\)\) list_item\(paragraph\("b"\)\) list_item\(paragraph\("c"\)\)\)/.test(
        d,
      ),
      "texto vira lista",
      d,
    );
    await opcao(n, "b", "Parágrafo", "Título 1");
    d = await n.doc();
    afirmar(
      /"a"\)\)\) heading1?\("b"\) bullet_list\(list_item\(paragraph\("c"/.test(
        d,
      ),
      "um item sai da lista como título, e o resto continua lista",
      d,
    );
    await n.tecla("Control+z");
    await escolher(n, "a", "c");
    await opcao(n, "a", "Parágrafo", "Lista de tarefas");
    afirmar(
      (await n.ev(
        `return document.querySelectorAll('.paginas li[data-feito=false]').length`,
      )) === 3,
      "lista vira tarefas",
    );
    await escolher(n, "a", "c");
    await opcao(n, "a", "Parágrafo", "Bloco de código");
    d = await n.doc();
    afirmar(
      /code_block\("a\\?n?\s*b\\?n?\s*c"\)/.test(d) ||
        (await n.ev(
          `return document.querySelector('.paginas pre').textContent`,
        )) === "a\nb\nc",
      "tarefas viram um código só",
      d,
    );
    await opcao(n, "a", "Parágrafo", "Texto");
    afirmar(
      (await n.doc()).startsWith(cheio.slice(0, -1)),
      "e o código volta a ser texto",
      await n.doc(),
    );
  },
  async destaque(n) {
    await nota(n, p("leia isto"), p("fim"));
    await opcao(n, "leia isto", "Parágrafo", "Callout");
    const cor = () =>
      n.ev(
        `return document.querySelector('.paginas blockquote')?.dataset.destaque ?? null`,
      );
    afirmar((await cor()) === "#1864ab", "texto vira destaque", await cor());
    await n.clicar(...(await alca(n, "leia isto")));
    await dorme(120);
    await n.ev(
      `[...document.querySelectorAll('.menu button')].find(b=>b.textContent==='Cor').click(); await new Promise(r=>setTimeout(r,80)); document.querySelector('.fileira-de-cores [aria-label=Amarelo]').click()`,
    );
    await dorme(150);
    afirmar((await cor()) === "#f2b705", "a cor muda no menu", await cor());
    const md = await n.ev(
      `return notas.paraMarkdown?.(notas.foco.ler().editor.vista.state.doc.toJSON()) ?? null`,
    );
    if (md)
      afirmar(
        md.includes("> [!warning]\n> leia isto"),
        "sai como callout do Obsidian",
        md,
      );
    await opcao(n, "leia isto", "Parágrafo", "Texto");
    afirmar(
      (await cor()) === null &&
        (await n.doc()).includes('paragraph("leia isto")'),
      "e volta a ser texto",
      await n.doc(),
    );
    await no(n, "fim", "Home");
    await n.digitar("[!] ");
    afirmar(
      (await cor()) === "#1864ab",
      "[!] cria pelo teclado",
      await n.doc(),
    );
  },
  async itemViraNota(n) {
    await nota(n, ul(li("assunto", ul(li("detalhe"))), li("outro")), p("fim"));
    afirmar(
      await opcao(n, "assunto", "Extrair para nova nota"),
      "a opção existe",
    );
    await dorme(200);
    const d = await n.doc();
    afirmar(
      /list_item\(paragraph\(vinculo\S*\)\) list_item\(paragraph\("outro"\)\)/.test(
        d,
      ),
      "o link fica no lugar do item",
      d,
    );
    const nova = await n.ev(
      `const i=[...notas.acervo.itens.values()].find(i=>i.titulo==='assunto'); return JSON.stringify(i?.conteudo ?? null)`,
    );
    afirmar(
      nova.includes("detalhe"),
      "e o que havia embaixo vira a nota",
      nova,
    );
    const v = await n.caixa(".vinculo");
    (await n.botao?.(v.cx, v.cy, "right")) ??
      (await n.ev(
        `const e=document.querySelector('.paginas .vinculo'), r=e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5}))`,
      ));
    await dorme(150);
    const ok = await n.ev(
      `const b=[...document.querySelectorAll('.menu button')].find(b=>b.textContent==='Incorporar esta nota'); if(!b) return false; b.click(); return true`,
    );
    await dorme(300);
    afirmar(
      ok && (await n.doc()).includes("material#"),
      "o link abre a nota ali mesmo",
      await n.doc(),
    );
  },
});
