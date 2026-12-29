// Regressão do relatório de traços
import { abrirNota, afirmar, dorme, noFim, rodar, topo } from "./comum.mjs";
const nota = (n, content, nome = "Teste") =>
  n.ev(
    `const it=notas.acervo.criar('nota',${JSON.stringify(nome)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${JSON.stringify(nome)}}]},...${JSON.stringify(content)}]}); notas.acervo.mudarEstudo({abertas:[it.id],ativa:0}); await new Promise(r=>setTimeout(r,450)); return it.id`,
  );
const p = (t) =>
  t
    ? { type: "paragraph", content: [{ type: "text", text: t }] }
    : { type: "paragraph" };
const lista = (...t) => ({
  type: "bullet_list",
  content: t.map((x) => ({ type: "list_item", content: [p(x)] })),
});
/** Cada traço: as palavras, ou o bloco, a que está preso, e onde a figura aparece na tela. */
const tracos = (n) =>
  n.ev(
    `return notas.foco.ler().editor.pagina.raiz ? [...notas.foco.ler().editor.camada.pecas.values()].map(x=>{ const ed=notas.foco.ler().editor, r=x.el.getBoundingClientRect(), a=x.ancora; return { em: a.tipo==='texto' ? ed.vista.state.doc.textBetween(a.de,a.ate,'|','|') : ed.vista.state.doc.nodeAt(a.pos).type.name, margem:!!a.margem, x:Math.round(r.left), y:Math.round(r.top) } }) : []`,
  );
