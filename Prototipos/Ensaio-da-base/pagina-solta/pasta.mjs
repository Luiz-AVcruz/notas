// O que os testes da pasta de páginas têm em comum: abrir as notas de exemplo no aplicativo, desenhar páginas e publicar.
// Quem dá nome aos arquivos, monta a edição e troca a pasta é o núcleo, em nucleo/src/edicao.rs.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { abrir, dorme, servir } from "../bancada/bancada.mjs";

export const ENSAIO = path.join(import.meta.dirname, ".."),
  JUNTA = path.join(os.homedir(), ".cache/notas-ensaio/pagina-junta"),
  OP = { largura: 1500, altura: 1700 };
export const temporaria = (nome) =>
  fs.mkdtempSync(path.join(os.homedir(), `.cache/notas-ensaio/${nome}-`));
export const paginasDe = (pasta) =>
  fs
    .readdirSync(pasta)
    .filter((f) => f.endsWith(").html"))
    .sort();
export const arquivosDe = (pasta) =>
  fs
    .readdirSync(pasta, { recursive: true })
    .filter((f) => fs.statSync(path.join(pasta, f)).isFile())
    .sort();
export const dadosDe = (arquivo, qual = "nota") =>
  JSON.parse(
    fs
      .readFileSync(arquivo, "utf8")
      .match(
        new RegExp(
          `<script type="application/json" id="${qual}">([^]*?)</script>`,
        ),
      )[1],
  );
/** A página do ensaio, que grava tudo num pedido só. É montada na primeira vez. */
export function pagina() {
  if (!fs.existsSync(path.join(JUNTA, "index.html")))
    spawnSync("node", [path.join(ENSAIO, "recuperar/montar-pagina.mjs")], {
      stdio: "inherit",
    });
  return JUNTA;
}

function png(l, a) {
  const bruto = Buffer.alloc((l * 3 + 1) * a);
  for (let y = 0; y < a; y++)
    for (let x = 0; x < l; x++)
      bruto.set(
        [
          Math.round((255 * x) / l),
          Math.round((255 * y) / a),
          y > a * (1 - x / l) ? 220 : 90,
        ],
        y * (l * 3 + 1) + 1 + x * 3,
      );
  const parte = (t, d) => {
    const n = Buffer.alloc(4),
      k = Buffer.alloc(4),
      c = Buffer.concat([Buffer.from(t), d]);
    n.writeUInt32BE(d.length);
    k.writeUInt32BE(zlib.crc32(c));
    return Buffer.concat([n, c, k]);
  };
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(l, 0);
  cab.writeUInt32BE(a, 4);
  cab.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    parte("IHDR", cab),
    parte("IDAT", zlib.deflateSync(bruto)),
    parte("IEND", Buffer.alloc(0)),
  ]);
}

/** Onde cada coisa está na folha. Serve para comparar o aplicativo com a página solta. */
export const LUGARES = `[...document.querySelector('.folha').querySelectorAll('h1,h2,h3,h4,p,img,.material,[data-risco],.traco')].filter(e => !e.hidden && e.getClientRects().length).map(e => { const f = document.querySelector('.folha').getBoundingClientRect(), r = e.getBoundingClientRect(); return [r.left - f.left, r.top - f.top] })`;
export const maiorDiferenca = (a, b) =>
  a.length !== b.length
    ? Infinity
    : Math.max(
        0,
        ...a.flatMap(([x, y], i) => [
          Math.abs(x - b[i][0]),
          Math.abs(y - b[i][1]),
        ]),
      );
/** Abre a nota no aplicativo e espera a folha ficar pronta. */
export const MOSTRAR = (id) => `
  const quadro = () => new Promise(r => requestAnimationFrame(r)), itens = notas.acervo.itens
  notas.acervo.mudarEstudo({ abertas: ['${id}'], ativa: 0 }, false)
  while (!document.querySelector('[data-painel="${id}"] .ProseMirror')) await quadro()
  for (let i = 0; i < 600 && ([...document.querySelectorAll('.traco')].some(e => !e.firstElementChild) || [...document.images].some(e => !e.complete)); i++) await quadro()
  document.activeElement?.blur(); await quadro(); await quadro(); await quadro();`;
