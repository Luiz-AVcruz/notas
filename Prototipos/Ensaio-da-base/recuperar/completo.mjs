// A prova que faltava: usar o aplicativo, perder tudo e refazer o acervo inteiro sem o Notas, de dois jeitos.
// 1. A partir da cópia de segurança. 2. A partir só da pasta de páginas.
// O que foi refeito por um programa em Python é aberto no protótipo, que é outro programa e guarda em arquivos.
// uso: node completo.mjs
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { abrir, afirmar, dorme, servir } from "../bancada/bancada.mjs";
import {
  abrirAplicativo,
  ENSAIO,
  LUGARES,
  maiorDiferenca,
  MOSTRAR,
  OP,
  pagina,
  temporaria,
} from "../pagina-solta/pasta.mjs";

const app = await abrirAplicativo(),
  { n, s } = app,
  guardado = temporaria("guardado"),
  resumo = (a) =>
    crypto.createHash("sha256").update(fs.readFileSync(a)).digest("hex");
// Um estudo de verdade: escrever, ouvir, parar no meio, apagar uma nota.
await n.ev(`notas.acervo.excluir('osciladores'); return 1`);
await n.ev(
  MOSTRAR("ataque") +
    `await notas.som.carregarSom('audio-lento'); await notas.som.carregarSom('audio-rapido'); return 1`,
);
const onda = await n.caixa(".onda");
await n.clicar(onda.x + onda.w * 0.6, onda.y + 15);
await dorme(300);
const o = await n.ondeTexto("Falta testar com 80 ms.");
await n.clicar(o.x + 80, o.cy);
await n.tecla("End");
await n.digitar(" Amanhã eu vejo.");
await dorme(400);
await app.salvar();
await dorme(1700);
await app.salvar();
// Como se fosse ontem, para a página abrir no trecho com a marca.
const e = s.estudos();
e[0].parada.quando = new Date(Date.now() - 26 * 3600e3).toISOString();
s.guardarEstudos(e);
await n.recarregarPronto();
await dorme(1100);
const RETOMADA = `const m = document.querySelector('.marca-parada'), r = m?.getBoundingClientRect(); return { marca: m?.textContent, visivel: !!r && r.top > 44 && r.bottom < innerHeight }`;
const olhar = async (nav, ids) => {
  const r = { retomada: await nav.ev(RETOMADA), lugares: {} };
  for (const id of ids)
    r.lugares[id] = await nav.ev(MOSTRAR(id) + `return ${LUGARES}`);
  r.sons = await nav.ev(
    `const v = {}; for (const i of notas.acervo.itens.values()) if (i.tipo === 'audio') v[i.id] = (await notas.som.carregarSom(i.id)).duration; return v`,
  );
  r.imagem = await nav.ev(
    MOSTRAR("lfo") +
      `return document.querySelector('.imagem img')?.naturalWidth`,
  );
  return r;
};
const original = await app.acervo(),
  ids = original.itens.filter((i) => i.tipo === "nota").map((i) => i.id),
  antes = await olhar(n, ids);
afirmar(
  /Amanhã eu vejo\.$/.test(antes.retomada.marca) &&
    antes.retomada.visivel &&
    original.estudos[0].parada.som,
  "o acervo tem um ponto de retomada, com texto e áudio",
  { ...antes.retomada, parada: original.estudos[0].parada },
);
// Olhar as notas mudou o que está aberto. Volta ao estudo como estava, publica as páginas e faz a cópia.
await n.ev(
  `notas.acervo.mudarEstudo(${JSON.stringify(original.estudos[0])}); return 1`,
);
const p = await app.publicar(),
  [, copia] = await app.api("POST", "copia");
const final = await app.acervo();
afirmar(!p.ausentes.length && !copia.ausentes.length, "nada ficou de fora", {
  p,
  copia,
});
fs.cpSync(app.PASTA, path.join(guardado, "paginas"), { recursive: true });
fs.copyFileSync(
  path.join(app.dados, copia.arquivo),
  path.join(guardado, "copia.tar.zst"),
);
const midias = Object.fromEntries(
  final.itens
    .filter((i) => i.tipo !== "nota")
    .map((i) => [
      i.conteudo.arquivo,
      resumo(path.join(app.dados, "midia", i.conteudo.arquivo)),
    ]),
);
await app.fechar();
afirmar(!fs.existsSync(app.dados), "o acervo original foi apagado");

