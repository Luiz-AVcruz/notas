// Trazer notas do Obsidian: um cofre de mentira, com o que apareceu nas notas de verdade.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PROJETO } from "./bancada.mjs";
import { afirmar, dorme, noFim, rodar } from "./comum.mjs";
const { converter } = await import(PROJETO + "/trazer/markdown.mjs"),
  { preparar, entregar } = await import(PROJETO + "/trazer/trazer.mjs");
/** O documento em uma linha, para comparar de olho. */
const resumo = (n) =>
  n.type === "text"
    ? JSON.stringify(n.text) +
      (n.marks ? `{${n.marks.map((m) => m.type).join("+")}}` : "")
    : n.type === "quebra"
      ? "⏎"
      : n.type +
        (n.attrs?.id
          ? "#" + n.attrs.id + (n.attrs.texto ? `“${n.attrs.texto}”` : "")
          : (n.attrs?.level ?? "")) +
        (n.content ? `(${n.content.map(resumo).join(" ")})` : "");
const virar = (md) => {
  const avisos = [],
    d = converter(md, {
      titulo: "T",
      avisar: (o) => avisos.push(o),
      achar: (a) =>
        ({
          Metas: { nota: "metas", titulo: "Metas" },
          "ga.mp3": { material: "ga" },
          "p.pdf": { arquivo: "p.pdf" },
        })[a.split("/").at(-1)],
    });
  return {
    d: d.content
      .slice(1)
      .map(resumo)
      .join(" ")
      .replace(/ paragraph$/, ""),
    avisos,
  };
};
const DESENHO =
  "N4IgLgngDgpiBcIYA8DGBDANgSwCYCd0B3EAGiUxgFsYA7MAZwQG1Q8ERsqzxo5Eu6AOZxyyBAEYADFPIQEAVlkgieMAAsEAFhnl1MbEPVgEAJl0gAZtkoBJXB3RPnL12/ceXPIfgD2AVyh7JnhmAF1yTF9UAGsYB3gwfH8YcnRaIUoEZQYk3ziAYV8o/A4k9IYodHw6E3JfKtRsSEkLXL84gHU1TXhTcmwGABEYSjB4hEssBhgAX1I2BPAJHkhYMpQ6kHE+i3l4aWVVXA0EADZlfUNjMwVyceQTRABlAGeAAiSDWl8eX3xDNhaFgACqbDhvT41IG/ciWXz0Z7YABe/HMcIRYAAYugqDZ9ndwJsAII4IS0DiUSxbABuMHwYGwGEwpMMFMQYAaPBwtBgAAkDEYnhIAHSmQk+AJBXAhZggIQgCIgKKxCaJZKpEDpTL8HJ5QrFf4cADEEhgZrNPAARuhYpL/LRcEUSmVCLRKtVajxrJhMM9IFlEAxiuxyO18jB/RBAyBgzgHOQ/P4jLyGCFlA1bc19ocw/qYN0Tr1+iA6fgGNgEZJyGWKwiAHII1D8CRhmBq1ucYajGDjBJTTAzeaLDjie58DaPHiDEZjNVJFJibJybKzMKzIA";
function cofre() {
  const raiz = fs.mkdtempSync(import.meta.dirname + "/tmp/dados-cofre-"),
    por = (f, c) => {
      fs.mkdirSync(path.dirname(path.join(raiz, f)), { recursive: true });
      fs.writeFileSync(path.join(raiz, f), c);
    };
  const onda = Buffer.alloc(44 + 8000);
  onda.write("RIFF", 0);
  onda.writeUInt32LE(36 + 8000, 4);
  onda.write("WAVEfmt ", 8);
  onda.writeUInt32LE(16, 16);
  onda.writeUInt16LE(1, 20);
  onda.writeUInt16LE(1, 22);
  onda.writeUInt32LE(8000, 24);
  onda.writeUInt32LE(8000, 28);
  onda.writeUInt16LE(1, 32);
  onda.writeUInt16LE(8, 34);
  onda.write("data", 36);
  onda.writeUInt32LE(8000, 40);
  onda.fill(128, 44);
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  );
  por(".obsidian/app.json", "{}");
  por("Fora.md", "não vem");
  por(
    "Canto/Rotina.md",
    `# Primeiro:\n\n> - passo um · 3 vezes  \n> - [[p.pdf|Manual]]\n> \n\u00a0<details><summary>“ga”</summary> ![[ga.wav]] </details>\n\n---\n~~desisti~~ ver [[Fora]]\n`,
  );
  por(
    "Canto/Diário.md",
    "##### Dia 1\nHoje vimos a [[Metas|lista antiga]] e ela mudou.\n",
  );
  por("Canto/Explicações/Metas.md", "- terminar o curso\n");
  por(
    "Canto/Ficha.excalidraw.md",
    `---\nexcalidraw-plugin: parsed\n---\n## Text Elements\nSó treino ^abcd1234\n\n## Embedded Files\n${"a".repeat(40)}: [[Canto/Anexos/ficha.png]]\n\n%%\n## Drawing\n\`\`\`compressed-json\n${DESENHO.match(/.{1,256}/g).join("\n\n")}\n\`\`\`\n%%`,
  );
  por("Canto/Anexos/ficha.png", png);
  por("Canto/Anexos/p.pdf", "%PDF-1.4 teste");
  por("Canto/Áudios/ga.wav", onda);
  return raiz;
}
const somas = (d) =>
  fs
    .readdirSync(d, { recursive: true })
    .filter((f) => fs.statSync(path.join(d, f)).isFile())
    .map(
      (f) =>
        f +
        crypto
          .createHash("sha1")
          .update(fs.readFileSync(path.join(d, f)))
          .digest("hex"),
    )
    .join();