// Cada ligação sai como um sinal que ninguém digita, seguido do código do item. O núcleo troca pelo nome do arquivo.
const DESENHAR = (id) => `${MOSTRAR(id)}
  const ids = [], S = '\\uE000', copia = document.querySelector('.folha').cloneNode(true)
  // O vínculo não leva o código da nota no HTML. A ordem na tela é a do documento, com as notas incorporadas no meio.
  const andar = (no) => { if (no.type === 'vinculo') ids.push(no.attrs.id); if (no.type === 'material' && itens.get(no.attrs.id)?.tipo === 'nota') andar(itens.get(no.attrs.id).conteudo); no.content?.forEach(andar) }
  andar(itens.get('${id}').conteudo)
  copia.querySelectorAll('[hidden],.abrir-quadro,.alca-altura,.alca-largura,.marca-na-onda').forEach(e => e.remove())
  const trocar = (e, tag, atributos, dentro = '') => { const n = document.createElement(tag); for (const [k, v] of Object.entries(atributos)) if (v != null) n.setAttribute(k, v); n.innerHTML = dentro; e.replaceWith(n) }
  const vinculos = [...copia.querySelectorAll('.vinculo')]
  if (vinculos.length !== ids.length) throw Error('vínculos na tela: ' + vinculos.length + ', no documento: ' + ids.length)
  vinculos.forEach((e, i) => trocar(e, 'a', { class: 'vinculo', href: S + ids[i] }, e.innerHTML))
  copia.querySelectorAll('.etiqueta').forEach(e => { const m = e.parentElement.nextElementSibling; trocar(e, m?.dataset?.momento ? 'a' : 'span', { class: 'etiqueta', 'data-rotulo': e.dataset.rotulo, href: m?.dataset?.momento ? S + m.dataset.momento + '#t=' + m.dataset.t : null }) })
  copia.querySelectorAll('.audio').forEach(e => trocar(e, 'div', { class: 'som' }, '<audio controls preload="metadata" src="' + S + e.dataset.audio + '"></audio>'))
  copia.querySelectorAll('.imagem img').forEach((e) => { const nome = e.getAttribute('src').split('/').pop(), i = [...itens.values()].find(i => i.conteudo?.arquivo === nome); if (i) e.setAttribute('src', S + i.id) })
  copia.querySelectorAll('*').forEach(e => { for (const a of ['tabindex', 'title', 'aria-label', 'contenteditable', 'draggable']) e.removeAttribute(a); e.classList.remove('clicavel', 'ProseMirror-focused', 'marca-parada', 'marca-achado', 'soando') })
  return { html: copia.innerHTML, lugares: ${LUGARES} }`;

