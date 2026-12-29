// Traz notas de uma pasta do Obsidian para um espaço novo do protótipo. O cofre só é lido.
//   node trazer/trazer.mjs "<pasta>" "<nome do espaço>"            mostra o que viria, sem trazer nada
//   node trazer/trazer.mjs "<pasta>" "<nome do espaço>" --valer    traz para o protótipo, que precisa estar aberto
//   --abrir="<nota>" diz que nota o espaço mostra primeiro
// As notas da própria pasta ficam sem parte. As de dentro de cada pasta ficam na parte com o nome dela.
import fs from "node:fs";
import path from "node:path";
import { converter, converterDesenho, nomeDe, novoId } from "./markdown.mjs";

const AUDIO = /\.(wav|mp3|flac|ogg|opus|m4a|webm)$/i,
  IMAGEM = /\.(png|jpe?g|webp|gif|avif)$/i;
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
    arquivos = new Map(),
    idEstudo = novoId();
  const fichas = minhas.map((f) => {
    const r = path.relative(path.resolve(pasta), f).split(path.sep),
      s = fs.statSync(f);
    return {
      f,
      id: novoId(),
      titulo: nomeDe(path.basename(f)),
      desenho: f.endsWith(".excalidraw.md"),
      parte: r.length > 1 ? r[0] : "",
      criado: new Date(
        Math.min(s.birthtimeMs || s.mtimeMs, s.mtimeMs),
      ).toISOString(),
      alterado: s.mtime.toISOString(),
      origem: `${path.basename(cofre)}/${path.relative(cofre, f)}`,
    };
  });
  /** Como o Obsidian: vale o caminho inteiro ou só o nome, e o mais perto ganha. */
  const procurar = (lista, alvo, de) => {
    const a = alvo.toLowerCase().replace(/\\/g, ""),
      c = lista.filter((f) => {
        const r = path.relative(cofre, f).toLowerCase();
        return (
          r === a ||
          r === a + ".md" ||
          r.endsWith("/" + a) ||
          r.endsWith("/" + a + ".md")
        );
      });
    return c.find((f) => path.dirname(f) === path.dirname(de)) ?? c[0];
  };
  const guardar = (mapa, f) => {
    if (!mapa.has(f)) mapa.set(f, novoId());
    return mapa.get(f);
  };
  for (const n of fichas) {
    const avisar = (o, onde) =>
      avisos.push({
        nota: n.titulo,
        o,
        onde: String(onde).replace(/\s+/g, " ").slice(0, 90),
      });
    const achar = (alvo) => {
      const nota = procurar(minhas, alvo, n.f),
        x = nota && fichas.find((y) => y.f === nota);
      if (x) return { nota: x.id, titulo: x.titulo };
      const f = procurar(todos, alvo, n.f);
      if (!f || f.endsWith(".md")) return null;
      if (AUDIO.test(f) || IMAGEM.test(f))
        return { material: guardar(materiais, f) };
      return /\.pdf$/i.test(f)
        ? { arquivo: guardar(arquivos, f) + ".pdf" }
        : null;
    };
    let propriedades;
    const conteudo = (n.desenho ? converterDesenho : converter)(
      fs.readFileSync(n.f, "utf8"),
      {
        titulo: n.titulo,
        achar,
        avisar,
        propriedades: (p) => {
          propriedades = p;
        },
      },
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
      em: { [idEstudo]: n.parte },
      origem: n.origem,
    });
  }
  const agora = new Date().toISOString(),
    midia = [
      ...[...materiais].map(([f, id]) => ({
        f,
        nome: id + path.extname(f).toLowerCase(),
      })),
      ...[...arquivos].map(([f, id]) => ({ f, nome: id + ".pdf" })),
    ];
  const itens = [
    ...notas,
    ...[...materiais].map(([f, id]) => ({
      id,
      tipo: AUDIO.test(f) ? "audio" : "imagem",
      titulo: path.basename(f).replace(/\.[^.]+$/, ""),
      criado: agora,
      alterado: agora,
      conteudo: { arquivo: id + path.extname(f).toLowerCase() },
      em: { [idEstudo]: "" },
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
/** Entrega ao protótipo aberto, pelo mesmo caminho das janelas dele. */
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
    origens = new Set(antes.itens.map((i) => i.origem).filter(Boolean));
  if (antes.estudos.some((e) => e.nome === tudo.estudo.nome))
    throw Error(`já existe um espaço chamado “${tudo.estudo.nome}”`);
  const repetida = tudo.itens.find((i) => origens.has(i.origem));
  if (repetida) throw Error(`“${repetida.titulo}” já foi trazida antes`);
  for (const m of tudo.midia)
    await pedir("PUT", `/api/midia/${m.nome}`, fs.readFileSync(m.f), s);
  for (const i of tudo.itens)
    await pedir("PUT", `/api/itens/${i.id}`, JSON.stringify(i), s);
  await pedir(
    "PUT",
    "/api/estudos",
    JSON.stringify([tudo.estudo, ...antes.estudos]),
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
    `${[tem(conta("nota"), "nota", "notas"), tem(conta("audio"), "áudio", "áudios"), tem(conta("imagem"), "imagem", "imagens"), tem(tudo.midia.filter((m) => m.nome.endsWith(".pdf")).length, "PDF", "PDFs")].join(", ")} para o espaço “${nome}”`,
  );
  for (const [p, l] of Object.entries(partes))
    console.log(`  ${p || "sem parte"}: ${l.map((i) => i.titulo).join(", ")}`);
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