await rodar({
  async converte(n) {
    const casos = [
      [
        "Cores\n - azul claro\n - 2 verdes\n \n Formas\n",
        'paragraph("Cores") bullet_list(list_item(paragraph("azul claro")) list_item(paragraph("2 verdes"))) paragraph("Formas")',
        "lista logo depois do texto",
      ],
      [
        "Um verso  \noutro verso\n| mais um\n",
        'paragraph("Um verso" ⏎ "outro verso" ⏎ "| mais um")',
        "cada verso na sua linha, mesmo começando com barra",
      ],
      [
        "***uma linha\nduas linhas***\n",
        'paragraph("uma linha"{em+strong} ⏎ "duas linhas"{em+strong})',
        "negrito que passa de uma linha para outra",
      ],
      [
        "> 6. passo\n> \t1. “detalhe”\n",
        'citacao(ordered_list(list_item(paragraph("passo") ordered_list(list_item(paragraph("“detalhe”"))))))',
        "lista dentro de lista, na citação",
      ],
      [
        "1. Escuta · guiada\n   <details><summary>“Faixa”</summary>![[ga.mp3]]\n   um\n   dois</details>\n",
        'ordered_list(list_item(paragraph("Escuta · guiada") dobra(resumo("“Faixa”") material#ga paragraph("um" ⏎ "dois"))))',
        "o trecho que abre e fecha vem inteiro, depois do texto",
      ],
      [
        "\u00a0<details open><summary>a</summary> x </details>\n\u00a0<details><summary>b</summary></details>\n",
        'dobra(resumo("a") paragraph("x")) dobra(resumo("b") paragraph)',
        "vários seguidos ficam separados, e um vazio ganha uma linha",
      ],
      [
        "a [[Metas|lista antiga]] e a [[Pasta/Metas]]",
        'paragraph("a " vinculo#metas“lista antiga” " e a " vinculo#metas)',
        "o apelido do link é mantido",
      ],
      [
        "tom [fosco]{cor **sem brilho**}. fim",
        'paragraph("tom fosco (cor " "sem brilho"{strong} "). fim")',
        "a explicação ao passar o mouse vira texto",
      ],
      [
        "==grifo== ~~- plano velho~~ `x`",
        'paragraph("grifo"{realce} " " "- plano velho"{tachado} " " "x"{code})',
        "grifo, riscado e código",
      ],
      [
        "| Cor | Nota |\n| --- | --- |\n| Azul | 7 |\n| | |\n",
        'tabela(linha(cabecalho(paragraph("Cor")) cabecalho(paragraph("Nota"))) linha(celula(paragraph("Azul")) celula(paragraph("7"))) linha(celula(paragraph) celula(paragraph)))',
        "tabela continua tabela",
      ],
      [
        "- [x] feito\n- [ ] falta\n",
        'bullet_list(list_item(paragraph("feito")) list_item(paragraph("falta")))',
        "tarefas",
      ],
      [
        "---\ntipo: ficha\nestado: novo\n---\n\ntexto",
        'paragraph("tipo: ficha · estado: novo") paragraph("texto")',
        "propriedades viram a primeira linha",
      ],
      [
        "ver [[Nota que não veio|aquela]] em https://a.com/x",
        'paragraph("ver aquela em " "https://a.com/x"{link})',
        "link sem destino vira texto; endereço vira link",
      ],
    ];
    for (const [md, certo, o] of casos) {
      const { d } = virar(md);
      afirmar(d === certo, o, d);
    }
    const { avisos } = virar("[[Sumida]] <u>x</u>");
    afirmar(
      avisos.some((a) => a.startsWith("link para algo")) &&
        avisos.some((a) => a.startsWith("HTML")),
      "o que muda na passagem é avisado",
      avisos,
    );
  },
  async trazer(n, s) {
    if (s.banco) return;
    const c = cofre(),
      antes = somas(c),
      t = preparar(c + "/Canto", "Canto", "Rotina"),
      id = (x) => t.itens.find((i) => i.titulo === x && i.tipo === "nota").id;
    await entregar(t, s.url.slice(0, -1));
    afirmar(somas(c) === antes, "o cofre não é tocado");
    // a página que já estava aberta não sabe do estudo novo: escrever nela não pode apagá-lo
    await noFim(n);
    await n.digitar(" depois");
    await dorme(2600);
    afirmar(
      !!(await n.caixa(".janela-antiga")) &&
        s.estudos().some((e) => e.nome === "Canto") &&
        fs.readdirSync(s.dados + "/resgate").length > 0,
      "a página antiga avisa, guarda à parte o que tinha e não apaga o que chegou",
      s.estudos().map((e) => e.nome),
    );
    await n.recarregarPronto();
    await n.ev(
      `notas.acervo.trocarEstudo(notas.acervo.estudos.find(e=>e.nome==='Canto').id)`,
    );
    await dorme(900);
    const l = await n.ev(
      `return [...document.querySelectorAll('.biblioteca section')].map(s=>(s.querySelector('h2 span')?.textContent??'')+':'+([...s.querySelectorAll('li')].map(l=>l.firstChild.textContent).join()||s.querySelector('small').textContent)).join(' ')`,
    );
    afirmar(
      l ===
        "Anexos:p Explicações:Metas :Diário,Ficha,Rotina Áudios:1 Imagens:1",
      "as pastas viram partes, e a nota de fora não vem",
      l,
    );
    const r = await n.ev(
      `const p=document.querySelector('.ProseMirror'); return {titulo:document.querySelector('.titulo').textContent, ondas:p.querySelectorAll('.onda').length, riscado:p.querySelector('s')?.textContent, pdf:p.querySelector('.vinculo')?.textContent, trecho:p.querySelector('.resumo').textContent+(p.querySelector('.dobra.aberta')?' aberto':' fechado')}`,
    );
    afirmar(
      r.titulo === "Rotina" &&
        r.ondas === 1 &&
        r.riscado === "desisti" &&
        r.trecho === "“ga” fechado",
      "a rotina abre primeiro, com o áudio no trecho fechado e o riscado",
      r,
    );
    const arquivo = await n.ev(
        `return [...notas.acervo.itens.values()].find(i=>i.tipo==='pdf')?.conteudo.arquivo`,
      ),
      pdf = await fetch(`${s.url}api/midia/${arquivo}`);
    afirmar(
      r.pdf === "Manual" &&
        pdf.headers.get("content-type") === "application/pdf" &&
        (await pdf.text()).startsWith("%PDF"),
      "o PDF vem junto, e a nota leva a ele",
      r.pdf,
    );
    const a = await n.ondeTexto("Manual");
    await n.clicar(a.cx, a.cy);
    await dorme(900);
    afirmar(
      await n.ev(`return !!document.querySelector('.visor-do-pdf')`),
      "e abre ao lado",
    );
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['${id("Diário")}'],ativa:0})`,
    );
    await dorme(500);
    const v = await n.ev(
      `const v=document.querySelector('.vinculo'); return {texto:v.textContent, dica:v.title}`,
    );
    afirmar(
      v.texto === "lista antiga" && v.dica.startsWith("Abrir “Metas” ao lado"),
      "o link mostra o apelido e diz para onde vai",
      v,
    );
    const m = await n.caixa(".vinculo");
    await n.clicar(m.cx, m.cy);
    await dorme(500);
    afirmar(
      (await n.ev(`return notas.foco.ler().editor.id`)) === id("Metas"),
      "e leva à nota",
    );
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['${id("Ficha")}'],ativa:0})`,
    );
    await dorme(900);
    const f = await n.ev(
      `const i=document.querySelector('.imagem').getBoundingClientRect(), t=[...document.querySelectorAll('.traco')].find(t=>t.textContent.includes('Só treino')).getBoundingClientRect(); return {x:(t.left-i.left)/i.width, y:(t.top-i.top)/i.height, w:i.width}`,
    );
    afirmar(
      Math.abs(f.x - 0.25) < 0.03 && f.w > 350,
      "o texto do desenho fica no mesmo ponto da imagem",
      f,
    );
    await n.tecla("Control+k");
    await dorme(80);
    await n.digitar("so treino");
    await dorme(200);
    afirmar(
      (await n.ev(
        `return document.querySelector('.achados strong')?.textContent`,
      )) === "Ficha",
      "e a busca o encontra",
    );
    await n.tecla("Escape");
    let nega = "";
    await entregar(preparar(c + "/Canto", "Canto"), s.url.slice(0, -1)).catch(
      (e) => {
        nega = e.message;
      },
    );
    afirmar(/já existe um espaço/.test(nega), "não traz duas vezes", nega);
    nega = "";
    await entregar(preparar(c + "/Canto", "Outro"), s.url.slice(0, -1)).catch(
      (e) => {
        nega = e.message;
      },
    );
    afirmar(
      /já foi trazida/.test(nega) &&
        !s.estudos().some((e) => e.nome === "Outro"),
      "nem com outro nome",
      nega,
    );
  },
  async riscar(n) {
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar("fazer ~~isto~~ não");
    afirmar(
      /paragraph\("fazer " "isto"\{tachado\} " não"\)/.test(await n.doc()),
      "~~ risca o texto ao digitar",
      (await n.doc()).slice(-90),
    );
  },
});
