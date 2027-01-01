// O que se perdia mesmo depois de salvo: nota que não abre mais, nota rápida que perde o destino do link, gravação sem proteção, arquivo trocado por uma importação e texto de outro programa que passa despercebido.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrir, PROJETO } from "./bancada.mjs";
import { afirmar, dorme, rodar } from "./comum.mjs";
const { converter } = await import(PROJETO + "/trazer/markdown.mjs");
const { preparar, entregar } = await import(PROJETO + "/trazer/trazer.mjs");
const { copiarTodoDia } = await import(PROJETO + "/copia.ts");

const js = JSON.stringify,
  TMP = path.join(os.homedir(), ".cache/notas-ensaio/tmp"),
  rust = process.env.NUCLEO === "rust";
const esperar = async (f, limite = 12000) => {
  for (let t = Date.now(); Date.now() - t < limite; await dorme(80)) {
    const r = await Promise.resolve()
      .then(f)
      .catch(() => null);
    if (r) return r;
  }
  return null;
};
/** Os arquivos do acervo em que a marca aparece. O que ainda é vigiado não conta como guardado. */
const onde = (s, marca) => [
  ...fs
    .readdirSync(s.dados, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name.endsWith(".json"))
    .map((f) => path.relative(s.dados, path.join(f.parentPath, f.name)))
    .filter(
      (f) =>
        !f.startsWith("trocados/") &&
        fs.readFileSync(path.join(s.dados, f), "utf8").includes(marca),
    ),
  // No ensaio com SQLite, as notas ficam no banco.
  ...(s.banco
    ? s
        .notas()
        .filter((id) => js(s.item(id)).includes(marca))
        .map((id) => `itens/${id}.json`)
    : []),
];
/** O começo de todo código que roda na página. */
const P = `const A=notas.acervo,D=notas.documentos,txt=(t,marks)=>({type:'text',text:t,...(marks?{marks}:{})}),p=(...c)=>({type:'paragraph',content:c.map(x=>typeof x==='string'?txt(x):x)}),
  nova=(t,...c)=>A.criar('nota',t,{type:'doc',content:[{type:'titulo',content:[txt(t)]},...c]}).id,
  espera=(ms)=>new Promise(r=>setTimeout(r,ms)), ver=async(...ids)=>{A.mudarEstudo({abertas:ids,ativa:0}); await espera(500)},
  doc=(id)=>D.notaAberta(id).mestre.doc.textContent, noFim=(id,t)=>{const v=D.vistasDe(id)[0].vista; v.dispatch(v.state.tr.insertText(t,v.state.doc.content.size-1))};`;
/** Anota pela janela da nota rápida. */
const anotar = async (n, texto, destino, salvar = true) => {
  await n.ev(`notas.menus.mudar({captura:true}); return 1`);
  await dorme(250);
  await n.ev(
    `const campo=(s,v)=>{const c=document.querySelector(s); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c),'value').set.call(c,v); c.dispatchEvent(new Event('input',{bubbles:true}))};
    campo('.captura textarea',${js(texto)}); campo('.captura footer input',${js(destino)}); await new Promise(r=>setTimeout(r,120)); ${salvar ? "document.querySelector('form.captura').requestSubmit(); await new Promise(r=>setTimeout(r,350));" : ""} return 1`,
  );
};
/** O servidor recusa tudo o que a página manda gravar. */
const SEM_GRAVAR = `{const f=window.fetch; window.fetch=(u,o)=>o?.method==='PUT'?Promise.resolve(new Response('{}',{status:500})):f(u,o)}`;

