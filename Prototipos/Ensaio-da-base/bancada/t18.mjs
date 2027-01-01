// Regressão do relatório de som: o cursor não sai do lugar, seleção mista, colar gravando, áudio de outra página
import { abrirNota, afirmar, dorme, rodar, topo } from "./comum.mjs";
const S = (n) =>
  n.ev(
    `const s=notas.som.som.ler(); return {...s, pos: s.audio?notas.som.posicao(s.audio):null}`,
  );
const nota = (n, content, nome = "Teste") =>
  n.ev(
    `const it=notas.acervo.criar('nota',${JSON.stringify(nome)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${JSON.stringify(nome)}}]},...${JSON.stringify(content)}]}); notas.acervo.mudarEstudo({abertas:[it.id],ativa:0}); await new Promise(r=>setTimeout(r,450)); return it.id`,
  );
const p = (t) =>
  t
    ? { type: "paragraph", content: [{ type: "text", text: t }] }
    : { type: "paragraph" };
const audios = (n) =>
  n.ev(
    `return [...notas.acervo.itens.values()].filter(i=>i.tipo==='audio').map(i=>i.id)`,
  );
const sublinhar = async (n, t) => {
  const w = await n.ondeTexto(t);
  await n.tecla("Alt+c");
  await n.riscar([
    [w.x, w.y + w.h],
    [w.x + w.w, w.y + w.h + 1],
  ]);
  await dorme(60);
  return w;
};
const noFimDe = async (n, t) => {
  const w = await n.ondeTexto(t);
  await n.clicar(w.x + 3, w.cy);
  await n.tecla("End");
};
await rodar({
  async cursorEspera(n) {
    await nota(n, [p("palavra riscada aqui"), p("escrevo embaixo")]);
    await noFimDe(n, "escrevo embaixo");
    await n.digitar(" a frase");
    await sublinhar(n, "riscada");
    afirmar(
      !!(await n.caixa(".cursor-espera")),
      "o cursor aparece esperando no lugar",
    );
    await n.foto(`fotos/cursor-espera-${n.motor}.png`);
    await n.digitar(" e continuo");
    let d = await n.doc();
    afirmar(
      d.includes('paragraph("escrevo embaixo a frase e continuo")') &&
        /"riscada"\{risco/.test(d),
      "riscar no meio de uma frase não tira a frase do lugar",
      d,
    );
    afirmar(
      !(await n.caixa(".cursor-espera")),
      "e some quando a escrita volta",
    );
    await sublinhar(n, "palavra");
    await n.tecla("Delete");
    await dorme(60);
    await n.digitar("!");
    d = await n.doc();
    afirmar(
      d.includes('e continuo!"') && /paragraph\("palavra " "riscada"/.test(d),
      "apagar o risco recém-feito também volta para a frase",
      d,
    );
    await sublinhar(n, "palavra");
    await n.tecla("Escape");
    await n.digitar("?");
    d = await n.doc();
    afirmar(d.includes('e continuo!?"'), "Esc devolve o cursor à frase", d);
    await sublinhar(n, "aqui");
    await n.tecla("Enter");
    await n.digitar("nova");
    d = await n.doc();
    afirmar(
      /e continuo!\?"\) paragraph\("nova"\)/.test(d),
      "Enter depois de riscar abre a linha onde se escrevia",
      d,
    );
    await n.tecla("Control+z");
    d = await n.doc();
    afirmar(
      /"aqui"\{risco/.test(d) && !d.includes("nova"),
      "desfazer a linha mantém o risco",
      d,
    );
  },
  async semLugar(n) {
    await nota(n, [p("palavra riscada aqui"), p("outra")]);
    await sublinhar(n, "riscada");
    await n.digitar("nota");
    const d = await n.doc();
    afirmar(
      d.includes('aqui nota"'),
      "sem cursor posto por mim, o texto vai para junto do risco",
      d,
    );
  },
  async desenhoNovo(n) {
    await nota(n, [p("primeira"), p("")]);
    await noFimDe(n, "primeira");
    await n.digitar(" linha");
    const u = await n.caixa(".ProseMirror > p:last-child");
    await n.tecla("Alt+c");
    await n.riscar([
      [u.x + 40, u.y + 60],
      [u.x + 140, u.y + 90],
      [u.x + 200, u.y + 60],
    ]);
    await dorme(80);
    await n.digitar("legenda");
    const d = await n.doc();
    afirmar(
      /espaco<freedraw> paragraph\("legenda"\)/.test(d),
      "um desenho novo leva a escrita para baixo dele",
      d,
    );
  },
  async trechoGuardado(n) {
    const [a] = await audios(n);
    await nota(n, [
      p("frase para ligar"),
      { type: "material", attrs: { id: a } },
      p("fim"),
    ]);
    const w = await n.ondeTexto("frase para");
    await n.riscar([
      [w.x + 1, w.cy],
      [w.x + w.w - 1, w.cy],
    ]);
    await dorme(80);
    const o = await n.caixa(".onda");
    await n.clicar(o.x + o.w / 2, o.y + 15);
    await dorme(80);
    afirmar(
      !!(await n.caixa(".a-espera")),
      "o trecho escolhido continua à vista ao clicar na onda",
    );
    await n.foto(`fotos/trecho-espera-${n.motor}.png`);
    await n.tecla("Control+j");
    let d = await n.doc();
    afirmar(
      /"frase para"\{momento/.test(d),
      "Ctrl+J liga o trecho guardado",
      d,
    );
    await n.digitar("X");
    d = await n.doc();
    afirmar(
      d.includes("X") && /frase para/.test(d),
      "e digitar depois não apaga o trecho",
      d,
    );
  },
  async riscoEOnda(n) {
    const [a] = await audios(n);
    await nota(n, [
      p("palavra riscada aqui"),
      { type: "material", attrs: { id: a } },
      p("escrevo"),
    ]);
    await noFimDe(n, "escrevo");
    await n.digitar(" isto");
    await sublinhar(n, "riscada");
    const o = await n.caixa(".onda");
    await n.clicar(o.x + o.w / 2, o.y + 15);
    await n.tecla("Control+j");
    await dorme(80);
    const l = await n.ev(
      `return notas.foco.ler().editor.pagina.ligacoes('${a}').map(x=>x.traco?'traço':x.texto)`,
    );
    afirmar(
      l.join() === "traço",
      "riscar, clicar na onda e Ctrl+J liga o risco",
      l,
    );
    await n.digitar("mesmo");
    const d = await n.doc();
    afirmar(
      d.includes("escrevo istomesmo"),
      "e digitar continua a frase de antes",
      d,
    );
  },
  async mista(n) {
    const [a] = await audios(n);
    await nota(n, [
      { type: "material", attrs: { id: a } },
      p("começo"),
      { type: "espaco", attrs: { altura: 60, tracos: [] } },
      p("termino"),
    ]);
    const o = await n.caixa(".onda");
    await n.clicar(o.x + o.w / 3, o.y + 15);
    const w = await n.ondeTexto("começo"),
      v = await n.ondeTexto("termino");
    await n.riscar([
      [w.x + 1, w.cy],
      [v.x + v.w - 2, v.cy],
    ]);
    await dorme(80);
    await n.tecla("Control+j");
    await dorme(80);
    let d = await n.doc();
    afirmar(
      /"começo"\{momento/.test(d) &&
        /espaco[^ ]*\{/.test(d) &&
        /"termino"\{momento/.test(d),
      "Ctrl+J numa seleção mista liga texto e desenho",
      d,
    );
    await n.tecla("Control+j");
    d = await n.doc();
    afirmar(!/momento|espaco[^ ]*\{/.test(d), "e de novo solta os dois", d);
  },
  async colarGravando(n) {
    await nota(n, [p("")]);
    await n.clicar(
      ...(await n.ev(
        `const r=document.querySelector('.ProseMirror > p').getBoundingClientRect(); return [r.left+20,r.top+12]`,
      )),
    );
    await n.tecla("Alt+g");
    await dorme(500);
    await n.digitar("abc ");
    await n.ev(`notas.foco.ler().editor.vista.pasteText('colado'); return 1`);
    await n.digitar(" e segue");
    await n.tecla("Alt+g");
    await dorme(400);
    const d = await n.doc();
    afirmar(
      /" ?e segue"\{momento|e segue"\{momento/.test(d) ||
        /\{momento[^}]*\}[^"]*"[^"]*e segue/.test(d),
      "depois de colar, o que se escreve continua ligado",
      d,
    );
  },
  async outraPagina(n) {
    const [a, b] = await audios(n);
    const A = await nota(n, [{ type: "material", attrs: { id: a } }], "Nota A");
    await n.tecla("Alt+t");
    await dorme(250);
    await n.tecla("Alt+t");
    await dorme(80);
    afirmar((await S(n)).audio === a, "toca o áudio da página");
    await nota(n, [{ type: "material", attrs: { id: b } }], "Nota B");
    await n.tecla("Alt+t");
    await dorme(250);
    const s = await S(n);
    afirmar(
      s.tocando && s.audio === b,
      "em outra nota, Alt+T toca o áudio dela",
      s,
    );
    await n.tecla("Alt+t");
  },
  async ondaGravando(n) {
    await nota(n, [p("antes")]);
    await noFimDe(n, "antes");
    await n.tecla("Alt+g");
    await dorme(450);
    await n.digitar("um");
    const o = await n.caixa(".onda");
    await n.clicar(o.x + o.w / 2, o.y + 15);
    await n.digitar(" dois");
    await n.tecla("Alt+g");
    await dorme(300);
    await n.digitar(" três");
    const d = await n.doc();
    afirmar(
      /um dois/.test(d.replace(/"\{[^}]*\} "/g, "")) && d.includes("três"),
      "clicar na onda gravando não perde o que se digita",
      d,
    );
  },
  async abaixoDoDesenho(n) {
    await topo(n);
    const e = await n.caixa(".espaco");
    await n.clicar(e.x + 45, e.y + 47);
    await n.tecla("Alt+g");
    await dorme(500);
    await n.digitar("voz");
    await n.tecla("Alt+g");
    await dorme(300);
    const d = await n.doc();
    afirmar(
      /espaco<[^>]*> material#\w+ paragraph\("voz"/.test(d),
      "com um traço de desenho escolhido, a gravação entra logo abaixo dele",
      d,
    );
  },
  async microfone(n) {
    await nota(n, [p("oi")]);
    // Sem alguém que o guarde, o WebKit pode refazer o mediaDevices e perder a troca.
    await n.ev(
      `window.__microfones=navigator.mediaDevices; __microfones.getUserMedia=async()=>{ throw new DOMException('x','NotReadableError') }`,
    );
    await n.tecla("Alt+g");
    let t = false;
    for (let k = 0; k < 20 && !t; k++) {
      await dorme(100);
      t = await n.ev(
        `return document.body.innerText.includes('ocupado por outro programa')`,
      );
    }
    afirmar(t, "microfone ocupado tem aviso próprio");
  },
});
