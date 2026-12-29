// Regressão do que as medições parciais mostraram: posição na tela, lugar da gravação, envio aos pedaços
import fs from "node:fs";
import {
  abrirNota,
  afirmar,
  desdobrar,
  dorme,
  fim,
  noFim,
  opcao,
  rodar,
  topo,
} from "./comum.mjs";
const S = (n) =>
  n.ev(
    `const s=notas.som.som.ler(); return {...s, pos: s.audio?notas.som.posicao(s.audio):null}`,
  );
const nota = (n, content) =>
  n.ev(
    `const it=notas.acervo.criar('nota','Teste',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Teste'}]},...${JSON.stringify(content)}]}); notas.acervo.mudarEstudo({abertas:[it.id],ativa:0}); await new Promise(r=>setTimeout(r,450)); return it.id`,
  );
const p = (t) =>
  t
    ? { type: "paragraph", content: [{ type: "text", text: t }] }
    : { type: "paragraph" };
await rodar({
  async moverNaTela(n) {
    await topo(n);
    const e = await n.caixa(".espaco"),
      onde = () =>
        n.ev(
          `const t=[...document.querySelectorAll('.traco')].find(x=>x.textContent==='5 ms').querySelector('text').getBoundingClientRect(); return [Math.round(t.left),Math.round(t.top)]`,
        );
    const a = await onde();
    await n.clicar(e.x + 45, e.y + 47);
    await n.riscar([
      [e.x + 45, e.y + 47],
      [e.x + 145, e.y + 87],
    ]);
    await dorme(150);
    const b = await onde();
    afirmar(
      Math.abs(b[0] - a[0] - 100) < 3 && Math.abs(b[1] - a[1] - 40) < 3,
      "mover um traço dentro do desenho muda a tela na hora",
      { a, b },
    );
    await n.tecla("Control+z");
    await dorme(100);
    const c = await onde();
    afirmar(Math.abs(c[0] - a[0]) < 2, "e desfazer também", { a, c });
  },
  async gravarNoMeio(n) {
    await nota(n, [p("antes"), p("depois")]);
    const t = await n.ondeTexto("antes");
    await n.clicar(t.x + 3, t.cy);
    await n.tecla("End");
    await n.tecla("Alt+g");
    await dorme(500);
    await n.digitar("anotado");
    await n.tecla("Alt+g");
    await dorme(400);
    let d = await n.doc();
    afirmar(
      /paragraph\("antes"\) material#\w+ paragraph\("anotado"\{momento[^}]*\}\) paragraph\("depois"\)/.test(
        d,
      ),
      "gravar no meio do texto e escrever não emenda no parágrafo seguinte",
      d,
    );
    await nota(n, [
      {
        type: "bullet_list",
        content: [
          { type: "list_item", content: [p("um")] },
          { type: "list_item", content: [p("dois")] },
        ],
      },
      p("fora"),
    ]);
    const u = await n.ondeTexto("um");
    await n.clicar(u.x + 2, u.cy);
    await n.tecla("End");
    await n.tecla("Alt+g");
    await dorme(450);
    await n.digitar("x");
    await n.tecla("Alt+g");
    await dorme(400);
    d = await n.doc();
    afirmar(
      /list_item\(paragraph\("um"\) material#\w+ paragraph\("x"\{momento[^}]*\}\)\) list_item\(paragraph\("dois"\)\)/.test(
        d,
      ),
      "dentro de um item de lista, a gravação fica no item",
      d,
    );
  },
  async pedidoDuplo(n) {
    await nota(n, [p("oi")]);
    await n.ev(
      `const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia=async(c)=>{ window.pedidos=(window.pedidos??0)+1; await new Promise(r=>setTimeout(r,500)); return g(c) }`,
    );
    await n.tecla("Alt+g");
    await n.tecla("Alt+g");
    await dorme(1300);
    const d = await n.doc(),
      q = await n.ev(`return window.pedidos`);
    afirmar(
      q === 1 && (d.match(/material/g) ?? []).length === 1,
      "apertar duas vezes durante o pedido do microfone grava uma vez só",
      { q, d },
    );
    await n.tecla("Alt+g");
    await dorme(300);
  },
  async pedacos(n, s) {
    await nota(n, [p("")]);
    await n.tecla("Alt+g");
    await dorme(6600);
    const id = (await S(n)).audio,
      pasta = s.dados + "/midia",
      arq = () => fs.readdirSync(pasta).find((x) => x.startsWith(id)),
      parcial = arq() && fs.statSync(`${pasta}/${arq()}`).size;
    await dorme(4900);
    const maior = fs.statSync(`${pasta}/${arq()}`).size;
    await n.tecla("Alt+g");
    await dorme(1200);
    const fimTam = fs.statSync(`${pasta}/${arq()}`).size;
    const env = await n.ev(
      `return performance.getEntriesByType('resource').filter(e=>e.name.includes('/api/midia/${id}')).map(e=>e.name.split('?')[1]??'inteiro')`,
    );
    afirmar(
      parcial > 5000 &&
        maior > parcial &&
        fimTam >= maior &&
        env.filter((x) => x === "inteiro").length === 1,
      "a gravação é guardada aos pedaços, sem reenviar tudo",
      { parcial, maior, fimTam, env },
    );
    const ok = await n.ev(
      `const b=await notas.som.carregarSom('${id}'); return b.duration`,
    );
    afirmar(ok > 11, "e o arquivo final toca inteiro", ok);
  },
  async telaCheia(n) {
    await topo(n);
    const w = await n.ondeTexto("Aqui interessa");
    await n.clicar(w.x + 10, w.cy);
    await n.tecla("Alt+g");
    await dorme(500);
    await topo(n);
    const e = await n.caixa(".espaco");
    await n.mover(e.x + 300, e.y + 100);
    await dorme(80);
    const b = await n.caixa(".abrir-quadro");
    await n.clicar(b.cx, b.cy);
    for (let i = 0; i < 40 && !(await n.caixa(".quadro canvas")); i++)
      await dorme(120);
    await dorme(500);
    await n.foto(`fotos/quadro-gravando-${n.motor}.png`);
    const bt = await n.caixa(".no-quadro .gravar");
    afirmar(!!bt, "na tela cheia do Excalidraw dá para parar a gravação");
    await n.tecla("Alt+g");
    await dorme(300);
    afirmar(!(await S(n)).gravando, "pelo botão ou por Alt+G");
  },
  async excluirTocando(n) {
    const o = await n.ev(
      `const r=document.querySelector('.onda').getBoundingClientRect(); return [r.left+10,r.top+15]`,
    );
    await n.clicar(...o);
    await n.tecla(" ");
    await dorme(150);
    await desdobrar(n, "Áudios");
    await opcao(n, "Acorde com ataque de 5 ms", "Excluir");
    const s = await S(n);
    afirmar(
      !s.tocando && !s.audio,
      "tirar do acervo um áudio que toca o faz parar",
      s,
    );
  },
  async riscarEEscrever(n) {
    await nota(n, [p("palavra riscada aqui"), p("outra")]);
    const w = await n.ondeTexto("riscada");
    await n.tecla("Alt+c");
    await n.riscar([
      [w.x, w.y + w.h],
      [w.x + w.w, w.y + w.h + 1],
    ]);
    await n.digitar("comentário");
    afirmar(
      (await n.doc()).includes('aqui comentário"'),
      "riscar e escrever começa outra palavra",
      await n.doc(),
    );
  },
});
