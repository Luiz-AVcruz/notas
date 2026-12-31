// Pastas dentro de pastas, arrastar na barra lateral e o menu do botão direito em toda parte.
import { afirmar, dorme, opcao, rodar } from "./comum.mjs";
/** A árvore como se lê: "Pasta[o que há dentro]", na ordem da tela. Uma pasta fechada mostra só quantas notas há. */
const lista = (n) =>
  n.ev(
    `const ler=(s)=>{const nome=s.querySelector(':scope > h2 span')?.textContent, d=s.querySelector(':scope > .dentro'), ul=(d??s).querySelector(':scope > ul'); const dentro=[...(d?[...d.querySelectorAll(':scope > section')].map(ler):[]),...(ul?[...ul.children].map(l=>l.firstChild.textContent):[])].join(', '); return nome?nome+(d?'['+dentro+']':'('+(s.querySelector('small')?.textContent??'')+')'):dentro}; return [...document.querySelectorAll('#raiz .listas > section')].map(ler).filter(x=>!/^(Áudios|Imagens)/.test(x)).join(' | ')`,
  );
const EXEMPLO =
  "Mixagem[Compressor na caixa] | Síntese[Ataque da nota, Filtros, LFO, Osciladores, Síntese subtrativa]";
/** Um ponto da linha com este nome. "altura" vai de 0, no alto, a 1. */
const p = async (n, nome, altura = 0.5) => {
  const r = await n.ev(
    `const e=[...document.querySelectorAll('#raiz .biblioteca [data-linha]')].find(x=>x.querySelector('button span')?.textContent===${JSON.stringify(nome)}); if(!e) return null; const r=e.getBoundingClientRect(); return [r.left+40,r.top,r.height]`,
  );
  if (!r) throw Error("sem a linha " + nome);
  return [r[0], r[1] + r[2] * altura];
};
const vazio = (n) =>
  n.ev(
    `const l=document.querySelector('#raiz .listas').getBoundingClientRect(), u=[...document.querySelectorAll('#raiz .listas > section')].at(-1).getBoundingClientRect(); return [l.left+90, Math.min(l.bottom-20, u.bottom+60)]`,
  );
const levar = async (n, pontos, op = {}) => {
  if (n.arrastarHtml) await n.arrastarHtml(pontos, op);
  else {
    const [x, y] = pontos[0];
    await n.mover(x, y);
    await n.apertar();
    await n.mover(x + 14, y + 6);
    for (const q of pontos.slice(1)) {
      await n.mover(q[0] - 3, q[1]);
      await n.mover(q[0], q[1]);
      await dorme(q[2] ?? 60);
    }
    await op.antes?.();
    await n.largar();
  }
  await dorme(200);
};
const marca = (n) =>
  n.ev(
    `const e=document.querySelector('.biblioteca :is(.recebe,.antes,.depois)'); return e?[...e.classList].find(c=>/^(recebe|antes|depois)$/.test(c))+':'+(e.matches('.listas')?'lista':(e.querySelector('button span')?.textContent)):null`,
  );
const pastas = (n, ...ps) =>
  n.ev(
    `const e=notas.acervo.estudo(); notas.acervo.mudarEstudo({pastas:[...notas.acervo.pastasDe(e.id),...${JSON.stringify(ps)}]}); await new Promise(r=>setTimeout(r,120))`,
  );
const desfazer = async (n) => {
  await n.ev(`notas.foco.ler().editor?.vista.focus()`);
  await n.tecla("Control+z");
  await dorme(150);
};
const direito = (n, onde) =>
  n.ev(
    `const e=${onde}, r=e.getBoundingClientRect(), v=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5}); e.dispatchEvent(v); await new Promise(r=>setTimeout(r,90)); const m=document.querySelector('.flutuante.menu'), o=m?[...m.querySelectorAll('[role^=menuitem]')].map(b=>b.textContent).join():''; return {o,nativo:!v.defaultPrevented}`,
  );