delete process.env.NUCLEO;
delete process.env.NOTAS_GUARDAR; // daqui em diante, o servidor é o do protótipo
for (const [nome, origem] of [
  ["cópia de segurança", "copia.tar.zst"],
  ["pasta de páginas", "paginas"],
]) {
  console.log(`só com a ${nome}`);
  const refeito = path.join(guardado, "refeito-" + origem.split(".")[0]);
  console.log(
    "  " +
      execFileSync(
        "python3",
        [
          path.join(ENSAIO, "recuperar/refazer.py"),
          path.join(guardado, origem),
          refeito,
        ],
        { encoding: "utf8" },
      ).trim(),
  );
  const itens = fs
      .readdirSync(path.join(refeito, "itens"))
      .map((f) => JSON.parse(fs.readFileSync(path.join(refeito, "itens", f)))),
    por = (l) => Object.fromEntries(l.map((i) => [i.id, i])),
    estudos = JSON.parse(fs.readFileSync(path.join(refeito, "estudos.json")));
  afirmar(
    isDeepStrictEqual(por(itens), por(final.itens)),
    `${itens.length} notas, áudios e imagens iguais`,
  );
  afirmar(
    isDeepStrictEqual(estudos, final.estudos),
    "estudos e ponto de retomada iguais",
  );
  afirmar(
    isDeepStrictEqual(
      Object.fromEntries(
        fs
          .readdirSync(path.join(refeito, "midia"))
          .map((f) => [f, resumo(path.join(refeito, "midia", f))]),
      ),
      midias,
    ),
    "arquivos de áudio e imagem idênticos",
  );
  const banco = refeito + "-banco";
  fs.cpSync(refeito, banco, { recursive: true });
  Object.assign(process.env, { NUCLEO: "rust", NOTAS_GUARDAR: "sqlite" });
  const s3 = await servir({ dist: pagina(), dados: banco }),
    volta = await (await fetch(s3.url + "api/acervo")).json();
  s3.parar();
  delete process.env.NUCLEO;
  delete process.env.NOTAS_GUARDAR;
  afirmar(
    isDeepStrictEqual(por(volta.itens), por(final.itens)) &&
      isDeepStrictEqual(volta.estudos, final.estudos),
    "o núcleo em SQLite também volta a abrir, igual",
    volta.itens?.length,
  );
  const s2 = await servir({
      dist: pagina(),
      dados: refeito,
    }),
    n2 = await abrir({ motor: "chromium", url: s2.url, ...OP });
  await dorme(1200);
  const depois = await olhar(n2, ids);
  afirmar(
    isDeepStrictEqual(depois.retomada, antes.retomada),
    "o protótipo abre no ponto em que o estudo parou",
    { antes: antes.retomada, depois: depois.retomada },
  );
  const maior = Math.max(
    ...ids.map((id) => maiorDiferenca(antes.lugares[id], depois.lugares[id])),
  );
  afirmar(
    maior <= 0.5,
    `texto, desenhos e materiais no mesmo lugar (diferença de ${maior.toFixed(1)} px)`,
  );
  afirmar(
    isDeepStrictEqual(depois.sons, antes.sons) &&
      Object.keys(antes.sons).length === 2 &&
      depois.imagem === 240,
    "os áudios tocam e a imagem aparece",
    depois,
  );
  const erros = n2.erros.filter((x) => !x.includes("Electron Security"));
  afirmar(!erros.length, "sem erro no console", erros);
  await n2.fechar();
  s2.parar();
}
fs.rmSync(guardado, { recursive: true, force: true });
console.log(`${afirmar.total - afirmar.falhas.length}/${afirmar.total}`);
process.exit(afirmar.falhas.length ? 1 : 0);
