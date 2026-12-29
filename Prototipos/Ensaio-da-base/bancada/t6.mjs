import {
  abrirNota,
  afirmar,
  dorme,
  fim,
  noFim,
  rodar,
  topo,
} from "./comum.mjs";
const alca = async (n, x, y) => {
  await n.mover(x, y);
  await dorme(60);
  return n.caixa(".alca:not([hidden])");
};
await rodar({
  async arrastarColuna(n) {
    if (!n.arrastarHtml) return;
    await fim(n);
    const antes = await n.doc();
    const p = await n.ondeTexto("Falta testar com 80 ms."),
      q = await n.ondeTexto("O ataque lento esconde");
    const a = await alca(n, p.x + 20, p.cy);
    afirmar(
      !!a && Math.abs(a.cy - p.cy) < 8,
      "a alça aparece ao lado do parágrafo",
      a,
    );
    const par = await n.ev(
      `const e=[...document.querySelectorAll('.ProseMirror > p')].find(x=>x.textContent.startsWith('O ataque lento')); const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}`,
    );
    const ok = await n.arrastarHtml([
      [a.cx, a.cy],
      [par.x + par.w * 0.6, par.y + 20],
      [par.x + par.w - 20, par.y + par.h / 2],
    ]);
    const d = await n.doc();
    afirmar(
      ok &&
        /colunas\(coluna\(paragraph\("O ataque lento[^)]*\)\) coluna\(paragraph\("Falta testar com 80 ms\."\)\)\) paragraph\)$/.test(
          d,
        ),
      "soltar na beirada direita põe lado a lado",
      d.slice(-330),
    );
    await n.foto(`fotos/colunas-${n.motor}.png`);
    await n.tecla("Control+z");
    afirmar(
      (await n.doc()) === antes,
      "um Ctrl+Z desfaz",
      (await n.doc()).slice(-200),
    );
    // da biblioteca para a página
    const l = await n.ev(
      `const b=[...document.querySelectorAll('.biblioteca li button')].find(x=>x.textContent==='LFO'); const r=b.getBoundingClientRect(); return [r.left+20,r.top+10]`,
    );
    const t = await n.ondeTexto("Falta testar com 80 ms.");
    await n.arrastarHtml([l, [t.x + 50, t.cy + 4], [t.x + 60, t.y + t.h]]);
    afirmar(
      /Falta testar com 80 ms\."\) material#lfo/.test(await n.doc()),
      "arrastar da biblioteca mostra a nota ali",
      (await n.doc()).slice(-120),
    );
  },
  async menu(n) {
    await fim(n);
    const antes = await n.doc(),
      h = await n.ondeTexto("O que ficou claro");
    const a = await alca(n, h.x + 20, h.cy);
    await n.clicar(a.cx, a.cy);
    const itens = await n.ev(
      `return [...document.querySelectorAll('.menu button')].map(b=>b.textContent)`,
    );
    afirmar(
      itens.includes("Extrair seção para nova nota"),
      "clicar na alça abre as opções",
      itens,
    );
    await n.foto(`fotos/menu-${n.motor}.png`);
    await n.ev(
      `[...document.querySelectorAll('.menu button')].find(b=>b.textContent==='Extrair seção para nova nota').click()`,
    );
    await dorme(400);
    const d = await n.doc("ataque"),
      id = d.match(/material#(\w+) paragraph\)$/)?.[1];
    afirmar(!!id, "a seção vira nota e continua no lugar", d.slice(-160));
    afirmar(
      (await n.doc(id)).startsWith(
        'doc(titulo("O que ficou claro") paragraph("O ataque lento',
      ),
      "com o conteúdo",
      (await n.doc(id)).slice(0, 120),
    );
    await n.ev(`notas.foco.ler().editor?.vista.focus()`);
    await n.tecla("Control+z");
    afirmar((await n.doc("ataque")) === antes, "e dá para desfazer");
  },
  async sugestoes(n) {
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar("/lis");
    await dorme(80);
    afirmar(
      (
        await n.ev(
          `return document.querySelector('.sugestoes [aria-selected=true]')?.textContent`,
        )
      )?.startsWith("Lista"),
      '"/lis" sugere Lista',
    );
    await n.tecla("Enter");
    await n.digitar("um\ndois");
    afirmar(
      /bullet_list\(list_item\(paragraph\("um"\)\) list_item\(paragraph\("dois"\)\)\)/.test(
        await n.doc(),
      ),
      "Enter aplica",
      (await n.doc()).slice(-120),
    );
    await n.tecla("Enter");
    await n.tecla("Enter");
    await n.digitar("ver [[osc");
    await dorme(80);
    await n.tecla("Enter");
    await n.digitar("e fim");
    afirmar(
      /paragraph\("ver " vinculo#osciladores " e fim"\)/.test(await n.doc()),
      "[[ vincula nota",
      (await n.doc()).slice(-120),
    );
    await n.tecla("Enter");
    await n.digitar("![[lf");
    await dorme(80);
    await n.tecla("Enter");
    await dorme(300);
    afirmar(
      /material#lfo paragraph\)$/.test(await n.doc()),
      "![[ mostra a nota ali",
      (await n.doc()).slice(-100),
    );
    await n.foto(`fotos/sugestoes-${n.motor}.png`);
  },
  async buscar(n) {
    await n.tecla("Control+k");
    await dorme(80);
    await n.digitar("ressonancia corte");
    await dorme(150);
    const r = await n.ev(
      `return [...document.querySelectorAll('.achados > div')].map(d=>d.textContent)`,
    );
    afirmar(
      r[0]?.startsWith("Filtros") &&
        r.some((x) => x.includes("escrito no desenho")),
      "acha sem acento, inclusive o que está no desenho",
      r,
    );
    await n.foto(`fotos/busca-${n.motor}.png`);
    await n.tecla("Shift+Enter");
    await dorme(700);
    const e = await n.ev(
      `return {ab:notas.acervo.estudo().abertas, foco:notas.foco.ler().editor.id, marca:!!document.querySelector('.marca-achado')}`,
    );
    afirmar(
      e.ab.join() === "ataque,filtros" && e.foco === "filtros" && e.marca,
      "Shift+Enter abre ao lado, no trecho, sem fechar o que estava aberto",
      e,
    );
    await n.tecla("Control+k");
    await n.digitar("vibrato");
    await dorme(120);
    await n.tecla("Alt+Enter");
    await dorme(500);
    afirmar(
      (await n.ev(
        `return document.querySelector('.espiada .titulo')?.textContent`,
      )) === "LFO",
      "Alt+Enter espia",
    );
    await n.foto(`fotos/espiar-${n.motor}.png`);
    await n.tecla("Escape");
    await dorme(150);
    const f = await n.ev(
      `return {espia:!!document.querySelector('.espiada'), foco:notas.foco.ler().editor?.id, ativo:document.activeElement?.className}`,
    );
    afirmar(
      !f.espia && f.ativo.includes("ProseMirror"),
      "Esc fecha e devolve o cursor",
      f,
    );
  },
  async retomar(n, s) {
    await fim(n);
    const p = await n.ondeTexto("Falta testar com 80 ms.");
    await n.clicar(p.x + 80, p.cy);
    await n.tecla("End");
    await n.digitar(" Amanhã eu vejo.");
    await dorme(2200);
    const fs = await import("node:fs"),
      e = s.estudos();
    afirmar(
      e[0].parada?.trecho.endsWith("Amanhã eu vejo."),
      "guarda onde parou",
      e[0].parada,
    );
    e[0].parada.quando = new Date(Date.now() - 26 * 3600e3).toISOString();
    s.guardarEstudos(e);
    await n.recarregarPronto();
    await dorme(1100);
    afirmar(
      (await n.ev(
        `return document.querySelector('.proximo textarea').value`,
      )) === "Gravar o acorde com ataque de 80 ms e comparar",
      "no dia seguinte, o próximo passo está no topo",
    );
    const v = await n.ev(
      `const m=document.querySelector('.marca-parada'); if(!m) return null; const r=m.getBoundingClientRect(); return {t:m.textContent,visivel:r.top>44&&r.bottom<innerHeight}`,
    );
    afirmar(
      v?.visivel && v.t.includes("Amanhã"),
      "e a página já abre ali, com a marca",
      v,
    );
    await n.foto(`fotos/retomada-${n.motor}.png`);
  },
});
