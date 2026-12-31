// Defeitos da revisão de 29/12/2026: outra página no computador, preferências fora das cópias, bloco que trava e o que o Markdown perde.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { converter } from "../../Sessao-de-estudo/trazer/markdown.mjs";
import { abrirNota, afirmar, dorme, noFim, rodar } from "./comum.mjs";

const js = JSON.stringify;
const pedir = (url, op) =>
  new Promise((ok, falha) => {
    const r = http.request(url, op, (x) => {
      x.resume();
      x.on("end", () => ok([x.statusCode, x.headers]));
    });
    r.on("error", falha);
    r.end(op.corpo);
  });
const resumo = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
  return `${s.length}:${h >>> 0}`;
};
const comBloco = async (n, codigo) => {
  await abrirNota(n, "lfo");
  await noFim(n);
  await n.ev(
    `window.__ditos=[]; addEventListener('message',e=>{if(e.data?.dito!==undefined) __ditos.push(e.data.dito)}); const ed=notas.foco.ler().editor; ed.inserirBloco(ed.vista.state.schema.nodes.interativo.create({codigo:${js(codigo)}})); await new Promise(r=>setTimeout(r,900)); document.querySelector('.interativo').scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,500)); return 1`,
  );
};
const dizer = (x) =>
  `<script>const dizer=(x)=>parent.parent.postMessage({dito:x},'*');${x}</script>`;