const sub = async (n, t) => {
  const w = await n.ondeTexto(t);
  await n.riscar([
    [w.x, w.y + w.h],
    [w.x + w.w, w.y + w.h + 1],
  ]);
};
const circulo = async (n, t) => {
  const w = await n.ondeTexto(t),
    a = w.w / 2 + 7,
    b = w.h / 2 + 4;
  await n.riscar(
    Array.from({ length: 17 }, (_, i) => [
      w.cx + a * Math.cos((i / 16) * 6.28),
      w.cy + b * Math.sin((i / 16) * 6.28),
    ]),
  );
  return w;
};
const claro = (n, t) => n.ondeTexto(t);
await rodar({
  async seguidos(n) {
    await nota(n, [p("primeira linha de texto"), p("segunda linha de texto")]);
    await n.tecla("Alt+c");
    await sub(n, "primeira");
    await sub(n, "segunda");
    await sub(n, "texto");
    await dorme(100);
    const t = await tracos(n);
    afirmar(
      t
        .map((x) => x.em)
        .sort()
        .join() === "primeira,segunda,texto",
      "riscos seguidos ficam cada um na sua palavra",
      t,
    );
  },
  async letrasNaMargem(n) {
    await nota(n, [p("primeira linha de texto"), p("segunda linha de texto")]);
    const w = await n.ondeTexto("primeira"),
      r = await n.ev(
        `return document.querySelector('.ProseMirror').getBoundingClientRect().right`,
      );
    await n.tecla("Alt+c");
    for (let i = 0; i < 4; i++)
      await n.riscar([
        [r + 12 + i * 9, w.y],
        [r + 16 + i * 9, w.y + 30],
      ]);
    await dorme(100);
    const t = await tracos(n);
    afirmar(
      t.length === 4 && t.every((x) => x.em === "primeira" && x.margem),
      "letras escritas na margem continuam juntas",
      t,
    );
  },
  async margemDeLista(n) {
    await nota(n, [
      lista("Senoide", "Dente de serra", "Quadrada"),
      p("depois"),
    ]);
    const w = await n.ondeTexto("Dente"),
      antes = await claro(n, "depois");
    await n.tecla("Alt+c");
    await n.riscar([
      [w.x - 45, w.y - 2],
      [w.x - 45, w.y + w.h + 2],
    ]);
    await dorme(1500);
    await n.riscar([
      [w.x - 60, w.cy],
      [w.x - 38, w.cy + 1],
    ]);
    await dorme(100);
    const t = await tracos(n),
      d = await claro(n, "depois");
    afirmar(
      t.length === 2 &&
        t.every((x) => x.em === "Dente") &&
        Math.abs(d.y - antes.y) < 1,
      "riscar na margem de uma lista prende ao item, sem empurrar o texto",
      { t, antes: antes.y, d: d.y },
    );
  },
  async moverJuntos(n) {
    await nota(n, [
      p("ataque lento esconde o começo"),
      p("falta testar com oitenta"),
    ]);
    await n.tecla("Alt+c");
    await circulo(n, "esconde");
    await dorme(1500);
    await circulo(n, "testar");
    await n.tecla("Escape");
    await dorme(100);
    const a = await n.ondeTexto("esconde"),
      b = await n.ondeTexto("testar");
    await n.clicar(a.x - 7, a.cy);
    await n.ev(
      `const ed=notas.foco.ler().editor; ed.escolher([...ed.camada.pecas.keys()]); return 1`,
    );
    const antes = await tracos(n);
    await n.riscar([
      [a.x - 7, a.cy],
      [a.x - 4, a.cy + 3],
      [a.x - 1, a.cy + 5],
    ]);
    await dorme(150);
    const t = await tracos(n);
    afirmar(
      t
        .map((x) => x.em)
        .sort()
        .join() === "esconde,testar" && Math.abs(t[0].x - antes[0].x - 6) < 3,
      "mover vários juntos mantém cada um na sua palavra",
      { antes, t, b: b.x },
    );
  },
  async seta(n) {
    await nota(n, [
      p("primeira linha"),
      p("o volume muda com o tempo e depois some devagar"),
    ]);
    const w = await n.ondeTexto("muda"),
      r = await n.ev(
        `return document.querySelector('.ProseMirror').getBoundingClientRect().right`,
      );
    await n.tecla("Alt+s");
    await n.riscar([
      [r + 40, w.y - 60],
      [w.x + w.w + 1, w.cy],
    ]);
    await dorme(100);
    let t = await tracos(n);
    afirmar(t[0]?.em === "muda", "a seta fica presa à palavra que aponta", t);
    await n.tecla("Escape");
    const o = await n.ondeTexto("o volume");
    await n.clicar(o.x + 1, o.cy);
    await n.tecla("Home");
    const x0 = (await n.ondeTexto("muda")).x;
    await n.digitar("que eu vi ");
    await dorme(120);
    const d = (await n.ondeTexto("muda")).x - x0,
      u = await tracos(n);
    afirmar(Math.abs(u[0].x - t[0].x - d) < 3, "e acompanha a palavra", {
      d,
      antes: t[0].x,
      depois: u[0].x,
    });
  },
  async marcaNoDesenho(n) {
    await topo(n);
    const e = await n.caixa(".espaco");
    await n.tecla("Alt+m");
    await n.riscar([
      [e.x + 330, e.y + 90],
      [e.x + 440, e.y + 92],
    ]);
    await dorme(120);
    await n.tecla("Escape");
    await n.tecla("Escape");
    const antes = (await tracos(n)).length;
    await n.clicar(e.x + 385, e.y + 91);
    const s = await n.ev(
      `return notas.foco.ler().editor.vista.state.selection.constructor.name+':'+(notas.foco.ler().editor.escolhidos?.size??0)`,
    );
    await n.tecla("Delete");
    await dorme(100);
    const t = await tracos(n);
    afirmar(
      t.length === antes - 1,
      "clicar no marca-texto de um desenho escolhe só ele",
      { s, antes, depois: t.length },
    );
  },
  async marcaFora(n) {
    await nota(n, [
      p(
        "primeira linha de texto que segue por bastante espaço até dobrar para a linha de baixo, e continua por mais um tanto",
      ),
    ]);
    const w = await n.ondeTexto("primeira linha");
    await n.tecla("Alt+m");
    await n.riscar([
      [w.x - 8, w.cy],
      [w.x + w.w, w.cy + 1],
    ]);
    await dorme(100);
    let d = await n.doc();
    afirmar(
      /"primeira linha"\{realce/.test(d),
      "marca-texto que começa antes do texto vira realce",
      d,
    );
  },
  async margemDireita(n) {
    await nota(n, [
      p(
        "primeira linha de texto que segue por bastante espaço até dobrar para a linha de baixo, e continua por mais um tanto depois disso tudo",
      ),
    ]);
    const w = await n.ondeTexto("primeira"),
      r = await n.ev(
        `return document.querySelector('.ProseMirror').getBoundingClientRect().right`,
      );
    await n.tecla("Alt+c");
    await n.riscar([
      [r + 10, w.cy],
      [r + 30, w.cy + 8],
      [r + 40, w.cy - 4],
    ]);
    await dorme(100);
    const t = await tracos(n);
    afirmar(
      t[0]?.em === "primeira" && t[0].margem,
      "anotar na margem direita prende à linha daquela altura",
      t,
    );
  },
  async entrePaineis(n) {
    const A = await nota(n, [p("escrita ao lado")], "Nota A"),
      B = await nota(n, [p("palavra circulada aqui")], "Nota B");
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['${B}','${A}'],ativa:0}); await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    await n.tecla("Alt+c");
    const w = await circulo(n, "circulada");
    await n.tecla("Escape");
    await dorme(100);
    const alvo = await n.ondeTexto("escrita ao");
    await n.apertar(w.x - 7, w.cy);
    await n.mover(w.x + 40, w.cy + 30);
    await n.mover(alvo.cx, alvo.cy + 2);
    await dorme(60);
    await n.foto(`fotos/entre-paineis-${n.motor}.png`);
    await n.mover(alvo.x + alvo.w / 2 - w.w / 2 - 7, alvo.cy);
    await n.largar(alvo.x + alvo.w / 2 - w.w / 2 - 7, alvo.cy);
    await dorme(200);
    const [a, b] = await n.ev(
      `return ['${A}','${B}'].map(i=>JSON.stringify(notas.documentos.notaAberta(i).mestre.doc.toJSON()).split('freedraw').length-1)`,
    );
    afirmar(
      a === 1 && b === 0,
      "um traço arrastado para a página ao lado muda de nota",
      { a, b },
    );
    await n.tecla("Control+z");
    await dorme(100);
    const v = await n.ev(
      `return ['${A}','${B}'].map(i=>JSON.stringify(notas.documentos.notaAberta(i).mestre.doc.toJSON()).split('freedraw').length-1)`,
    );
    afirmar(v.join() === "0,1", "e um Ctrl+Z só desfaz", v);
  },
  async colarNaFrase(n) {
    await topo(n);
    const e = await n.caixa(".espaco");
    await n.clicar(e.x + 45, e.y + 47);
    await n.tecla("Control+c");
    await dorme(100);
    const antes = await n.doc(),
      w = await n.ondeTexto("desde o toque");
    await n.clicar(w.x + 1, w.cy);
    await n.tecla("Control+v");
    await dorme(250);
    const d = await n.doc();
    if (d === antes)
      return console.log("  (área de transferência indisponível aqui)");
    afirmar(
      /desde o toque/.test(d.match(/paragraph\("O envelope[^)]*\)/)?.[0] ?? ""),
      "colar um desenho no meio da frase não parte a frase",
      d.slice(0, 500),
    );
  },
  async itemVazio(n) {
    await nota(n, [lista("um", "dois"), p("depois")]);
    const u = await n.ondeTexto("um");
    await n.clicar(u.x + 2, u.cy);
    await n.tecla("End");
    await n.tecla("Enter");
    await dorme(80);
    const c = await n.ev(
      `const v=notas.foco.ler().editor.vista, c=v.coordsAtPos(v.state.selection.head); return [c.left,c.top]`,
    );
    await n.tecla("Alt+c");
    await n.riscar([
      [c[0] + 20, c[1] + 4],
      [c[0] + 60, c[1] + 18],
      [c[0] + 90, c[1] + 6],
    ]);
    await dorme(300);
    const d = await n.doc(),
      t = await tracos(n);
    afirmar(
      /list_item\(paragraph espaco<freedraw>/.test(d),
      "desenhar num item vazio abre o desenho dentro do item",
      d,
    );
    afirmar(
      Math.abs(t[0].x - c[0] - 20) < 5 && Math.abs(t[0].y - c[1] - 4) < 5,
      "no lugar em que foi feito",
      { c, t },
    );
  },
  async setas(n) {
    await nota(n, [
      p("palavra riscada aqui"),
      { type: "espaco", attrs: { altura: 60, tracos: [] } },
      p("fim"),
    ]);
    await n.tecla("Alt+c");
    await sub(n, "riscada");
    await n.tecla("Escape");
    await n.tecla("ArrowRight");
    await n.digitar("k");
    let d = await n.doc();
    afirmar(
      /"?riscada"?\{risco[^}]*\} "k aqui|riscadak|"riscada"\{risco×1\} "k aqui"/.test(
        d,
      ),
      "seta para a direita leva ao fim da palavra riscada",
      d,
    );
  },
  async quebra(n) {
    await nota(n, [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "primeira linha" },
          { type: "quebra" },
          { type: "text", text: "segunda parte" },
        ],
      },
    ]);
    await n.tecla("Alt+c");
    await circulo(n, "segunda");
    await dorme(80);
    const t = await tracos(n);
    afirmar(
      t[0]?.em === "segunda",
      "circular depois de Shift+Enter prende só à palavra",
      t,
    );
  },
  async desistir(n) {
    await nota(n, [p("palavra riscada aqui")]);
    await n.tecla("Alt+c");
    const w = await circulo(n, "riscada");
    await n.tecla("Escape");
    const a = await tracos(n);
    await n.apertar(w.x - 7, w.cy);
    await n.mover(w.x + 60, w.cy + 40);
    await n.tecla("Control+z");
    await n.largar(w.x + 60, w.cy + 40);
    await dorme(100);
    const t = await tracos(n),
      sobra = await n.caixa(".no-ar");
    afirmar(
      t.length === 1 && t[0].x === a[0].x && !sobra,
      "Ctrl+Z no meio do arraste só desiste do arraste",
      { a, t },
    );
  },
});
