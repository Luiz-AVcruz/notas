import {
  abrirNota,
  afirmar,
  dorme,
  fim,
  noFim,
  rodar,
  topo,
} from "./comum.mjs";
await rodar({
  async titulo(n) {
    await topo(n);
    const t = await n.caixa(".titulo");
    await n.clicar(t.x + 330, t.cy);
    await n.tecla("End");
    await n.digitar(" longa");
    await n.tecla("Enter");
    await n.digitar("Começo");
    const d = await n.doc();
    afirmar(
      /^doc\(titulo\("Ataque da nota longa"\) paragraph\("Começo"\) paragraph/.test(
        d,
      ),
      "título faz parte do texto e Enter leva ao corpo",
      d.slice(0, 160),
    );
    await dorme(500);
    afirmar(
      (
        await n.ev(
          `return document.querySelector('.biblioteca li.ativa, .biblioteca li.aberta')?.textContent`,
        )
      )?.startsWith("Ataque da nota longa"),
      "a biblioteca acompanha o título",
    );
  },
  async atomos(n) {
    await topo(n);
    const antes = await n.doc(),
      e = await n.caixa(".espaco");
    await n.clicar(e.x + 430, e.y + 60);
    afirmar(
      (await n.ev(
        `return notas.foco.ler().editor.vista.state.selection.node?.type.name`,
      )) === "espaco",
      "clicar no vazio do desenho escolhe o desenho",
    );
    await n.digitar("nota");
    let d = await n.doc();
    afirmar(
      /espaco<[^>]+> paragraph\("nota"\) heading/.test(d),
      "digitar com o desenho escolhido escreve depois dele, sem apagar",
      d.slice(120, 330),
    );
    while ((await n.doc()) !== antes) await n.tecla("Control+z");
    await n.clicar(e.x + 430, e.y + 60);
    await n.tecla("Delete");
    d = await n.doc();
    afirmar(!d.includes("espaco"), "Delete tira o desenho");
    await n.tecla("Control+z");
    afirmar((await n.doc()) === antes, "Ctrl+Z desfaz");
    await n.clicar(e.x + 430, e.y + 60);
    await n.tecla("Alt+ArrowUp");
    d = await n.doc();
    afirmar(
      /^doc\(titulo\([^)]*\) espaco/.test(d),
      "Alt+seta move o desenho como move um parágrafo",
      d.slice(0, 110),
    );
    await n.tecla("Alt+ArrowDown");
    afirmar((await n.doc()) === antes, "e volta");
  },
  async incorporada(n) {
    await abrirNota(n, "sintese");
    await dorme(500);
    const caixas = await n.ev(
      `return [...document.querySelectorAll('.incorporada .titulo')].map(e=>e.textContent)`,
    );
    afirmar(
      caixas.join() === "Osciladores,Filtros",
      "mostra as notas incorporadas",
      caixas,
    );
    await n.foto(`fotos/incorporada-${n.motor}.png`);
    const p = await n.ondeTexto("Visão geral");
    await n.clicar(p.x + 2, p.cy);
    await n.tecla("Home");
    await n.digitar("A ");
    const o = await n.ondeTexto("O oscilador gera");
    await n.clicar(o.x + 1, o.cy);
    await n.tecla("Home");
    await n.digitar("B ");
    const q = await n.ondeTexto("Visão geral");
    await n.clicar(q.x + 2, q.cy);
    await n.tecla("Home");
    await n.digitar("C ");
    afirmar(
      (await n.doc("osciladores")).includes('"B O oscilador'),
      "edita a nota de dentro no lugar",
    );
    await n.foto(`fotos/incorporada-foco-${n.motor}.png`);
    await n.tecla("Control+z");
    afirmar(
      !(await n.doc("sintese")).includes('"C A') &&
        (await n.doc("osciladores")).includes('"B O'),
      "primeiro Ctrl+Z desfaz C",
    );
    await n.tecla("Control+z");
    afirmar(
      !(await n.doc("osciladores")).includes('"B O') &&
        (await n.doc("sintese")).includes('"A Visão'),
      "o segundo desfaz B, na nota de dentro",
    );
    await n.tecla("Control+z");
    afirmar(
      !(await n.doc("sintese")).includes('"A Visão'),
      "o terceiro desfaz A",
    );
    for (let i = 0; i < 3; i++) await n.tecla("Control+Shift+z");
    afirmar(
      (await n.doc("sintese")).includes('"C A Visão') &&
        (await n.doc("osciladores")).includes('"B O'),
      "refazer repete na ordem",
      (await n.doc("sintese")).slice(0, 90),
    );
  },
  // As duas páginas inteiras à vista: numa janela estreita, a da esquerda fica em parte atrás da biblioteca.
  duasVistas: Object.assign(
    async (n) => {
      await abrirNota(n, "sintese");
      await abrirNota(n, "osciladores", "lado");
      await dorme(400);
      const ps = await n.ev(
        `return [...document.querySelectorAll('.painel')].map(p=>p.dataset.painel)`,
      );
      afirmar(ps.join() === "sintese,osciladores", "abre ao lado", ps);
      await n.foto(`fotos/lado-${n.motor}.png`);
      const c = await n.ev(
        `const p=document.querySelectorAll('.painel')[1].querySelector('.ProseMirror > p'); const r=p.getBoundingClientRect(); return {x:r.left,y:r.top}`,
      );
      await n.clicar(c.x + 3, c.y + 8);
      await n.tecla("Home");
      await n.digitar("Z ");
      const iguais = await n.ev(
        `return [...document.querySelectorAll('.ProseMirror')].filter(e=>e.textContent.includes('Z O oscilador')).length`,
      );
      afirmar(iguais >= 2, "a mudança aparece nos dois lugares", iguais);
      const v = await n.ondeTexto("Visão geral");
      await n.clicar(v.x + 2, v.cy);
      await n.tecla("Control+z");
      afirmar(
        !(await n.doc("osciladores")).includes("Z O"),
        "Ctrl+Z na outra página desfaz a mudança feita na nota que ela mostra",
      );
      const e = await n.ev(
        `const [a,b]=[...document.querySelectorAll('.painel')].map(p=>p.getBoundingClientRect().left); return {escalas:[...notas.paginas].map(p=>Math.round(p.escala*100)), juntas:a!==b}`,
      );
      // Na janela própria a tela pode ser estreita, e aí uma página fica embaixo da outra, no tamanho normal.
      afirmar(
        e.escalas.every((x) => (e.juntas ? x < 119 && x > 50 : x === 119)),
        "lado a lado, as páginas encolhem para caber",
        e,
      );
    },
    { op: { largura: 1700, altura: 860 } },
  ),
  async marcaTexto(n) {
    await topo(n);
    const p = await n.ondeTexto("volume muda desde"),
      antes = await n.doc();
    await n.tecla("Alt+m");
    await n.riscar([
      [p.x + 6, p.cy],
      [p.x + p.w - 8, p.cy + 2],
    ]);
    let d = await n.doc();
    afirmar(
      /"volume muda desde"\{realce\}/.test(d),
      "marca-texto gruda nas palavras",
      d.slice(0, 200),
    );
    await n.foto(`fotos/realce-${n.motor}.png`);
    await n.tecla("Alt+b");
    await n.riscar([
      [p.x + 30, p.cy],
      [p.x + 50, p.cy],
    ]);
    afirmar(
      (await n.doc()) === antes,
      "a borracha tira o realce",
      (await n.doc()).slice(0, 200),
    );
    await n.tecla("Escape");
  },
  async cor(n) {
    await topo(n);
    const p = await n.ondeTexto("envelope");
    await n.clicar(p.x + 1, p.cy);
    for (let i = 0; i < 8; i++) await n.tecla("Shift+ArrowRight");
    await dorme(60);
    const b = await n.caixa(".cores button", 1);
    await n.clicar(b.cx, b.cy);
    afirmar(
      /"envelope"\{cor\}/.test(await n.doc()),
      "a cor da barra pinta o texto escolhido",
      (await n.doc()).slice(0, 160),
    );
    const e = await n.caixa(".espaco");
    await n.clicar(e.x + 45, e.y + 47);
    await n.clicar(b.cx, b.cy);
    const c = await n.ev(
      `let r; notas.documentos.notaAberta('ataque').mestre.doc.descendants(x=>{if(x.type.name==='espaco') r=x.attrs.tracos.find(t=>t.text==='5 ms').strokeColor}); return r`,
    );
    afirmar(c === "#c92a2a", "e pinta o traço escolhido do mesmo jeito", c);
  },
});
