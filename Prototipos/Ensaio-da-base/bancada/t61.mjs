// Defeitos da revisão de 29/12/2026 na importação do Obsidian: subpastas, nomes repetidos, propriedades, desenho cortado e importação que para no meio.
import fs from "node:fs";
import path from "node:path";
import { PROJETO } from "./bancada.mjs";
import { afirmar, rodar } from "./comum.mjs";
const { converter, descompactar, lerPropriedades } = await import(
    PROJETO + "/trazer/markdown.mjs"
  ),
  { preparar, entregar } = await import(PROJETO + "/trazer/trazer.mjs");

const js = JSON.stringify;
function cofre(arquivos) {
  const raiz = fs.mkdtempSync(import.meta.dirname + "/tmp/dados-cofre-");
  for (const [f, c] of Object.entries({
    ".obsidian/app.json": "{}",
    ...arquivos,
  })) {
    fs.mkdirSync(path.dirname(path.join(raiz, f)), { recursive: true });
    fs.writeFileSync(path.join(raiz, f), c);
  }
  return raiz;
}
const nota = (t, titulo) => t.itens.find((i) => i.titulo === titulo);
const destinos = (t, titulo) =>
  nota(t, titulo)
    .conteudo.content.flatMap((b) => b.content ?? [])
    .filter((x) => x.type === "vinculo")
    .map((x) =>
      t.itens
        .find((i) => i.id === x.attrs.id)
        .origem.split("/")
        .slice(1)
        .join("/"),
    );