const fecharMenu = async (n) => {
  await n.tecla("Escape");
  await dorme(60);
};
const usar = async (n, nome) => {
  await n.ev(
    `[...document.querySelectorAll('.flutuante.menu [role^=menuitem]')].find(b=>b.textContent===${JSON.stringify(nome)}).click()`,
  );
  await dorme(180);
};
await rodar({
  async pastaNaPasta(n, s) {
    let m;
    await levar(n, [await p(n, "Mixagem"), await p(n, "Síntese")], {
      antes: async () => {
        m = await marca(n);
      },
    });
    afirmar(
      m === "recebe:Síntese",
      "no meio de uma pasta, o contorno mostra que vai entrar nela",
      m,
    );
    const dentro =
      "Síntese[Mixagem[Compressor na caixa], Ataque da nota, Filtros, LFO, Osciladores, Síntese subtrativa]";
    afirmar(
      (await lista(n)) === dentro,
      "a pasta entra na outra, com o que há nela",
      await lista(n),
    );
    await levar(n, [await p(n, "Síntese"), await p(n, "Mixagem")]);
    afirmar(
      (await lista(n)) === dentro,
      "uma pasta não entra nela mesma",
      await lista(n),
    );
    await dorme(1700);
    if (!s.banco)
      afirmar(
        s.item("compressor").em.exemplo === "Síntese/Mixagem",
        "e o caminho fica guardado",
        s.item("compressor").em,
      );
    await desfazer(n);
    afirmar(
      (await lista(n)) === EXEMPLO,
      "Ctrl+Z desfaz tudo de uma vez",
      await lista(n),
    );
    await levar(n, [await p(n, "Mixagem"), await p(n, "Síntese")]);
    await levar(n, [await p(n, "Mixagem"), await vazio(n)]);
    afirmar(
      (await lista(n)) === EXEMPLO,
      "no vazio, ela sai de dentro da outra",
      await lista(n),
    );
  },
  async ordemDasPastas(n) {
    let m;
    await pastas(n, "Teoria");
    await levar(n, [await p(n, "Teoria"), await p(n, "Mixagem", 0.1)], {
      antes: async () => {
        m = await marca(n);
      },
    });
    afirmar(
      m === "antes:Mixagem" &&
        (await lista(n)).startsWith("Teoria[] | Mixagem"),
      "na beirada, a linha mostra o lugar, e a pasta fica ali",
      [m, await lista(n)],
    );
    const o = await n.ev(
      `document.querySelector('[aria-label="Opções da lista"]').click(); await new Promise(r=>setTimeout(r,90)); [...document.querySelectorAll('.menu button')].find(b=>b.textContent==='Ordenar por').click(); await new Promise(r=>setTimeout(r,90)); return document.querySelector('.submenu [aria-checked=true]').textContent`,
    );
    afirmar(o === "Manual", "e a ordem passa a ser manual", o);
    await usar(n, "Nome");
    afirmar(
      (await lista(n)).startsWith("Mixagem"),
      "por nome, volta ao alfabeto",
      await lista(n),
    );
    await direito(n, `document.querySelector('.cabeca')`);
    await usar(n, "Ordenar por");
    await usar(n, "Manual");
    afirmar(
      (await lista(n)).startsWith("Teoria[] | Mixagem"),
      "e a ordem manual não se perdeu",
      await lista(n),
    );
  },
  async ordemDasNotas(n) {
    let m;
    await levar(
      n,
      [await p(n, "Osciladores"), await p(n, "Ataque da nota", 0.2)],
      {
        antes: async () => {
          m = await marca(n);
        },
      },
    );
    afirmar(
      m === "antes:Ataque da nota" &&
        /Síntese\[Osciladores, Ataque da nota, Filtros, LFO/.test(
          await lista(n),
        ),
      "uma nota sobe para onde se soltou",
      [m, await lista(n)],
    );
    await levar(n, [await p(n, "LFO"), await p(n, "Compressor na caixa", 0.9)]);
    afirmar(
      /^Mixagem\[Compressor na caixa, LFO\]/.test(await lista(n)),
      "e entra em outra pasta no ponto certo",
      await lista(n),
    );
    await desfazer(n);
    await desfazer(n);
    afirmar(
      (await lista(n)) === EXEMPLO,
      "Ctrl+Z volta à ordem de antes",
      await lista(n),
    );
  },
  async abreSozinha(n) {
    await n.ev(`notas.acervo.mudarEstudo({desdobradas:{Mixagem:false}})`);
    await pastas(n, "Mixagem/Bateria");
    afirmar(
      (await lista(n)).startsWith("Mixagem(1)"),
      "a pasta começa fechada",
      await lista(n),
    );
    const mix = await p(n, "Mixagem");
    let aberta;
    await levar(n, [await p(n, "LFO"), [...mix, 700], [mix[0], mix[1] + 32]], {
      antes: async () => {
        aberta = await lista(n);
      },
    });
    afirmar(
      aberta.startsWith("Mixagem[Bateria["),
      "parar em cima abre a pasta",
      aberta,
    );
    afirmar(
      (await lista(n)).startsWith("Mixagem[Bateria[LFO], Compressor"),
      "e dá para soltar na de dentro",
      await lista(n),
    );
    await n.ev(`notas.acervo.mudarEstudo({desdobradas:{Mixagem:false}})`);
    await dorme(100);
    await levar(n, [
      await p(n, "Filtros"),
      [...(await p(n, "Mixagem")), 700],
      await vazio(n),
    ]);
    afirmar(
      (await lista(n)).startsWith("Mixagem(2)"),
      "aberta só de passagem, ela se fecha de novo",
      await lista(n),
    );
  },
  async favoritos(n) {
    await n.ev(`notas.acervo.mudarEstudo({favoritos:['lfo','filtros']})`);
    await dorme(120);
    await levar(n, [await p(n, "Osciladores"), await p(n, "LFO", 0.9)]);
    const f = await n.ev(`return notas.acervo.estudo().favoritos.join()`);
    afirmar(
      f === "lfo,osciladores,filtros",
      "soltar nos favoritos põe a nota ali",
      f,
    );
    afirmar(
      !(await n.ev(`return document.body.classList.contains('arrastando')`)),
      "e nada fica preso no mouse",
    );
  },
  async menus(n) {
    const v = await direito(n, `document.querySelector('.listas')`);
    afirmar(
      v.o.startsWith(
        "Nova nota,Nova nota a partir de modelo…,Novo quadro,Adicionar PDF…,Nova pasta,Ordenar por,Áudios,Imagens,Vídeos,Recolher tudo",
      ) && !v.nativo,
      "o vazio da lista tem menu",
      v,
    );
    await n.foto(`fotos/menu-do-vazio-${n.motor}.png`);
    await usar(n, "Nova pasta");
    await n.digitar("Teoria");
    await n.tecla("Enter");
    await dorme(200);
    afirmar(
      /Teoria\[\]/.test(await lista(n)),
      "e cria uma pasta já pedindo o nome",
      await lista(n),
    );
    let r = await direito(
      n,
      `[...document.querySelectorAll('h2[data-linha]')].find(h=>h.textContent==='Teoria')`,
    );
    afirmar(
      r.o ===
        "Nova nota,Nova nota a partir de modelo…,Novo quadro,Adicionar PDF…,Nova pasta,Renomear,Mover para…,Cor e ícone,Ordenar por,Excluir pasta",
      "a pasta vazia só se exclui",
      r.o,
    );
    await usar(n, "Nova pasta");
    await n.digitar("Escalas");
    await n.tecla("Enter");
    await dorme(200);
    afirmar(
      /Teoria\[Escalas\[\]\]/.test(await lista(n)),
      "cria uma pasta dentro dela",
      await lista(n),
    );
    r = await direito(n, `document.querySelector('.faixa')`);
    afirmar(r.o.startsWith("Nova aba") && !r.nativo, "o vazio das abas", r);
    await fecharMenu(n);
    r = await direito(n, `document.querySelector('.cabecalho')`);
    afirmar(
      r.o.startsWith(
        "Abrir ao lado,Abrir em nova aba,Mostrar na barra lateral,Renomear",
      ),
      "o cabeçalho da nota",
      r,
    );
    await fecharMenu(n);
    r = await direito(n, `document.querySelector('.atividades')`);
    afirmar(
      r.o.startsWith("Início,Buscar") && !r.nativo,
      "a barra de atividades",
      r,
    );
    await fecharMenu(n);
    r = await direito(n, `document.querySelector('.divisa')`);
    afirmar(
      !r.o && !r.nativo,
      "e onde não há menu, o do navegador não aparece",
      r,
    );
    const a = await n.caixa(".area");
    r = await n.ev(
      `const v=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:${a.x + 30},clientY:${a.y + a.h - 20}}); document.elementFromPoint(${a.x + 30},${a.y + a.h - 20}).dispatchEvent(v); await new Promise(r=>setTimeout(r,90)); return {o:document.querySelector('.menu.do-texto')?.textContent??'',nativo:!v.defaultPrevented}`,
    );
    afirmar(
      r.o.includes("Colar") && !r.nativo,
      "a margem da nota abre o menu do texto",
      r,
    );
    await fecharMenu(n);
    await n.ev(`document.querySelector('[aria-label="Início"]').click()`);
    await dorme(400);
    r = await direito(n, `document.querySelector('.consulta .vao')`);
    afirmar(/Duplicar,Excluir/.test(r.o), "uma lista do início", r);
    await fecharMenu(n);
    r = await direito(n, `document.querySelector('.cartoes li > button')`);
    afirmar(r.o.includes("Renomear"), "e as notas dele", r);
  },
  async paraAPagina(n) {
    const linha = await n.caixa(".ProseMirror > p", 0),
      texto = await n.ev(
        `return document.querySelector('.ProseMirror > p').textContent.slice(0,20)`,
      ),
      antes = await n.doc("ataque");
    await levar(n, [await p(n, "LFO"), [linha.x + 60, linha.y + linha.h - 4]]);
    afirmar(
      /material#lfo/.test(await n.doc("ataque")),
      "uma nota da lista entra na página",
      (await n.doc("ataque")).slice(0, 200),
    );
    const com = await n.doc("ataque");
    await dorme(250);
    await n.mover(linha.x + 80, linha.y + 10);
    await dorme(200);
    const al = await n.caixa(".alca:not([hidden])"),
      nota = await n.caixa(".ProseMirror > .material", 0);
    await levar(n, [
      [al.cx, al.cy],
      [nota.x + 60, nota.y + nota.h + 3],
    ]);
    const d = await n.doc("ataque");
    afirmar(
      d.indexOf("material#lfo") < d.indexOf(texto),
      "a alça leva o bloco para baixo dela",
      d.slice(0, 300),
    );
    await desfazer(n);
    afirmar(
      (await n.doc("ataque")) === com,
      "e Ctrl+Z o devolve",
      (await n.doc("ataque")).slice(0, 200),
    );
    await desfazer(n);
    afirmar(
      (await n.doc("ataque")) === antes,
      "e tira a nota",
      (await n.doc("ataque")).slice(0, 200),
    );
  },
  async abasEInicio(n) {
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await opcao(n, "LFO", "Abrir em nova aba");
    await dorme(250);
    await opcao(n, "Osciladores", "Abrir em nova aba");
    await dorme(250);
    const nomes = () =>
        n.ev(
          `return [...document.querySelectorAll('.aba')].map(a=>a.firstChild.textContent)`,
        ),
      l = await nomes(),
      a = await n.caixa(".aba", 0),
      b = await n.caixa(".aba", l.length - 1);
    await levar(n, [
      [a.x + 50, a.cy],
      [b.x + b.w - 8, b.cy],
    ]);
    const d = await nomes();
    afirmar(l.length > 1 && d.at(-1) === l[0], "uma aba muda de lugar", [l, d]);
    await n.ev(`document.querySelector('[aria-label="Início"]').click()`);
    await dorme(500);
    const c = await n.ev(
      `const b=[...document.querySelectorAll('.cartoes li > button')].find(b=>b.textContent.includes('LFO')); b.scrollIntoView({block:'nearest'}); const r=b.getBoundingClientRect(); return [r.left+40,r.top+30]`,
    );
    await levar(n, [c, await p(n, "Mixagem")]);
    afirmar(
      /^Mixagem\[Compressor na caixa, LFO\]/.test(await lista(n)),
      "um cartão do início vai para a pasta",
      await lista(n),
    );
    afirmar(
      !!(await n.ev(`return !!document.querySelector('.cartoes')`)),
      "sem abrir a nota",
    );
    const m = await p(n, "Mixagem");
    await n.mover(...m);
    await n.apertar();
    await n.largar();
    await dorme(250);
    afirmar(
      (await lista(n)).startsWith("Mixagem(2)"),
      "o clique seguinte vale",
      await lista(n),
    );
  },
  async ocultarSecoes(n) {
    const secoes = () =>
        n.ev(
          `return [...document.querySelectorAll('.listas h2 span')].map(s=>s.textContent).filter(t=>/^(Áudios|Imagens)$/.test(t)).join()`,
        ),
      h = `[...document.querySelectorAll('.listas h2')].find(h=>h.textContent.startsWith('Áudios'))`;
    const antes = await secoes(),
      r = await direito(n, h);
    afirmar(
      antes.startsWith("Áudios") && r.o === "Ocultar áudios",
      "o botão direito em Áudios oferece ocultar",
      [antes, r.o],
    );
    await usar(n, "Ocultar áudios");
    afirmar(!/Áudios/.test(await secoes()), "e some da lista", await secoes());
    await n.recarregarPronto();
    await dorme(400);
    afirmar(
      !/Áudios/.test(await secoes()),
      "continua oculta ao abrir de novo",
      await secoes(),
    );
    await direito(n, `document.querySelector('.cabeca')`);
    await usar(n, "Áudios");
    afirmar(
      (await secoes()) === antes,
      "e volta pelo menu da lista",
      await secoes(),
    );
  },
  async excluirPasta(n) {
    const h = `[...document.querySelectorAll('h2[data-linha]')].find(h=>h.textContent==='Síntese')`;
    await direito(n, h);
    await usar(n, "Excluir pasta e notas");
    afirmar(
      (await lista(n)) === "Mixagem[Compressor na caixa]",
      "a pasta sai com as notas",
      await lista(n),
    );
    await n.ev(`document.querySelector('.avisos button').click()`);
    await dorme(200);
    afirmar(
      (await lista(n)) === EXEMPLO,
      "e o aviso traz tudo de volta",
      await lista(n),
    );
    await direito(n, h);
    await usar(n, "Mover para…");
    await n.digitar("mix");
    await dorme(80);
    await n.tecla("Enter");
    await dorme(200);
    afirmar(
      /^Mixagem\[Síntese\[/.test(await lista(n)),
      "mover pelo menu dá no mesmo que arrastar",
      await lista(n),
    );
    await direito(n, h);
    await usar(n, "Renomear");
    await n.digitar("Som");
    await n.tecla("Enter");
    await dorme(200);
    afirmar(
      /^Mixagem\[Som\[Ataque/.test(await lista(n)),
      "renomear muda só o último nome",
      await lista(n),
    );
  },
  async teclado(n) {
    await n.ev(`document.querySelector('h2[data-linha] > button').focus()`);
    const aqui = () =>
      n.ev(
        `return document.activeElement.querySelector('span')?.textContent+':'+document.activeElement.getAttribute('aria-expanded')`,
      );
    await n.tecla("ArrowLeft");
    afirmar(
      (await aqui()) === "Mixagem:false",
      "para a esquerda, fecha",
      await aqui(),
    );
    await n.tecla("ArrowRight");
    await n.tecla("ArrowRight");
    afirmar(
      (await aqui()) === "Compressor na caixa:null",
      "para a direita, abre e entra",
      await aqui(),
    );
    await n.tecla("ArrowLeft");
    afirmar(
      (await aqui()) === "Mixagem:true",
      "e a esquerda sai para a pasta",
      await aqui(),
    );
  },
});