/** Um acervo novo com as notas de exemplo e os casos difíceis: risco em volta de uma palavra, nota dentro de nota e imagem. */
export function acervoDeExemplo() {
  const dados = temporaria("solta");
  fs.cpSync(path.join(ENSAIO, "exemplo"), dados, { recursive: true });
  const mudar = (id, f) => {
    const a = path.join(dados, "itens", id + ".json"),
      nota = JSON.parse(fs.readFileSync(a));
    f(nota.conteudo.content);
    fs.writeFileSync(a, JSON.stringify(nota));
  };
  const volta = Array.from({ length: 41 }, (_, i) => {
      const a = -2 + i * 0.165;
      return [34 * Math.cos(a) + i * 0.12, 16 * Math.sin(a)].map((v) =>
        Number(v.toFixed(2)),
      );
    }),
    [x0, y0] = volta[0];
  mudar("ataque", (c) => {
    c[1].content
      .find((t) => t.text === "ataque")
      .marks.push({
        type: "risco",
        attrs: {
          id: "volta",
          margem: false,
          tracos: [
            {
              id: "volta-1",
              type: "freedraw",
              x: 24 + x0,
              y: 12 + y0,
              width: 70,
              height: 32,
              angle: 0,
              strokeColor: "#e03131",
              backgroundColor: "transparent",
              fillStyle: "solid",
              strokeWidth: 1,
              strokeStyle: "solid",
              roughness: 0,
              opacity: 100,
              groupIds: [],
              frameId: null,
              index: null,
              roundness: null,
              seed: 1,
              version: 1,
              versionNonce: 1,
              isDeleted: false,
              boundElements: null,
              updated: 1,
              link: null,
              locked: false,
              points: volta.map(([x, y]) =>
                [x - x0, y - y0].map((v) => Number(v.toFixed(2))),
              ),
              pressures: [],
              simulatePressure: true,
              lastCommittedPoint: null,
            },
          ],
        },
      });
    c.push(
      { type: "material", attrs: { id: "compressor" } },
      { type: "paragraph" },
    );
  });
  mudar("lfo", (c) =>
    c.push(
      { type: "material", attrs: { id: "grafico" } },
      { type: "paragraph" },
    ),
  );
  const agora = "2026-12-24T12:00:00.000Z";
  fs.writeFileSync(path.join(dados, "midia/grafico.png"), png(240, 120));
  fs.writeFileSync(
    path.join(dados, "itens/grafico.json"),
    JSON.stringify({
      id: "grafico",
      tipo: "imagem",
      titulo: "Gráfico do LFO",
      criado: agora,
      alterado: agora,
      conteudo: { arquivo: "grafico.png" },
    }),
  );
  return dados;
}

/** Abre o aplicativo com o acervo no SQLite. */
export async function abrirAplicativo(dados = acervoDeExemplo()) {
  Object.assign(process.env, { NUCLEO: "rust", NOTAS_GUARDAR: "sqlite" });
  const s = await servir({ dist: pagina(), dados }),
    n = await abrir({ motor: "chromium", url: s.url, ...OP });
  await dorme(700);
  const api = async (metodo, caminho, corpo) => {
    const r = await fetch(s.url + "api/" + caminho, {
      method: metodo,
      headers: { "x-notas": "0" },
      body: corpo && JSON.stringify(corpo),
    });
    return [r.status, await r.json()];
  };
  const desenhos = new Map(),
    PASTA = path.join(dados, "Páginas");
  /** Salva o que falta, desenha só as páginas que o núcleo pede e publica. Devolve o relato da edição. */
  async function publicar() {
    const antes = await n.ev(
      `const e = notas.acervo.estudo(); return { abertas: e.abertas, ativa: e.ativa, rolagem: e.rolagem, parada: e.parada }`,
    );
    for (let vez = 0; vez < 4; vez++) {
      await salvar();
      const [, { faltam }] = await api("GET", "edicao"),
        paginas = [];
      for (const f of faltam) {
        const inicio = performance.now(),
          d = await n.ev(DESENHAR(f.id));
        desenhos.set(f.id, {
          lugares: d.lugares,
          ms: performance.now() - inicio,
        });
        paginas.push({ ...f, html: d.html });
      }
      await n.ev(
        `notas.acervo.mudarEstudo(${JSON.stringify(antes)}); return 1`,
      );
      await salvar();
      const [codigo, r] = await api("POST", "edicao", paginas);
      if (codigo === 200) return { ...r, pedidas: faltam.map((f) => f.id) };
    }
    throw Error("não publicou");
  }
  const salvar = () =>
    n.ev(
      `for (let i = 0; i < 60; i++) { await notas.acervo.gravarTudo(); if (/Salvo/i.test(document.querySelector('.situacao')?.textContent ?? 'Salvo')) break; await new Promise(r => setTimeout(r, 50)) } return document.querySelector('.situacao')?.textContent`,
    );
  return {
    n,
    s,
    dados,
    PASTA,
    api,
    publicar,
    salvar,
    desenhos,
    acervo: () =>
      n.ev(
        `return { itens: [...notas.acervo.itens.values()], estudos: notas.acervo.estudos }`,
      ),
    fechar: async () => {
      await n.fechar();
      s.parar();
      await dorme(100);
      fs.rmSync(dados, { recursive: true, force: true });
    },
  };
}
