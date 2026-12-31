// Traz notas de uma pasta do Obsidian para um espaço novo do protótipo. O cofre só é lido.
//   node trazer/trazer.mjs "<pasta>" "<nome do espaço>"            mostra o que viria, sem trazer nada
//   node trazer/trazer.mjs "<pasta>" "<nome do espaço>" --valer    traz para o protótipo, que precisa estar aberto
//   --abrir="<nota>" diz que nota o espaço mostra primeiro
// As pastas de dentro dela vêm com as notas. As notas da própria pasta ficam fora de qualquer uma.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { converter, converterDesenho, nomeDe, novoId } from "./markdown.mjs";

const AUDIO = /\.(wav|mp3|flac|ogg|opus|m4a|webm)$/i,
  IMAGEM = /\.(png|jpe?g|webp|gif|avif)$/i;
/** O nome sai do próprio conteúdo. Repetir uma importação que parou grava por cima, em vez de deixar outra cópia. */
const nomes = new Map();
function nomeDaMidia(f) {
  if (!nomes.has(f))
    nomes.set(
      f,
      createHash("sha256")
        .update(fs.readFileSync(f))
        .digest("hex")
        .slice(0, 32) + path.extname(f).toLowerCase(),
    );
  return nomes.get(f);
}
/** O Obsidian tira alguns sinais do título ao escrever o link. */
const semSinais = (s) =>
  s
    .replace(/[#|^[\]:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFC")
    .toLowerCase();
/** Marca, na nota convertida, cada título ou bloco que um link espera achar, e tira da lista os que achou. */
function ancorar(no, faltam) {
  if (!faltam.size) return;
  const partes = no.content ?? [];
  if (partes.some((f) => f.type === "text")) {
    const letras = partes
        .map((f) => f.text ?? f.attrs?.texto ?? "")
        .join("")
        .trim(),
      chave =
        no.type === "heading"
          ? semSinais(letras)
          : (/(?:^|\s)(\^[\w-]+)$/.exec(letras)?.[1] ?? ""),
      id = faltam.get(chave);
    if (!id) return;
    faltam.delete(chave);
    no.content = partes.map((f) => ({
      ...f,
      marks: [{ type: "ancora", attrs: { id } }, ...(f.marks ?? [])],
    }));
  } else for (const f of partes) ancorar(f, faltam);
}
/** Lê a pasta e devolve tudo convertido, sem gravar nada. */
export function preparar(pasta, estudo, abrir) {
  let cofre = path.resolve(pasta);
  while (!fs.existsSync(path.join(cofre, ".obsidian"))) {
    const acima = path.dirname(cofre);
    if (acima === cofre)
      throw Error("esta pasta não fica dentro de um cofre do Obsidian");
    cofre = acima;
  }
  const andar = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((f) =>
        f.name.startsWith(".")
          ? []
          : f.isDirectory()
            ? andar(path.join(d, f.name))
            : [path.join(d, f.name)],
      );
  const todos = andar(cofre),
    minhas = todos.filter(
      (f) => f.startsWith(path.resolve(pasta) + path.sep) && f.endsWith(".md"),
    ),
    avisos = [],
    notas = [],
    materiais = new Map(),
    pdfs = new Map(),
    idEstudo = novoId();
  const fichas = minhas.map((f) => {
    const r = path.relative(path.resolve(pasta), f).split(path.sep),
      s = fs.statSync(f);
    return {
      f,
      id: novoId(),
      titulo: nomeDe(path.basename(f)),
      desenho: f.endsWith(".excalidraw.md"),
      pasta: r.slice(0, -1).join("/"),
      criado: new Date(
        Math.min(s.birthtimeMs || s.mtimeMs, s.mtimeMs),
      ).toISOString(),
      alterado: s.mtime.toISOString(),
      origem: `${path.basename(cofre)}/${path.relative(cofre, f)}`,
    };
  });
  const partesDe = (f) => path.relative(cofre, path.dirname(f)).split(path.sep);
  /** Quantas pastas separam os dois. */
  const distancia = (a, b) => {
    const x = partesDe(a).filter(Boolean),
      y = partesDe(b).filter(Boolean);
    let iguais = 0;
    while (iguais < x.length && x[iguais] === y[iguais]) iguais++;
    return x.length + y.length - 2 * iguais;
  };
  /** Vale o caminho inteiro ou só o nome. Entre os que têm o mesmo nome, ganha o mais perto da nota, e "outros" conta os que sobraram. */
  const procurar = (lista, escrito, de) => {
    const plano = (x) => x.normalize("NFC").toLowerCase(),
      // "./" e "../" partem da pasta da nota.
      relativo = /^\.\.?\//.test(escrito),
      a = plano(
        relativo
          ? path.relative(cofre, path.resolve(path.dirname(de), escrito))
          : escrito.replace(/\\/g, "").replace(/^\//, ""),
      ),
      c = lista
        .map((f) => [f, plano(path.relative(cofre, f))])
        .filter(
          ([, r]) =>
            r === a ||
            r === a + ".md" ||
            (!relativo && (r.endsWith("/" + a) || r.endsWith("/" + a + ".md"))),
        ),
      exato = a.includes("/") && c.find(([, r]) => r === a || r === a + ".md");
    if (exato || c.length < 2) return { f: (exato || c[0])?.[0], outros: 0 };
    const perto = c
      .map(([f]) => [f, distancia(f, de)])
      .sort(
        ([f, x], [g, y]) => x - y || f.length - g.length || (f < g ? -1 : 1),
      );
    return { f: perto[0][0], outros: c.length - 1 };
  };
  const guardar = (mapa, f) => {
    if (!mapa.has(f)) mapa.set(f, novoId());
    return mapa.get(f);
  };
  /** Os títulos e blocos a que algum link leva, de cada nota. A âncora é posta depois, com todas já convertidas. */
  const pontos = new Map();
  const pontoDe = (x, ponto) => {
    const alvo = ponto.split("#").at(-1),
      chave = alvo.startsWith("^") ? alvo.trim() : semSinais(alvo);
    if (!pontos.has(x.id)) pontos.set(x.id, new Map());
    return guardar(pontos.get(x.id), chave);
  };
  for (const n of fichas) {
    const avisar = (o, onde) =>
      avisos.push({
        nota: n.titulo,
        o,
        onde: String(onde).replace(/\s+/g, " ").slice(0, 90),
      });
    const achar = (alvo, ponto) => {
      if (!alvo && ponto)
        return { nota: n.id, titulo: n.titulo, trecho: pontoDe(n, ponto) };
      const nota = procurar(minhas, alvo, n.f),
        x = nota.f && fichas.find((y) => y.f === nota.f),
        { f, outros } = x ? nota : procurar(todos, alvo, n.f);
      if (outros)
        avisar(
          "link para um nome que se repete, e que foi para o mais perto",
          `${alvo} → ${path.relative(cofre, f)}`,
        );
      if (x)
        return {
          nota: x.id,
          titulo: x.titulo,
          ...(ponto ? { trecho: pontoDe(x, ponto) } : {}),
        };
      if (!f || f.endsWith(".md")) return null;
      if (AUDIO.test(f) || IMAGEM.test(f))
        return { material: guardar(materiais, f) };
      if (!/\.pdf$/i.test(f)) return null;
      const pagina = /(?:^|&)page=(\d+)/.exec(ponto ?? "")?.[1];
      return {
        nota: guardar(pdfs, f),
        titulo: path.basename(f),
        soLink: true,
        ...(pagina ? { trecho: pagina } : {}),
      };
    };
    let propriedades;
    const fonte = fs.readFileSync(n.f, "utf8"),
      ajuda = {
        titulo: n.titulo,
        achar,
        avisar,
        propriedades: (p) => {
          propriedades = p;
        },
      };
    let conteudo;
    if (n.desenho)
      try {
        conteudo = converterDesenho(fonte, ajuda);
      } catch (erro) {
        // Um desenho estragado não segura as outras notas. Fica o que está escrito em volta dele.
        avisar(
          "desenho que não deu para ler, e do qual ficou só o texto",
          erro.message,
        );
      }
    conteudo ??= converter(
      n.desenho
        ? fonte.replace(/```(compressed-json|json)\r?\n[\s\S]*?(\n```|$)/, "")
        : fonte,
      ajuda,
    );
    notas.push({
      id: n.id,
      tipo: "nota",
      titulo: n.titulo,
      criado: n.criado,
      alterado: n.alterado,
      conteudo,
      ...(propriedades && Object.keys(propriedades).length
        ? { propriedades }
        : {}),
      em: { [idEstudo]: n.pasta },
      origem: n.origem,
    });
  }
  for (const n of notas) {
    const faltam = new Map(pontos.get(n.id));
    ancorar(n.conteudo, faltam);
    for (const chave of faltam.keys())
      avisos.push({
        nota: n.titulo,
        o: "link para um título que não existe, e que leva só à nota",
        onde: chave,
      });
  }
  /** Fica na mesma pasta em que estava, se ela veio junto. */
  const pastaDoPdf = (f) => {
    const r = path.relative(path.resolve(pasta), path.dirname(f));
    return r.startsWith("..") ? "" : r.split(path.sep).join("/");
  };
  const agora = new Date().toISOString(),
    midia = [
      ...new Map(
        [...materiais.keys(), ...pdfs.keys()].map((f) => [nomeDaMidia(f), f]),
      ),
    ].map(([nome, f]) => ({ f, nome }));
  const itens = [
    ...notas,
    ...[...materiais, ...pdfs].map(([f, id]) => ({
      id,
      tipo: pdfs.has(f) ? "pdf" : AUDIO.test(f) ? "audio" : "imagem",
      titulo: path.basename(f).replace(/\.[^.]+$/, ""),
      criado: agora,
      alterado: agora,
      conteudo: { arquivo: nomeDaMidia(f) },
      em: { [idEstudo]: pdfs.has(f) ? pastaDoPdf(f) : "" },
      origem: `${path.basename(cofre)}/${path.relative(cofre, f)}`,
    })),
  ];
  return {
    itens,
    midia,
    avisos,
    estudo: {
      id: idEstudo,
      nome: estudo,
      proximo: "",
      alterado: agora,
      abertas: [notas.find((n) => n.titulo === abrir) ?? notas[0]]
        .filter(Boolean)
        .map((n) => n.id),
      ativa: 0,
      rolagem: {},
    },
  };
}
/** Entrega ao protótipo aberto, pelo mesmo caminho das janelas dele. Os arquivos vão antes. As notas e o espaço vão juntos, então ou chega tudo ou nada. */
export async function entregar(tudo, endereco) {
  const pedir = async (metodo, caminho, corpo, sessao) => {
    const r = await fetch(endereco + caminho, {
      method: metodo,
      headers: sessao ? { "x-notas": sessao } : {},
      body: corpo,
    });
    if (!r.ok)
      throw Error(`${metodo} ${caminho}: ${r.status} ${await r.text()}`);
    return r.json();
  };
  const antes = await pedir("GET", "/api/acervo"),
    s = String(antes.sessao),
    espacos = new Set(antes.estudos.map((e) => e.id)),
    // Uma importação antiga que parou no meio deixou notas de um espaço que nunca chegou a existir.
    perdidas = antes.itens.filter((i) => {
      const em = Object.keys(i.em ?? {});
      return i.origem && em.length && !em.some((e) => espacos.has(e));
    }),
    origens = new Set(
      antes.itens
        .filter((i) => i.origem && !perdidas.includes(i))
        .map((i) => i.origem),
    ),
    vem = new Set(tudo.itens.map((i) => i.origem));
  if (antes.estudos.some((e) => e.nome === tudo.estudo.nome))
    throw Error(`já existe um espaço chamado “${tudo.estudo.nome}”`);
  const repetida = tudo.itens.find((i) => origens.has(i.origem));
  if (repetida) throw Error(`“${repetida.titulo}” já foi trazida antes`);
  for (const m of tudo.midia)
    await pedir("PUT", `/api/midia/${m.nome}`, fs.readFileSync(m.f), s);
  await pedir(
    "PUT",
    "/api/lote",
    JSON.stringify({
      itens: tudo.itens,
      apagar: perdidas.filter((i) => vem.has(i.origem)).map((i) => i.id),
      estudos: [tudo.estudo, ...antes.estudos],
    }),
    s,
  );
}
if (process.argv[1] === import.meta.filename) {
  const [pasta, nome] = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"));
  if (!pasta || !nome) {
    console.error(
      'uso: node trazer/trazer.mjs "<pasta>" "<nome do espaço>" [--valer]',
    );
    process.exit(1);
  }
  const tudo = preparar(
      pasta,
      nome,
      process.argv.find((a) => a.startsWith("--abrir="))?.slice(8),
    ),
    partes = Object.groupBy(
      tudo.itens.filter((i) => i.tipo === "nota"),
      (i) => Object.values(i.em)[0],
    ),
    conta = (t) => tudo.itens.filter((i) => i.tipo === t).length;
  const tem = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
  console.log(
    `${[tem(conta("nota"), "nota", "notas"), tem(conta("audio"), "áudio", "áudios"), tem(conta("imagem"), "imagem", "imagens"), tem(conta("pdf"), "PDF", "PDFs")].join(", ")} para o espaço “${nome}”`,
  );
  for (const [p, l] of Object.entries(partes))
    console.log(
      `  ${p || "fora das pastas"}: ${l.map((i) => i.titulo).join(", ")}`,
    );
  if (tudo.avisos.length) {
    console.log("O que muda na passagem:");
    for (const [o, l] of Object.entries(
      Object.groupBy(tudo.avisos, (a) => a.o),
    ))
      console.log(
        `  ${o}: ${l.length} (${[...new Set(l.map((a) => a.nota))].join(", ")})`,
      );
  }
  if (process.argv.includes("--valer")) {
    await entregar(
      tudo,
      `http://127.0.0.1:${Number(process.env.NOTAS_PORTA) || 5190}`,
    );
    console.log("Trazido. Recarregue a página do Notas (F5) para ver.");
  } else console.log("Nada foi trazido. Para trazer, repita com --valer.");
}
