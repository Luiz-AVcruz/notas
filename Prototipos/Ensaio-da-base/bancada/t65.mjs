// O PDF ao lado da nota: entrar, ler, procurar, copiar com a página, seguir o link e vir do Obsidian.
import fs from "node:fs";
import path from "node:path";
import { PROJETO } from "./bancada.mjs";
import { afirmar, dorme, rodar } from "./comum.mjs";
const { preparar } = await import(PROJETO + "/trazer/trazer.mjs");

const js = JSON.stringify;
/** Um PDF com estas linhas em cada página. "deitada" gira a página pela marca dela, e não pelo tamanho. */
function pdf(paginas) {
  const objs = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${paginas.length}/Kids[${paginas.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}]>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
  ];
  for (const { linhas, deitada } of paginas) {
    const texto = `BT /F1 20 Tf 60 700 Td 24 TL ${linhas.map((l) => `(${l}) Tj T*`).join(" ")} ET`;
    objs.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]${deitada ? "/Rotate 90" : ""}/Resources<</Font<</F1 3 0 R>>>>/Contents ${objs.length + 2} 0 R>>`,
      `<</Length ${Buffer.byteLength(texto, "latin1")}>>stream\n${texto}\nendstream`,
    );
  }
  let s = "%PDF-1.4\n";
  const onde = objs.map((o, i) => {
    const em = Buffer.byteLength(s, "latin1");
    s += `${i + 1} 0 obj${o}endobj\n`;
    return em;
  });
  const fim = Buffer.byteLength(s, "latin1");
  s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${onde.map((x) => `${String(x).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${fim}\n%%EOF`;
  return Buffer.from(s, "latin1").toString("base64");
}
const LIVRO = pdf(
  Array.from({ length: 12 }, (_, i) => ({
    linhas:
      i === 6
        ? ["O campo harm\xf4nico re\xfane os acor-", "des de uma tonalidade."]
        : i === 3
          ? ["P\xe1gina deitada"]
          : [`Conte\xfado da p\xe1gina ${i + 1}`, "acorde de passagem"],
    deitada: i === 3,
  })),
);
/** Solta o arquivo na nota aberta, como quem o arrasta do gerenciador de arquivos. */
const montar = (n, base64 = LIVRO) =>
  n.ev(
    `const A=notas.acervo,e=A.estudo().id, de=A.criar('nota','Resumo',A.notaVazia('Resumo'),{[e]:'Curso'}).id; window.__de=de; A.mudarEstudo({abertas:[de],ativa:0}); await new Promise(r=>setTimeout(r,500));
    window.__colado=null; navigator.clipboard.write=async(l)=>{ window.__colado={html:await (await l[0].getType('text/html')).text(),texto:await (await l[0].getType('text/plain')).text()} };
    const ed=notas.foco.ler().editor; ed.vista.focus(); ed.vista.dispatch(ed.vista.state.tr.setSelection(ed.vista.state.selection.constructor.near(ed.vista.state.doc.resolve(ed.vista.state.doc.content.size-1))));
    const f=new File([Uint8Array.from(atob(${js(base64)}),c=>c.charCodeAt(0))],'Livro de harmonia.pdf',{type:'application/pdf'}); ed.inserirArquivos([f]); await new Promise(r=>setTimeout(r,400));
    window.__pdf=[...A.itens.values()].find(i=>i.tipo==='pdf').id; return 1`,
  );
const links = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.vinculo')].map(x=>x.textContent)`,
  );
const abrirPeloLink = async (n, i = 0) => {
  const c = await n.caixa(".vinculo", i);
  await n.clicar(c.cx, c.cy);
  await dorme(1200);
};
const pagina = (n) =>
  n.ev(`return document.querySelector('.barra-do-pdf input').value`);
const visor = (n, x) =>
  n.ev(`const v=document.querySelector('.visor-do-pdf'); return ${x}`);
const colar = (n, html) =>
  n.ev(
    `const v=notas.documentos.vistasDe(window.__de)[0].vista,d=new DataTransfer(); v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(v.state.doc.content.size-1)))); d.setData('text/html',${js(html)}); d.setData('text/plain','x'); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,300)); return 1`,
  );
