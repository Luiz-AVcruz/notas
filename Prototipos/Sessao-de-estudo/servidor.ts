// Guarda o acervo do protótipo em arquivos dentro de dados/. Só atende este computador.
import type { Plugin } from "vite";
import type { Estudo, Item } from "./src/acervo";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createReadStream, existsSync } from "node:fs";
import {
  appendFile,
  copyFile,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { criarExemplo } from "./exemplo/criar.mjs";

const RAIZ = process.env.NOTAS_DADOS ?? path.join(import.meta.dirname, "dados");
const ITENS = path.join(RAIZ, "itens");
const MIDIA = path.join(RAIZ, "midia");
const LIXEIRA = path.join(RAIZ, "lixeira");
const RESGATE = path.join(RAIZ, "resgate");
const VERSOES = path.join(RAIZ, "versoes");
const FONTES = path.join(
  import.meta.dirname,
  "node_modules/@excalidraw/excalidraw/dist/prod/fonts",
);
const ESTUDOS = path.join(RAIZ, "estudos.json");
const ID = /^[\w-]{1,64}$/;
const ARQUIVO =
  /^[\w-]{1,64}\.(wav|mp3|flac|ogg|opus|m4a|webm|png|jpg|jpeg|webp|gif|avif|pdf)$/;
const MIME: Record<string, string> = {
  wav: "audio/wav",
  mp3: "audio/mpeg",
  flac: "audio/flac",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  m4a: "audio/mp4",
  webm: "audio/webm",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  pdf: "application/pdf",
};

/** Só a última janela aberta grava. As outras são avisadas, em vez de sobrescrever o que é mais novo.
 * O número cresce com o tempo: depois de um reinício, a janela que já estava aberta é reconhecida pelo dela. */
let sessao = 0;

/** Pedidos para o mesmo arquivo são atendidos na ordem em que chegaram. */
const filas = new Map<string, Promise<unknown>>();
function enfileirar<T>(chave: string, tarefa: () => Promise<T>): Promise<T> {
  const vez = (filas.get(chave) ?? Promise.resolve()).then(tarefa, tarefa);
  const fim = vez
    .catch(() => {})
    .then(() => {
      if (filas.get(chave) === fim) filas.delete(chave);
    });
  filas.set(chave, fim);
  return vez;
}

const caminhoProvisorio = (destino: string) =>
  `${destino}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
async function gravar(destino: string, dados: string | Buffer) {
  const temporario = caminhoProvisorio(destino);
  await writeFile(temporario, dados);
  await rename(temporario, destino); // quem lê vê o arquivo antigo ou o novo, nunca metade
}

/** Áudio e imagem vão direto para o disco, sem passar inteiros pela memória. Por isso não têm limite de tamanho. */
async function receber(destino: string, req: IncomingMessage) {
  const temporario = caminhoProvisorio(destino),
    arquivo = await open(temporario, "w");
  try {
    let falha: unknown;
    // Se o disco encher, lê o resto mesmo assim. Quando o envio é cortado no meio, o Firefox não recebe a resposta.
    for await (const parte of req)
      if (!falha)
        try {
          await arquivo.appendFile(parte);
        } catch (erro) {
          falha = erro;
        }
    if (falha) throw falha;
    await arquivo.close();
    await rename(temporario, destino);
  } catch (erro) {
    await arquivo.close().catch(() => {});
    await rm(temporario, { force: true });
    throw erro;
  }
}

/** Entre uma versão guardada e a seguinte. */
const INTERVALO_ENTRE_VERSOES = 10 * 60_000,
  VERSOES_RECENTES = 20,
  MAXIMO_DE_VERSOES = 80;
const versoesDe = async (id: string) => {
  try {
    return (await readdir(path.join(VERSOES, id)))
      .filter((a) => /^\d+\.json$/.test(a))
      .sort((a, b) => parseInt(b) - parseInt(a));
  } catch {
    return [];
  }
};
/** Guarda a nota como está no disco, antes de outra tomar o lugar dela. Uma falha aqui não impede de gravar. */
async function guardarVersao(id: string, nova?: Item) {
  try {
    const atual = path.join(ITENS, `${id}.json`),
      agora = Date.now(),
      feitas = await versoesDe(id);
    if (
      !existsSync(atual) ||
      (nova &&
        feitas.length &&
        agora - parseInt(feitas[0]) < INTERVALO_ENTRE_VERSOES)
    )
      return;
    const texto = await readFile(atual, "utf8"),
      item = JSON.parse(texto) as Item;
    if (
      item.tipo !== "nota" ||
      (nova && JSON.stringify(item.conteudo) === JSON.stringify(nova.conteudo))
    )
      return;
    await mkdir(path.join(VERSOES, id), { recursive: true });
    await gravar(path.join(VERSOES, id, `${agora}.json`), texto);
    // Das mais antigas fica a última de cada dia.
    const dias = new Set<string>();
    for (const [k, a] of feitas.entries()) {
      if (k < VERSOES_RECENTES) continue;
      const dia = new Date(parseInt(a)).toDateString();
      if (dias.has(dia) || k >= MAXIMO_DE_VERSOES)
        await rm(path.join(VERSOES, id, a), { force: true });
      dias.add(dia);
    }
  } catch (erro) {
    console.error("versão não guardada", erro);
  }
}

async function lerCorpo(req: IncomingMessage) {
  const partes: Buffer[] = [];
  for await (const parte of req) partes.push(parte as Buffer);
  return Buffer.concat(partes);
}

function responderJson(res: ServerResponse, valor: unknown, codigo = 200) {
  res.statusCode = codigo;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(JSON.stringify(valor));
}

async function prepararPastas() {
  const pastas = [ITENS, MIDIA, LIXEIRA, RESGATE];
  for (const pasta of pastas) await mkdir(pasta, { recursive: true });
  if (existsSync(ESTUDOS)) return;
  for (const pasta of pastas) if ((await readdir(pasta)).length) return;
  await criarExemplo({ itens: ITENS, midia: MIDIA, estudos: ESTUDOS });
}

async function atenderPedido(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
) {
  const [, , recurso, nome] = url.pathname.split("/");
  const escrita = req.method !== "GET" && req.method !== "HEAD";
  // Um cabeçalho próprio impede que outra página aberta no navegador grave aqui.
  if (escrita && !req.headers["x-notas"])
    return responderJson(res, { erro: "recusado" }, 403);
  if (recurso === "fontes" && !escrita)
    return responderJson(res, {
      todas: await familias(":lang=pt"),
      codigo: await familias(":lang=pt:spacing=100"),
    });
  if (recurso === "resgate" && req.method === "PUT") {
    await gravar(
      path.join(
        RESGATE,
        `${Date.now()}-${ID.test(nome ?? "") ? nome : "estudos"}.json`,
      ),
      await lerCorpo(req),
    );
    return responderJson(res, { ok: true });
  }
  if (escrita && recurso !== "midia") {
    const janela = Number(req.headers["x-notas"]);
    if (!(janela >= sessao))
      return responderJson(res, { erro: "outra janela" }, 409);
    sessao = janela;
  }

  if (recurso === "acervo" && !escrita) {
    const itens: Item[] = [];
    const ilegiveis = [];
    for (const arquivo of await readdir(ITENS)) {
      if (!arquivo.endsWith(".json")) continue;
      try {
        const item = JSON.parse(
          await readFile(path.join(ITENS, arquivo), "utf8"),
        );
        if (
          `${item?.id}.json` !== arquivo ||
          !["nota", "audio", "imagem"].includes(item.tipo)
        )
          throw new Error("não é um item");
        itens.push({
          criado: "",
          alterado: "",
          ...item,
          titulo: String(item.titulo ?? ""),
          conteudo: item.conteudo ?? {},
        });
      } catch {
        ilegiveis.push(arquivo);
      }
    }
    sessao = Math.max(sessao + 1, Date.now());
    let estudos: Estudo[];
    try {
      estudos = JSON.parse(await readFile(ESTUDOS, "utf8"));
      if (
        !Array.isArray(estudos) ||
        !estudos.length ||
        estudos.some(
          (e) =>
            typeof e?.id !== "string" ||
            !e.id ||
            typeof e.nome !== "string" ||
            !Array.isArray(e.abertas),
        )
      )
        throw new Error("não é uma lista de estudos");
    } catch {
      if (existsSync(ESTUDOS))
        await copyFile(
          ESTUDOS,
          path.join(RESGATE, `${Date.now()}-estudos-ilegivel.json`),
        );
      ilegiveis.push("estudos.json");
      // Cada nota ainda identifica os espaços e as pastas em que estava.
      const ids = new Set(itens.flatMap((i) => Object.keys(i.em ?? {})));
      if (!ids.size) ids.add("recuperado");
      estudos = [...ids].map((id, indice) => {
        const nota = itens.find(
          (i) =>
            i.tipo === "nota" &&
            (Object.hasOwn(i.em ?? {}, id) ||
              (indice === 0 && !Object.keys(i.em ?? {}).length)),
        );
        return {
          id,
          nome: `Espaço recuperado ${indice + 1}`,
          proximo: "",
          alterado: new Date().toISOString(),
          abertas: nota ? [nota.id] : [],
          ativa: 0,
          rolagem: {},
        };
      });
    }
    // Sem o vínculo com um espaço, um antigo Início ficaria invisível até na biblioteca recuperada.
    for (const i of itens)
      if (
        i.tipo === "nota" &&
        i.em &&
        !Object.keys(i.em).length &&
        !estudos.some((e) => e.inicio === i.id)
      )
        i.em = { [estudos[0].id]: "" };
    return responderJson(res, { sessao, itens, ilegiveis, estudos });
  }
  if (recurso === "lixeira" && !escrita) {
    // O nome do arquivo começa com a hora em que foi excluído. Do mesmo item, vale a vez mais recente.
    const vistos = new Set<string>(),
      saida = [];
    for (const arquivo of (await readdir(LIXEIRA))
      .filter((a) => /^\d+-[\w-]+\.json$/.test(a))
      .sort((a, b) => parseInt(b) - parseInt(a))) {
      try {
        const item = JSON.parse(
          await readFile(path.join(LIXEIRA, arquivo), "utf8"),
        );
        if (
          !ID.test(item?.id) ||
          !["nota", "audio", "imagem"].includes(item.tipo) ||
          vistos.has(item.id)
        )
          continue;
        vistos.add(item.id);
        saida.push({
          quando: new Date(parseInt(arquivo)).toISOString(),
          item: {
            criado: "",
            alterado: "",
            ...item,
            titulo: String(item.titulo ?? ""),
            conteudo: item.conteudo ?? {},
          },
        });
      } catch {
        /* um arquivo estragado não impede de ver os outros */
      }
    }
    return responderJson(res, saida);
  }
  if (recurso === "versoes" && ID.test(nome ?? "")) {
    if (req.method === "POST")
      return enfileirar(path.join(ITENS, `${nome}.json`), async () => {
        await guardarVersao(nome);
        responderJson(res, { ok: true });
      });
    if (!escrita) {
      const saida = [];
      for (const a of await versoesDe(nome))
        try {
          const item = JSON.parse(
            await readFile(path.join(VERSOES, nome, a), "utf8"),
          ) as Item;
          saida.push({
            id: a.replace(".json", ""),
            quando: item.alterado || new Date(parseInt(a)).toISOString(),
            titulo: item.titulo,
            conteudo: item.conteudo,
          });
        } catch {
          /* uma versão estragada não esconde as outras */
        }
      return responderJson(res, saida);
    }
  }
  if (recurso === "estudos" && req.method === "PUT") {
    return enfileirar(ESTUDOS, async () => {
      const texto = (await lerCorpo(req)).toString("utf8");
      if (!Array.isArray(JSON.parse(texto)))
        return responderJson(res, { erro: "formato" }, 400);
      await gravar(ESTUDOS, texto);
      responderJson(res, { ok: true });
    });
  }
  if (recurso === "itens" && ID.test(nome ?? "")) {
    const destino = path.join(ITENS, `${nome}.json`);
    if (req.method === "PUT")
      return enfileirar(destino, async () => {
        const texto = (await lerCorpo(req)).toString("utf8");
        const novo = JSON.parse(texto) as Item;
        if (novo.id !== nome)
          return responderJson(res, { erro: "identidade" }, 400);
        await guardarVersao(nome, novo);
        await gravar(destino, texto);
        responderJson(res, { ok: true });
      });
    if (req.method === "DELETE")
      return enfileirar(destino, async () => {
        const texto = (await lerCorpo(req)).toString("utf8");
        if (texto && JSON.parse(texto).id !== nome)
          return responderJson(res, { erro: "identidade" }, 400);
        if (texto) await gravar(destino, texto);
        if (existsSync(destino))
          await rename(
            destino,
            path.join(LIXEIRA, `${Date.now()}-${nome}.json`),
          );
        responderJson(res, { ok: true });
      });
  }
  if (recurso === "midia" && ARQUIVO.test(nome ?? "")) {
    const caminho = path.join(MIDIA, nome);
    if (req.method === "PUT")
      return enfileirar(caminho, async () => {
        const desde = Number(url.searchParams.get("desde") ?? 0);
        // Pedaço de uma gravação em andamento: entra no fim, se for mesmo a continuação do que já está aqui.
        if (desde) {
          const dados = await lerCorpo(req);
          if (!existsSync(caminho) || (await stat(caminho)).size !== desde)
            return responderJson(res, { erro: "fora de ordem" }, 412);
          await appendFile(caminho, dados);
        } else await receber(caminho, req);
        responderJson(res, { ok: true });
      });
    if (!escrita) {
      if (!existsSync(caminho))
        return responderJson(res, { erro: "ausente" }, 404);
      const { size } = await stat(caminho);
      res.setHeader("content-type", MIME[nome.split(".").pop()!]);
      res.setHeader("accept-ranges", "bytes");
      const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
      if (faixa && (faixa[1] || faixa[2])) {
        const inicio = faixa[1]
          ? Number(faixa[1])
          : Math.max(0, size - Number(faixa[2]));
        const fim =
          faixa[1] && faixa[2]
            ? Math.min(Number(faixa[2]), size - 1)
            : size - 1;
        if (inicio > fim) {
          res.statusCode = 416;
          res.setHeader("content-range", `bytes */${size}`);
          return res.end();
        }
        res.statusCode = 206;
        res.setHeader("content-range", `bytes ${inicio}-${fim}/${size}`);
        res.setHeader("content-length", fim - inicio + 1);
        return createReadStream(caminho, { start: inicio, end: fim }).pipe(res);
      }
      res.setHeader("content-length", size);
      return createReadStream(caminho).pipe(res);
    }
  }
  return responderJson(res, { erro: "não encontrado" }, 404);
}

/** As fontes do Excalidraw saem da própria biblioteca, sem depender da internet. */
function fontes(url: URL, res: ServerResponse) {
  const arquivo = path.normalize(
    path.join(FONTES, decodeURIComponent(url.pathname.slice("/fonts/".length))),
  );
  if (
    !arquivo.startsWith(FONTES + path.sep) ||
    !arquivo.endsWith(".woff2") ||
    !existsSync(arquivo)
  ) {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader("content-type", "font/woff2");
  res.setHeader("cache-control", "max-age=86400");
  createReadStream(arquivo).pipe(res);
}

/** As fontes instaladas que têm as letras do português. Sem o fontconfig, a lista vem vazia. */
const familias = (filtro: string) =>
  new Promise<string[]>((pronto) => {
    execFile(
      "fc-list",
      ["--format", "%{family[0]}\n", filtro],
      { timeout: 5000, maxBuffer: 4 << 20 },
      (erro, saida) =>
        pronto(
          erro
            ? []
            : [
                ...new Set(
                  saida
                    .split("\n")
                    .map((x) => x.trim())
                    .filter(
                      (x) => x && !/^(D050000L|Standard Symbols)/.test(x),
                    ),
                ),
              ].sort((a, b) => a.localeCompare(b, "pt")),
        ),
    );
  });

export function servidorDeDados(): Plugin {
  const instalar = async (rotas: {
    use: (
      f: (
        req: IncomingMessage,
        res: ServerResponse,
        seguir: () => void,
      ) => void,
    ) => void;
  }) => {
    await prepararPastas();
    rotas.use((req, res, seguir) => {
      const url = new URL(req.url ?? "/", "http://local");
      if (url.pathname.startsWith("/fonts/")) return void fontes(url, res);
      if (!url.pathname.startsWith("/api/")) return seguir();
      atenderPedido(req, res, url).catch((erro) => {
        console.error(erro);
        if (!res.headersSent)
          responderJson(res, { erro: String(erro.message ?? erro) }, 500);
      });
    });
  };
  return {
    name: "notas-dados",
    configureServer: (servidor) => instalar(servidor.middlewares),
    configurePreviewServer: (servidor) => instalar(servidor.middlewares),
  };
}