await rodar({
  async marcaRepetida(n) {
    const lidos = [
        "**tocar __devagar__ hoje**",
        "*a _b_ c*",
        "> [!info] **Exemplo**\n> texto",
      ].map((x) =>
        converter(x, { titulo: "T", achar: () => null, avisar() {} }),
      ),
      r = await n.ev(
        `${P} const {schema}=[...A.itens.values()].filter(i=>i.tipo==='nota').map(i=>D.notaAberta(i.id))[0].mestre;
        const forte={type:'strong'}, id=nova('Já gravada',p('boa'),p(txt('dobrada',[forte,forte]),' fim')); let aberta; try { aberta=doc(id) } catch(e) { aberta=String(e) }
        return {lidos:${js(lidos)}.map(c=>{try{schema.nodeFromJSON(c).check();return ''}catch(e){return String(e)}}),aberta}`,
      );
    afirmar(
      r.lidos.every((x) => !x),
      "negrito dentro de negrito não faz uma nota que o editor recusa",
      r.lidos,
    );
    afirmar(
      r.aberta === "Já gravadaboadobrada fim",
      "uma nota que já foi gravada assim volta a abrir",
      r.aberta,
    );
  },
  async restaurarOQueNaoAbre(n) {
    const id = await n.ev(
      `${P} const id=nova('Aula',p('TEXTO BOM')); await A.gravarTudo(); A.alterar(id,{conteudo:{type:'doc',content:[{type:'titulo',content:[txt('Aula')]},{type:'blocoQueNaoExiste'}]}}); await A.gravarTudo(); return id`,
    );
    await n.recarregarPronto();
    await n.ev(`${P} await ver('${id}'); return 1`);
    await n.ev(`notas.menus.mudar({versoes:'${id}'}); return 1`);
    await esperar(() =>
      n.ev(`return !!document.querySelector('.versoes .principal')`),
    );
    await n.ev(
      `document.querySelector('.versoes .principal').click(); return 1`,
    );
    await dorme(900);
    const r = await n.ev(
      `${P} try { return doc('${id}') } catch(e) { return String(e) }`,
    );
    afirmar(
      r === "AulaTEXTO BOM",
      "uma nota que não abre pode ser restaurada de uma versão",
      r,
    );
    n.erros.length = 0;
  },
  async rapidaGuardaTudo(n, s) {
    const textos = [
      "[[ChecarSolo_792#Só o refrão|rever]]",
      "Lembrar de [[Bola#Citar_388]]",
      "Autor [obra](https://exemplo.org/atual)\n\n[obra]: https://exemplo.org/ORIGINAL_379",
      "[a](https://exemplo.org/x 'TITULO_120') e <details>\n\nDENTRO_551\n\n</details>",
      "Ouvir [solo.mp3](ensaios/PASTA_348/solo.mp3)",
      "Visitar [](https://exemplo.org/HOJE_1898) amanhã",
      "Chamar <Bruno671> amanhã",
    ];
    for (const [i, t] of textos.entries()) await anotar(n, t, "Captura " + i);
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    const faltam = [
      "ChecarSolo_792",
      "Só o refrão",
      "Citar_388",
      "ORIGINAL_379",
      "TITULO_120",
      "DENTRO_551",
      "PASTA_348",
      "HOJE_1898",
      "Bruno671",
    ].filter((m) => !onde(s, m).some((f) => f.startsWith("itens/")));
    afirmar(!faltam.length, "a nota rápida guarda tudo o que foi escrito", {
      faltam,
    });
  },
  async linksComODestinoInteiro(n) {
    const bloco = (fonte) =>
        js(
          converter(fonte, {
            titulo: "",
            tudo: true,
            achar: () => null,
            avisar() {},
          }).content.slice(1),
        ),
      aula =
        '"text":"ouvir","marks":[{"type":"link","attrs":{"href":"https://escola.org/curso/canto"}}]',
      casos = {
        definicaoDeFora: bloco(
          "> [!info] Ensaio\n> [ouvir][aula]\n\n[aula]: https://escola.org/curso/canto\n\nOutra turma https://escola.org/canto/curso",
        ).includes(aula),
        definicaoDeDentro: bloco(
          "> [!info] Turma\n> [ouvir][x]\n>\n> [x]: https://escola.org/curso/canto",
        ).includes(aula),
        semQuemChame: bloco(
          "https://escola.org/m[b][c]\n\n[c]: https://escola.org/so-na-definicao",
        ).includes("so-na-definicao"),
        porcentagem: /"strong"[\s\S]*"link"/.test(
          bloco("**Desconto de 20%** [aula](https://escola.org/Jo%C3%A3o)"),
        ),
        codigoNaImportacao: js(
          converter("<details>`GUARDADO`\n</details>", {
            titulo: "",
            achar: () => null,
            avisar() {},
          }),
        ).includes("GUARDADO"),
        citacaoDepoisDaLista:
          bloco("- item\n> [!info] Nome\n> corpo").match(/"citacao"/g)
            .length === 1,
        citacaoDentroDaCitacao: !bloco(
          "> [!info] a\n> > b c\n> > ===\nd",
        ).includes("b b"),
        imagemNoNome: js(
          converter("<details><summary>![[foto.png]]</summary>x</details>", {
            titulo: "",
            tudo: true,
            achar: () => ({ material: "FOTO" }),
            avisar() {},
          }),
        ).includes("FOTO"),
        codigoEDobra: bloco(
          "`<details>` e <details>exemplo</details>",
        ).includes('"text":"<details>","marks":[{"type":"code"}]'),
      };
    afirmar(
      Object.values(casos).every(Boolean),
      "cada link convertido fica com o endereço que foi escrito para ele, e a formatação continua",
      casos,
    );
    const r = await n.ev(
      `${P} const espaco=A.estudo().id, solo=nova('Estudo solo',p('x')), livro=A.criar('pdf','Livro',{arquivo:'nao-existe.pdf'}).id; A.alterar(solo,{em:{[espaco]:'Canto/Síntese'}});
      const achar=(alvo,ponto)=>{const x=D.acharParaMarkdown(alvo,ponto,solo); return x&&[x.nota===solo?'solo':x.nota===livro?'livro':'?',!!x.outro,x.trecho??null,!!x.sobra]};
      return [achar('Estudo solo'),achar('síntese/estudo solo.md'),achar('Canto/Síntese/Estudo solo'),achar('Ensaio_498/Estudo solo'),achar('tese/Estudo solo'),achar('Estudo solo.mp3'),achar('Livro.pdf','page=1'),achar('Livro.pdf','page=1&search=RITMO')]`,
    );
    afirmar(
      js(r) ===
        js([
          ["solo", false, null, false],
          ["solo", false, null, false],
          ["solo", false, null, false],
          ["solo", true, null, false],
          ["solo", true, null, false],
          ["solo", true, null, false],
          ["livro", false, "1", false],
          ["livro", false, "1", true],
        ]),
      "a pasta, o tipo e o ponto escritos só saem do texto se o link os guarda",
      r,
    );
  },
  async linksEscritosNaRapida(n, s) {
    const arquivo = "0".repeat(32) + ".pdf";
    fs.mkdirSync(path.join(s.dados, "midia"), { recursive: true });
    fs.writeFileSync(path.join(s.dados, "midia", arquivo), "%PDF-1.4");
    await n.ev(
      `${P} nova('Estudo solo',p('x')); A.criar('pdf','Livro',{arquivo:'${arquivo}'}); await A.gravarTudo(); return 1`,
    );
    await anotar(
      n,
      "Ouvir [[Ensaio_498/Estudo solo|versão do show]]\n\nLer [[Livro.pdf#page=1&search=RITMO_527|buscar]]\n\nVer [[Livro.pdf#page=1&selection=328,4,335,7]]",
      "Caderno",
    );
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    const faltam = ["Ensaio_498", "RITMO_527", "328,4,335,7"].filter(
      (m) => !onde(s, m).some((f) => f.startsWith("itens/")),
    );
    afirmar(!faltam.length, "e a nota rápida guarda o destino inteiro", faltam);
    n.erros.length = 0;
  },
  async literaisNaRapidaENaColagem(n, s) {
    const dia = new Date().getFullYear() + "-",
      casos = [
        // O que se escreve, o que tem de sair letra por letra e o que não pode aparecer.
        [
          "Meu livro ![ ][capa]\n\n[capa]: https://escola.org/ARTE_1.png",
          "https://escola.org/ARTE_1.png",
        ],
        [
          "**Livro** ![ ][capa]\n\n[capa]: https://escola.org/ARTE_2.png",
          "https://escola.org/ARTE_2.png",
        ],
        [
          "**HTML** Escreva `A3<br>B3` e <details>exemplo</details>",
          "A3<br>B3",
        ],
        ["**HTML** `<br />` D4 e <details>exemplo</details>", "<br />"],
        [
          "**Aula** <details>\n```python\nse E5:\n    volta <br> F5\n```\n</details>",
          "se E5:\n    volta <br> F5",
        ],
        ["- **item** G6\n> ```\n> H6 <br> _I6_\n> ```", "H6 <br> _I6_"],
        ["**Dia** `x @hoje` J7", "x @hoje", dia],
        [
          "**20%** [ver][aula]\n\n[aula]: https://escola.org/Jo%C3%A3o",
          "https://escola.org/Jo%C3%A3o",
          "[aula]",
        ],
        ["**K8**\n\n    SELECT @hoje AS dia", "SELECT @hoje AS dia"],
        ["> **L9**\n>\n>     x @amanhã\n>\n>     y", "x @amanhã\n\ny"],
        [
          "**M1**\n\n~~~~md\n~~~sql\nx @hoje\n~~~\n~~~~",
          "~~~sql\nx @hoje\n~~~",
        ],
        [
          '**N2**\n\n```python\nt = """Rock &amp; Roll\n\nFaixa 2"""\n```',
          't = """Rock &amp; Roll\n\nFaixa 2"""',
        ],
        [
          "**O3**\n\n<details><summary>Nome</summary>\n```py\na = 1\n\nb = 2\n```\n</details>",
          "a = 1\n\nb = 2",
        ],
        ["- **P4**\n$$\nx \\\\\n\ny\n$$", "x \\\\\n\ny"],
        ["**Q5** _Seja $f_{0}$ a nota_", "f_{0}"],
        ["**R6** em \\\\servidor\\notas", "\\\\servidor\\notas"],
        ["## Escala de Fá #", "Fá #"],
        [
          "- **T8**\n\n\t```js\n\tif (a) {\n\t\tb();\n\t}\n\t```",
          "if (a) {\n\tb();\n}",
        ],
        ["- **U9** item\n\t$$\n\tx \\\\\n\ty\n\t$$", "x \\\\\ny", "$$"],
        ["- ```\n  V1\n\n  W2\n  ```\n- **outro**", "V1\n\nW2", "```"],
        ["**X3** área $$a \\\\ b$$ e mais", "a \\\\ b", "$$"],
        ["$$h$$ é **Y4**.\n\n$$\nz \\\\\nw\n$$", "z \\\\\nw", "$$"],
        ["**Z5** é: $$\nc \\\\\nd\n$$", "c \\\\\nd", "$$"],
        // Dentro de uma fórmula ou de um código, ">" não é citação.
        ["**A6** $>90$ pontos", ">90", "$"],
        ["> **B7** de $$> 70$$ a $>= 440$ Hz", ">= 440", "$"],
        ["| **C8** | b |\n|---|---|\n| $>> 5$ | 1 |", ">> 5", "$"],
        ["> **D9**\n>\n> $$\n> > 5 \\\\\n> y\n> $$", "> 5 \\\\\ny", "$$"],
        ["> **E1**\n>\n> ```diff\n> > F2\n> < G3\n> ```", "> F2\n< G3", "```"],
        // Aqui o Markdown partiria a fórmula, então tudo fica como foi escrito.
        ["**H4** $$a\n> 5$$ fim", "> 5$$ fim"],
        ["4) **I5** $$a\n  >6$$", ">6$$"],
        // Um trecho parecido mais abaixo não vale pelo que se partiu.
        ["**J5** $$x\n- 1$$ ponto\n\n$$\nx\n- 10 \\le y\n$$", "- 1$$ ponto"],
        ["**K6** $$x\n> 5$$ ponto\n\n$$\nx\n> 50\n$$", "> 5$$ ponto"],
        ["**L7** `x\n- 1` fim\n\n```\nx\n- 1\n```", "- 1` fim"],
        // Um "~" solto não risca, e num endereço é parte dele.
        [
          "**M8** ~5 min em https://escola.org/~ana/aula",
          "https://escola.org/~ana/aula",
          "tachado",
        ],
        // O endereço escrito duas vezes no mesmo link aparece uma.
        [
          "**N9** [![Capa](https://escola.org/O1)](https://escola.org/O1)",
          "https://escola.org/O1",
          "[![Capa]",
        ],
      ].map(([fonte, fica, sai]) => ({ fonte, fica, sai }));
    for (const [i, c] of casos.entries())
      await anotar(n, c.fonte, "Literal " + i);
    await n.ev(
      `${P} for (const [i,c] of ${js(casos)}.entries()) { const id=nova('Colado '+i,{type:'paragraph'}); await ver(id); const v=D.vistasDe(id)[0].vista,d=new DataTransfer(); v.dispatch(v.state.tr.setSelection(notas.TextSelection.atEnd(v.state.doc))); d.setData('text/plain',c.fonte); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await espera(60) } await A.gravarTudo(); return 1`,
    );
    await n.recarregarPronto();
    const lidas = s.notas().map((id) => s.item(id)),
      erradas = casos.flatMap((c, i) =>
        ["Literal ", "Colado "].flatMap((t) => {
          const nota = js(
              lidas.find((x) => x.titulo === t + i)?.conteudo ?? "",
            ),
            certa =
              nota.includes(js(c.fica).slice(1, -1)) &&
              !(c.sai && nota.includes(c.sai));
          return certa ? [] : [[t + i, nota]];
        }),
      );
    afirmar(
      !erradas.length,
      "endereço e código ficam letra por letra, anotados ou colados, depois de reabrir",
      erradas,
    );
    const datas = await (async () => {
      await anotar(n, "**S7** pagar @hoje e `x @hoje`", "Com data");
      await n.ev(`await notas.acervo.gravarTudo(); return 1`);
      return js(
        s
          .notas()
          .map((id) => s.item(id))
          .find((x) => x.titulo === "Com data")?.conteudo ?? "",
      );
    })();
    afirmar(
      datas.includes(`"dia":"${dia}`) && datas.includes("x @hoje"),
      "fora do código, @hoje continua virando data",
      datas,
    );
    const r = await n.ev(
      `${P} const a=nova('Sábia',p('x')), b=nova('Sabiá',p('x')); return [D.acharParaMarkdown('Sabiá','',a).nota===b,D.acharParaMarkdown('Sábia','',b).nota===a,!!D.acharParaMarkdown('sabia','',a).nota]`,
    );
    afirmar(
      r.every(Boolean),
      "entre títulos que só mudam no acento, vale o que foi escrito",
      r,
    );
    n.erros.length = 0;
  },
  async avisoNoCodigoCerto() {
    const C = "código que saiu diferente",
      F = "```",
      casos = [
        [
          "o da frase, e não o bloco igual",
          `**Exemplo** \`x\n+ 1\` ponto\n\n${F}txt\nx\n+ 1\n${F}`,
          [[C, "x\n+ 1"]],
        ],
        [
          "o da frase, com outro bloco antes do igual",
          `Um \`x\n+ 1\` ponto\n\n${F}\nabc\n${F}\n\n${F}\nx\n+ 1\n${F}`,
          [[C, "x\n+ 1"]],
        ],
        [
          "só o partido, e não o que há entre ele e um parecido",
          "Um `x\n+ 1` ponto\n\nDois `abc` e `x + 1`",
          [[C, "x\n+ 1"]],
        ],
        [
          "os dois partidos",
          `Um \`x\n+ 1\` ponto\n\nDois \`y\n- 2\` ponto\n\n${F}\ny\n- 2\n${F}`,
          [
            [C, "x\n+ 1"],
            [C, "y\n- 2"],
          ],
        ],
        [
          "nenhum, se tudo saiu certo",
          `Um \`x + 1\` ponto\n\n${F}\nx + 1\n${F}`,
          [],
        ],
      ];
    for (const [nome, fonte, devia] of casos) {
      const avisos = [];
      converter(fonte, {
        titulo: "T",
        achar: () => null,
        avisar: (...x) => avisos.push(x),
      });
      afirmar(js(avisos) === js(devia), `a importação aponta ${nome}`, avisos);
    }
  },
  async textosGrandes() {
    // Sinais que abrem e não fecham, que é onde uma busca pode tentar tudo de novo a cada um.
    const textos = {
        "tag sem fim": "<a\n".repeat(7500),
        "crase solta": "- a `b` c ` d\n".repeat(3000),
        "crases de todo tamanho": Array.from(
          { length: 200 },
          (_, k) => `a ${"`".repeat(k + 1)}\n- b`,
        ).join(" "),
        "fórmula solta": "a $$\n- b $c\n".repeat(4000),
        "endereço e itálico": "_https://ex.org/a_b*c ~d\n".repeat(1500),
      },
      lentos = [];
    for (const [nome, fonte] of Object.entries(textos))
      for (const tudo of [true, false]) {
        const antes = performance.now();
        converter(fonte, {
          titulo: "T",
          tudo,
          achar: () => null,
          avisar: () => {},
        });
        const ms = Math.round(performance.now() - antes);
        if (ms > 4000) lentos.push([nome, tudo, ms]);
      }
    afirmar(!lentos.length, "textos com sinais soltos não travam", lentos);
  },
  async linhasVaziasAoColar(n) {
    const r = await n.ev(
      `${P} const saida=[]; for (const t of ${js([
        "Verso um\nVerso dois\n\nVerso três\nVerso quatro",
        "Primeiro parágrafo.\n\nSegundo parágrafo.",
        "def f():\n    a = 1\n\n    return a",
        "~~~\na\n\nb\n~~~",
      ])}) { const id=nova('Cola',{type:'paragraph'}); await ver(id); const v=D.vistasDe(id)[0].vista,d=new DataTransfer(); v.dispatch(v.state.tr.setSelection(notas.TextSelection.atEnd(v.state.doc))); d.setData('text/plain',t); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await espera(60); const l=[]; v.state.doc.forEach((b,_,i)=>i&&l.push(b.textContent)); saida.push(l) } return saida`,
    );
    afirmar(
      js(r) ===
        js([
          ["Verso um", "Verso dois", "", "Verso três", "Verso quatro"],
          ["Primeiro parágrafo.", "Segundo parágrafo."],
          ["def f():", "    a = 1", "", "    return a"],
          ["a\n\nb", ""],
        ]),
      "colar guarda a linha vazia que separa estrofes ou partes de um código",
      r,
    );
  },
  async duasRapidas(n) {
    await n.ev(`await notas.acervo.gravarTudo(); ${SEM_GRAVAR} return 1`);
    await anotar(n, "PRIMEIRA", "Um");
    await anotar(n, "SEGUNDA", "Dois");
    await anotar(n, "TERCEIRA", "Três", false);
    await n.recarregar().catch(() => {});
    await dorme(2500);
    const voltou = [];
    for (let k = 0; k < 4; k++) {
      const v = await n.ev(
        `return [document.querySelector('.captura textarea')?.value ?? null, document.querySelector('.captura footer input')?.value ?? null]`,
      );
      if (!v[0]) break;
      voltou.push(v.join(" em "));
      await n.ev(
        `document.querySelector('form.captura').requestSubmit(); await new Promise(r=>setTimeout(r,400)); return 1`,
      );
    }
    const r = await n.ev(
      `${P} await A.gravarTudo(); await espera(200); return {notas:[...A.itens.values()].filter(i=>['Um','Dois','Três'].includes(i.titulo)).map(i=>doc(i.id)).sort(),sobra:Object.keys(localStorage).filter(k=>k.startsWith('notas:rascunho'))}`,
    );
    afirmar(
      js(voltou) ===
        js(["PRIMEIRA em Um", "SEGUNDA em Dois", "TERCEIRA em Três"]),
      "cada nota rápida que não chegou ao disco volta, com o destino dela",
      voltou,
    );
    afirmar(
      js(r.notas) === js(["DoisSEGUNDA", "TrêsTERCEIRA", "UmPRIMEIRA"]) &&
        !r.sobra.length,
      "salvas de novo, nenhuma fica para trás",
      r,
    );
    n.erros.length = 0;
  },
  async rascunhosSemEspaco(n) {
    const cabe = await n.ev(
      `await notas.acervo.gravarTudo(); let de=0,ate=2**24; while(ate-de>1000){const k=(de+ate)>>1; try{localStorage.setItem('x','x'.repeat(k)); de=k}catch{ate=k}} localStorage.removeItem('x');
      const k=Math.floor(de*0.45); localStorage.setItem('notas:rascunhos',JSON.stringify([{id:'um',texto:'PRIMEIRO'+'a'.repeat(k),destino:null}])); localStorage.setItem('notas:rascunho','SEGUNDO'+'b'.repeat(k)); return de`,
    );
    await n.recarregar().catch(() => {});
    await dorme(2500);
    const ver = () =>
        n.ev(
          `return document.querySelector('.captura textarea')?.value.slice(0,8) ?? document.body.innerText.slice(0,80)`,
        ),
      primeiro = await ver();
    await n.ev(
      `document.querySelector('form.captura')?.requestSubmit(); await new Promise(r=>setTimeout(r,1500)); return notas.acervo.gravarTudo()`,
    );
    const segundo = await ver();
    afirmar(
      primeiro === "PRIMEIRO" && segundo.startsWith("SEGUNDO"),
      "dois rascunhos que quase enchem o navegador não impedem o Notas de abrir",
      { cabe, primeiro, segundo },
    );
    // Sem espaço para mais nada.
    await n.ev(
      `for(let k=2**22;k>=1;k>>=1) try{for(let i=0;;i++) localStorage.setItem('cheio'+k+'-'+i,'x'.repeat(k))}catch{} return 1`,
    );
    await n.recarregar().catch(() => {});
    await dorme(2500);
    const cheio = await ver();
    afirmar(
      cheio.startsWith("SEGUNDO"),
      "nem o navegador cheio esconde as notas ou o rascunho",
      cheio,
    );
    n.erros.length = 0;
  },
  async rapidaJaGravada(n, s) {
    await n.ev(
      `${P} nova('Diário',p('REPETIDA')); await A.gravarTudo(); const f=window.fetch; window.fetch=async(u,o)=>{const r=await f(u,o); if(String(u).includes('/api/lote')) throw new TypeError('a resposta se perdeu'); return r}; return 1`,
    );
    await anotar(n, "REPETIDA", "Diário");
    await esperar(() =>
      s
        .notas()
        .some((id) => js(s.item(id).conteudo).split("REPETIDA").length === 3),
    );
    await n.recarregar().catch(() => {});
    await dorme(2500);
    const r = await n.ev(
      `return [document.querySelector('.captura textarea')?.value ?? null,Object.keys(localStorage).filter(k=>k.startsWith('notas:rascunho'))]`,
    );
    afirmar(
      js(r) === js([null, []]),
      "uma nota rápida que já está gravada não volta como pendente",
      r,
    );
    n.erros.length = 0;
  },
  async rapidaParecidaComADoDisco(n) {
    const comeco = "Trecho da aula de guitarra. ".repeat(42);
    await n.ev(
      `${P} nova('Estudo',p('Ouvir ensaio'),p(${js(comeco)}+'ANTIGO_101')); await A.gravarTudo(); ${SEM_GRAVAR}
      D.mudarPorFora([...A.itens.values()].find(i=>i.titulo==='Estudo').id,t=>t.delete(t.doc.firstChild.nodeSize,t.doc.content.size).insert(t.doc.content.size,t.doc.type.schema.nodes.paragraph.create())); return 1`,
    );
    const textos = [
      "Ouvir [ensaio](https://escola.org/NOVO_517)",
      comeco + "NOVO_518",
      "Outra NOVO_519",
    ];
    for (const t of textos) await anotar(n, t, "Estudo");
    await n.recarregar().catch(() => {});
    await dorme(2500);
    const guardado = await n.ev(
      `return JSON.stringify(Object.entries(localStorage).filter(([k])=>k.startsWith('notas:rascunho')))`,
    );
    afirmar(
      ["NOVO_517", "NOVO_518", "NOVO_519"].every((x) => guardado.includes(x)),
      "o que não chegou ao disco volta mesmo que a nota de lá tenha algo parecido",
      guardado.slice(0, 300),
    );
    n.erros.length = 0;
  },
  async destinoAvariado(n) {
    await n.ev(
      `localStorage.setItem('notas:rascunho','GUARDADO'); localStorage.setItem('notas:rascunho-destino','['); return 1`,
    );
    await n.recarregarPronto();
    await dorme(500);
    const r = await n.ev(
      `return document.querySelector('.captura textarea')?.value ?? null`,
    );
    afirmar(
      r === "GUARDADO",
      "um destino estragado não esconde o rascunho nem os menus",
      r,
    );
  },
  async telaDeErro(n) {
    const id = await n.ev(
      `${P} const id=nova('Pendente',p('começo')); await ver(id); await A.gravarTudo(); ${SEM_GRAVAR} window.__mesma=true; noFim(id,'NÃO SALVO'); await A.gravarTudo(); notas.menus.mudar({quadro:{editor:D.vistasDe(id)[0],pos:9999999}}); await espera(600); return id`,
    );
    const r = await n.ev(
      `${P} const b=()=>document.querySelector('.sem-servidor button'), tinha=!!b(); b()?.click(); await espera(1500); return {tinha,mesma:!!window.__mesma,texto:JSON.stringify(A.itens.get('${id}')).includes('NÃO SALVO'),aviso:document.querySelector('.sem-servidor')?.textContent}`,
    );
    afirmar(
      r.tinha && r.mesma && r.texto && r.aviso.includes("não foram salvas"),
      "a tela de erro não recarrega enquanto há algo sem salvar",
      r,
    );
    n.erros.length = 0;
  },
  async respostaPerdidaNaGravacao(n, s) {
    const id = await n.ev(
      `${P} const id=nova('Aula',p('Antes')); await ver(id); await A.gravarTudo(); const f=window.fetch; window.__n=0; window.fetch=async(u,o)=>{const r=await f(u,o); if(String(u).includes('?desde=')&&++window.__n===2) throw new TypeError('a resposta se perdeu'); return r}; D.vistasDe(id)[0].vista.focus(); return id`,
    );
    await n.tecla("Alt+g");
    await dorme(9500);
    const { audio, gravando } = await n.ev(`return notas.som.som.ler()`),
      { arquivo } = s.item(audio).conteudo,
      tempo =
        execFileSync("ffmpeg", [
          ...["-v", "error", "-i", `${s.dados}/midia/${arquivo}`],
          ...["-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
        ]).length / 32000;
    afirmar(
      gravando && tempo > 5.5,
      "uma resposta perdida não interrompe a proteção da gravação",
      { id, tempo },
    );
    // Outra janela assume no meio da gravação.
    const outra = await abrir({ motor: process.env.SO, url: s.url });
    try {
      await dorme(4000);
      const r = await n.ev(
        `return {gravando:notas.som.som.ler().gravando,aviso:!!document.querySelector('.janela-antiga')}`,
      );
      afirmar(
        !r.gravando && r.aviso,
        "a gravação para quando outra janela assume, sem esperar por outra mudança",
        r,
      );
    } finally {
      await outra.fechar();
    }
    n.erros.length = 0;
  },
  async pdfTrocadoNaImportacao(n, s) {
    const cofre = fs.mkdtempSync(TMP + "/cofre-"),
      por = (nome, t) => {
        fs.mkdirSync(path.dirname(path.join(cofre, nome)), { recursive: true });
        fs.writeFileSync(path.join(cofre, nome), t);
      },
      api = s.url.replace(/\/$/, "");
    por(".obsidian/app.json", "{}");
    por("A/Nota A.md", "[[Livro.pdf]]");
    por("B/Nota B.md", "[[Livro.pdf]]");
    por("Livro.pdf", "%PDF-1.4 ANTES");
    const um = preparar(cofre + "/A", "Um");
    await entregar(um, api);
    const dois = preparar(cofre + "/B", "Dois");
    por("Livro.pdf", "%PDF-1.4 OUTRO");
    const mesmoTamanho = await entregar(dois, api).then(
      () => "",
      (e) => e.message,
    );
    por("Livro.pdf", "%PDF-1.4 DEPOIS, e maior");
    const recusa = await entregar(dois, api).then(
        () => "",
        (e) => e.message,
      ),
      ficou = fs.readFileSync(`${s.dados}/midia/${um.midia[0].nome}`, "utf8"),
      dados = await (await fetch(api + "/api/acervo?espiar")).json();
    afirmar(
      ficou === "%PDF-1.4 ANTES" &&
        recusa.includes("Livro.pdf") &&
        mesmoTamanho.includes("Livro.pdf") &&
        !dados.estudos.some((e) => e.nome === "Dois"),
      "um PDF que muda durante a importação não toma o lugar do que já está no acervo",
      { ficou, recusa, mesmoTamanho },
    );
    await entregar(preparar(cofre + "/B", "Dois"), api);
    afirmar(
      fs.readdirSync(s.dados + "/midia").filter((a) => a.endsWith(".pdf"))
        .length === 2,
      "e a importação feita de novo traz os dois",
    );
    // Uma nota que muda depois de lida, e o segundo de dois arquivos que eram iguais.
    por("C/Nota C.md", "ANTES [[Voz.pdf]] [[Sol.pdf]]");
    por("Voz.pdf", "%PDF-1.4 IGUAL");
    por("Sol.pdf", "%PDF-1.4 IGUAL");
    const recusas = [];
    for (const [nome, t] of [
      ["C/Nota C.md", "DEPOIS [[Voz.pdf]] [[Sol.pdf]]"],
      ["Voz.pdf", "%PDF-1.4 VOZES"],
      ["Sol.pdf", "%PDF-1.4 SOIS!"],
    ]) {
      const tres = preparar(cofre + "/C", "Três");
      por(nome, t);
      recusas.push(
        await entregar(tres, api).then(
          () => "",
          (e) => e.message,
        ),
      );
    }
    afirmar(
      recusas.every((x) => x.includes("mudou durante a importação")),
      "a importação para se qualquer arquivo lido mudar antes da entrega",
      recusas,
    );
    n.erros.length = 0;
  },
  async janelaAntigaRecarregada(n, s) {
    const id = await n.ev(
        `${P} const id=nova('Conflito',p('começo')); await ver(id); await A.gravarTudo(); return id`,
      ),
      outra = await abrir({ motor: process.env.SO, url: s.url });
    try {
      await dorme(1200);
      await outra.ev(
        `${P} D.mudarPorFora('${id}',t=>t.insertText(' DA_NOVA',t.doc.content.size-1)); await A.gravarTudo(); return 1`,
      );
      await n.ev(
        `${P} noFim('${id}',' DA_VELHA'); A.avisarAntesDeGravar(); return 1`,
      );
      await n.recarregar().catch(() => {});
      const salvou = await esperar(
        () => onde(s, "DA_VELHA").some((f) => f.startsWith("resgate/")),
        4000,
      );
      afirmar(
        salvou && onde(s, "DA_NOVA").length,
        "o que se escreveu na janela antiga vai para o resgate mesmo se ela recarregar na hora",
        [onde(s, "DA_VELHA"), onde(s, "DA_NOVA")],
      );
    } finally {
      await outra.fechar();
    }
    n.erros.length = 0;
  },
  async mesmaDataETamanho(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    const id = await n.ev(
        `${P} const id=nova('De fora',p('ESCRITO_AQUI')); await ver(id); await A.gravarTudo(); noFim(id,' mais'); await A.gravarTudo(); return id`,
      ),
      f = `${s.dados}/itens/${id}.json`,
      data = Math.floor(Date.now() / 1000) - 120;
    fs.utimesSync(f, data, data);
    await n.recarregarPronto();
    await dorme(400);
    fs.writeFileSync(
      f,
      fs.readFileSync(f, "utf8").replace("ESCRITO_AQUI", "ESCRITO_FORA"),
    );
    fs.utimesSync(f, data, data);
    await n.ev(`${P} noFim('${id}',' e outra'); return A.gravarTudo()`);
    afirmar(
      onde(s, "ESCRITO_FORA").some((x) => x.startsWith("versoes/")),
      "o texto de outro programa fica no histórico mesmo com a data e o tamanho de antes",
      onde(s, "ESCRITO_FORA"),
    );
  },
  async copiaNaoContaComoMudanca(n, s) {
    if (s.banco || rust) return; // é o conteúdo que diz, e o núcleo só olha o registro do arquivo
    const id = await n.ev(
        `${P} const id=nova('Parada',p('começo')); await ver(id); await A.gravarTudo(); return id`,
      ),
      retrato = s.dados + "-retrato",
      quantas = () =>
        fs.existsSync(`${s.dados}/versoes/${id}`)
          ? fs.readdirSync(`${s.dados}/versoes/${id}`).length
          : 0;
    await n.ev(`${P} noFim('${id}',' um'); return A.gravarTudo()`);
    const antes = quantas();
    // Uma cópia com o mesmo conteúdo no disco muda a hora do registro de cada arquivo.
    execFileSync("cp", ["-al", s.dados, retrato]);
    await n.ev(`${P} noFim('${id}',' dois'); return A.gravarTudo()`);
    const avisos = await n.ev(
      `return document.querySelector('.avisos')?.textContent ?? ''`,
    );
    afirmar(
      quantas() === antes && !avisos,
      "a cópia do dia não passa por mudança de outro programa",
      { antes, depois: quantas(), avisos },
    );
  },
  async escritaPausada(n, s) {
    if (s.banco || rust) return; // o núcleo, que não está em uso, só espera um instante
    const deles = (marca) =>
        js({
          ...s.item("lfo"),
          titulo: "Do outro programa",
          conteudo: {
            type: "doc",
            content: [
              { type: "titulo" },
              { type: "paragraph", content: [{ type: "text", text: marca }] },
            ],
          },
        }),
      escrever = async (marca, pausa) => {
        const texto = deles(marca),
          fd = fs.openSync(`${s.dados}/itens/lfo.json`, "w");
        fs.writeSync(fd, texto.slice(0, 25));
        await n.ev(
          `${P} A.alterar('lfo',{titulo:'Daqui, ${marca}'}); return A.gravarTudo()`,
        );
        await dorme(pausa);
        fs.writeSync(fd, texto.slice(25));
        fs.closeSync(fd);
      };
    await n.ev(`${P} return A.gravarTudo()`);
    await escrever("FIM_CURTO", 90);
    await escrever("FIM_LONGO", 3000);
    const chegou = await esperar(
      () =>
        ["FIM_CURTO", "FIM_LONGO"].every((m) =>
          onde(s, m).some((f) => f.startsWith("versoes/")),
        ),
      6000,
    );
    afirmar(
      chegou,
      "quem escreve devagar por cima do arquivo tem o texto inteiro guardado",
      [onde(s, "FIM_CURTO"), onde(s, "FIM_LONGO")],
    );
    afirmar(
      await esperar(() => !fs.readdirSync(s.dados + "/trocados").length, 16000),
      "e o arquivo substituído não fica ocupando espaço",
    );
    // O Notas para antes de o outro programa terminar.
    const texto = deles("FIM_COM_O_NOTAS_FECHADO"),
      fd = fs.openSync(`${s.dados}/itens/lfo.json`, "w");
    fs.writeSync(fd, texto.slice(0, 25));
    await n.ev(
      `${P} A.alterar('lfo',{titulo:'Última'}); await A.gravarTudo(); const f=window.fetch; window.fetch=(u,o)=>String(u).startsWith('/api/')?new Promise(()=>{}):f(u,o); return 1`,
    );
    s.parar();
    await dorme(300);
    fs.writeSync(fd, texto.slice(25));
    fs.closeSync(fd);
    s.voltar();
    afirmar(
      await esperar(() =>
        onde(s, "FIM_COM_O_NOTAS_FECHADO").some((f) =>
          f.startsWith("versoes/"),
        ),
      ),
      "mesmo que o Notas pare antes de ele terminar",
      onde(s, "FIM_COM_O_NOTAS_FECHADO"),
    );
    n.erros.length = 0;
  },
  async escritaQueAtravessaOReinicio(n, s) {
    if (s.banco || rust) return; // como em escritaPausada
    const f = `${s.dados}/itens/lfo.json`,
      texto = js({ ...s.item("lfo"), titulo: "FIM_DEPOIS_DE_VOLTAR" });
    await n.ev(`${P} return A.gravarTudo()`);
    const fd = fs.openSync(f, "w");
    fs.writeSync(fd, texto.slice(0, 25));
    await n.ev(
      `${P} A.alterar('lfo',{titulo:'Última'}); await A.gravarTudo(); const f=window.fetch; window.fetch=(u,o)=>String(u).startsWith('/api/')?new Promise(()=>{}):f(u,o); return 1`,
    );
    s.parar();
    s.voltar();
    await dorme(4000);
    fs.writeSync(fd, texto.slice(25));
    fs.closeSync(fd);
    await esperar(() => !fs.readdirSync(s.dados + "/trocados").length, 20000);
    afirmar(
      onde(s, "FIM_DEPOIS_DE_VOLTAR").some((x) => x.startsWith("versoes/")),
      "quem ainda escreve quando o Notas volta também tem o texto guardado",
      onde(s, "FIM_DEPOIS_DE_VOLTAR"),
    );
    n.erros.length = 0;
  },
  async mesmaDataDepoisDaTroca(n, s) {
    if (s.banco || rust) return; // como em escritaPausada
    const id = await n.ev(
        `${P} const id=nova('De fora',p('ESCRITO_AQUI')); await ver(id); await A.gravarTudo(); return id`,
      ),
      f = `${s.dados}/itens/${id}.json`,
      antes = fs.statSync(f),
      fd = fs.openSync(f, "r+"),
      deles = fs
        .readFileSync(f, "utf8")
        .replace("ESCRITO_AQUI", "ESCRITO_FORA");
    await n.ev(`${P} noFim('${id}',' mais'); return A.gravarTudo()`);
    await dorme(2500);
    fs.writeSync(fd, deles, 0);
    fs.futimesSync(fd, antes.atimeMs / 1000, antes.mtimeMs / 1000);
    fs.closeSync(fd);
    await esperar(() => !fs.readdirSync(s.dados + "/trocados").length, 20000);
    afirmar(
      onde(s, "ESCRITO_FORA").some((x) => x.startsWith("versoes/")),
      "o que se escreve no arquivo substituído é guardado mesmo com a data e o tamanho de antes",
      onde(s, "ESCRITO_FORA"),
    );
    n.erros.length = 0;
  },
  async espacoQueNaoExiste(n, s) {
    if (s.banco) return;
    await n.ev(`${P} return A.gravarTudo()`);
    fs.writeFileSync(
      s.dados + "/itens/avulsa.json",
      js({
        ...s.item("lfo"),
        id: "avulsa",
        titulo: "Perdida",
        em: { sumiu: "Sax" },
      }),
    );
    await n.recarregarPronto();
    await dorme(500);
    const r = await n.ev(
      `${P} return A.estudos.filter(e=>A.doEstudo(e.id).notas.some(x=>x.id==='avulsa')).length`,
    );
    afirmar(
      r === 1,
      "uma nota de um espaço que não existe mais aparece em uma biblioteca",
      r,
    );
  },
  async copiaSemHistorico(n, s) {
    if (rust) return; // o núcleo tem outra cópia, conferida em integridade.py
    const base = fs.mkdtempSync(TMP + "/copia-"),
      raiz = base + "/dados",
      copias = base + "/copias",
      hoje = `${copias}/Notas-${new Date().toLocaleDateString("sv-SE")}.tar.zst`,
      lista = () =>
        execFileSync("tar", ["--zstd", "-tf", hoje], { encoding: "utf8" });
    await n.ev(`${P} return A.gravarTudo()`);
    fs.cpSync(s.dados, raiz, { recursive: true });
    fs.mkdirSync(copias);
    fs.writeFileSync(raiz + "/resgate/guardado.json", js({ a: 1 }));
    fs.writeFileSync(raiz + "/trocados/x~1~1~a.json", "{}");
    execFileSync("tar", [
      ...["--zstd", "-cf", hoje, "--exclude=dados/resgate"],
      ...["-C", base, "dados"],
    ]);
    process.env.NOTAS_COPIAS = copias;
    copiarTodoDia(raiz, (f) => f());
    afirmar(
      (await esperar(
        () => lista().includes("dados/resgate/guardado.json"),
        14000,
      )) && !lista().includes("x~1~1~a.json"),
      "uma cópia do dia sem o resgate é refeita, e o que só vale durante a gravação não entra",
    );
  },
  async mesclaComTextoNoMeio(n) {
    const r = await n.ev(
      `${P} const de=nova('Origem',p('texto da origem')), para=nova('Destino',p('texto do destino')), link=()=>({type:'vinculo',attrs:{id:de}}), cita=nova('Cita',p(link(),' estudar ',link())), outra=nova('Outra',p('x'));
      const links=()=>{const l=[]; D.notaAberta(cita).mestre.doc.descendants(x=>{if(x.type.name==='vinculo') l.push(x.attrs.id===de?'origem':'destino')}); return l.join()};
      await ver(cita); notas.mesclar.juntarNotas(de,para); await espera(150); await ver(cita); const meio=links(), v=D.vistasDe(cita)[0].vista; v.dispatch(v.state.tr.insertText('MUITO ',v.state.doc.firstChild.nodeSize+3).setMeta('passo',true));
      await ver(outra); [...notas.paginas][0].desfazer(); await espera(100); return [meio,links(),doc(cita).includes('MUITO'),A.itens.has(de)]`,
    );
    afirmar(
      js(r) === js(["destino,destino", "origem,origem", true, true]),
      "desfazer uma mescla devolve os links mesmo com texto novo entre eles",
      r,
    );
  },
  async mesclaComLinksTrocados(n) {
    const r = await n.ev(
      `${P} const de=nova('Origem',p('texto da origem')), para=nova('Destino',p('texto do destino')), link=(id,texto)=>({type:'vinculo',attrs:{id,texto:texto??null}}), outra=nova('Outra',p('x')),
        apagada=nova('Apagada',p(link(de,'Partitura'),' / ',link(para,'Partitura'))), cita=nova('Cita',p(link(de,'primeiro'),' a ',link(para,'sempre'),' b ',link(de,'último'))), iguais=nova('Iguais',p(link(de),' a ',link(para),' b'));
      const links=(id)=>{const l=[]; D.notaAberta(id).mestre.doc.descendants(x=>{if(x.type.name==='vinculo') l.push((x.attrs.texto??'')+'>'+(x.attrs.id===de?'origem':'destino'))}); return l.join()},
        inverter=async(id)=>{await ver(id); const v=D.vistasDe(id)[0].vista, b=v.state.doc.child(1), u=v.state.doc.firstChild.nodeSize; v.dispatch(v.state.tr.replaceWith(u,u+b.nodeSize,b.type.create(null,b.content.content.toReversed())).setMeta('passo',true))};
      await A.gravarTudo(); notas.mesclar.juntarNotas(de,para); await espera(150); await inverter(cita); await inverter(iguais); await ver(apagada); {const v=D.vistasDe(apagada)[0].vista,u=v.state.doc.firstChild.nodeSize; v.dispatch(v.state.tr.delete(u+1,u+5).setMeta('passo',true))}
      await ver(outra); [...notas.paginas][0].desfazer(); await espera(100); return [links(cita),links(iguais),links(apagada),A.itens.has(de)]`,
    );
    afirmar(
      js(r) ===
        js([
          "último>origem,sempre>destino,primeiro>origem",
          ">destino,>destino",
          "Partitura>destino",
          true,
        ]),
      "desfazer uma mescla devolve cada link pelo nome dele, e não mexe quando não dá para saber qual era",
      r,
    );
  },
});
