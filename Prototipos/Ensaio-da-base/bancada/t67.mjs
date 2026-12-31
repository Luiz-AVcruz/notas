// Links, junção de notas, importação e PDF em casos que se combinam: desenho no título, cartões, trecho que mudou de nota, caminho de títulos, arquivo compartilhado e página girada.
import fs from "node:fs";
import path from "node:path";
import { PROJETO } from "./bancada.mjs";
import { afirmar, dorme, rodar } from "./comum.mjs";
const { preparar, entregar } = await import(PROJETO + "/trazer/trazer.mjs");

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
/** Um PDF com estas linhas em cada página, e a página girada em "giro" graus. */
function pdf(paginas) {
  const objs = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${paginas.length}/Kids[${paginas.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}]>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
  ];
  for (const { linhas, giro = 0 } of paginas) {
    const texto = `BT /F1 20 Tf 60 700 Td 24 TL ${linhas.map((l) => `(${l}) Tj T*`).join(" ")} ET`;
    objs.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Rotate ${giro}/Resources<</Font<</F1 3 0 R>>>>/Contents ${objs.length + 2} 0 R>>`,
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
  return Buffer.from(s, "latin1");
}
/** O começo de todo código que roda na página. */
const P = `const A=notas.acervo,D=notas.documentos,txt=(t,marks)=>({type:'text',text:t,...(marks?{marks}:{})}),p=(...c)=>({type:'paragraph',content:c.map(x=>typeof x==='string'?txt(x):x)}),h=(t,marks,level=1)=>({type:'heading',attrs:{level},content:[txt(t,marks)]}),link=(id,trecho)=>({type:'vinculo',attrs:{id,...(trecho?{trecho}:{})}}),
  nova=(t,...c)=>A.criar('nota',t,{type:'doc',content:[{type:'titulo',content:[txt(t)]},...c]}).id,
  abrir=async(...ids)=>{ A.mudarEstudo({abertas:ids,ativa:0}); await new Promise(r=>setTimeout(r,600)) },
  noFim=(id)=>{ const v=D.vistasDe(id)[0].vista; v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(v.state.doc.content.size-1)))); return v },
  colar=async(id,texto)=>{ const v=noFim(id),d=new DataTransfer(); d.setData('text/plain',texto); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,400)) },
  doc=(id)=>A.itens.get(id).conteudo, vinculos=(id)=>{ const v=[]; const andar=(x)=>{ if(x.type==='vinculo') v.push(x.attrs); x.content?.forEach(andar) }; andar(doc(id)); return v };`;
const entrarPdf = async (n, paginas) => {
  const id = await n.ev(
    `${P} const de=nova('Resumo',{type:'paragraph'}); window.__de=de; await abrir(de); noFim(de);
    const f=new File([Uint8Array.from(atob(${js(pdf(paginas).toString("base64"))}),c=>c.charCodeAt(0))],'Livro.pdf',{type:'application/pdf'}); notas.foco.ler().editor.inserirArquivos([f]); await new Promise(r=>setTimeout(r,500)); await A.gravarTudo(); return [...A.itens.values()].find(i=>i.tipo==='pdf').id`,
  );
  return id;
};
const clicarNoLink = async (n, i = 0) => {
  const c = await n.caixa(".vinculo", i);
  await n.clicar(c.cx, c.cy);
  await dorme(1300);
};
const avisos = (n) =>
  n.ev(`return document.querySelector('.avisos')?.textContent ?? ''`);

await rodar({
  async juntarComDesenhoNoTitulo(n) {
    const r = await n.ev(
      `${P} const traco={id:'t1',type:'text',text:'olha',originalText:'olha',x:5,y:5,width:40,height:20,isDeleted:false};
      const de=A.criar('nota','Sai',{type:'doc',content:[{type:'titulo',content:[txt('Sai',[{type:'risco',attrs:{id:'r1',tracos:[traco]}}])]},p('corpo')]}).id, para=nova('Fica',p('x'));
      await abrir(para); notas.mesclar.juntarNotas(de,para); await new Promise(r=>setTimeout(r,400)); D.gravarAlteradas(); return doc(para).content.filter(x=>x.type==='heading')`,
    );
    afirmar(
      r.length === 1 && js(r).includes('"t1"'),
      "o desenho em cima do título vai junto",
      r,
    );
  },
  async juntarComCartao(n) {
    const r = await n.ev(
      `${P} const de=nova('Sai',p('corpo')), para=nova('Fica',p('x')), c=(id,nota)=>({id,type:'embeddable',link:'notas:'+nota,x:0,y:0,width:200,height:100,version:1,versionNonce:1,isDeleted:false});
      const q=A.criar('quadro','Quadro',{elementos:[c('a',de),c('b',para)]}).id, ver=()=>A.elementosDe(doc(q)).filter(e=>e.link).map(e=>e.link.split(':')[1]===para);
      await abrir(para); notas.mesclar.juntarNotas(de,para); await new Promise(r=>setTimeout(r,400)); const junto=ver(), alvo=A.referencias(A.itens.get(q));
      A.alterar(q,{conteudo:{...doc(q),elementos:[...doc(q).elementos,{id:'novo',type:'rectangle',x:0,y:0,width:9,height:9,version:1,versionNonce:1,isDeleted:false}]}});
      [...document.querySelectorAll('.avisos button')].find(b=>b.textContent==='Desfazer').click(); await new Promise(r=>setTimeout(r,500));
      return {junto, existe:alvo.every(x=>x===para), volta:ver(), ids:doc(q).elementos.map(e=>e.id)}`,
    );
    afirmar(
      js(r.junto) === "[true,true]" && r.existe,
      "o cartão no quadro passa a mostrar a nota que ficou",
      r,
    );
    afirmar(
      r.volta[0] === false && r.volta[1] === true && r.ids.includes("novo"),
      "desfazer devolve só o cartão que mudou, e mantém o que entrou depois",
      r,
    );
  },
  async trechoQueMudouDeNota(n) {
    const r = await n.ev(
      `${P} const origem=nova('Origem',p('x')), destino=nova('Destino',h('Assunto',[{type:'ancora',attrs:{id:'zz1'}}]),p('y')), cita=nova('Cita',p('ver ',link(origem,'zz1')));
      Object.assign(window,{__origem:origem,__destino:destino,__cita:cita}); await abrir(cita); const quem=A.referencias(A.itens.get(cita)); A.excluir(origem); await new Promise(r=>setTimeout(r,500));
      const v=document.querySelector('.vinculo'); return {quem, origem, destino, texto:v.textContent, perdido:/perdid/.test(v.className), previa:v.dataset.previa}`,
    );
    afirmar(
      js(r.quem) === js([r.destino]),
      "quem cita o trecho aparece na nota em que ele está agora",
      r,
    );
    afirmar(
      r.texto === "Destino › Assunto" && !r.perdido && r.previa === r.destino,
      "excluída a nota antiga, o link continua valendo",
      r,
    );
    await clicarNoLink(n);
    afirmar(
      await n.ev(
        `return !!document.querySelector('[data-painel="'+window.__destino+'"]')`,
      ),
      "e abre a nova",
    );
  },
  async caminhoDeTitulos(n) {
    const manual =
        "# Unidade A\n## Resumo\num\n# Unidade B\n## Resumo\ndois\n#### Fundo\n##### Resumo\ntrês\n",
      c = cofre({
        "M/Manual.md": manual,
        "M/Cita.md":
          "[[Manual#Unidade A#Resumo]] [[Manual#Unidade B#Resumo]] [[Manual#Unidade B#Fundo#Resumo]] [[Manual#Unidade A#Fundo]]",
      }),
      t = preparar(c, "M"),
      nota = (x) => t.itens.find((i) => i.titulo === x),
      trechos = nota("Cita")
        .conteudo.content.flatMap((b) => b.content ?? [])
        .filter((x) => x.type === "vinculo")
        .map((x) => x.attrs.trecho),
      titulos = nota("Manual").conteudo.content.filter(
        (x) => x.type === "heading",
      ),
      onde = trechos.map((id) =>
        titulos.findIndex((x) =>
          x.content.some((f) => f.marks?.some((m) => m.attrs?.id === id)),
        ),
      );
    afirmar(
      js(onde.slice(0, 3)) === "[1,3,5]",
      "cada link vai para o título da seção que ele escreve",
      onde,
    );
    afirmar(
      onde[3] === -1 && t.avisos.length === 1,
      "e um caminho que não existe é avisado",
      t.avisos,
    );
    const aqui = await n.ev(
      `${P} const m=nova('Manual',h('Unidade A'),h('Resumo',null,2),p('um'),h('Unidade B'),h('Resumo',null,2),p('dois')), de=nova('De',{type:'paragraph'}); await abrir(de); await colar(de,'[[Manual#Unidade B#Resumo]]'); const x=vinculos(de)[0]; return {tem:!!x?.trecho, qual:doc(m).content.findIndex(b=>b.content?.some(f=>f.marks?.some(k=>k.attrs?.id===x?.trecho)))}`,
    );
    afirmar(
      aqui.tem && aqui.qual === 5,
      "colar o mesmo link no Notas também acha a seção certa",
      aqui,
    );
  },
  async arquivoEmDuasPastas(n, s) {
    const c = cofre({
        "A/Nota A.md": "ver [[Livro.pdf#page=2]]",
        "B/Nota B.md": "também [[Livro.pdf]]",
        "Anexos/Livro.pdf": pdf([{ linhas: ["um"] }, { linhas: ["dois"] }]),
      }),
      url = s.url.replace(/\/$/, "");
    await entregar(preparar(c + "/A", "A"), url);
    const erro = await entregar(preparar(c + "/B", "B"), url).then(
      () => null,
      (e) => e.message,
    );
    const t = await (await fetch(url + "/api/acervo")).json(),
      livros = t.itens.filter((i) => i.tipo === "pdf"),
      b = t.itens.find((i) => i.titulo === "Nota B");
    afirmar(
      !erro &&
        livros.length === 1 &&
        Object.keys(livros[0].em).length === 2 &&
        js(b.conteudo).includes(livros[0].id),
      "o PDF usado por duas pastas do cofre entra uma vez, nos dois espaços",
      { erro, livros, b },
    );
  },
  async recusadaNaoTomaAVez(n, s) {
    const c = cofre({ "A/Nota A.md": "x" }),
      url = s.url.replace(/\/$/, "");
    await entregar(preparar(c, "A"), url);
    await n.ev(`location.reload(); return 1`).catch(() => {});
    await dorme(2500);
    const erro = await entregar(preparar(c, "A"), url).catch((e) => e.message);
    const r = await n.ev(
      `${P} const id=nova('Depois da recusa',p('x')); await A.gravarTudo(); await new Promise(r=>setTimeout(r,400)); return id`,
    );
    afirmar(
      typeof erro === "string" && fs.existsSync(`${s.dados}/itens/${r}.json`),
      "uma importação recusada não impede a janela aberta de gravar",
      erro,
    );
  },
  async buscaDepoisDeRenomear(n) {
    await n.ev(
      `${P} const alvo=nova('Harmonia',h('Zabumba',[{type:'ancora',attrs:{id:'zz2'}}]),p('y')), cita=nova('Quem cita',p('ver ',link(alvo,'zz2'))); window.__alvo=alvo; await abrir(cita,alvo); return 1`,
    );
    const procurar = async (q) => {
      await n.tecla("Control+k");
      await dorme(300);
      await n.digitar(q);
      await dorme(500);
      const r = await n.ev(
        `return document.querySelector('.busca')?.innerText ?? ''`,
      );
      await n.tecla("Escape");
      await dorme(200);
      return r;
    };
    const antes = await procurar("Zabumba");
    await n.ev(
      `${P} D.mudarPorFora(window.__alvo,tr=>{ let em; tr.doc.descendants((x,q)=>{ if(x.type.name==='heading') em=q }); tr.insertText('oologi',em+2,em+'Zabumba'.length) }); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    const velho = await procurar("Zabumba"),
      novo = await procurar("Zoologia");
    afirmar(
      antes.includes("Quem cita") &&
        !velho.includes("Quem cita") &&
        novo.includes("Quem cita"),
      "a busca acha quem cita a seção pelo nome novo, e não mais pelo velho",
      { antes, velho, novo },
    );
  },
  async colarLinkParaAPropriaNota(n) {
    const r = await n.ev(
      `${P} const id=nova('Só minha',h('Meu título'),{type:'paragraph'}); await abrir(id); let erro=null; const ouvir=(e)=>{ erro=e.message }; addEventListener('error',ouvir); await colar(id,'[[#Meu título]]'); removeEventListener('error',ouvir); return {erro, v:vinculos(id), marcado:JSON.stringify(doc(id).content[1]), id}`,
    );
    afirmar(
      !r.erro &&
        r.v.length === 1 &&
        r.v[0].id === r.id &&
        r.v[0].trecho &&
        r.marcado.includes(r.v[0].trecho),
      "colar um link para um título da própria nota funciona",
      r,
    );
  },
  async paginaQueNaoExiste(n) {
    const id = await entrarPdf(
      n,
      Array.from({ length: 3 }, (_, i) => ({ linhas: [`Pagina ${i + 1}`] })),
    );
    const sugeridas = async (texto) => {
      await n.ev(`${P} noFim(window.__de); return 1`);
      await n.digitar(texto);
      await dorme(900);
      const r = await n.ev(
        `return [...document.querySelectorAll('.sugestoes [role=option]')].map(x=>x.textContent)`,
      );
      await n.tecla("Escape");
      for (const _ of texto) await n.tecla("Backspace");
      return r;
    };
    const fora = await sugeridas("[[Livro#987"),
      dentro = await sugeridas("[[Livro#2");
    afirmar(
      fora.length === 0 && dentro.length === 1,
      "ao escrever o link, só se oferece página que existe",
      { fora, dentro },
    );
    await n.ev(
      `${P} const c=nova('Velha',p(link(${js(id)},'987'))); await abrir(c); return 1`,
    );
    await clicarNoLink(n);
    const a = await avisos(n),
      atual = await n.ev(
        `return document.querySelector('.barra-do-pdf input').value`,
      );
    afirmar(
      a.includes("987") && a.includes("3") && atual === "3",
      "um link antigo para página que não existe avisa",
      { a, atual },
    );
  },
  async paginaGirada(n) {
    await entrarPdf(
      n,
      [0, 90, 180, 270].map((giro) => ({
        linhas: ["Texto girado para conferir"],
        giro,
      })),
    );
    await clicarNoLink(n);
    for (const pagina of [1, 2, 3, 4]) {
      const campo = await n.caixa(".barra-do-pdf input");
      await n.clicar(campo.cx, campo.cy);
      await n.tecla("Control+a");
      await n.digitar(String(pagina));
      await n.tecla("Enter");
      await dorme(1100);
      const r = await n.ev(
        `const f=document.querySelector('[data-pagina="${pagina}"]'),r=f.getBoundingClientRect(),s=f.querySelector('.texto-do-pdf span').getBoundingClientRect(),i=f.querySelector('img'),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let a=1e9,b=0,t=1e9,z=0;for(let k=0;k<d.length;k+=4)if(d[k]<128){const px=(k/4)%c.width,py=Math.floor(k/4/c.width);a=Math.min(a,px);b=Math.max(b,px);t=Math.min(t,py);z=Math.max(z,py)}const e=r.width/c.width,no=f.querySelector('.texto-do-pdf span').firstChild,letra=(k)=>{const g=document.createRange();g.setStart(no,k);g.setEnd(no,k+1);const q=g.getBoundingClientRect();return [q.left+q.width/2,q.top+q.height/2]},[p1,p2]=[letra(0),letra(no.length-1)];return {anda:[p2[0]-p1[0],p2[1]-p1[1]].map(v=>Math.abs(v)<20?0:Math.sign(v)),texto:[s.left-r.left,s.top-r.top,s.right-r.left,s.bottom-r.top],tinta:[a*e,t*e,b*e,z*e]}`,
      );
      afirmar(
        r.texto.every((v, i) =>
          i < 2 ? v < r.tinta[i] + 4 : v > r.tinta[i] - 4,
        ) &&
          js(r.anda) ===
            js(
              [
                [1, 0],
                [0, 1],
                [-1, 0],
                [0, -1],
              ][pagina - 1],
            ) &&
          r.texto.every((v, i) => Math.abs(v - r.tinta[i]) < 16),
        `página ${pagina}, girada ${[0, 90, 180, 270][pagina - 1]}°: o texto fica em cima do desenho e segue o sentido dele`,
        r,
      );
    }
  },
  async hifenDaPalavra(n) {
    await entrarPdf(n, [
      {
        linhas: [
          "O guarda-",
          "chuva fica na en-",
          "trada dos acor-",
          "des e do bem-",
          "estar de todos.",
        ],
      },
      { linhas: ["entrada, um acorde, bem-estar"] },
    ]);
    await clicarNoLink(n);
    const texto = await n.ev(
      `window.__t=null; navigator.clipboard.write=async(l)=>{ window.__t=await (await l[0].getType('text/plain')).text() };
      const f=document.querySelector('[data-pagina="1"]'),s=f.querySelectorAll('.texto-do-pdf span'); s[0].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); await new Promise(r=>setTimeout(r,800));
      const r=document.createRange(); r.setStart(s[0].firstChild,0); r.setEnd(s[s.length-1].firstChild,s[s.length-1].textContent.length); getSelection().removeAllRanges(); getSelection().addRange(r);
      const c=s[0].getBoundingClientRect(); s[0].dispatchEvent(new MouseEvent('contextmenu',{clientX:c.left+20,clientY:c.top+5,bubbles:true,cancelable:true,button:2})); await new Promise(r=>setTimeout(r,250)); [...document.querySelectorAll('.menu [role=menuitem]')].find(b=>b.textContent==='Copiar como citação').click(); await new Promise(r=>setTimeout(r,250)); return window.__t`,
    );
    afirmar(
      texto?.startsWith(
        "O guarda-chuva fica na entrada dos acordes e do bem-estar de todos.",
      ),
      "o hífen que é da palavra fica, e o da quebra de linha sai",
      texto,
    );
  },
  async markdownDeIdaEVolta(n) {
    const id = await entrarPdf(n, [{ linhas: ["um"] }, { linhas: ["dois"] }]);
    const r = await n.ev(
      `${P} const de=nova('Ida',p('ver ',link(${js(id)},'2'),' e ',link(${js(id)}))), volta=nova('Volta',{type:'paragraph'}); await abrir(volta); const md=notas.exportar.paraMarkdown(doc(de)); await colar(volta,md); return {md, ida:vinculos(de), v:vinculos(volta)}`,
    );
    afirmar(
      r.v.length === 2 &&
        r.v.every((x) => x.id === id && x.texto == null) &&
        r.v[0].trecho === "2" &&
        !r.v[1].trecho,
      "o link para a página do PDF volta do Markdown igual",
      r,
    );
    await n.ev(`notas.menus.mudar({captura:true}); return 1`);
    await dorme(300);
    await n.ev(
      `const c=document.querySelector('.captura textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(c,'rápida [[Livro.pdf#page=2]]'); c.dispatchEvent(new Event('input',{bubbles:true})); await new Promise(r=>setTimeout(r,80)); return 1`,
    );
    await n.tecla("Control+Enter");
    await dorme(500);
    const rapida = await n.ev(
      `const i=[...notas.acervo.itens.values()].find(i=>i.tipo==='nota' && JSON.stringify(i.conteudo).includes('rápida')); return i ? JSON.stringify(i.conteudo) : null`,
    );
    afirmar(
      rapida?.includes(id) && rapida.includes('"trecho":"2"'),
      "e na nota rápida também vira link",
      rapida,
    );
  },
});