await rodar({
  async outraPagina(n, s) {
    const origem = { origin: "http://localhost:11111" },
      sessao = await n.ev(`return notas.acervo.cabecalho()['x-notas']`);
    const r = [
      await pedir(`${s.url}api/acervo`, { headers: origem }),
      await pedir(`${s.url}api/midia/x.png`, {
        method: "PUT",
        corpo: "x",
        headers: { ...origem, "x-notas": sessao },
      }),
      await pedir(`${s.url}api/itens/lfo`, {
        method: "DELETE",
        headers: { "x-notas": "Infinity" },
      }),
    ];
    afirmar(
      r[0][0] === 403 && r[1][0] === 403 && r[2][0] === 409,
      "o servidor recusa outra origem e uma sessão que não é número",
      r.map((x) => x[0]),
    );
    const lido = await n.ev(
      `const A=notas.acervo; A.renomear?.('lfo','x'); return A.gravarTudo()`,
    );
    afirmar(lido, "e a janela aberta continua gravando");
  },
  async preferencias(n, s) {
    const arquivo = path.join(s.dados, "preferencias.json");
    await n.tecla("Control+\\");
    await n.ev(
      `localStorage.setItem('notas:preferencias',JSON.stringify({...notas.preferencias.ler(),alturaDaLinha:1.9})); return 1`,
    );
    await dorme(1300);
    const antes = JSON.parse(fs.readFileSync(arquivo, "utf8"));
    afirmar(
      antes["notas:biblioteca"] === "fechada" &&
        /1\.9/.test(antes["notas:preferencias"]),
      "o que se escolhe vai para junto das notas",
      antes,
    );
    await n.ev(`localStorage.clear(); return 1`);
    await n.recarregarPronto();
    await dorme(1200);
    const r = await n.ev(
      `return [notas.preferencias.ler().alturaDaLinha, localStorage.getItem('notas:biblioteca'), !!document.querySelector('.barra-lateral')]`,
    );
    afirmar(
      r[0] === 1.9 && r[1] === "fechada" && !r[2],
      "e volta num perfil novo do navegador",
      r,
    );
  },
  async marcaDeTravado(n) {
    const codigo = `<p>antes</p>${dizer("dizer('rodou')")}`;
    await comBloco(n, codigo);
    await dorme(900);
    await n.ev(
      `addEventListener('pagehide',()=>localStorage.setItem('notas:interativos-abrindo',JSON.stringify([${js(resumo(codigo))}]))); return 1`,
    );
    const situacao = () =>
      n.ev(
        `document.querySelector('.interativo').scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,900)); return [/pode travar/.test(document.querySelector('.interativo').innerText), !!document.querySelector('.interativo iframe')]`,
      );
    await n.recarregarPronto();
    const primeira = await situacao();
    await n.recarregarPronto();
    const segunda = await situacao();
    afirmar(
      primeira[0] && !primeira[1] && segunda[0] && !segunda[1],
      "o bloco que travou espera um clique em todas as aberturas",
      [primeira, segunda],
    );
    await n.ev(
      `document.querySelector('.interativo .abrir-quadro').click(); await new Promise(r=>setTimeout(r,900)); return 1`,
    );
    const editor = () =>
      n.ev(
        `return [!!document.querySelector('.oficina iframe'), /pode travar/.test(document.querySelector('.oficina-resultado').innerText)]`,
      );
    const antes = await editor();
    await n.ev(
      `document.querySelector('.oficina-resultado button').click(); await new Promise(r=>setTimeout(r,900)); return 1`,
    );
    const depois = await editor();
    afirmar(
      !antes[0] && antes[1] && depois[0] && !depois[1],
      "abrir o código dele também não o roda sozinho",
      [antes, depois],
    );
    await n.tecla("Escape");
    await n.recarregarPronto();
    const liberado = await situacao();
    afirmar(
      !liberado[0] && liberado[1],
      "e depois de liberado ele volta a abrir",
      liberado,
    );
  },
  async lacosSemChaves(n) {
    await comBloco(
      n,
      `<button onclick="for(;;);">x</button>${dizer(`
        const provar=(nome,f)=>{try{f();dizer(nome+':terminou')}catch(e){dizer(nome+':'+(/laço|loop/.test(e.message)?'parou':e.message))}};
        let k=0, soma=0; for(let i=0;i<5;i++) soma+=i; dizer('soma:'+soma);
        const l=[]; for(const x of [1,2,3]) if(x>1) l.push(x); else l.push(-x); dizer('lista:'+l);
        for(const [a,b] of new Map([[1,2]])) dizer('par:'+a+b);
        for(let i=0,f=()=>{return 1;};i<2;i+=f()) k++; dizer('k:'+k);
        provar('for',()=>{for(;;) k++});
        provar('condicao',()=>{for(let i=0;i<1/0;i++) k++});
        provar('of',()=>{function*g(){for(;;){yield 1}} for(const x of g()) k++});
        provar('aninhado',()=>{for(;;) for(;;/* nada */) k++});
      `)}`,
    );
    await dorme(12000);
    const d = await n.ev(`return __ditos`);
    afirmar(
      js(d) ===
        js([
          "soma:10",
          "lista:-1,2,3",
          "par:12",
          "k:2",
          "for:parou",
          "condicao:parou",
          "of:parou",
          "aninhado:parou",
        ]),
      "laços sem chaves dão o mesmo resultado, e os que não terminam param",
      d,
    );
  },
  async markdown(n) {
    const linhas = [
      "2 * 3 * 4 e *assim*, _isto_, snake_case",
      "# não é título",
      "- não é lista",
      "12. também não",
      "> nem citação",
      "[ ] nem tarefa [[Nota]] e [x](y)",
      "R$ 10 e $a$ ou ==b== e ~~c~~ e `d`",
      "a <b> c & d &amp; e C:\\pasta \\*",
      "https://exemplo.test/~eu/a_b_ fim",
      "---",
    ];
    const r = await n.ev(
      `const A=notas.acervo, p=(...c)=>({type:'paragraph',content:c}), x=(text,...marks)=>({type:'text',text,marks:marks.map(m=>typeof m==='string'?{type:m}:m)});
       const doc={type:'doc',content:[{type:'titulo',content:[x('Sinais')]},...${js(linhas)}.map(l=>p(x(l))),p(x('tem \`crase\` dentro','code')),p(x('a [b] c',{type:'link',attrs:{href:'https://e.test/x (1)'}})),{type:'code_block',attrs:{linguagem:'md'},content:[x('\`\`\`js\\nx\\n\`\`\`')]}]};
       const md=notas.exportar.paraMarkdown(doc), nada=notas.exportar.perdasDoMarkdown();
       doc.content.push(p(x('vermelho',{type:'cor',attrs:{cor:'#f00'}})),{type:'espaco',attrs:{altura:90,tracos:[{type:'rectangle'}]}},{type:'material',attrs:{id:[...A.itens.values()].find(i=>i.tipo==='audio').id}});
       notas.exportar.paraMarkdown(doc);
       return {md, nada, perdas:notas.exportar.perdasDoMarkdown()}`,
    );
    const volta = converter(r.md.replace(/^# .*\n+/, ""), {
        titulo: "",
        achar: () => null,
        avisar: () => {},
      }).content.slice(1),
      texto = (b) =>
        b.type === "paragraph" || b.type === "code_block"
          ? (b.content ?? []).map((f) => f.text ?? `<${f.type}>`).join("")
          : `<${b.type}>`;
    afirmar(
      js(volta.slice(0, linhas.length).map(texto)) === js(linhas),
      "o que parece sinal do Markdown volta como foi escrito",
      { md: r.md, volta: volta.slice(0, linhas.length).map(texto) },
    );
    const [codigo, link, bloco] = volta.slice(linhas.length);
    afirmar(
      texto(codigo) === "tem `crase` dentro" &&
        codigo.content[0].marks[0].type === "code" &&
        texto(link) === "a [b] c" &&
        link.content[0].marks[0].attrs.href === "https://e.test/x (1)" &&
        texto(bloco) === "```js\nx\n```",
      "código com crases e link com parênteses também",
      volta.slice(linhas.length),
    );
    afirmar(
      !r.nada.length && r.perdas.length === 3,
      "e o aviso diz o que ficou de fora",
      r.perdas,
    );
  },
});
