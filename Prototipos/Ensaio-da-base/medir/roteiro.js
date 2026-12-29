// Roda dentro da página, igual nos três motores. Mede com o relógio da própria página e pede teclado e mouse de verdade ao núcleo.
const plano = await (await fetch("/medir/plano")).json();
const enviar = (rota, dados) =>
  fetch(rota, {
    method: "POST",
    headers: { "x-notas": "0" },
    body: JSON.stringify(dados),
  });
const relatar = (nome, dados = {}) =>
  enviar("/medir/relato", {
    app: plano.app,
    vez: plano.vez,
    nome,
    quando: Date.now(),
    ...dados,
  });
const gesto = (...a) => enviar("/medir/gesto", a.flat().map(String));
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const canal = () =>
  new Promise((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      r();
    };
    c.port2.postMessage(0);
  });
const quadro = async () => {
  await new Promise(requestAnimationFrame);
  await canal();
  return performance.now();
};
const ate = async (f, limite = 20000) => {
  const fim = performance.now() + limite;
  for (;;) {
    const v = f();
    if (v) return v;
    if (performance.now() > fim) throw Error("esperei demais por " + f);
    await quadro();
  }
};
const n2 = (x) => Math.round(x * 100) / 100;
const resumo = (xs) => {
  const o = [...xs].sort((a, b) => a - b),
    q = (p) => n2(o[Math.min(o.length - 1, Math.floor(o.length * p))] ?? NaN);
  return {
    n: o.length,
    media: n2(o.reduce((s, x) => s + x, 0) / o.length),
    mediana: q(0.5),
    p95: q(0.95),
    max: q(1),
  };
};
// posição da página na tela de teste
const canto = () => [
  window.mozInnerScreenX ??
    window.screenX + (window.outerWidth - window.innerWidth) / 2,
  window.mozInnerScreenY ??
    window.screenY + (window.outerHeight - window.innerHeight),
];
const naTela = (x, y) => {
  const [a, b] = canto();
  return [Math.round(a + x), Math.round(b + y)];
};
const clicar = (x, y) => gesto("mousemove", ...naTela(x, y), "click", 1);
let base = 16.7;
const som = () => (notas.som.ler ? notas.som : notas.som.som).ler(),
  menus = () => (notas.menus.mudar ? notas.menus : notas.menus.menus);

