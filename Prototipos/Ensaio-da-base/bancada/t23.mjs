// Andar entre notas: um clique abre, cada nota volta no ponto em que foi deixada, e a retomada não põe nada na frente da página.
import { abrirNota, afirmar, desdobrar, dorme, rodar, topo } from "./comum.mjs";
const naLista = (n, titulo) =>
  n.ev(
    `const r=[...document.querySelectorAll('.biblioteca li > button:first-child')].find(x=>x.textContent===${JSON.stringify(titulo)}).getBoundingClientRect(); return {x:r.left+30,y:r.top+12}`,
  );
const clicarNa = async (n, titulo, op) => {
  const p = await naLista(n, titulo);
  await n.clicar(p.x, p.y, op);
  await dorme(350);
};
const com = async (n, tecla, f) => {
  await n.segurar(tecla);
  try {
    await f();
  } finally {
    await n.soltarTecla(tecla);
  }
};
const tela = (n) =>
  n.ev(
    `return {abertas:[...document.querySelectorAll('.paginas > .painel')].map(p=>p.dataset.painel).join(), marcada:document.querySelector('.biblioteca li.ativa')?.firstChild.textContent, foco:document.activeElement?.closest('.painel')?.dataset.painel}`,
  );
const clicarNoTitulo = async (n, i) => {
  const t = await n.caixa(".paginas > .painel .titulo", i);
  await n.clicar(t.x + 40, t.cy);
  await dorme(120);
};
/** Muda o estudo guardado e abre de novo, como no dia seguinte. */
const reabrir = async (n, s, mudar) => {
  await dorme(1900);
  const e = s.estudos();
  mudar(e[0]);
  s.guardarEstudos(e);
  await n.recarregarPronto();
  await dorme(1000);
  return e[0];
};
const ontem = () => new Date(Date.now() - 24 * 3600e3).toISOString();
const marca = (n) =>
  n.ev(
    `const m=document.querySelector('.marca-parada'), r=m?.getBoundingClientRect(), a=document.querySelector('.area').getBoundingClientRect(); return {texto:m?.textContent ?? null, visivel:!!r&&r.top>=a.top&&r.bottom<=a.bottom-70, lista:document.querySelector('.biblioteca li.parada')?.firstChild.textContent ?? null, dica:document.querySelector('.biblioteca li.parada > button')?.title, rolagem:Math.round(document.querySelector('.area').scrollTop)}`,
  );
