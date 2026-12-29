// Publica as notas de exemplo como páginas e confere, em dois navegadores, se elas bastam para ler sem o Notas. Refaz a pasta exemplo/.
// uso: node gerar.mjs
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { abrir, dorme } from "../bancada/bancada.mjs";
import {
  abrirAplicativo,
  arquivosDe,
  dadosDe,
  LUGARES,
  maiorDiferenca,
  OP,
  paginasDe,
} from "./pasta.mjs";

const saida = path.join(import.meta.dirname, "exemplo"),
  app = await abrirAplicativo(),
  raposa = await abrir({ motor: "firefox", url: app.s.url, ...OP });
await app.n.recarregarPronto();
await dorme(500); // o Firefox assumiu a sessão; o aplicativo de teste a toma de volta
const r = await app.publicar(),
  { itens, estudos } = await app.acervo(),
  notas = itens.filter((i) => i.tipo === "nota");
fs.rmSync(saida, { recursive: true, force: true });
fs.cpSync(app.PASTA, saida, { recursive: true });
const paginas = paginasDe(saida),
  indice = dadosDe(path.join(saida, "Índice.html"), "acervo");
console.log(
  `páginas: ${paginas.length} · arquivos: ${arquivosDe(saida).length} · ${(arquivosDe(saida).reduce((t, f) => t + fs.statSync(path.join(saida, f)).size, 0) / 1024).toFixed(0)} KB`,
  r.ausentes.length ? r.ausentes : "",
);
console.log(
  `refeito igual só com a pasta: ${
    paginas
      .map((f) => dadosDe(path.join(saida, f)))
      .filter((x) =>
        isDeepStrictEqual(
          x,
          notas.find((i) => i.id === x.id),
        ),
      ).length
  } de ${notas.length} notas, ${
    indice.materiais.filter((x) =>
      isDeepStrictEqual(
        x,
        itens.find((i) => i.id === x.id),
      ),
    ).length
  } de ${itens.length - notas.length} áudios e imagens, estudos ${isDeepStrictEqual(indice.estudos, estudos) ? "iguais" : "DIFERENTES"}`,
);
await app.n.c("Emulation.setScriptExecutionDisabled", { value: true });
await Promise.all(
  [app.n, raposa].map(async (nav) => {
    let maior = 0,
      sons = 0,
      imagens = 0,
      quebrados = 0,
      ligacoes = 0;
    for (const f of ["Índice.html", ...paginas]) {
      await nav.ir(
        "file://" +
          path.join(saida, f).split("/").map(encodeURIComponent).join("/"),
      );
      await dorme(400);
      const r = await nav.ev(
        `return { lugares: ${LUGARES}, sons: [...document.querySelectorAll('audio')].map(a => a.readyState > 0 && a.duration > 0), imagens: [...document.images].map(i => i.naturalWidth > 0), destinos: [...document.querySelectorAll('a[href]')].map(a => decodeURIComponent(new URL(a.href).pathname)) }`,
      );
      if (f !== "Índice.html")
        maior = Math.max(
          maior,
          maiorDiferenca(
            r.lugares,
            app.desenhos.get(dadosDe(path.join(saida, f)).id).lugares,
          ),
        );
      sons += r.sons.filter(Boolean).length;
      imagens += r.imagens.filter(Boolean).length;
      ligacoes += r.destinos.length;
      quebrados +=
        r.destinos.filter((d) => !fs.existsSync(d)).length +
        r.sons.filter((x) => !x).length +
        r.imagens.filter((x) => !x).length;
    }
    console.log(
      `${nav.motor}: maior diferença de lugar em relação ao aplicativo ${maior.toFixed(1)} px · áudios que tocam ${sons} · imagens ${imagens} · ligações ${ligacoes} · quebrados ${quebrados}`,
    );
  }),
);
await raposa.fechar();
await app.fechar();
process.exit(0);