await rodar({
  async lerAoLado(n) {
    await montar(n);
    afirmar(
      js(await links(n)) === js(["Livro de harmonia"]),
      "o PDF solto na nota entra como link",
      await links(n),
    );
    afirmar(
      await n.ev(
        `const i=notas.acervo.itens.get(window.__pdf); return Object.values(i.em)[0]==='Curso'`,
      ),
      "e fica na pasta da nota",
    );
    await abrirPeloLink(n);
    const v = await visor(
      n,
      `({paineis:document.querySelectorAll('.painel').length, de:v.querySelector('form span').textContent, folhas:[...v.querySelectorAll('.pagina-do-pdf')].map(p=>[p.offsetWidth,p.offsetHeight,p.querySelector('img')?.naturalWidth>300])})`,
    );
    afirmar(
      v.paineis === 2 && v.de === "de 12" && v.folhas.length < 6,
      "abre ao lado da nota, e só as páginas próximas são desenhadas",
      v,
    );
    afirmar(
      v.folhas[0][2] &&
        Math.abs(v.folhas[0][1] / v.folhas[0][0] - 800 / 600) < 0.01,
      "a primeira página aparece na proporção dela",
      v.folhas,
    );
    // A camada de texto precisa cair em cima do desenho.
    const alinhado = await visor(
      n,
      `(()=>{const p=v.querySelector('.pagina-do-pdf'),r=p.getBoundingClientRect(),s=p.querySelector('.texto-do-pdf span').getBoundingClientRect(),c=document.createElement('canvas'),i=p.querySelector('img');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,Math.round(c.height*0.1325)).data;let a=1e9,b=0,t=1e9,f=0;for(let k=0;k<d.length;k+=4)if(d[k]<128){const px=(k/4)%c.width,py=Math.floor(k/4/c.width);a=Math.min(a,px);b=Math.max(b,px);t=Math.min(t,py);f=Math.max(f,py)}const e=r.width/c.width;return {texto:[s.left-r.left,s.right-r.left,s.top-r.top,s.bottom-r.top],tinta:[a*e,b*e,t*e,f*e]}})()`,
    );
    afirmar(
      Math.abs(alinhado.texto[0] - alinhado.tinta[0]) < 5 &&
        Math.abs(alinhado.texto[1] - alinhado.tinta[1]) < 9 &&
        alinhado.texto[2] <= alinhado.tinta[2] + 2 &&
        alinhado.texto[3] >= alinhado.tinta[3] - 2,
      "o texto que se escolhe cai em cima do desenho",
      alinhado,
    );
    await n.foto(`fotos/pdf-${n.motor}.png`);
    const campo = await n.caixa(".barra-do-pdf input");
    await n.clicar(campo.cx, campo.cy);
    await n.tecla("Control+a");
    await n.digitar("4");
    await n.tecla("Enter");
    await dorme(900);
    const deitada = await visor(
      n,
      `(()=>{const p=v.querySelector('[data-pagina="4"]'),i=p.querySelector('img');return {folha:p.offsetWidth/p.offsetHeight,desenho:i.naturalWidth/i.naturalHeight,atual:v.querySelector('.barra-do-pdf input').value}})()`,
    );
    afirmar(
      deitada.atual === "4" &&
        Math.abs(deitada.folha - 800 / 600) < 0.02 &&
        Math.abs(deitada.desenho - deitada.folha) < 0.02,
      "ir para a página 4, que é deitada",
      deitada,
    );
    // O zoom é do PDF, e não o das notas, e não tira do lugar.
    await n.tecla("Control+=");
    await n.tecla("Control+=");
    await dorme(500);
    const z = await visor(
      n,
      `({quanto:v.querySelector('.quanto').textContent, notas:notas.preferencias.ler().zoom, pagina:v.querySelector('.barra-do-pdf input').value})`,
    );
    afirmar(
      z.quanto === "125%" && z.notas === 1 && z.pagina === "4",
      "o zoom vale só para o PDF e mantém a página",
      z,
    );
    await n.tecla("Control+0");
    await dorme(500);
    await n.recarregar();
    await dorme(2000);
    afirmar(
      (await pagina(n)) === "4",
      "depois de recarregar, volta à página em que parou",
      await pagina(n),
    );
  },
  async procurar(n) {
    await montar(n);
    await abrirPeloLink(n);
    await n.ev(`document.querySelector('.area-do-pdf').focus(); return 1`);
    await n.tecla("Control+f");
    await dorme(300);
    await n.digitar("HARMONICO");
    await dorme(1200);
    const v = await visor(
      n,
      `({conta:v.querySelector('.conta').textContent, marca:v.querySelector('mark.atual')?.textContent, pagina:v.querySelector('.barra-do-pdf input').value, vista:(()=>{const m=v.querySelector('mark.atual')?.getBoundingClientRect(),a=v.querySelector('.area-do-pdf').getBoundingClientRect();return m&&m.top>a.top&&m.bottom<a.bottom})()})`,
    );
    afirmar(
      v.conta === "1 de 1" &&
        v.marca === "harmônico" &&
        v.pagina === "7" &&
        v.vista,
      "acha sem acento nem maiúscula, e leva até a palavra",
      v,
    );
    await n.tecla("Control+a");
    await n.digitar("acorde de");
    await dorme(500);
    const conta = await visor(n, `v.querySelector('.conta').textContent`);
    await n.tecla("Enter");
    await dorme(700);
    const depois = await visor(
      n,
      `({conta:v.querySelector('.conta').textContent,pagina:v.querySelector('mark.atual')?.closest('[data-pagina]').dataset.pagina})`,
    );
    afirmar(
      conta === "6 de 10" &&
        depois.conta === "7 de 10" &&
        depois.pagina === "9",
      "começa da página em que se está, e Enter passa ao próximo",
      { conta, depois },
    );
    await n.tecla("Escape");
    await dorme(200);
    afirmar(
      await visor(n, `!v.querySelector('.localizar, mark')`),
      "Esc fecha a busca",
    );
  },
  async citar(n) {
    await montar(n);
    await abrirPeloLink(n);
    const campo = await n.caixa(".barra-do-pdf input");
    await n.clicar(campo.cx, campo.cy);
    await n.tecla("Control+a");
    await n.digitar("7");
    await n.tecla("Enter");
    await dorme(900);
    // Quem escolhe o texto começa apertando o botão, e aí as palavras do PDF são lidas.
    await n.ev(
      `document.querySelector('[data-pagina="7"] .texto-do-pdf span').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); await new Promise(r=>setTimeout(r,800)); return 1`,
    );
    const menu = (nome) =>
      n.ev(
        `const s=document.querySelectorAll('[data-pagina="7"] .texto-do-pdf span'),r=document.createRange(); r.setStart(s[0].firstChild,2); r.setEnd(s[1].firstChild,3); getSelection().removeAllRanges(); getSelection().addRange(r); const c=s[0].getBoundingClientRect(); s[0].dispatchEvent(new MouseEvent('contextmenu',{clientX:c.left+20,clientY:c.top+5,bubbles:true,cancelable:true,button:2})); await new Promise(r=>setTimeout(r,250)); [...document.querySelectorAll('.menu [role=menuitem]')].find(b=>b.textContent===${js(nome)}).click(); await new Promise(r=>setTimeout(r,250)); return window.__colado`,
      );
    const c = await menu("Copiar como citação");
    afirmar(
      c?.texto.startsWith("campo harmônico reúne os acordes\n"),
      "o texto escolhido junta a palavra partida no fim da linha",
      c,
    );
    await colar(n, c.html);
    const citado = await n.ev(
      `return document.querySelector('blockquote')?.innerText.replace(/\\s+/g,' ').trim()`,
    );
    afirmar(
      citado === "campo harmônico reúne os acordes Livro de harmonia, p. 7",
      "colado, vira citação com o link da página",
      citado,
    );
    const p = await menu("Copiar link da página");
    await colar(n, p.html);
    afirmar(
      (await links(n)).at(-1) === "Livro de harmonia, p. 7",
      "o link diz a página",
      await links(n),
    );
    await n.ev(
      `document.querySelector('.area-do-pdf').scrollTop=0; await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    await abrirPeloLink(n, 1);
    afirmar(
      (await pagina(n)) === "7",
      "e clicar nele volta à página",
      await pagina(n),
    );
    await n.ev(
      `const v=notas.documentos.vistasDe(window.__de)[0].vista; v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(v.state.doc.content.size-1)))); return 1`,
    );
    await n.digitar("[[Livro#5");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(300);
    afirmar(
      (await links(n)).at(-1) === "Livro de harmonia, p. 5",
      "[[nome#5 liga à página 5",
      await links(n),
    );
  },
  async semLeitura(n) {
    await montar(n, Buffer.from("isto não é um PDF").toString("base64"));
    await abrirPeloLink(n);
    const v = await visor(n, `v.querySelector('.aviso-do-pdf')?.innerText`);
    afirmar(
      /Não foi possível ler este PDF/.test(v) && /programa padrão/.test(v),
      "um arquivo estragado diz o que houve e oferece abrir fora",
      v,
    );
  },
  async excluir(n) {
    await montar(n);
    await abrirPeloLink(n);
    const opcoes = await n.ev(
      `document.querySelector('[data-painel="'+window.__pdf+'"] [aria-label="Opções do PDF"]').click(); await new Promise(r=>setTimeout(r,250)); return [...document.querySelectorAll('.menu [role^=menuitem]')].map(b=>b.textContent)`,
    );
    afirmar(
      opcoes.includes("Abrir no programa padrão") &&
        !opcoes.some((x) => /Duplicar|Histórico|Mesclar|modelo/.test(x)),
      "o menu do PDF só tem o que vale para ele",
      opcoes,
    );
    await n.ev(
      `[...document.querySelectorAll('.menu [role^=menuitem]')].find(b=>b.textContent.startsWith('Excluir')).click(); await new Promise(r=>setTimeout(r,600)); return 1`,
    );
    afirmar(
      await n.ev(
        `return !notas.acervo.itens.has(window.__pdf) && !document.querySelector('.visor-do-pdf')`,
      ),
      "excluir fecha o PDF",
    );
  },
  async obsidian() {
    const raiz = fs.mkdtempSync(import.meta.dirname + "/tmp/dados-cofre-");
    for (const [f, c] of Object.entries({
      ".obsidian/app.json": "{}",
      "Curso/Livro.pdf": Buffer.from(LIVRO, "base64"),
      "Curso/Aula.md":
        "[[Livro.pdf]] [[Livro.pdf#page=3]] [[Livro.pdf#page=4|ver]]\n\n![[Livro.pdf]]",
    })) {
      fs.mkdirSync(path.dirname(path.join(raiz, f)), { recursive: true });
      fs.writeFileSync(path.join(raiz, f), c);
    }
    const t = preparar(raiz, "Teste"),
      item = t.itens.find((i) => i.tipo === "pdf"),
      vinculos = t.itens
        .find((i) => i.titulo === "Aula")
        .conteudo.content.flatMap((b) => b.content ?? [])
        .filter((x) => x.type === "vinculo");
    afirmar(
      item?.titulo === "Livro" &&
        Object.values(item.em)[0] === "Curso" &&
        t.midia.some((m) => m.nome === item.conteudo.arquivo),
      "o PDF do cofre vira um item, na pasta dele",
      item,
    );
    afirmar(
      js(
        vinculos.map((v) => [
          v.attrs.id === item.id,
          v.attrs.trecho ?? null,
          v.attrs.texto,
        ]),
      ) ===
        js([
          [true, null, null],
          [true, "3", null],
          [true, "4", "ver"],
          [true, null, null],
        ]) && !t.avisos.length,
      "e os links levam a ele, com a página",
      [vinculos, t.avisos],
    );
  },
});
