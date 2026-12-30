// Menus de formatar, abas, voltar e avançar, painel da nota e comandos no Ctrl+K.
import { abrirNota, afirmar, desdobrar, dorme, rodar, topo } from "./comum.mjs";
const abas = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.aba')].map(a=>(a.classList.contains('atual')?'*':'')+a.firstChild.textContent).join('|')`,
  );
const telas = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.paginas > .painel')].map(p=>p.dataset.painel).join()`,
  );
const botao = (n, s) =>
  n.ev(
    `const b=document.querySelector(${JSON.stringify(s)}); if(!b||b.disabled) return false; b.click(); await new Promise(r=>setTimeout(r,250)); return true`,
  );
const meio = async (n, t) => {
  await n.ev(
    `[...document.querySelectorAll('.biblioteca li > button:first-child')].find(x=>x.textContent===${JSON.stringify(t)}).dispatchEvent(new MouseEvent('auxclick',{bubbles:true,button:1}))`,
  );
  await dorme(300);
};
const direito = async (n, x, y, op = "") => {
  const r = await n.ev(
    `const e=document.elementFromPoint(${x},${y}); const v=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:${x},clientY:${y},${op}}); e.dispatchEvent(v); return v.defaultPrevented`,
  );
  await dorme(150);
  return r;
};
const escolher = async (n, trecho) => {
  const p = await n.ondeTexto(trecho);
  await n.riscar([
    [p.x + 1, p.cy],
    [p.x + p.w / 2, p.cy],
    [p.x + p.w, p.cy],
  ]);
  await dorme(250);
  return p;
};
await rodar({
  async barrinha(n) {
    await topo(n);
    const antes = await n.doc();
    await escolher(n, "envelope");
    const b = await n.caixa(".na-selecao-de-texto");
    afirmar(b && b.w > 200, "selecionar com o mouse mostra as opções", b);
    if (!b) return;
    const p = await n.ondeTexto("envelope");
    afirmar(
      b.y + b.h <= p.y || b.y >= p.y + p.h,
      "sem cobrir o que foi selecionado",
      { b, p },
    );
    const neg = await n.caixa(".na-selecao-de-texto [aria-label=Negrito]");
    await n.clicar(neg.cx, neg.cy);
    await dorme(120);
    afirmar(
      /"envelope"\{strong\}/.test(await n.doc()),
      "negrito vale para a seleção",
      (await n.doc()).slice(0, 160),
    );
    const re = await n.caixa(".na-selecao-de-texto [aria-label=Realce]");
    await n.clicar(re.cx, re.cy);
    await dorme(80);
    await n.tecla("Control+z");
    await n.tecla("Control+z");
    afirmar((await n.doc()) === antes, "e cada um se desfaz");
    await n.tecla("ArrowRight");
    await dorme(300);
    afirmar(!(await n.caixa(".na-selecao-de-texto")), "sem seleção, some");
    await n.tecla("Home");
    await n.tecla("Shift+End");
    await dorme(500);
    afirmar(
      !!(await n.caixa(".na-selecao-de-texto")),
      "com o teclado também aparece",
    );
    await n.digitar("x");
    afirmar(
      !(await n.caixa(".na-selecao-de-texto")),
      "e não atrapalha quem digita por cima",
    );
  },
  async vincular(n) {
    await topo(n);
    await escolher(n, "volume");
    await botao(n, '[aria-label="Adicionar link para nota"]');
    const s = await n.ev(
      `return [...document.querySelectorAll('.sugestoes > div')].map(x=>x.textContent)`,
    );
    afirmar(
      s.some((x) => /Criar a nota “volume”/.test(x)),
      "vincular procura uma nota com aquele texto",
      s,
    );
  },
  async tipos(n) {
    await topo(n);
    const antes = await n.doc();
    await escolher(n, "envelope");
    await botao(n, '.na-selecao-de-texto [aria-label="Título 2"]');
    afirmar(
      /heading2\("O envelope/.test(await n.doc()),
      "vira título 2",
      (await n.doc()).slice(0, 120),
    );
    await botao(n, '.na-selecao-de-texto [aria-label="Título 2"]');
    afirmar(
      /paragraph\("O envelope/.test(await n.doc()),
      "e de novo volta a texto",
    );
    await botao(n, '.na-selecao-de-texto [aria-label="Lista com marcadores"]');
    afirmar(
      /bullet_list\(list_item\(paragraph\("O envelope/.test(await n.doc()),
      "vira lista",
    );
    await botao(n, '.na-selecao-de-texto [aria-label="Lista com marcadores"]');
    afirmar(
      (await n.doc()) === antes,
      "e sai dela",
      (await n.doc()).slice(0, 160),
    );
  },
  async direitoNoTexto(n) {
    await topo(n);
    const p = await n.ondeTexto("envelope");
    afirmar(
      await direito(n, p.cx ?? p.x + p.w / 2, p.cy),
      "o botão direito abre o menu do Notas",
    );
    let m = await n.caixa(".menu.do-texto");
    afirmar(
      m && m.y + m.h <= 930 && m.x + m.w <= 1280,
      "que cabe na janela",
      m,
    );
    await n.tecla("Escape");
    afirmar(!(await n.caixa(".menu.do-texto")), "Esc fecha");
    await n.digitar("Q");
    afirmar(
      /en\w*Q\w*pe/.test(await n.doc()),
      "e o cursor ficou no ponto clicado",
      (await n.doc()).slice(0, 120),
    );
    await direito(n, p.x + p.w / 2, p.cy);
    await n.ev(
      `[...document.querySelectorAll('.menu.do-texto > button')].find(b=>b.textContent.startsWith('Bloco recolhível')).click()`,
    );
    await dorme(150);
    afirmar(/dobra\(/.test(await n.doc()), "as opções agem naquele ponto");
    afirmar(
      !(await direito(n, p.x + 4, p.cy, "shiftKey:true")),
      "com Shift, fica o menu do sistema",
    );
  },
  async corDoTexto(n) {
    const texto = (t, marks) => ({ type: "text", text: t, marks });
    const id = await n.ev(
      `const i=notas.acervo.criar('nota','Cores',${JSON.stringify({
        type: "doc",
        content: [
          { type: "titulo", content: [texto("Cores")] },
          { type: "heading", attrs: { level: 2 }, content: [texto("Seção")] },
          {
            type: "paragraph",
            content: [
              texto("Ver "),
              { type: "vinculo", attrs: { id: "lfo" } },
              texto(" e "),
              texto("site", [
                { type: "link", attrs: { href: "https://exemplo.org" } },
              ]),
              texto(" no fim."),
            ],
          },
        ],
      })}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); return i.id`,
    );
    await dorme(500);
    const cor = (s) =>
      n.ev(
        `const e=[...document.querySelectorAll('.ProseMirror ${s}')].at(-1); return getComputedStyle(e.querySelector('[data-cor]') ?? e).color`,
      );
    const opcoes = async (s) => {
      const c = await n.caixa(`.ProseMirror ${s}`);
      await direito(n, c.x + Math.min(c.w / 2, 20), c.cy);
      return n.ev(
        `return [...document.querySelectorAll('.do-texto .cores-do-bloco button')].map(b=>b.title+(b.ariaChecked==='true'?'*':'')).join()`,
      );
    };
    const escolher = async (nome) => {
      await n.ev(
        `document.querySelector('.do-texto .cores-do-bloco [title="${nome}"]').click()`,
      );
      await dorme(150);
    };
    for (const [s, nome, lista] of [
      [
        "h2, .ProseMirror h3",
        "título",
        "Cor padrão*,Vermelho,Azul,Verde,Amarelo",
      ],
      [
        ".vinculo",
        "link para nota",
        "Cor padrão*,Grafite,Vermelho,Azul,Verde,Amarelo",
      ],
      ["a", "link da web", "Cor padrão*,Grafite,Vermelho,Azul,Verde,Amarelo"],
    ]) {
      const antes = await cor(s),
        o = await opcoes(s);
      afirmar(o === lista, `${nome}: o menu oferece as cores`, o);
      await escolher("Vermelho");
      const vermelho = await cor(s);
      afirmar(vermelho !== antes, `${nome}: a cor escolhida aparece`, [
        antes,
        vermelho,
      ]);
      afirmar(
        (await opcoes(s)).includes("Vermelho*"),
        `${nome}: o menu mostra a escolhida`,
      );
      await escolher("Cor padrão");
      afirmar((await cor(s)) === antes, `${nome}: volta à cor padrão`);
    }
    const p = await n.ondeTexto("no fim.");
    await direito(n, p.x + 10, p.cy);
    afirmar(
      !(await n.caixa(".do-texto .cores-do-bloco")),
      "sem seleção, num texto comum, não há o que colorir",
    );
    await n.tecla("Escape");
    await opcoes(".vinculo");
    await escolher("Verde");
    await dorme(1500);
    await n.recarregarPronto();
    afirmar(
      (
        await n.ev(
          `return JSON.stringify(notas.acervo.itens.get('${id}').conteudo)`,
        )
      ).includes("#2b8a3e"),
      "a cor do link fica guardada",
    );
  },
  async direitoNoAudio(n) {
    await n.ev(
      `document.querySelector('.onda').scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 150)); return 1`,
    );
    const o = await n.caixa(".onda");
    await direito(n, o.cx, o.cy);
    const t = await n.ev(
      `return document.querySelector('.flutuante.menu')?.textContent ?? ''`,
    );
    afirmar(
      /Duplicar/.test(t) && !(await n.caixa(".menu.do-texto")),
      "num áudio, abre as opções dele",
      t,
    );
  },
  async copiarEColar(n) {
    if (n.motor === "firefox") return; // pede confirmação numa caixinha do próprio navegador
    await topo(n);
    await escolher(n, "envelope");
    const p = await n.ondeTexto("envelope");
    await direito(n, p.x + p.w / 2, p.cy);
    const item = async (t) => {
      const c = await n.ev(
        `const r=[...document.querySelectorAll('.menu.do-texto > button')].find(b=>b.textContent.startsWith('${t}')).getBoundingClientRect(); return [r.left+30,r.top+14]`,
      );
      await n.clicar(...c);
      await dorme(400);
    };
    await item("Copiar");
    const f = await n.ondeTexto("volume muda");
    await direito(n, f.x + 1, f.cy);
    await item("Colar");
    afirmar(
      (await n.doc()).split("envelope").length === 3,
      "copiar e colar pelo menu",
      (await n.doc()).slice(0, 170),
    );
  },
  async abas(n) {
    await abrirNota(n, "ataque");
    await meio(n, "LFO");
    afirmar(
      (await abas(n)) === "Ataque da nota|*LFO" && (await telas(n)) === "lfo",
      "o botão do meio abre em nova aba",
      await abas(n),
    );
    await abrirNota(n, "filtros");
    afirmar(
      (await abas(n)) === "Ataque da nota|*Filtros",
      "um clique troca só a aba atual",
      await abas(n),
    );
    await abrirNota(n, "osciladores", "lado");
    await botao(n, ".aba:first-child > button");
    afirmar(
      (await telas(n)) === "ataque",
      "cada aba tem as suas páginas",
      await telas(n),
    );
    await botao(n, ".aba:last-child > button");
    afirmar(
      (await telas(n)) === "filtros,osciladores",
      "e as guarda ao voltar",
      await telas(n),
    );
    await botao(n, '[aria-label="Nova aba"]');
    const v = await n.ev(
      `return document.querySelectorAll('.consulta li').length`,
    );
    afirmar(v > 3, "uma aba nova mostra as notas do espaço", v);
    await botao(n, ".consulta .cartoes li button");
    afirmar(
      (await telas(n)).split(",").length === 1 && !(await n.caixa(".consulta")),
      "e abre a escolhida ali",
    );
    await botao(n, ".aba.atual .fechar-aba");
    afirmar(
      (await abas(n)).split("|").length === 2,
      "fechar tira a aba",
      await abas(n),
    );
    await dorme(1900);
    await n.recarregarPronto();
    await dorme(600);
    afirmar(
      (await abas(n)).split("|").length === 2,
      "as abas voltam ao abrir de novo",
      await abas(n),
    );
  },
  async voltar(n) {
    await abrirNota(n, "ataque");
    await abrirNota(n, "lfo");
    await abrirNota(n, "filtros");
    await n.tecla("Alt+ArrowLeft");
    await dorme(250);
    afirmar((await telas(n)) === "lfo", "Alt+← volta", await telas(n));
    await botao(n, '[aria-label="Voltar"]');
    afirmar((await telas(n)) === "ataque", "o botão também", await telas(n));
    await n.tecla("Alt+ArrowRight");
    await dorme(250);
    afirmar((await telas(n)) === "lfo", "Alt+→ avança");
    await abrirNota(n, "compressor");
    afirmar(
      !(await botao(n, '[aria-label="Avançar"]')),
      "abrir outra nota encerra o avanço",
    );
    await botao(n, '[aria-label="Voltar"]');
    afirmar((await telas(n)) === "lfo", "e volta para onde se estava");
    await n.ev(`notas.acervo.excluir('ataque')`);
    await dorme(200);
    await botao(n, '[aria-label="Voltar"]');
    afirmar(
      !(await telas(n)).includes("ataque"),
      "uma nota excluída é pulada",
      await telas(n),
    );
  },
  painel: Object.assign(
    async (n) => {
      await abrirNota(n, "ataque");
      if (!(await n.caixa(".detalhes"))) await n.tecla("Alt+p");
      await dorme(500);
      let t = await n.ev(
        `return [...document.querySelectorAll('.detalhes h2')].map(x=>x.textContent).join()`,
      );
      afirmar(
        /^Sumário,Áudios/.test(t),
        "o painel mostra as partes e os áudios",
        t,
      );
      await topo(n);
      await n.ev(
        `[...document.querySelectorAll('.detalhes .nome')].find(b=>b.textContent==='O que ficou claro').click()`,
      );
      await dorme(500);
      await n.digitar("Z");
      afirmar(
        /O que ficou claroZ/.test(await n.doc()),
        "clicar numa parte leva o cursor até ela",
        (await n.doc()).slice(-200),
      );
      await botao(n, ".detalhes .ouvir");
      await dorme(500);
      afirmar(
        await n.ev("return notas.som.som.ler().tocando"),
        "dá para ouvir dali",
      );
      await botao(n, ".detalhes .ouvir");
      await abrirNota(n, "filtros");
      await dorme(500);
      t = await n.ev(`return document.querySelector('.detalhes').textContent`);
      afirmar(
        /Backlinks.*Ataque da nota/.test(t),
        "e mostra quem cita a nota",
        t,
      );
      await n.tecla("Alt+p");
      await dorme(200);
      afirmar(!(await n.caixa(".detalhes")), "Alt+P esconde");
    },
    { op: { largura: 1700, altura: 860 } },
  ),
  async comandos(n) {
    const pedir = async (q) => {
        await n.tecla("Control+k");
        await dorme(150);
        await n.digitar(q);
        await dorme(250);
      },
      linhas = () =>
        n.ev(
          `return [...document.querySelectorAll('.achados > div')].map(x=>x.textContent)`,
        );
    await pedir("nova aba");
    let l = await linhas();
    afirmar(
      l[0]?.startsWith("Nova aba"),
      "um comando aparece primeiro",
      l.slice(0, 3),
    );
    await n.tecla("Enter");
    await dorme(250);
    afirmar((await abas(n)).endsWith("*Início"), "e Enter faz", await abas(n));
    await pedir("filtros");
    l = await linhas();
    afirmar(l[0]?.startsWith("Filtros"), "uma nota com o nome vem antes");
    await n.tecla("Enter");
    await dorme(300);
    afirmar(
      (await telas(n)) === "filtros",
      "e Enter abre aqui",
      await telas(n),
    );
    await pedir("lfo");
    await n.tecla("Shift+Enter");
    await dorme(300);
    afirmar(
      (await telas(n)) === "filtros,lfo",
      "com Shift, ao lado",
      await telas(n),
    );
    await pedir(">");
    l = await linhas();
    afirmar(
      l.length > 9 && l.some((x) => x.startsWith("Gravar áudio")),
      "> lista os comandos",
      l.length,
    );
  },
});