await rodar({
  async pastas() {
    const c = cofre({
        "A/Alvo.md": "longe",
        "X/Alvo.md": "perto",
        "X/Sub/Origem.md": "[[Alvo]] [[A/Alvo]] [[Só uma]] [[../Alvo]]",
        "X/Sub/Mais/Só uma.md": "x",
        "Solta.md": "x",
      }),
      t = preparar(c, "Teste");
    afirmar(
      js(
        ["Origem", "Só uma", "Solta"].map(
          (x) => Object.values(nota(t, x).em)[0],
        ),
      ) === js(["X/Sub", "X/Sub/Mais", ""]),
      "as subpastas vêm inteiras",
      t.itens.map((i) => i.em),
    );
    afirmar(
      js(destinos(t, "Origem")) ===
        js(["X/Alvo.md", "A/Alvo.md", "X/Sub/Mais/Só uma.md", "X/Alvo.md"]),
      "um nome repetido vai para o mais perto, e o caminho escrito vale",
      destinos(t, "Origem"),
    );
    const repetidos = t.avisos.filter((a) => a.o.includes("se repete"));
    afirmar(
      repetidos.length === 1 && repetidos[0].onde === "Alvo → X/Alvo.md",
      "e só a escolha entre iguais é avisada",
      t.avisos,
    );
  },
  async propriedades() {
    const avisos = [],
      p = lerPropriedades(
        [
          "descricao: |",
          "  primeira: linha",
          "",
          "    segunda linha",
          "resumo: >-",
          "  junta",
          "  tudo",
          'lista: ["a,b", "c", d]',
          "links:",
          '  - "[[Nota, com vírgula]]"',
          "  - 'it''s'",
          "tags: [um, dois] # comentário",
          "itens:",
          "- 1.0",
          "- dois",
          "longa: [a,",
          "  b]",
          "ano: 1998",
          "codigo: 007",
          "feito: true",
          "hora: 12:30",
          "ref: [[Outra]]",
          "vazia:",
          '"com: dois": x # y',
          "autor:",
          "  nome: Ana",
          "  idade: 3",
          "sem sentido",
        ].join("\r\n"),
        (o, onde) => avisos.push([o.slice(0, 32), onde]),
      );
    const espera = {
      descricao: "primeira: linha\n\n  segunda linha",
      resumo: "junta tudo",
      lista: ["a,b", "c", "d"],
      links: ["[[Nota, com vírgula]]", "it's"],
      tags: ["um", "dois"],
      itens: ["1.0", "dois"],
      longa: ["a", "b"],
      ano: 1998,
      codigo: "007",
      feito: true,
      hora: "12:30",
      ref: "[[Outra]]",
      vazia: "",
      "com: dois": "x",
      autor: "nome: Ana\nidade: 3",
    };
    afirmar(js(p) === js(espera), "as propriedades chegam inteiras", p);
    afirmar(
      js(avisos) ===
        js([
          ["propriedade com partes dentro, q", "autor"],
          ["propriedade que não reconheci, e", "sem sentido"],
        ]),
      "e o que não tem lugar é avisado",
      avisos,
    );
    let props;
    const d = converter(
      "\uFEFF---\r\nartista: Nome\r\n---\r\nTexto\r\n\r\nOutro",
      {
        titulo: "T",
        achar: () => null,
        avisar: () => {},
        propriedades: (x) => (props = x),
      },
    );
    afirmar(
      props?.artista === "Nome" &&
        d.content.map((x) => x.type).join() === "titulo,paragraph,paragraph",
      "também num arquivo do Windows",
      [props, d],
    );
  },
  async desenhoCortado() {
    const ruins = [
      "A",
      "N4Ig",
      "N4IgLgngDgpiBcIYA8DGBDANgSwCYCd0B3EAGiUxgFsYA7MA",
    ].map((x) => {
      try {
        return `leu ${descompactar(x).length}`;
      } catch (e) {
        return e.message;
      }
    });
    afirmar(
      ruins.every((x) => /desenho|inválida/.test(x)),
      "um desenho cortado termina com erro, em vez de ocupar a memória",
      ruins,
    );
    const c = cofre({
        "Boa.md": "[[Ruim]]",
        "Ruim.excalidraw.md":
          "---\ntipo: x\n---\nTexto em volta\n\n```compressed-json\nN4Ig\n```\n",
      }),
      t = preparar(c, "Teste");
    afirmar(
      t.itens.length === 2 &&
        js(nota(t, "Ruim").conteudo).includes("Texto em volta") &&
        !js(nota(t, "Ruim").conteudo).includes("N4Ig") &&
        t.avisos.some((a) => a.nota === "Ruim" && /desenho/.test(a.o)),
      "e as outras notas vêm do mesmo jeito",
      t.avisos,
    );
  },
  async interrompida(n, s) {
    if (s.banco) return;
    const c = cofre({
        "P/Um.md": "![[f.png]]",
        "Dois.md": "x",
        "f.png": "figura",
      }),
      url = s.url.slice(0, -1),
      buscar = globalThis.fetch,
      primeira = preparar(c, "Teste");
    const contar = () => [
      // Sem o temporário de uma gravação que a página esteja fazendo.
      fs.readdirSync(s.dados + "/itens").filter((f) => f.endsWith(".json"))
        .length,
      s.estudos().length,
      fs.readdirSync(s.dados + "/midia").length,
    ];
    const antes = contar();
    globalThis.fetch = (u, op) =>
      /api\/(lote|itens|estudos)/.test(u)
        ? Promise.reject(new Error("caiu"))
        : buscar(u, op);
    const erro = await entregar(primeira, url).catch((e) => e.message);
    globalThis.fetch = buscar;
    const parada = contar();
    afirmar(
      erro === "caiu" && parada[0] === antes[0] && parada[1] === antes[1],
      "parar no meio não deixa nota sem espaço",
      [antes, parada],
    );
    // como uma versão antiga deixava: a nota chegou, e o espaço não
    const velha = { ...primeira.itens[0], id: "perdida" },
      { sessao } = await (await buscar(url + "/api/acervo")).json();
    await buscar(url + "/api/itens/perdida", {
      method: "PUT",
      headers: { "x-notas": String(sessao) },
      body: js(velha),
    });
    await entregar(preparar(c, "Teste"), url);
    const depois = contar();
    afirmar(
      depois[0] === antes[0] + 3 &&
        depois[1] === antes[1] + 1 &&
        depois[2] === parada[2] &&
        !fs.existsSync(s.dados + "/itens/perdida.json"),
      "e repetir traz tudo uma vez só",
      [antes, parada, depois],
    );
  },
});