const largo = (f) => {
  f.op = { largura: 2120, altura: 900 };
  return f;
};
await rodar({
  async umClique(n) {
    const antes = await n.doc("ataque");
    await clicarNa(n, "LFO");
    let t = await tela(n);
    afirmar(
      t.abertas === "lfo" && t.marcada === "LFO" && t.foco === "lfo",
      "um clique abre a nota no lugar da outra, com o cursor nela",
      t,
    );
    await n.digitar(" um");
    await clicarNa(n, "LFO");
    await n.digitar(" dois");
    afirmar(
      / um dois"/.test(await n.doc("lfo")) && (await n.doc("ataque")) === antes,
      "clicar de novo na mesma não tira o cursor do lugar",
      (await n.doc("lfo")).slice(-120),
    );
    await clicarNa(n, "Filtros", { vezes: 2 });
    t = await tela(n);
    afirmar(
      t.abertas === "filtros" && t.foco === "filtros",
      "dois cliques, por costume, dão no mesmo",
      t,
    );
    await com(n, "Control", () => clicarNa(n, "Osciladores"));
    t = await tela(n);
    afirmar(
      t.abertas === "filtros,osciladores" && t.foco === "osciladores",
      "Ctrl+clique abre ao lado",
      t,
    );
    await n.ev(
      `[...document.querySelectorAll('.biblioteca li > button:first-child')].find(x=>x.textContent==='LFO').focus()`,
    );
    await n.tecla("Alt+Enter");
    await dorme(350);
    const espiada = await n.ev(
      `return document.querySelector('.espiada .titulo')?.textContent`,
    );
    await n.tecla("Escape");
    await dorme(150);
    const depois = await tela(n);
    afirmar(
      espiada === "LFO" &&
        depois.abertas === t.abertas &&
        depois.foco === "osciladores",
      "Alt+Enter espia, e Esc volta",
      { espiada, depois },
    );
    await n.ev(
      `[...document.querySelectorAll('.biblioteca li > button:first-child')].find(x=>x.textContent==='Ataque da nota').focus()`,
    );
    await n.tecla("Enter");
    await dorme(350);
    t = await tela(n);
    afirmar(
      t.abertas === "filtros,ataque" && t.foco === "ataque",
      "Enter faz o mesmo pelo teclado",
      t,
    );
  },
  async voltarAoPonto(n) {
    await topo(n);
    const p = await n.ondeTexto("interessa");
    await n.clicar(p.x + p.w / 2, p.cy);
    await n.digitar("UM");
    await n.ev(`document.querySelector('.area').scrollTop=130`);
    await clicarNa(n, "LFO");
    await n.digitar("X");
    await clicarNa(n, "Ataque da nota");
    const r = await n.ev(
      `return Math.round(document.querySelector('.area').scrollTop)`,
    );
    await n.digitar("DOIS");
    let d = await n.doc("ataque");
    afirmar(
      /int\w*UMDOIS\w*a /.test(d),
      "ao voltar, o cursor está no meio da palavra em que ficou",
      d.slice(d.indexOf("Aqui"), d.indexOf("Aqui") + 60),
    );
    afirmar(
      Math.abs(r - 130) < 3,
      "e a página está na mesma altura, mesmo saindo logo depois de rolar",
      r,
    );
    await n.ev(`document.querySelector('.area').scrollTop=400`);
    await dorme(100);
    const o = await n.caixa(".onda");
    await n.clicar(o.cx, o.cy);
    await dorme(80);
    await clicarNa(n, "LFO");
    await clicarNa(n, "Ataque da nota");
    await n.digitar("TRES");
    d = await n.doc("ataque");
    afirmar(
      /UMDOISTRES/.test(d),
      "com um áudio escolhido, o cursor que esperava também volta",
      d.slice(d.indexOf("Aqui"), d.indexOf("Aqui") + 60),
    );
    await n.tecla("Control+z");
    d = await n.doc("ataque");
    afirmar(
      /UMDOIS(?!TRES)/.test(d),
      "e Ctrl+Z desfaz só o que veio depois",
      d.slice(d.indexOf("Aqui"), d.indexOf("Aqui") + 60),
    );
  },
  /** Rola e sai no mesmo instante, antes de o navegador avisar da rolagem. Com a máquina ocupada, isso acontece na mão. */
  async sairAoRolar(n) {
    await topo(n);
    const p = await n.ondeTexto("interessa");
    await n.clicar(p.x + p.w / 2, p.cy);
    await n.ev(
      `document.querySelector('.area').scrollTop=190; [...document.querySelectorAll('.biblioteca li > button:first-child')].find(x=>x.textContent==='LFO').click()`,
    );
    await dorme(350);
    await clicarNa(n, "Ataque da nota");
    const r = await n.ev(
      `return Math.round(document.querySelector('.area').scrollTop)`,
    );
    afirmar(
      Math.abs(r - 190) < 3,
      "rolar e trocar de nota no mesmo instante também guarda a altura",
      r,
    );
  },
  qualTroca: largo(async (n) => {
    await abrirNota(n, "filtros", "lado");
    await clicarNoTitulo(n, 0);
    let t = await tela(n);
    afirmar(
      t.marcada === "Ataque da nota",
      "a biblioteca marca a página em que se clicou",
      t,
    );
    await clicarNa(n, "LFO");
    t = await tela(n);
    afirmar(
      t.abertas === "lfo,filtros",
      "e é ela que o clique na biblioteca troca",
      t,
    );
    await abrirNota(n, "compressor", "lado");
    await clicarNoTitulo(n, 2);
    const x = await n.caixa(".painel .fechar", 0);
    await n.mover(x.cx, x.cy);
    await n.clicar(x.cx, x.cy);
    await dorme(250);
    t = await tela(n);
    afirmar(
      t.abertas === "compressor,filtros" && t.marcada === "Filtros",
      "fechar uma página antes dela não muda em qual se está",
      t,
    );
    await clicarNoTitulo(n, 0);
    await clicarNa(n, "LFO");
    t = await tela(n);
    afirmar(
      t.abertas === "lfo,filtros",
      "depois de fechar uma, o clique ainda troca a certa",
      t,
    );
  }),
  outroEstudo: largo(async (n) => {
    await abrirNota(n, "filtros", "lado");
    await n.ev(
      `notas.acervo.criarEstudo('Outro'); notas.acervo.definirLugares('lfo',{exemplo:'Síntese',[notas.acervo.estudo().id]:''})`,
    );
    await dorme(500);
    await clicarNa(n, "LFO");
    let t = await tela(n);
    afirmar(
      t.abertas === "lfo",
      "em outro espaço, o clique não traz as páginas do anterior",
      t,
    );
    await n.ev(`notas.acervo.trocarEstudo('exemplo')`);
    await dorme(500);
    t = await tela(n);
    afirmar(t.abertas === "ataque,filtros", "que continua como estava", t);
  }),
  async materiais(n) {
    await desdobrar(n, "Áudios");
    await clicarNa(n, "LFO");
    await clicarNa(n, "Acorde com ataque de 300 ms");
    let t = await tela(n);
    const v = await n.ev(
      `const m=document.querySelector('.marca-achado'), r=m?.getBoundingClientRect(); return {audio:m?.querySelector('.onda')!=null, topo:r?.top, fim:r?.bottom}`,
    );
    afirmar(
      t.abertas === "ataque" && v.audio && v.topo > 44 && v.fim < 790,
      "clicar num áudio abre a nota em que ele está, no lugar dele",
      { t, v },
    );
    await topo(n);
    await clicarNa(n, "Acorde com ataque de 5 ms");
    afirmar(
      await n.ev(
        `const r=document.querySelector('.marca-achado')?.getBoundingClientRect(); return !!r&&r.top>44&&r.bottom<790`,
      ),
      "com a nota já aberta, a página vai até ele",
    );
    await com(n, "Control", () => clicarNa(n, "LFO"));
    await clicarNa(n, "Acorde com ataque de 300 ms");
    t = await tela(n);
    afirmar(
      t.abertas === "ataque,lfo" && t.marcada === "Ataque da nota",
      "e nenhuma outra página é trocada",
      t,
    );
    await n.ev(
      `notas.acervo.criar('audio','Solto',{arquivo:'audio-rapido.wav'})`,
    );
    await dorme(150);
    await clicarNa(n, "Solto");
    const aviso = await n.ev(
      `return document.querySelector('.avisos')?.textContent ?? document.body.innerText.match(/“Solto”[^\\n]*/)?.[0]`,
    );
    afirmar(
      /não está em nenhuma nota/.test(aviso ?? "") &&
        (await tela(n)).abertas === "ataque,lfo",
      "um áudio que não está em nota nenhuma só avisa",
      aviso,
    );
  },
  async gravandoTroca(n, s) {
    const q = await n.ondeTexto("Aqui interessa só o");
    await n.clicar(q.x + q.w - 2, q.cy);
    await n.tecla("Alt+g");
    await dorme(1300);
    await clicarNa(n, "LFO");
    const g = await n.ev(
      `const v=notas.som.som.ler(); return {gravando:!!v.gravando, audio:v.audio}`,
    );
    await n.digitar(" durante");
    await dorme(700);
    await n.tecla("Alt+g");
    await dorme(1200);
    const fim = await n.ev(
      `return {gravando:!!notas.som.som.ler().gravando, dura:(await notas.som.carregarSom(${JSON.stringify(g.audio)})).duration, arquivo:notas.acervo.itens.get(${JSON.stringify(g.audio)}).conteudo.arquivo}`,
    );
    afirmar(
      g.gravando && !fim.gravando && fim.dura > 1.5,
      "trocar de nota não interrompe a gravação",
      { g, fim },
    );
    afirmar(
      (await n.doc("ataque")).includes("material#" + g.audio) &&
        / durante/.test(await n.doc("lfo")),
      "ela fica na nota em que começou, e o texto na outra",
      (await n.doc("lfo")).slice(-120),
    );
    await clicarNa(n, "Ataque da nota");
    await dorme(300);
    afirmar(
      (await n.ev(`return document.querySelectorAll('.onda').length`)) >= 3,
      "e aparece lá ao voltar",
    );
  },
  async retomarNaPagina(n, s) {
    await n.ev(`document.querySelector('.area').scrollTop=1e4`);
    await dorme(150);
    const q = await n.ondeTexto("Falta testar com 80 ms.");
    await n.clicar(q.x + 80, q.cy);
    await n.tecla("End");
    await n.digitar(" Sigo amanhã.");
    await reabrir(n, s, (e) => {
      e.parada.quando = ontem();
      e.parada.som = { audio: "audio-lento", t: 1.2 };
      e.rolagem = { ataque: 0 };
    });
    const m = await marca(n);
    afirmar(
      m.texto?.endsWith("Sigo amanhã.") && m.visivel && m.lista === null,
      "no dia seguinte, a nota abre no trecho, com a marca na margem",
      m,
    );
    const livre = await n.ev(
      `const a=document.querySelector('.area').getBoundingClientRect(); return [0.1,0.3,0.5,0.7,0.9].every(f=>!!document.elementFromPoint(a.left+a.width*f,a.top+12)?.closest('.area')) && !/Você parou/.test(document.body.innerText)`,
    );
    afirmar(livre, "nada fica por cima da página nem conta o que aconteceu");
    const som = await n.ev(
      `const v=notas.som.som.ler(); return {audio:v.audio,t:notas.som.posicao(v.audio)}`,
    );
    afirmar(
      som.audio === "audio-lento" && Math.abs(som.t - 1.2) < 0.05,
      "o áudio espera no segundo em que estava",
      som,
    );
    await n.foto(`fotos/retomar-${n.motor}.png`);
    await n.digitar(" Voltei.");
    const d = await n.doc("ataque");
    afirmar(
      /Sigo amanhã\. Voltei\."/.test(d) && (await marca(n)).texto === null,
      "é só digitar para continuar, e a marca some",
      d.slice(-80),
    );
  },
  async retomarPelaBiblioteca(n, s) {
    await n.ev(`document.querySelector('.area').scrollTop=1e4`);
    await dorme(150);
    const q = await n.ondeTexto("Falta testar com 80 ms.");
    await n.clicar(q.x + 80, q.cy);
    await n.tecla("End");
    await n.digitar(" Sigo amanhã.");
    await reabrir(n, s, (e) => {
      e.parada.quando = ontem();
      e.rolagem = { ataque: 0 };
      e.abertas = ["lfo"];
      e.ativa = 0;
    });
    let m = await marca(n);
    afirmar(
      m.lista === "Ataque da nota" &&
        /^Você parou aqui \(ontem, às \d\d:\d\d\)\./.test(m.dica) &&
        (await tela(n)).abertas === "lfo",
      "se a nota não está aberta, a marca fica nela, na biblioteca",
      m,
    );
    await n.foto(`fotos/retomar-lista-${n.motor}.png`);
    await n.digitar(" Outra coisa.");
    afirmar(
      (await marca(n)).lista === "Ataque da nota",
      "escrever em outra nota antes não apaga a marca",
    );
    await clicarNa(n, "Ataque da nota");
    await dorme(700);
    m = await marca(n);
    afirmar(
      m.texto?.endsWith("Sigo amanhã.") && m.visivel && m.lista === null,
      "um clique leva até o trecho",
      m,
    );
    await n.ev(
      `const a=document.querySelector('.area'); a.dispatchEvent(new WheelEvent('wheel',{bubbles:true})); a.scrollTop=0`,
    );
    await dorme(400);
    await clicarNa(n, "LFO");
    await clicarNa(n, "Ataque da nota");
    await dorme(300);
    m = await marca(n);
    afirmar(
      m.rolagem === 0 && m.texto === null,
      "depois disso, a nota abre como foi deixada, sem voltar à marca",
      m,
    );
    await n.digitar(" Voltei.");
    afirmar(
      /Sigo amanhã\. Voltei\."/.test(await n.doc("ataque")),
      "e o cursor continua no trecho",
    );
  },
  async semTempoDeEsquecer(n, s) {
    await n.ev(`document.querySelector('.area').scrollTop=1e4`);
    await dorme(150);
    const q = await n.ondeTexto("Falta testar com 80 ms.");
    await n.clicar(q.x + 80, q.cy);
    await n.tecla("End");
    await n.digitar(" Já volto.");
    await reabrir(n, s, () => {});
    let m = await marca(n);
    await n.digitar(" Voltei.");
    afirmar(
      m.texto === null &&
        m.lista === null &&
        /Já volto\. Voltei\."/.test(await n.doc("ataque")),
      "recarregar logo depois não marca nada, e o cursor continua no lugar",
      m,
    );
  },
});
