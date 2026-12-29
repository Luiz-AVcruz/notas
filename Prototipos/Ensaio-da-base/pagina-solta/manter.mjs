// O que acontece com a pasta quando as notas mudam no aplicativo, e com títulos que dariam o mesmo nome de arquivo.
// uso: node manter.mjs
import fs from "node:fs";
import path from "node:path";
import { abrir, afirmar, dorme } from "../bancada/bancada.mjs";
import {
  abrirAplicativo,
  arquivosDe,
  dadosDe,
  MOSTRAR,
  OP,
  paginasDe,
} from "./pasta.mjs";

const app = await abrirAplicativo(),
  { n, PASTA } = app,
  folhaDe = (f) =>
    fs
      .readFileSync(path.join(PASTA, f), "utf8")
      .split('<script type="application/json"')[0],
  uma = (id) => paginasDe(PASTA).find((f) => f.endsWith(`(${id}).html`));
/** Escreve no fim do trecho, com o teclado. */
async function escreverEm(id, trecho, texto) {
  await n.ev(MOSTRAR(id) + "return 1");
  const o = await n.ondeTexto(trecho);
  await n.clicar(o.x + o.w - 2, o.y + o.h / 2);
  await n.tecla("End");
  await n.digitar(texto);
  await dorme(300);
  await app.salvar();
}
const quebradas = () =>
  paginasDe(PASTA).flatMap((f) =>
    [...folhaDe(f).matchAll(/(?:href|src)="([^"#]+)/g)].filter(
      (m) => !fs.existsSync(path.join(PASTA, decodeURIComponent(m[1]))),
    ),
  ).length;
let r = await app.publicar();
afirmar(
  r.refeitas === 6 && !quebradas(),
  "primeira edição, sem ligação quebrada",
  r,
);

console.log("corrigir uma nota incorporada em outra");
await escreverEm("compressor", "reduzir o volume depois", " Corrigido.");
r = await app.publicar();
afirmar(
  r.pedidas.join() === "ataque,compressor" &&
    folhaDe(uma("ataque")).includes("Corrigido.") &&
    folhaDe(uma("compressor")).includes("Corrigido."),
  "só as duas páginas são refeitas, e as duas ficam certas",
  r,
);
console.log("renomear uma nota citada por outras");
await escreverEm("filtros", "Filtros", " e timbre");
r = await app.publicar();
afirmar(
  uma("filtros") === "Filtros e timbre (filtros).html" &&
    !quebradas() &&
    r.reaproveitadas === 3,
  "o arquivo muda de nome e nenhuma ligação quebra",
  r,
);
console.log("apagar uma nota citada por outra");
await n.ev(`notas.acervo.excluir('osciladores'); return 1`);
r = await app.publicar();
afirmar(
  !uma("osciladores") && !quebradas(),
  "a página sai e nenhuma ligação quebra",
  r,
);

console.log("títulos difíceis");
const titulos = [
  "Ataque/decay",
  "Ataque:decay",
  "Ataque-decay",
  "Ataque-decay",
  "ATAQUE-DECAY",
  "",
  "",
  "Sem título",
  "á",
  "a\u0301",
  "../../fora",
  ".oculto",
  "CON",
  "fim. ",
  '100% #1? "x" <b>é</b> &amp;',
  "é".repeat(300),
  "🎹 acorde",
];
const ids =
  await n.ev(`const { criar } = notas.acervo, t = ${JSON.stringify(titulos)}
  const ids = t.map((x, i) => criar('nota', x, { type: 'doc', content: [x ? { type: 'titulo', content: [{ type: 'text', text: x }] } : { type: 'titulo' }, { type: 'paragraph', content: [{ type: 'text', text: 'esta é a de número ' + i }] }] }).id)
  criar('nota', 'Todas elas', { type: 'doc', content: [{ type: 'titulo', content: [{ type: 'text', text: 'Todas elas' }] }, ...ids.map(id => ({ type: 'paragraph', content: [{ type: 'vinculo', attrs: { id } }] }))] })
  return ids`);
r = await app.publicar();
const nomes = ids.map(uma);
afirmar(
  nomes.every(Boolean) &&
    new Set(nomes.map((x) => x.toLowerCase().normalize())).size ===
      titulos.length,
  `${titulos.length} títulos, ${titulos.length} arquivos`,
  nomes,
);
afirmar(
  arquivosDe(app.dados).filter(
    (f) => f.endsWith(".html") && !/^(Páginas|edicao-anterior)\//.test(f),
  ).length === 0,
  "nenhum arquivo sai da pasta",
);
const raposa = await abrir({ motor: "firefox", url: app.s.url, ...OP }),
  eletron = await abrir({ motor: "chromium", url: app.s.url, ...OP }),
  todas =
    "file://" +
    path
      .join(
        PASTA,
        paginasDe(PASTA).find((f) => f.startsWith("Todas elas")),
      )
      .split("/")
      .map(encodeURIComponent)
      .join("/");
await Promise.all(
  [raposa, eletron].map(async (nav) => {
    await nav.ir(todas);
    await dorme(400);
    const destinos = await nav.ev(
      `return [...document.querySelectorAll('a.vinculo')].map(a => a.href)`,
    );
    let certos = 0;
    for (const [i, d] of destinos.entries()) {
      await nav.ir(d);
      await dorme(60);
      certos += await nav.ev(
        `return document.body.innerText.includes('esta é a de número ${i}') && !document.body.innerText.includes('esta é a de número ${i}0')`,
      );
    }
    afirmar(
      certos === titulos.length,
      `${nav.motor}: cada vínculo abre a nota certa`,
      `${certos} de ${titulos.length}`,
    );
  }),
);
await raposa.fechar();
await eletron.fechar();
await n.recarregarPronto();
await dorme(500); // os outros dois assumiram a sessão

console.log("a pasta mantida aos poucos e a feita do zero");
const foto = () =>
  new Map(
    arquivosDe(PASTA)
      .filter((f) => f !== "aparencia/edicao.json")
      .map((f) => [
        f,
        fs
          .readFileSync(path.join(PASTA, f), "latin1")
          .replace(/como ele estava em [^.]*\./, "")
          .replace(/"alterado":"[^"]*","abertas"/g, ""),
      ]),
  );
const aos = foto();
fs.rmSync(PASTA, { recursive: true });
r = await app.publicar();
const zero = foto(),
  dif = [...new Set([...aos.keys(), ...zero.keys()])].filter(
    (f) => aos.get(f) !== zero.get(f),
  );
afirmar(
  !dif.length && r.reaproveitadas === 0,
  "são idênticas",
  dif.map((f) => {
    const [x, y] = [aos.get(f) ?? "", zero.get(f) ?? ""];
    let i = 0;
    while (x[i] === y[i] && i < x.length) i++;
    return [
      f,
      x.slice(Math.max(0, i - 60), i + 120),
      y.slice(Math.max(0, i - 60), i + 120),
    ];
  }),
);
const t = [...app.desenhos.values()].map((d) => d.ms).sort((a, b) => a - b);
console.log(
  `desenhar uma página: ${t[t.length >> 1].toFixed(0)} ms no meio, ${t.at(-1).toFixed(0)} no pior caso\n${afirmar.total - afirmar.falhas.length}/${afirmar.total}`,
);
await app.fechar();
process.exit(0);
