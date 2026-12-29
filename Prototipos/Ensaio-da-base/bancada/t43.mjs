// O que se vê na mão ao arrastar, e as notas do início, que mudam de lugar em vez de virar cópia.
import { abrirNota, afirmar, dorme, rodar } from "./comum.mjs";
const inicio = async (n) => {
  await n.ev(`document.querySelector('[aria-label="Início"]').click()`);
  await dorme(600);
};
const cartoes = (n) =>
  n.ev(
    `return [...document.querySelectorAll('#raiz .paginas .cartoes li .legenda strong')].map(s=>s.textContent).join(', ')`,
  );
const cartao = (n, titulo) =>
  n.ev(
    `const r=[...document.querySelectorAll('#raiz .paginas .cartoes li')].find(l=>l.querySelector('.legenda strong').textContent===${JSON.stringify(titulo)}).getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]`,
  );
const linha = (n, titulo) =>
  n.ev(
    `const r=[...document.querySelectorAll('.biblioteca li > button:first-child, .biblioteca h2 > button:first-child')].find(x=>x.querySelector('span').textContent===${JSON.stringify(titulo)}).getBoundingClientRect(); return [r.left+40,r.top+13]`,
  );
const naMao = (n) =>
  n.ev(
    `const f=document.querySelector('.na-mao'); if(!f) return null; const r=f.firstChild.getBoundingClientRect(); return { texto:f.innerText.replace(/\\s+/g,' ').trim(), x:r.left, y:r.top, w:r.width, h:r.height, copia:f.classList.contains('copia'), quantas:document.querySelectorAll('.na-mao').length, levado:document.querySelectorAll('#raiz [data-levado], #raiz .levado').length }`,
  );
const limpo = async (n) => {
  await dorme(350);
  return n.ev(
    `return !document.querySelector('.na-mao') && !document.querySelector('[data-levado], .levado') && !document.body.matches('.arrastando, .levando')`,
  );
};
/** Leva de um ponto a outro e olha o que está na mão antes de soltar. */
const levar = async (n, pontos, ver = async () => {}) => {
  let visto;
  const olhar = async () => {
    await dorme(250);
    visto = await ver();
  };
  // Um navegador de verdade repete o movimento com o mouse parado.
  if (n.motor === "chromium") {
    const f = pontos.at(-1);
    await n.arrastarHtml(
      [...pontos.slice(0, -1), [...f, 300], [f[0] + 1, f[1]]],
      { antes: olhar },
    );
    await dorme(400);
    return visto;
  }
  await n.mover(...pontos[0]);
  await n.apertar();
  for (let k = 1; k < pontos.length; k++) {
    const [a, b] = [pontos[k - 1], pontos[k]];
    for (let i = 1; i <= 6; i++) {
      await n.mover(
        a[0] + ((b[0] - a[0]) * i) / 6,
        a[1] + ((b[1] - a[1]) * i) / 6,
      );
      await dorme(30);
    }
  }
  await olhar();
  await n.largar();
  await dorme(400);
  return visto;
};
const ordemGuardada = (n) =>
  n.ev(
    `const e=notas.foco.ler().editor ?? [...notas.paginas][0].raiz; let c; e.vista.state.doc.descendants(x=>{ if (x.type.name==='consulta' && x.attrs.mostra==='notas') c ??= x.attrs }); return [c.ordem, c.sequencia?.length ?? 0]`,
  );