function medirQuadros() {
  let ativo = true,
    antes;
  const xs = [];
  const passo = (t) => {
    if (antes !== undefined) xs.push(t - antes);
    antes = t;
    if (ativo) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
  return () => {
    ativo = false;
    return { ...resumo(xs), perdidos: xs.filter((x) => x > base * 1.5).length };
  };
}
/** trabalho: do começo do tratamento da tecla até o documento pronto. tela: da tecla apertada até o quadro desenhado. */
const gravacoes = [];
{
  const antes = window.fetch;
  window.fetch = (u, o) => {
    if (o?.method === "PUT") gravacoes.push(performance.now());
    return antes(u, o);
  };
}
function medirTeclas() {
  const trabalho = [],
    tela = [],
    fila = [],
    lentas = [];
  gravacoes.length = 0;
  const aoApertar = (e) => {
    if (e.key.length !== 1) return;
    const t0 = performance.now();
    fila.push(Math.max(0, t0 - e.timeStamp));
    addEventListener(
      "input",
      () =>
        canal().then(() => {
          document.body.getBoundingClientRect();
          trabalho.push(performance.now() - t0);
        }),
      { once: true, capture: true },
    );
    requestAnimationFrame(() =>
      canal().then(() => {
        const d = performance.now() - e.timeStamp;
        tela.push(d);
        if (d > 35) lentas.push(e.timeStamp);
      }),
    );
  };
  addEventListener("keydown", aoApertar, true);
  return () => {
    removeEventListener("keydown", aoApertar, true);
    return {
      trabalho: resumo(trabalho),
      tela: resumo(tela),
      fila: resumo(fila),
      lentas: lentas.length,
      lentasPertoDeSalvar: lentas.filter((t) =>
        gravacoes.some((g) => g > t - 60 && g < t + 90),
      ).length,
      gravacoes: gravacoes.length,
    };
  };
}
/** Do movimento do mouse até o quadro desenhado. */
function medirPonteiro() {
  const xs = [];
  const f = (e) => {
    const t0 = e.timeStamp;
    requestAnimationFrame(() =>
      canal().then(() => xs.push(performance.now() - t0)),
    );
  };
  addEventListener("pointermove", f, true);
  return () => {
    removeEventListener("pointermove", f, true);
    return resumo(xs);
  };
}
const riscar = (pontos, ms = 8) =>
  gesto(
    "mousemove",
    ...naTela(...pontos[0]),
    "sleep",
    "0.05",
    "mousedown",
    1,
    pontos.flatMap((p) => [
      "mousemove",
      ...naTela(...p),
      "sleep",
      String(ms / 1000),
    ]),
    "mouseup",
    1,
  );
const onda = (x, y, largura, altura, n) =>
  Array.from({ length: n }, (_, i) => [
    x + (largura * i) / n,
    y + Math.sin(i / 9) * altura,
  ]);

function notaPesada() {
  const pal =
    "a de que para com nota canto respirar garganta agudo grave intervalo semitom compasso ritmo variável laço retorno memória estudo frase apoio diafragma vogal".split(
      " ",
    );
  let s = 7,
    q = 0;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    frase = (k) =>
      Array.from({ length: k }, () => pal[Math.floor(rnd() * pal.length)]).join(
        " ",
      );
  const traco = (x, y) => {
    const pts = [[0, 0]];
    let a = 0,
      b = 0;
    for (let i = 0; i < 60; i++) {
      a += rnd() * 4 - 1;
      b += rnd() * 3 - 1.5;
      pts.push([+a.toFixed(2), +b.toFixed(2)]);
    }
    q++;
    return {
      id: "p" + q,
      type: "freedraw",
      x,
      y,
      width: 60,
      height: 30,
      angle: 0,
      strokeColor: "#1e1e1e",
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 0.8,
      strokeStyle: "solid",
      roughness: 0,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: null,
      roundness: null,
      seed: q,
      version: 1,
      versionNonce: q,
      isDeleted: false,
      boundElements: null,
      updated: 1,
      link: null,
      locked: false,
      points: pts,
      pressures: [],
      simulatePressure: true,
      lastCommittedPoint: pts.at(-1),
    };
  };
  const content = [
    { type: "titulo", content: [{ type: "text", text: "Nota pesada" }] },
  ];
  for (let i = 0; i < 400; i++) {
    const partes = [{ type: "text", text: frase(14) + " " }];
    if (i % 2 === 0)
      partes.push({
        type: "text",
        text: "palavra riscada",
        marks: [
          {
            type: "risco",
            attrs: { id: "r" + i, margem: false, tracos: [traco(0, 0)] },
          },
        ],
      });
    partes.push({ type: "text", text: " " + frase(24) });
    content.push({ type: "paragraph", content: partes });
  }
  for (let k = 0; k < 3; k++)
    content.splice(40 + k * 60, 0, {
      type: "espaco",
      attrs: {
        altura: 300,
        tracos: Array.from({ length: 60 }, () =>
          traco(rnd() * 500, rnd() * 260),
        ),
      },
    });
  return { content, traco, rnd };
}
const abrirNota = async (titulo, content) => {
  const it = notas.acervo.criar("nota", titulo, { type: "doc", content }),
    t0 = performance.now();
  notas.acervo.mudarEstudo({ abertas: [it.id], ativa: 0 });
  await ate(() =>
    document.querySelector(`[data-painel="${it.id}"] .ProseMirror`),
  );
  const ms = (await quadro()) - t0;
  let maior = 0,
    ult = performance.now();
  const fim = ult + 3500;
  while (performance.now() < fim) {
    await new Promise(requestAnimationFrame);
    const a = performance.now();
    maior = Math.max(maior, a - ult);
    ult = a;
  }
  return {
    it,
    ms: Math.round(ms),
    maiorPausa: Math.round(maior),
    ed: [...notas.paginas].at(-1).raiz,
  };
};
const etapas = {
  async abriu() {
    await relatar("abriu", {
      ms: plano.t0 ? pronta - plano.t0 : null,
      pagina: Math.round(performance.now()),
      agente: navigator.userAgent,
      dpr: devicePixelRatio,
      tela: [innerWidth, innerHeight],
      canto: canto(),
    });
    const q = medirQuadros();
    await dorme(1500);
    const r = q();
    base = r.mediana;
    await relatar("parado", r);
  },
  async digitar() {
    const texto =
      "o canto pede ar e apoio antes da frase longa e depois descansa um pouco para ouvir o que ficou da nota grave e da aguda ";
    // nota comum, do exemplo
    const alvo = document.querySelector(".ProseMirror p"),
      r = alvo.getBoundingClientRect();
    await clicar(r.left + 60, r.top + 10);
    await dorme(500);
    let m = medirTeclas();
    await gesto("type", "--delay", 45, texto);
    await dorme(400);
    await relatar("digitar na nota comum", m());
    const { content } = notaPesada(),
      p = await abrirNota("Nota pesada", content);
    await relatar("abrir a nota pesada", {
      ms: p.ms,
      maiorPausa: p.maiorPausa,
      palavras: p.ed.vista.state.doc.textContent.split(" ").length,
    });
    const ps = [...p.ed.vista.dom.querySelectorAll("p")],
      meio = ps[200];
    meio.scrollIntoView({ block: "center" });
    await dorme(900);
    const c = meio.getBoundingClientRect();
    await clicar(c.left + 80, c.top + 10);
    await dorme(500);
    m = medirTeclas();
    await gesto("type", "--delay", 45, texto);
    await dorme(500);
    await relatar("digitar na nota pesada", {
      ...m(),
      entrou: meio.textContent.includes("canto pede ar"),
    });
    // riscar por cima do texto, na nota pesada
    await gesto("key", "alt+c");
    await dorme(250);
    const antes = p.ed.vista.dom.querySelectorAll(
      "[data-risco], .risco",
    ).length;
    const d = meio.getBoundingClientRect(),
      pt = medirPonteiro(),
      q = medirQuadros();
    await riscar(onda(d.left + 60, d.top + 14, 520, 10, 180));
    const quadros = q(),
      ponteiro = pt();
    await dorme(500);
    await relatar("riscar na nota pesada", {
      ponteiro,
      quadros,
      antes,
      depois: p.ed.vista.dom.querySelectorAll("[data-risco], .risco").length,
      ferramenta: (notas.mao.ler ? notas.mao : notas.mao.mao).ler().ferramenta,
    });
    await gesto("key", "alt+c");
    await dorme(200);
    // rolar
    await gesto(
      "mousemove",
      ...naTela(d.left + 200, Math.min(innerHeight - 200, d.top + 120)),
    );
    const r1 = medirQuadros();
    await gesto("click", "--repeat", 60, "--delay", 25, 5);
    await dorme(300);
    await relatar("rolar a nota pesada", r1());
  },
  async quadro() {
    const { traco, rnd } = notaPesada(),
      tracos = Array.from({ length: 1500 }, () =>
        traco(rnd() * 2600, rnd() * 1500),
      );
    const p = await abrirNota("Desenho grande", [
      { type: "titulo", content: [{ type: "text", text: "Desenho grande" }] },
      { type: "espaco", attrs: { altura: 420, tracos } },
      { type: "paragraph" },
    ]);
    await relatar("abrir nota com 1500 traços", {
      ms: p.ms,
      maiorPausa: p.maiorPausa,
    });
    let pos = -1;
    p.ed.vista.state.doc.descendants((n, i) => {
      if (n.type.name === "espaco") pos = i;
    });
    const t0 = performance.now();
    menus().mudar({ quadro: { editor: p.ed, pos } });
    await ate(() => document.querySelector(".quadro canvas"));
    await relatar("abrir o Excalidraw completo", {
      ms: Math.round((await quadro()) - t0),
    });
    await dorme(1500);
    const [x, y] = [innerWidth / 2, innerHeight / 2];
    await gesto("mousemove", ...naTela(x, y));
    let q = medirQuadros();
    await gesto("click", "--repeat", 60, "--delay", 25, 5);
    await dorme(200);
    await relatar("mover o quadro com 1500 traços", q());
    await gesto("key", "p");
    await dorme(300);
    const pt = medirPonteiro();
    q = medirQuadros();
    await riscar(onda(x - 300, y, 600, 90, 200));
    await relatar("riscar no quadro com 1500 traços", {
      ponteiro: pt(),
      quadros: q(),
    });
    await dorme(400);
  },
  async acentos() {
    const p = () => document.querySelector(".ProseMirror p"),
      r = p().getBoundingClientRect(),
      espera = "áãõêÉçàü";
    const teclas = [
      ["dead_acute", "a"],
      ["dead_tilde", "a"],
      ["dead_tilde", "o"],
      ["dead_circumflex", "e"],
      ["dead_acute", "shift+e"],
      ["ccedilla"],
      ["dead_grave", "a"],
      ["dead_diaeresis", "u"],
    ];
    const escrever = async () => {
      await clicar(r.left + 60, r.top + 10);
      await gesto("key", "End");
      await dorme(150);
      const doc = () => document.querySelector(".ProseMirror").textContent,
        antes = doc();
      for (const t of teclas) {
        await gesto("key", "--delay", 40, ...t);
        await dorme(60);
      }
      await dorme(200);
      const d = doc();
      let i = 0;
      while (d[i] === antes[i] && i < antes.length) i++;
      return d.slice(i, i + Math.max(0, d.length - antes.length));
    };
    const v = await escrever();
    await relatar("acentos", {
      certo: v.includes(espera),
      saiu: v.slice(0, 60),
    });
    const alvo = document.querySelector(
      ".audio button, .audio .tocar, [data-audio] button",
    );
    if (alvo) {
      const b = alvo.getBoundingClientRect();
      await clicar(b.left + b.width / 2, b.top + b.height / 2);
      await dorme(300);
      const tocando = som().tocando,
        w = await escrever();
      await relatar("acentos com áudio tocando", {
        tocando,
        certo: w.includes(espera),
        saiu: w.slice(0, 60),
      });
    }
  },
  async som() {
    const tipos = [
      "audio/webm;codecs=opus",
      "audio/ogg;codecs=opus",
      "audio/mp4",
      "audio/mp4;codecs=opus",
      "audio/wav",
    ].filter((t) => window.MediaRecorder?.isTypeSupported?.(t));
    await relatar("gravador da página", {
      microfone: !!navigator.mediaDevices?.getUserMedia,
      gravador: !!window.MediaRecorder,
      tipos,
    });
    const abre = {};
    for (const f of plano.sons ?? []) {
      try {
        const c = new AudioContext(),
          b = await c.decodeAudioData(
            await (await fetch("/medir/sons/" + f)).arrayBuffer(),
          );
        abre[f] = n2(b.duration);
        c.close();
      } catch (e) {
        abre[f] = String(e.name ?? e);
      }
    }
    await relatar("formatos que abrem", { abre });
    const p = [...document.querySelectorAll(".ProseMirror p")].at(-1),
      r = p.getBoundingClientRect();
    await clicar(r.left + 40, r.top + 10);
    await gesto("key", "End");
    await dorme(200);
    const tinha = new Set(notas.acervo.itens.keys());
    await gesto("key", "alt+g");
    let t0 = performance.now();
    try {
      await ate(() => som().gravando, 5000);
    } catch {
      return void (await relatar("gravar", {
        erro: "não começou",
        aviso: document
          .querySelector("[role=alert], .aviso")
          ?.textContent?.slice(0, 200),
      }));
    }
    const comecou = performance.now() - t0;
    await gesto("type", "--delay", 40, "anotado enquanto grava");
    await dorme(5000);
    await gesto("key", "alt+g");
    await ate(() => !som().gravando, 6000);
    await dorme(1500);
    const novo = [...notas.acervo.itens.values()].find(
      (i) => !tinha.has(i.id) && i.tipo === "audio",
    );
    if (!novo) return void (await relatar("gravar", { erro: "sem item" }));
    const bytes = await (
        await fetch("/api/midia/" + novo.conteudo.arquivo)
      ).arrayBuffer(),
      tam = bytes.byteLength,
      c = new AudioContext();
    let dur = null,
      nivel = null;
    try {
      const b = await c.decodeAudioData(bytes);
      dur = n2(b.duration);
      nivel = n2(
        Math.max(...b.getChannelData(0).filter((_, i) => i % 97 === 0)),
      );
    } catch (e) {
      dur = String(e);
    }
    await relatar("gravar", {
      comecouEm: Math.round(comecou),
      arquivo: novo.conteudo.arquivo.split(".").pop(),
      kb: Math.round(tam / 1024),
      duracaoItem: novo.conteudo.duracao,
      duracao: dur,
      nivel,
    });
    await gesto("key", "alt+t");
    t0 = performance.now();
    try {
      await ate(() => som().tocando, 4000);
      const a = performance.now();
      await ate(() => !som().tocando, 15000);
      await relatar("tocar", {
        comecouEm: Math.round(a - t0),
        tocou: n2((performance.now() - a) / 1000),
      });
    } catch (e) {
      await relatar("tocar", { erro: String(e).slice(0, 80) });
    }
  },
};
await ate(() => document.querySelector(".ProseMirror") && window.notas);
await quadro();
await quadro();
const pronta = Date.now();
try {
  for (const e of plano.etapas ?? ["abriu"]) await etapas[e]();
} catch (e) {
  await relatar("erro", { erro: String(e?.stack ?? e).slice(0, 900) });
}
await relatar("fim");