await rodar({
  async cartoesMudamDeLugar(n) {
    await inicio(n);
    const antes = await cartoes(n),
      nomes = antes.split(", "),
      doc = await n.doc();
    const [a, b] = [await cartao(n, nomes[3]), await cartao(n, nomes[1])];
    const v = await levar(n, [a, b], async () => {
      await n.foto(`fotos/arraste-cartao-${n.motor}.png`);
      return [await naMao(n), await cartoes(n)];
    });
    const [m, durante] = v;
    afirmar(
      m?.texto.includes(nomes[3]) && m.quantas === 1 && m.w > 100,
      "a própria nota vai na mão",
      m,
    );
    afirmar(
      Math.abs(m.x + m.w / 2 - b[0]) < 30 &&
        Math.abs(m.y + m.h / 2 - b[1]) < 30,
      "segurada por onde foi pega",
      [m, b],
    );
    afirmar(m.levado === 1, "e o lugar dela fica marcado");
    const nova = [
      nomes[0],
      nomes[3],
      nomes[1],
      nomes[2],
      ...nomes.slice(4),
    ].join(", ");
    afirmar(durante === nova, "as outras abrem espaço antes de soltar", [
      antes,
      durante,
    ]);
    afirmar(
      (await cartoes(n)) === nova,
      "ao soltar, fica ali",
      await cartoes(n),
    );
    afirmar(
      (await n.doc()).split("material").length === doc.split("material").length,
      "e nada é copiado para a página",
    );
    afirmar(
      (await ordemGuardada(n))[0] === "manual",
      "a ordem passa a ser manual",
      await ordemGuardada(n),
    );
    afirmar(await limpo(n), "nada sobra na tela");
    await n.tecla("Control+z");
    await dorme(400);
    afirmar((await cartoes(n)) === antes, "um Ctrl+Z desfaz", await cartoes(n));
    await n.tecla("Control+Shift+z");
    await dorme(400);
    afirmar((await cartoes(n)) === nova, "e refazer refaz", await cartoes(n));
    await dorme(900);
    await n.recarregarPronto();
    await inicio(n);
    afirmar((await cartoes(n)) === nova, "fica guardado", await cartoes(n));
    await n.ev(
      `notas.acervo.criar('nota','Nova de agora',notas.acervo.notaVazia(),{[notas.acervo.estudo().id]:''})`,
    );
    await dorme(300);
    afirmar(
      (await cartoes(n)) === nova,
      "depois de arrumada à mão, nada entra sozinho",
      await cartoes(n),
    );
  },
  async daBarraLateral(n) {
    await inicio(n);
    const doc = await n.doc(),
      todas = (await cartoes(n)).split(", "),
      nome = "Filtros",
      tira = () =>
        n.ev(
          `[...document.querySelectorAll('.paginas .cartoes li')].find(l=>l.querySelector('strong').textContent==='Filtros').firstChild.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,500))`,
        );
    await tira();
    const sem = todas.filter((x) => x !== nome);
    afirmar(
      (await cartoes(n)) === sem.join(", "),
      "Delete tira o cartão da home",
      await cartoes(n),
    );
    const durante = await levar(
        n,
        [await linha(n, nome), await cartao(n, sem[1])],
        async () => [
          await cartoes(n),
          await n.ev(
            `return [...document.querySelectorAll('.marca-de-soltar')].every(m=>m.hidden)`,
          ),
        ],
      ),
      com = [sem[0], nome, ...sem.slice(1)].join(", ");
    afirmar(
      durante[0] === com && durante[1],
      "uma nota da barra lateral abre espaço na lista",
      durante,
    );
    afirmar(
      (await cartoes(n)) === com && (await limpo(n)),
      "e entra onde foi solta",
      await cartoes(n),
    );
    afirmar(
      (await n.doc()).split("material").length === doc.split("material").length,
      "sem virar cópia na página",
    );
    await n.tecla("Control+z");
    await dorme(400);
    afirmar(
      (await cartoes(n)) === sem.join(", "),
      "Ctrl+Z desfaz",
      await cartoes(n),
    );
    for (let k = sem.length; k; k--)
      await n.ev(
        `document.querySelector('.paginas .cartoes li > button').dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,120))`,
      );
    const vazia = await n.ev(
      `const p=document.querySelector('.paginas .consulta[data-mostra=notas] .nada'); if(!p) return null; const r=p.getBoundingClientRect(); return [r.left+60,r.top+r.height/2,p.textContent]`,
    );
    afirmar(
      /Arraste notas/.test(vazia?.[2]),
      "vazia, a lista diz como pôr notas",
      vazia,
    );
    await levar(n, [await linha(n, nome), vazia.slice(0, 2)]);
    afirmar(
      (await cartoes(n)) === nome,
      "e recebe a primeira",
      await cartoes(n),
    );
  },
  async foraDaLista(n) {
    await inicio(n);
    const antes = await cartoes(n),
      doc = await n.doc(),
      [nome] = antes.split(", ").slice(2);
    const fora = await n.ev(
      `const r=document.querySelector('.paginas .consulta[data-mostra=proximo]').getBoundingClientRect(); return [r.left+r.width/2, r.top+4]`,
    );
    const v = await levar(n, [await cartao(n, nome), fora], async () => [
      await cartoes(n),
      await n.ev(
        `return [...document.querySelectorAll('.marca-de-soltar')].every(m=>m.hidden)`,
      ),
    ]);
    afirmar(
      v[0] === antes && v[1],
      "fora da lista, a ordem volta e a página não oferece lugar",
      v,
    );
    afirmar(
      (await n.doc()) === doc &&
        (await cartoes(n)) === antes &&
        (await limpo(n)),
      "soltar ali não muda nada",
    );
    const p = await n.ev(
      `const b=[...document.querySelectorAll('.filtros button')].find(b=>b.textContent.startsWith('Mixagem')), r=b.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]`,
    );
    const recebe = await levar(n, [await cartao(n, "LFO"), p], () =>
      n.ev(`return document.querySelector('.filtros .recebe')?.textContent`),
    );
    afirmar(
      /^Mixagem/.test(recebe ?? ""),
      "o filtro mostra que recebe a nota",
      recebe,
    );
    afirmar(
      (await n.ev(
        `const i=notas.acervo.itens.get('lfo'); return Object.values(notas.acervo.lugares(i)).join()`,
      )) === "Mixagem" && (await n.doc()) === doc,
      "e soltar nele a leva para a pasta",
    );
    afirmar(await limpo(n), "sem sobras");
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      (await n.ev(
        `return Object.values(notas.acervo.lugares(notas.acervo.itens.get('lfo'))).join()`,
      )) === "Síntese",
      "Ctrl+Z a traz de volta",
    );
    const m = await levar(
      n,
      [await cartao(n, nome), await linha(n, "Mixagem")],
      () => naMao(n),
    );
    afirmar(
      m?.texto.includes(nome),
      "também dá para levá-la à barra lateral",
      m,
    );
    await n.tecla("Control+z");
    await dorme(300);
    if (n.motor === "webkit") {
      const ja = await cartoes(n);
      const [x, y] = await cartao(n, nome);
      await n.mover(x, y);
      await n.apertar();
      for (let i = 1; i <= 8; i++) {
        await n.mover(x + i * 6, y + i * 4);
        await dorme(30);
      }
      afirmar(!!(await naMao(n)), "na mão");
      await n.tecla("Escape");
      await dorme(600);
      afirmar(
        !(await naMao(n)) && (await cartoes(n)) === ja,
        "Esc devolve ao lugar",
        [await naMao(n), ja, await cartoes(n)],
      );
      await n.largar();
      await dorme(200);
      afirmar(
        (await limpo(n)) && (await n.doc()) === doc,
        "e soltar depois não faz nada",
      );
    }
  },
  async blocos(n) {
    await abrirNota(n, "filtros");
    await dorme(300);
    const b = (i) =>
      n.ev(
        `const r=document.querySelectorAll('.paginas .ProseMirror > *')[${i}].getBoundingClientRect(); return [r.left+30, r.top+r.height/2, r.top, r.bottom]`,
      );
    const texto = (i) =>
        n.ev(
          `return document.querySelectorAll('.paginas .ProseMirror > *')[${i}].textContent`,
        ),
      qual = await texto(1),
      depois = await texto(2);
    const [x, y] = await b(1);
    await n.mover(x, y);
    await dorme(200);
    const al = await n.caixa(".alca"),
      [, , , baixo] = await b(2);
    const v = await levar(
      n,
      [
        [al.cx, al.cy],
        [x + 60, baixo - 2],
      ],
      async () => {
        await n.foto(`fotos/arraste-bloco-${n.motor}.png`);
        return [
          await naMao(n),
          await n.ev(
            `return [...document.querySelectorAll('.marca-de-soltar')].some(m=>!m.hidden)`,
          ),
        ];
      },
    );
    afirmar(
      v[0]?.texto.includes(qual.slice(0, 20)) && v[0].levado === 1 && v[1],
      "o bloco vai na mão, e a página mostra onde cai",
      v,
    );
    afirmar(
      (await texto(1)) === depois && (await texto(2)) === qual,
      "e muda de lugar",
      [await texto(1), await texto(2)],
    );
    afirmar(await limpo(n), "sem sobras");
    await n.tecla("Control+z");
    await dorme(300);
    afirmar((await texto(1)) === qual, "um Ctrl+Z desfaz");
  },
  async barraEAbas(n) {
    const m = await levar(
      n,
      [await linha(n, "LFO"), await linha(n, "Mixagem")],
      () => naMao(n),
    );
    afirmar(m?.texto === "LFO" && m.h < 40, "a linha vai na mão", m);
    afirmar(await limpo(n), "sem sobras");
    await n.tecla("Control+z");
    await dorme(300);
    const doc = await n.doc(),
      t = await n.caixa(".paginas .ProseMirror > p"),
      f = await levar(n, [await linha(n, "Mixagem"), [t.cx, t.cy]], () =>
        naMao(n),
      );
    afirmar(f?.texto.includes("Mixagem"), "a pasta também", f);
    afirmar(
      (await n.doc()) === doc && (await limpo(n)),
      "e na página ela não vira texto",
      (await n.doc()).slice(0, 200),
    );
    await n.ev(`document.querySelector('[aria-label="Nova aba"]').click()`);
    await dorme(300);
    const abas = () =>
        n.ev(
          `return [...document.querySelectorAll('.aba')].map(a=>a.textContent).join(', ')`,
        ),
      aba = (i) =>
        n.ev(
          `const r=document.querySelectorAll('.aba')[${i}].getBoundingClientRect(); return [r.left+20,r.top+14,r.right-6]`,
        ),
      antes = await abas(),
      [x, y] = await aba(0),
      [, , fim] = await aba(1);
    const g = await levar(
      n,
      [
        [x, y],
        [fim, y],
      ],
      () => naMao(n),
    );
    afirmar(
      !!g &&
        antes.startsWith(g.texto) &&
        (await abas()) === antes.split(", ").reverse().join(", "),
      "a aba vai na mão e muda de lugar",
      [g, antes, await abas()],
    );
    afirmar(await limpo(n), "sem sobras");
    // Parar em cima de outra aba vai para ela.
    const outra = await n.ev(
        `const i=[...document.querySelectorAll('.aba')].findIndex(a=>!a.matches('.atual')), r=document.querySelectorAll('.aba')[i].getBoundingClientRect(); return [i, r.left+r.width/2, r.top+14]`,
      ),
      l = await linha(n, "LFO");
    if (n.motor === "webkit") {
      await n.mover(...l);
      await n.apertar();
      for (let i = 1; i <= 8; i++) {
        await n.mover(
          l[0] + ((outra[1] - l[0]) * i) / 8,
          l[1] + ((outra[2] - l[1]) * i) / 8,
        );
        await dorme(30);
      }
      await dorme(900);
      const foi = await n.ev(
        `return [...document.querySelectorAll('.aba')].findIndex(a=>a.matches('.atual'))`,
      );
      await n.tecla("Escape");
      await n.largar();
      afirmar(
        foi === outra[0],
        "parar numa aba com a nota na mão vai para ela",
        [foi, outra[0]],
      );
      afirmar(await limpo(n), "sem sobras");
    }
  },
  async movimentos(n) {
    // Nada continua correndo depois de assentar, e o que já estava na tela não pisca enquanto se escreve.
    await n.ev(`document.querySelector('.biblioteca h2 > button').click()`);
    await dorme(20);
    const correndo = await n.ev(
      `return document.querySelector('.biblioteca').getAnimations({subtree:true}).length`,
    );
    await dorme(350);
    afirmar(correndo > 0, "abrir ou fechar uma pasta move a lista", correndo);
    afirmar(
      (await n.ev(
        `return document.querySelector('.biblioteca').getAnimations({subtree:true}).length`,
      )) === 0,
      "e o movimento termina",
    );
    await n.ev(`document.querySelector('.biblioteca h2 > button').click()`);
    await dorme(300);
    await abrirNota(n, "filtros");
    await dorme(300);
    const p = await n.caixa(".paginas .ProseMirror > p");
    await n.clicar(p.x + 20, p.cy);
    await n.digitar("abc");
    afirmar(
      (await n.ev(
        `return document.querySelector('.paginas .ProseMirror').getAnimations({subtree:true}).filter(a=>!(a instanceof CSSTransition)).length`,
      )) === 0,
      "escrever não anima nada",
    );
    await n.tecla("Alt+ArrowDown");
    const anda = await n.ev(
      `return document.querySelector('.paginas .ProseMirror').getAnimations({subtree:true}).length`,
    );
    afirmar(anda > 0 || n.motor === "webkit", "Alt+↓ desliza o bloco", anda);
  },
});
