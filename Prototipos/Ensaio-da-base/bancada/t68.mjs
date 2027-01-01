// O que ainda se perdia ao combinar operações: refazer num quadro, nota rápida que não entra, mesclagem que falha no meio, abertura com arquivos tortos e links que mudam de sentido.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { PROJETO } from "./bancada.mjs";
import { afirmar, dorme, rodar } from "./comum.mjs";
const { preparar, entregar } = await import(PROJETO + "/trazer/trazer.mjs");

const COPIAS = fs.mkdtempSync(
  path.join(os.homedir(), ".cache/notas-ensaio/tmp/copias-"),
);
process.env.NOTAS_COPIAS = COPIAS; // antes de o servidor abrir
const js = JSON.stringify;
const noDisco = (s) => s.notas().map((id) => js(s.item(id)));
const esperar = async (f, limite = 12000) => {
  for (let t = Date.now(); Date.now() - t < limite; await dorme(80)) {
    const r = await Promise.resolve()
      .then(f)
      .catch(() => null);
    if (r) return r;
  }
  return null;
};
/** O começo de todo código que roda na página. "torta" é uma nota que a biblioteca aceita e o editor não abre. */
const P = `const A=notas.acervo,D=notas.documentos,txt=(t,marks)=>({type:'text',text:t,...(marks?{marks}:{})}),p=(...c)=>({type:'paragraph',content:c.map(x=>typeof x==='string'?txt(x):x)}),h=(t,level=1,marks)=>({type:'heading',attrs:{level},content:[txt(t,marks)]}),link=(id,trecho)=>({type:'vinculo',attrs:{id,...(trecho?{trecho}:{})}}),
  nova=(t,...c)=>A.criar('nota',t,{type:'doc',content:[{type:'titulo',content:[txt(t)]},...c]}).id, torta=(t)=>nova(t,p('antes'),{type:'blocoQueNaoExiste'}),
  espera=(ms)=>new Promise(r=>setTimeout(r,ms)), doc=(id)=>A.itens.get(id).conteudo, tudo=()=>JSON.stringify([...A.itens.values()]);`;
const abrirRapida = async (n) => {
  await n.ev(`notas.menus.mudar({captura:true}); return 1`);
  await dorme(250);
};
const escrever = (n, seletor, texto) =>
  n.ev(
    `const c=document.querySelector(${js(seletor)}); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c),'value').set.call(c,${js(texto)}); c.dispatchEvent(new Event('input',{bubbles:true})); await new Promise(r=>setTimeout(r,80)); return 1`,
  );
const naRapida = (n, texto) => escrever(n, ".captura textarea", texto);
const destino = (n, nome) => escrever(n, ".captura footer input", nome);
const enviar = (n) =>
  n.ev(
    `document.querySelector('form.captura').requestSubmit(); await new Promise(r=>setTimeout(r,400)); return 1`,
  );
const textoDaRapida = (n) =>
  n.ev(`return document.querySelector('.captura textarea')?.value ?? null`);
const responde = (s) => esperar(() => fetch(s.url).then((r) => r.ok));
/** Para o Notas sem que a página perceba, para mexer nos arquivos. */
const parar = async (n, s) => {
  await n.ev(`await notas.acervo.gravarTudo(); return 1`);
  await n.ev(
    `const f=window.fetch; window.fetch=(u,o)=>String(u).startsWith('/api/')?new Promise(()=>{}):f(u,o); return 1`,
  );
  s.parar();
  await dorme(200);
};
function pdf(linhas, paginas = 1) {
  const objs = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${paginas}/Kids[${Array.from({ length: paginas }, (_, i) => `${4 + i * 2} 0 R`).join(" ")}]>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
  ];
  for (let i = 0; i < paginas; i++) {
    const texto = `BT /F1 20 Tf 60 700 Td 24 TL ${linhas.map((l) => `(${l}) Tj T*`).join(" ")} ET`;
    objs.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Resources<</Font<</F1 3 0 R>>>>/Contents ${objs.length + 2} 0 R>>`,
      `<</Length ${texto.length}>>stream\n${texto}\nendstream`,
    );
  }
  let s = "%PDF-1.4\n";
  const onde = objs.map((o, i) => {
    const em = s.length;
    s += `${i + 1} 0 obj${o}endobj\n`;
    return em;
  });
  const fim = s.length;
  s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${onde.map((x) => `${String(x).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${fim}\n%%EOF`;
  return Buffer.from(s, "latin1");
}
const importarPdf = (n, dados) =>
  n.ev(
    `${P} const i=A.importarArquivo(new File([Uint8Array.from(atob(${js(dados.toString("base64"))}),c=>c.charCodeAt(0))],'Livro.pdf',{type:'application/pdf'})); await A.gravarTudo(); return i.id`,
  );

await rodar({
  async refazerNoQuadro(n, s) {
    const id = await n.ev(
      `${P} const r=(id,x)=>({id,type:'rectangle',x,y:0,width:50,height:50,version:1,versionNonce:1,isDeleted:false,points:undefined}); window.__r=r;
      const q=A.criar('quadro','Riscos',{elementos:[]}).id; await A.gravarTudo(); A.alterar(q,{conteudo:{elementos:[r('um',0),r('dois',80)]}}); await A.gravarTudo(); window.__q=q; return q`,
    );
    const ids = () =>
      n.ev(
        `return notas.acervo.itens.get(window.__q).conteudo.elementos.map(e=>e.id).sort().join()`,
      );
    await n.ev(`notas.menus.mudar({versoes:${js(id)}}); return 1`);
    await dorme(700);
    await n.ev(
      `[...document.querySelectorAll('.versoes li button')].at(-1).click(); await new Promise(r=>setTimeout(r,150)); document.querySelector('.versoes .principal').click(); await new Promise(r=>setTimeout(r,900)); return 1`,
    );
    const vazio = await ids();
    const passo = async (refazer) => {
      await n.ev(
        `notas.documentos.desfazerOuRefazer([], ${refazer}, () => undefined); return 1`,
      );
      await dorme(200);
    };
    await passo(false);
    const volta = await ids();
    await n.ev(
      `${P} const c=doc(window.__q); A.alterar(window.__q,{conteudo:{...c,elementos:[...c.elementos,window.__r('tres',160)]}}); await A.gravarTudo(); return 1`,
    );
    await passo(true);
    const refeito = await ids();
    await passo(false);
    const fim = await ids();
    afirmar(
      vazio === "" &&
        volta === "dois,um" &&
        refeito === "tres" &&
        fim === "dois,tres,um",
      "refazer a restauração mantém o que se desenhou depois de desfazer",
      { vazio, volta, refeito, fim },
    );
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    afirmar(js(s.item(id)).includes('"tres"'), "e ele está no disco");
  },
  async abrirDaNotaRapida(n) {
    await n.ev(`${P} nova('Diário',p('x')); return 1`);
    await abrirRapida(n);
    await naRapida(n, "NÃO ME PERCA");
    await destino(n, "Diário");
    await n.ev(
      `[...document.querySelectorAll('.captura footer button')].find(b=>b.textContent==='Abrir').click(); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    afirmar((await textoDaRapida(n)) === null, "Abrir mostra a nota");
    await n.recarregarPronto();
    await dorme(400);
    const r = await n.ev(
      `return [document.querySelector('.captura textarea')?.value, document.querySelector('.captura footer input')?.value]`,
    );
    afirmar(
      js(r) === js(["NÃO ME PERCA", "Diário"]),
      "e o que se escreveu continua na nota rápida, com o destino escolhido",
      r,
    );
    await n.ev(`document.querySelector('.captura textarea').focus(); return 1`);
    await n.tecla("Escape");
    await dorme(300);
    const fechada = await textoDaRapida(n);
    await n.ev(
      `[...document.querySelectorAll('.avisos button')].find(b=>b.textContent==='Desfazer').click(); await new Promise(r=>setTimeout(r,300)); return 1`,
    );
    afirmar(
      fechada === null && (await textoDaRapida(n)) === "NÃO ME PERCA",
      "Escape descarta, e dá para voltar atrás",
      fechada,
    );
    await naRapida(n, "");
    await n.tecla("Escape");
  },
  async rapidaEmNotaQueNaoAbre(n, s) {
    await n.ev(
      `${P} torta('Torta'); nova('Boa',p('x')); await A.gravarTudo(); return 1`,
    );
    await abrirRapida(n);
    await naRapida(n, "TEXTO IMPORTANTE");
    await destino(n, "Torta");
    await enviar(n);
    const aviso = await n.ev(
      `return document.querySelector('.captura [role=alert]')?.textContent ?? ''`,
    );
    afirmar(
      (await textoDaRapida(n)) === "TEXTO IMPORTANTE" &&
        aviso.includes("Torta"),
      "a nota que não abre: a janela continua, com o texto e o aviso",
      aviso,
    );
    afirmar(
      (await n.ev(`return notas.acervo.salvarParaFechar()`)) === false,
      "e fechar o Notas avisa que falta salvar",
    );
    await destino(n, "Boa");
    await enviar(n);
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    afirmar(
      (await textoDaRapida(n)) === null &&
        noDisco(s).join().includes("TEXTO IMPORTANTE") &&
        !(await n.ev(`return localStorage.getItem('notas:rascunho')`)),
      "em outra nota, salva e o rascunho sai",
    );
    n.erros.length = 0;
  },
  async rapidaLiteral(n, s) {
    for (const texto of [
      "<G7>",
      "[Aula 1]: https://example.com/curso-de-violao",
      "Passar de <Am> para <G7>",
      "<!-- conferir o tom -->",
      "- <C>\n- <D7>",
      "#",
      "[[]]",
      "<?tom",
      "[partitura](tom.txt)",
    ]) {
      await abrirRapida(n);
      await naRapida(n, `${texto}`);
      await destino(n, `Literal ${texto.length} ${Date.now()}`);
      const nome = await n.ev(
        `return document.querySelector('.captura footer input').value`,
      );
      await enviar(n);
      const lido = await n.ev(
        `${P} const i=[...A.itens.values()].find(i=>i.titulo===${js(nome)}), t=(x)=>x.text??(x.content??[]).map(t).join(x.type==='bullet_list'?'\\n':''); await A.gravarTudo(); return doc(i.id).content.slice(1).map(t).join('\\n').trim()`,
      );
      afirmar(
        lido === texto.replace(/^- /gm, ""),
        `a nota rápida guarda ${js(texto)} como foi escrito`,
        lido,
      );
    }
    const colado = await n.ev(
      `${P} const id=nova('Cola',{type:'paragraph'}); A.mudarEstudo({abertas:[id],ativa:0}); await espera(600); const v=D.vistasDe(id)[0].vista,d=new DataTransfer(); v.focus(); v.dispatch(v.state.tr.setSelection(notas.TextSelection.atEnd(v.state.doc))); d.setData('text/plain','- tocar <G7>\\n- fim'); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await espera(400); return JSON.stringify(doc(id))`,
    );
    afirmar(
      colado.includes("tocar <G7>") && colado.includes("bullet_list"),
      "colar numa nota também mantém o que não é HTML",
      colado,
    );
  },
  async rapidaSemEscolher(n, s) {
    const [a, b] = await n.ev(
      `${P} const v=[nova('Diário',p('a')),nova('Diário',p('b'))]; A.definirLugares(v[1],{[A.estudo().id]:'Piano'}); await A.gravarTudo(); return v`,
    );
    await abrirRapida(n);
    await naRapida(n, "PARA QUAL DIÁRIO");
    await destino(n, "Diário");
    const fechou = await n.ev(`return notas.acervo.salvarParaFechar()`);
    afirmar(
      fechou === false &&
        !noDisco(s).join().includes("PARA QUAL DIÁRIO") &&
        (await textoDaRapida(n)) === "PARA QUAL DIÁRIO",
      "com duas notas de mesmo nome, fechar não escolhe por quem usa",
      { a, b, fechou },
    );
  },
  async mesclarQueFalha(n, s) {
    const r = await n.ev(
      `${P} const de=nova('Sai',p('corpo')), para=torta('Fica'), cita=nova('Cita',p('ver ',link(de))), q=A.criar('quadro','Q',{elementos:[{id:'a',type:'embeddable',link:'notas:'+de,x:0,y:0,width:9,height:9,version:1,versionNonce:1,isDeleted:false}]}).id;
      await A.gravarTudo(); const antes=tudo(); notas.mesclar.juntarNotas(de,para); await espera(400); await A.gravarTudo(); return {igual:antes===tudo(), aviso:document.querySelector('.avisos')?.textContent, cita, de}`,
    );
    afirmar(
      r.igual &&
        /mesclar/.test(r.aviso) &&
        js(s.item(r.cita)).includes(`"id":"${r.de}"`),
      "uma mesclagem que não dá certo não muda nada",
      r,
    );
    const outra = await n.ev(
      `${P} const de=nova('Sai 2',p('corpo')), para=nova('Fica 2',p('x')), cita=torta('Cita torta'); A.alterar(cita,{conteudo:{...doc(cita),content:[...doc(cita).content,p(link(de))]}}); const antes=tudo(); notas.mesclar.juntarNotas(de,para); await espera(300); return antes===tudo()`,
    );
    afirmar(outra, "nem quando a que não abre é uma nota que cita a outra");
    n.erros.length = 0;
  },
  async copiaSemNotas(n, s) {
    if (process.env.NUCLEO === "rust") return; // o núcleo tem outra cópia, conferida em integridade.py
    const d = new Date(),
      dois = (k) => String(k).padStart(2, "0"),
      hoje = `${COPIAS}/Notas-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.tar.zst`,
      lista = () =>
        execFileSync("tar", ["--zstd", "-tf", hoje], { encoding: "utf8" });
    const vazia = fs.mkdtempSync(COPIAS + "/v-");
    fs.mkdirSync(vazia + "/dados");
    await parar(n, s);
    const refaz = async (o_que) => {
      s.voltar();
      afirmar(
        await esperar(() => lista().includes("dados/itens/lfo.json"), 16000),
        o_que,
      );
      s.parar();
      await dorme(300);
    };
    execFileSync("tar", ["--zstd", "-cf", hoje, "-C", vazia, "dados"]);
    await refaz("uma cópia do dia só com a pasta vazia é refeita");
    fs.cpSync(s.dados, vazia + "/dados", { recursive: true });
    fs.rmSync(vazia + "/dados/itens/lfo.json");
    execFileSync("tar", ["--zstd", "-cf", hoje, "-C", vazia, "dados"]);
    await refaz("e uma sem uma das notas também");
    const feita = fs.statSync(hoje).ino;
    s.voltar();
    await responde(s);
    await dorme(7000);
    afirmar(fs.statSync(hoje).ino === feita, "uma cópia boa fica como está");
    n.erros.length = 0;
  },
  async abaInvalida(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    for (const [aba, ativa] of [
      [-4, 0],
      [0.5, -1],
    ]) {
      await parar(n, s);
      const e = s.estudos();
      Object.assign(e[0], {
        aba,
        ativa,
        abas: [{ id: "a", abertas: ["lfo"], ativa }],
        abertas: ["lfo"],
      });
      fs.writeFileSync(s.dados + "/estudos.json", js(e));
      s.voltar();
      await responde(s);
      await n.recarregarPronto();
      await dorme(600);
      const r = await n.ev(
        `return {editores:document.querySelectorAll('.ProseMirror').length, ilegiveis:notas.acervo.itensIlegiveis}`,
      );
      afirmar(
        r.editores > 0 && r.ilegiveis.includes("estudos.json"),
        `aba ${aba} e página ${ativa} não impedem de abrir, e o arquivo é apontado`,
        r,
      );
    }
    n.erros.length = 0;
  },
  async notaTorta(n, s) {
    if (s.banco) return; // conferido nos testes do núcleo
    await parar(n, s);
    const lfo = s.item("lfo"),
      com = (no) => ({
        conteudo: { type: "doc", content: [{ type: "titulo" }, no] },
      });
    const tortas = [
      com({ type: "kanban" }),
      com({
        type: "kanban",
        attrs: { colunas: [{ cartoes: [{ texto: 7 }] }] },
      }),
      com({ type: "espaco", attrs: { tracos: [{ id: "t", type: "text" }] } }),
      com({
        type: "paragraph",
        content: [{ type: "text", text: "a", marks: [{ type: "ancora" }] }],
      }),
      { propriedades: { artista: [null] } },
    ];
    tortas.forEach((x, k) =>
      fs.writeFileSync(
        `${s.dados}/itens/torta${k}.json`,
        js({ ...lfo, ...x, id: `torta${k}` }),
      ),
    );
    s.voltar();
    await responde(s);
    await n.recarregarPronto();
    const r = await n.ev(
      `${P} A.trechos(A.itens.get('lfo')); A.buscar('[artista:x]'); A.acharTrecho('lfo','nao-existe'); const de=nova('Liga',p(link('lfo','sumiu'))); A.mudarEstudo({abertas:[de],ativa:0}); await espera(500); return {tela:document.querySelectorAll('.biblioteca li').length, ilegiveis:A.itensIlegiveis}`,
    );
    afirmar(
      r.tela > 0 &&
        tortas.every((_, k) => r.ilegiveis.includes(`torta${k}.json`)),
      "notas com campos trocados ficam de fora, com aviso, e o resto funciona",
      r,
    );
    n.erros.length = 0;
  },
  async registroTorto(n, s) {
    if (s.banco) return; // conferido em integridade.py
    const bom = s.item("lfo");
    for (const torto of [
      { itens: 7 },
      [],
      { itens: [{ id: "lfo" }] },
      { estudos: [null] },
    ]) {
      await parar(n, s);
      fs.writeFileSync(s.dados + "/gravando.json", js(torto));
      s.voltar();
      await responde(s);
      const r = await fetch(s.url + "api/acervo"),
        t = await r.json();
      afirmar(
        r.ok &&
          isDeepStrictEqual(
            t.itens.find((i) => i.id === "lfo")?.conteudo,
            bom.conteudo,
          ) &&
          !fs.existsSync(s.dados + "/gravando.json") &&
          fs
            .readdirSync(s.dados + "/resgate")
            .some(
              (a) =>
                fs.readFileSync(`${s.dados}/resgate/${a}`, "utf8") ===
                js(torto),
            ),
        `um registro de gravação torto, ${js(torto)}, vai para o resgate`,
      );
      await n.recarregarPronto();
    }
    n.erros.length = 0;
  },
  async pdfQueSumiu(n, s) {
    const c = fs.mkdtempSync(import.meta.dirname + "/tmp/dados-cofre-"),
      url = s.url.replace(/\/$/, "");
    for (const [f, x] of Object.entries({
      ".obsidian/app.json": "{}",
      "A/Nota A.md": "[[Livro.pdf]]",
      "B/Nota B.md": "[[Livro.pdf]]",
      "Anexos/Livro.pdf": pdf(["um"]),
    })) {
      fs.mkdirSync(path.dirname(path.join(c, f)), { recursive: true });
      fs.writeFileSync(path.join(c, f), x);
    }
    await entregar(preparar(c + "/A", "A"), url);
    const [nome] = fs
      .readdirSync(s.dados + "/midia")
      .filter((x) => x.endsWith(".pdf"));
    fs.rmSync(`${s.dados}/midia/${nome}`);
    await entregar(preparar(c + "/B", "B"), url);
    afirmar(
      (await fetch(`${url}/api/midia/${nome}`)).ok,
      "trazer de novo o mesmo PDF repõe o arquivo que sumiu",
      nome,
    );
    n.erros.length = 0;
  },
  async menuDoLinkQueMudou(n) {
    const abrirMenu = async (aberta) => {
      await n.ev(
        `const A=notas.acervo; A.mudarEstudo({abertas:[${js(aberta)}],ativa:0}); await new Promise(r=>setTimeout(r,700)); const v=document.querySelector('.ProseMirror .vinculo'),c=v.getBoundingClientRect(); v.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:c.left+4,clientY:c.top+4})); await new Promise(r=>setTimeout(r,300)); return 1`,
      );
      const r = await n.ev(
        `return [...document.querySelectorAll('.menu.do-texto [role=menuitem]')].map(x=>x.textContent)`,
      );
      await n.tecla("Escape");
      return r;
    };
    const { cita, destino: d } = await n.ev(
      `${P} const origem=nova('Origem',p('x')), destino=nova('Destino',h('Assunto',1,[{type:'ancora',attrs:{id:'zz1'}}]),p('ver ',link(origem,'zz1'))), cita=nova('Cita',p('ver ',link(origem,'zz1'))); A.excluir(origem); return {cita,destino}`,
    );
    const daCita = await abrirMenu(cita),
      daMesma = await abrirMenu(d);
    afirmar(
      daCita.includes("Abrir ao lado") &&
        daCita.includes("Incorporar esta nota"),
      "o menu vale para a nota em que o trecho está agora",
      daCita,
    );
    afirmar(
      !daMesma.includes("Incorporar esta nota"),
      "e não oferece pôr uma nota dentro dela mesma",
      daMesma,
    );
  },
  async caminhoNaIdaEVolta(n) {
    const r = await n.ev(
      `${P} const an=(id)=>[{type:'ancora',attrs:{id}}], m=nova('Manual',h('Unidade A'),h('Resumo',2,an('ra')),p('um'),h('Unidade B'),h('Resumo',2,an('rb')),p('dois'),h('Só um',2,an('s'))), i=nova('Iguais',h('T',1,an('t1')),p('x'),h('T',1,an('t2')));
      const md=(id,t)=>notas.exportar.paraMarkdown({type:'doc',content:[{type:'titulo'},p(link(id,t))]}).match(/\\[\\[.*\\]\\]/)[0], volta=(x,id)=>D.ancorarTitulo(id,x.slice(x.indexOf('#')+1,-2));
      const a=md(m,'ra'),b=md(m,'rb'),s=md(m,'s'),t=md(i,'t2'); return {a,b,s,t,perdas:notas.exportar.perdasDoMarkdown(),vb:volta(b,m),va:volta(a,m)}`,
    );
    afirmar(
      r.b === "[[Manual#Unidade B#Resumo]]" && r.vb === "rb" && r.va === "ra",
      "entre títulos iguais, o link em Markdown leva a seção e volta ao mesmo",
      r,
    );
    afirmar(
      r.s === "[[Manual#Só um]]" && r.perdas.some((x) => /iguais/.test(x)),
      "sem repetição vai só o título, e o que não dá para distinguir é avisado",
      r,
    );
  },
  async hifenNaQuebra(n) {
    const id = await importarPdf(
      n,
      pdf([
        "Os acor-",
        "des e o guarda-",
        "chuva. Vai tornar-",
        "se maldade e mal-",
        "estar. Uma clas-",
        "se e o acor-des.",
      ]),
    );
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:[${js(id)}],ativa:0}); await new Promise(r=>setTimeout(r,1500)); return 1`,
    );
    const texto = await n.ev(
      `window.__t=null; navigator.clipboard.write=async(l)=>{ window.__t=await (await l[0].getType('text/plain')).text() };
      const s=document.querySelectorAll('.texto-do-pdf span'); s[0].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); await new Promise(r=>setTimeout(r,800));
      const r=document.createRange(); r.setStart(s[0].firstChild,0); r.setEnd(s[4].firstChild,s[4].textContent.length); getSelection().removeAllRanges(); getSelection().addRange(r);
      const c=s[0].getBoundingClientRect(); s[0].dispatchEvent(new MouseEvent('contextmenu',{clientX:c.left+20,clientY:c.top+5,bubbles:true,cancelable:true,button:2})); await new Promise(r=>setTimeout(r,250)); [...document.querySelectorAll('.menu [role=menuitem]')].find(b=>b.textContent==='Copiar como citação').click(); await new Promise(r=>setTimeout(r,250)); return window.__t`,
    );
    afirmar(
      texto.includes("guarda-chuva") &&
        texto.includes("tornar-se") &&
        texto.includes("mal-estar"),
      "o hífen da palavra fica",
      texto,
    );
    const procurar = async (q) => {
      await n.tecla("Control+f");
      await dorme(300);
      await n.tecla("Control+a");
      await n.digitar(q);
      await dorme(900);
      return n.ev(
        `return {marcas:[...document.querySelectorAll('.texto-do-pdf mark')].map(m=>m.textContent), conta:document.querySelector('.busca-do-pdf, .localizar')?.textContent ?? ''}`,
      );
    };
    for (const q of ["acordes", "guarda-chuva", "guardachuva"]) {
      const r = await procurar(q);
      afirmar(
        r.marcas.join("").replaceAll("-", "").length >=
          11 - (q === "acordes" ? 4 : 0),
        `procurar ${q} acha e destaca a palavra partida`,
        r,
      );
    }
  },
  async refazerDepoisDeTrocar(n) {
    const r = await n.ev(
      `${P} const V=D, id=nova('Muda',p('um')); await A.gravarTudo(); const coluna=(t)=>({type:'coluna',attrs:{largura:1},content:[p(t)]});
      A.mudarEstudo({abertas:[id],ativa:0}); await espera(600); V.trocarConteudo(id,{type:'doc',attrs:{larga:false},content:[{type:'titulo',content:[txt('Muda')]},{type:'colunas',content:[coluna('esquerda'),coluna('direita')]},p('fim')]}); await A.gravarTudo();
      const mestre=()=>V.notaAberta(id).mestre.doc, foto=()=>JSON.stringify(mestre().toJSON()), escrever=(t)=>{ const v=V.vistasDe(id)[0].vista; v.dispatch(v.state.tr.insertText(t,v.state.doc.content.size-1).setMeta('passo',true)) }, pagina=[...notas.paginas][0];
      const colunas=foto(); notas.menus.mudar({versoes:id}); await espera(500); [...document.querySelectorAll('.versoes li button')].at(-1).click(); await espera(150); document.querySelector('.versoes .principal').click(); await espera(800);
      const trocada=foto(); escrever(' DEPOIS'); await espera(50); const escrita=foto(); pagina.desfazer(); await espera(50); pagina.desfazer(); await espera(50); const volta=foto(); pagina.refazer(); await espera(50); const refeita=foto(); pagina.refazer(); await espera(50); const fim=foto();
      return {mudou:trocada!==colunas, volta:volta===colunas, refeita:refeita===trocada, fim:fim===escrita, texto:mestre().textContent, qual:volta}`,
    );
    afirmar(
      r.mudou && r.volta,
      "desfazer a restauração de uma versão deixa as colunas como eram",
      r,
    );
    afirmar(
      r.refeita && r.fim && r.texto.includes("DEPOIS"),
      "refazer até o fim traz também o que se escreveu depois dela",
      r,
    );
  },
  async outroProgramaNoMeioDaGravacao(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    const { sessao, itens, estudos } = await (
        await fetch(s.url + "api/acervo")
      ).json(),
      base = itens.find((i) => i.tipo === "nota"),
      ids = Array.from({ length: 25 }, (_, k) => "x" + k),
      enviar = (titulo) =>
        fetch(s.url + "api/lote", {
          method: "PUT",
          headers: { "x-notas": String(sessao) },
          body: js({
            itens: ids.map((id) => ({ ...base, id, titulo })),
            estudos: estudos.with(0, { ...estudos[0], proximo: titulo }),
          }),
        }),
      marcas = [];
    await enviar("começo");
    for (let v = 0; v < 30; v++) {
      const [nota, espaco] = [`NOTA-${v}-`, `ESPACO-${v}-`],
        gravando = enviar("durante " + v);
      await dorme(v * 1.5);
      fs.writeFileSync(
        s.dados + "/itens/x20.json",
        js({ ...base, id: "x20", titulo: nota }),
      );
      fs.writeFileSync(
        s.dados + "/estudos.json",
        js(estudos.with(0, { ...estudos[0], proximo: espaco })),
      );
      await gravando;
      await enviar("depois " + v);
      marcas.push(nota, espaco);
    }
    // O que só está no arquivo substituído ainda não está guardado.
    for (
      let t = Date.now();
      fs.existsSync(s.dados + "/trocados") &&
      fs.readdirSync(s.dados + "/trocados").length &&
      Date.now() - t < 20000;
    )
      await dorme(200);
    const tudo = fs
        .readdirSync(s.dados, { recursive: true, withFileTypes: true })
        .filter(
          (f) =>
            f.isFile() &&
            f.name.endsWith(".json") &&
            !f.parentPath.endsWith("/trocados"),
        )
        .map((f) => fs.readFileSync(f.parentPath + "/" + f.name, "utf8"))
        .join(),
      sumiram = marcas.filter((x) => !tudo.includes(x));
    afirmar(
      !sumiram.length,
      "o que outro programa grava no meio de uma gravação fica guardado",
      sumiram,
    );
  },
  async refazerEmOutraNota(n) {
    const r = await n.ev(
      `${P} const id=nova('Restaurada',p('um')), outra=nova('Outra',p('dois')); await A.gravarTudo(); const mestre=()=>D.notaAberta(id).mestre.doc.textContent, naTela=async(x)=>{ A.mudarEstudo({abertas:[x],ativa:0}); await espera(500) }, escrever=(x,t)=>{ const v=D.vistasDe(x)[0].vista; v.dispatch(v.state.tr.insertText(t,v.state.doc.content.size-1).setMeta('passo',true)) };
      await naTela(id); escrever(id,' MUDOU'); await A.gravarTudo(); await fetch('/api/versoes/'+id,{method:'POST',headers:A.cabecalho?.()}); escrever(id,' MAIS'); await A.gravarTudo();
      notas.menus.mudar({versoes:id}); await espera(500); [...document.querySelectorAll('.versoes li button')].at(-1).click(); await espera(150); document.querySelector('.versoes .principal').click(); await espera(800);
      const restaurada=mestre(); escrever(id,' DEPOIS'); await naTela(outra); escrever(outra,' x'); const pagina=[...notas.paginas][0];
      for(let i=0;i<4;i++){pagina.desfazer();await espera(40)} for(let i=0;i<4;i++){pagina.refazer();await espera(40)} return {restaurada,fim:mestre()}`,
    );
    afirmar(
      !r.restaurada.includes("MAIS") && r.fim.includes("DEPOIS"),
      "desfazer e refazer em outra nota não tira o que se escreveu depois de restaurar uma versão",
      r,
    );
  },
  async desfazerRecusado(n) {
    const r = await n.ev(
      `${P} const id=nova('Destino',p('um')), outra=nova('Outra',p('dois')); await A.gravarTudo(); const mestre=()=>D.notaAberta(id).mestre.doc.textContent, naTela=async(x)=>{ A.mudarEstudo({abertas:[x],ativa:0}); await espera(500) }, campo=(s,v)=>{ const c=document.querySelector(s); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c),'value').set.call(c,v); c.dispatchEvent(new Event('input',{bubbles:true})) };
      await naTela(outra); notas.menus.mudar({captura:true}); await espera(300); campo('.captura textarea','- RAPIDA'); campo('.captura footer input','Destino'); await espera(80); document.querySelector('form.captura').requestSubmit(); await espera(300);
      await naTela(id); const v=D.vistasDe(id)[0].vista; let onde; v.state.doc.descendants((x,q)=>{ if(x.isText&&x.text==='RAPIDA') onde=q }); v.dispatch(v.state.tr.insertText('MUDADA ',onde+3).setMeta('passo',true)); const antes=mestre();
      await naTela(outra); const pagina=[...notas.paginas][0]; pagina.desfazer(); await espera(60); const meio=mestre(); pagina.refazer(); await espera(60); return {antes,meio,fim:mestre()}`,
    );
    afirmar(
      r.antes.includes("RAPMUDADA IDA") && r.fim === r.antes,
      "refazer não repete uma nota rápida que o desfazer deixou como estava",
      r,
    );
  },
  async notaRapidaEmNotaNova(n) {
    const r = await n.ev(
      `${P} const campo=(s,v)=>{ const c=document.querySelector(s); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c),'value').set.call(c,v); c.dispatchEvent(new Event('input',{bubbles:true})) }, achar=()=>[...A.itens.values()].filter((i)=>i.titulo==='Nascida agora').map((i)=>D.notaAberta(i.id).mestre.doc.textContent);
      notas.menus.mudar({captura:true}); await espera(300); campo('.captura textarea','oi rápido'); campo('.captura footer input','Nascida agora'); await espera(80); document.querySelector('form.captura').requestSubmit(); await espera(300);
      const pagina=[...notas.paginas][0], a=achar(); pagina.desfazer(); await espera(60); const b=achar(); pagina.refazer(); await espera(60); return [a,b,achar()]`,
    );
    afirmar(
      js(r) === '[["Nascida agoraoi rápido"],[],["Nascida agoraoi rápido"]]',
      "desfazer uma nota rápida tira também a nota que ela criou, e refazer traz as duas coisas",
      r,
    );
  },
  async mesclaRecusada(n) {
    const r = await n.ev(
      `${P} const de=nova('Origem',p('texto da origem')), para=nova('Destino',p('texto do destino')), outra=nova('Outra',p('x')), mestre=()=>D.notaAberta(para).mestre.doc.textContent; await A.gravarTudo();
      notas.mesclar.juntarNotas(de,para); await espera(100); A.mudarEstudo({abertas:[para],ativa:0}); await espera(500); const v=D.vistasDe(para)[0].vista; let onde; v.state.doc.descendants((x,q)=>{ if(x.isText&&x.text==='texto da origem') onde=q }); v.dispatch(v.state.tr.insertText('MEU ',onde+6).setMeta('passo',true)); const antes=mestre();
      A.mudarEstudo({abertas:[outra],ativa:0}); await espera(500); const pagina=[...notas.paginas][0]; pagina.desfazer(); await espera(60); const meio=[mestre()===antes,A.itens.has(de)]; pagina.refazer(); await espera(60); return [...meio,mestre()===antes,A.itens.has(de)]`,
    );
    afirmar(
      js(r) === "[true,false,true,false]",
      "desfazer uma mescla que não dá mais para desfazer não deixa o texto nas duas notas",
      r,
    );
  },
  async notasAntesDoArquivo(n, s) {
    const { sessao, itens } = await (await fetch(s.url + "api/acervo")).json(),
      put = (caminho, body) =>
        fetch(s.url + "api/" + caminho, {
          method: "PUT",
          headers: { "x-notas": String(sessao) },
          body,
        }),
      base = itens.find((i) => i.tipo === "nota"),
      lote = put(
        "lote",
        js({
          itens: [
            { ...base, id: "escrita", titulo: "Escrita antes de fechar" },
            {
              ...base,
              id: "colada",
              tipo: "imagem",
              titulo: "Colada",
              conteudo: { arquivo: "colada1.png" },
            },
          ],
        }),
      );
    await dorme(300);
    await put("midia/colada1.png", new Uint8Array(500));
    const { status } = await lote,
      depois = await (await fetch(s.url + "api/acervo")).json(),
      tem = ["escrita", "colada"].map((id) =>
        depois.itens.some((i) => i.id === id),
      );
    afirmar(
      status === 200 && tem.every(Boolean),
      "o que se escreveu antes de fechar fica salvo mesmo se chegar antes da imagem colada",
      { status, tem },
    );
  },
  async copiaDeQuadroNoDesfazer(n) {
    const r = await n.ev(
      `${P} const q=A.criar('quadro','Riscos',{elementos:[]}).id; const c=notas.extracao.duplicar(q), tinha=A.itens.has(c); [...notas.paginas][0].desfazer(); await espera(60); return [tinha,A.itens.has(c),A.itens.has(q)]`,
    );
    afirmar(
      js(r) === "[true,false,true]",
      "desfazer tira a cópia de um quadro",
      r,
    );
  },
  /** O acervo aceita estes itens, e a tela não consegue desenhá-los. */
  async erroNumaParte(n) {
    const r = await n.ev(
      `${P} const ruim=A.criar('quadro','Quebrado',{elementos:[{id:'a',type:'text',text:'oi',strokeColor:7,x:0,y:0,width:20,height:20}]}).id, semCor=A.criar('quadro','Sem cor',{elementos:[{id:'a',type:'text',text:'oi',x:0,y:0,width:20,height:20}]}).id, boa=nova('Boa',p('texto bom'));
      const viva=()=>document.querySelectorAll('.biblioteca li').length>0, saida={};
      A.mudarEstudo({abertas:[A.idDaPasta(''),boa],ativa:0}); await espera(900); saida.miniatura=viva()&&document.body.textContent.includes('texto bom');
      A.mudarEstudo({abertas:[ruim,boa],ativa:1}); await espera(1500); saida.pagina=viva()&&!!document.querySelector('.ProseMirror');
      const v=D.vistasDe(boa)[0].vista; v.dispatch(v.state.tr.insertText(' E SALVA',v.state.doc.content.size-1)); saida.salvou=await A.gravarTudo();
      A.mudarEstudo({abertas:[boa],ativa:0}); notas.menus.mudar({versoes:ruim}); await espera(500); notas.menus.mudar({versoes:null,captura:true}); await espera(400); saida.menus=viva()&&!!document.querySelector('.captura'); notas.menus.mudar({captura:false});
      return {saida,semCor}`,
    );
    afirmar(
      Object.values(r.saida).every(Boolean),
      "um item que não dá para desenhar não tira o resto da tela, e o texto continua a ser salvo",
      r,
    );
    n.erros.length = 0;
  },
  async hifenSemPista(n) {
    const id = await importarPdf(n, pdf(["Os acor-", "des"]));
    const r = await n.ev(
      `const {juntarLinhas:j}=notas.pdf ?? {}; if(!j) return null; const v=new Set(['os','acor','des']); return [j('Os acor-','des',v), j('uma clas-','se',new Set()), j('a mal-','dade',new Set()), j('na segunda-','feira',new Set()), j('o sub-','solo',new Set()), j('e trata-','se',new Set(['trata'])), j('é bem-','estar',new Set())]`,
    );
    afirmar(
      js(r) ===
        js([
          "Os acordes",
          "uma classe",
          "a maldade",
          "na segunda-feira",
          "o subsolo",
          "e trata-se",
          "é bem-estar",
        ]),
      "sem outra pista no PDF, o hífen é da quebra, menos onde a palavra o pede",
      { id, r },
    );
  },
  async contarDepoisDeFalhar(n) {
    const id = await importarPdf(n, pdf(["um"], 2));
    await n.ev(
      `${P} const de=nova('Resumo',{type:'paragraph'}); A.mudarEstudo({abertas:[de],ativa:0}); await espera(600); const v=D.vistasDe(de)[0].vista; v.focus(); v.dispatch(v.state.tr.setSelection(notas.TextSelection.atEnd(v.state.doc))); const f=window.fetch; window.__volta=()=>{window.fetch=f}; window.fetch=(u,o)=>/api.pdf/.test(String(u))?Promise.reject(new Error('caiu')):f(u,o); return 1`,
    );
    const opcoes = () =>
      n.ev(
        `return [...document.querySelectorAll('.sugestoes [role=option]')].map(x=>x.textContent)`,
      );
    await n.digitar("[[Livro#982");
    await dorme(700);
    const caida = await opcoes();
    await n.ev(`window.__volta(); return 1`);
    await dorme(2800);
    const depois = await opcoes();
    for (const _ of "982") await n.tecla("Backspace");
    await n.digitar("2");
    await dorme(500);
    const certa = await opcoes();
    afirmar(
      !caida.length && !depois.length && certa.length === 1,
      "depois de uma falha ao contar as páginas, conta de novo e só oferece a que existe",
      { id, caida, depois, certa },
    );
    n.erros.length = 0;
  },
  /** Com o arquivo recusado, o lote vai de novo sem ele. Nesse meio-tempo a nota pode ter perdido um trecho para outra. */
  async extrairDuranteAVoltaDoLote(n, s) {
    const id = await n.ev(
      `${P} const id=nova('Origem',p('TRECHO QUE SAI'),p('resto')); await A.gravarTudo(); window.__o=id; return id`,
    );
    await n.ev(
      `const f=window.fetch, falha=(c)=>new Response('{}',{status:c}); window.__lotes=0;
      window.fetch=async(u,o)=>{ const c=String(u); if(c.startsWith('/api/midia/')) return falha(500); if(c!=='/api/lote') return f(u,o); window.__lotes++;
        if(window.__lotes===1){ const A=notas.acervo; const x=A.criar('nota','Extraída',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Extraída'}]},{type:'paragraph',content:[{type:'text',text:'TRECHO QUE SAI'}]}]}); notas.documentos.mudarPorFora(window.__o,tr=>{ const a=tr.doc.child(0).nodeSize; tr.delete(a,a+tr.doc.child(1).nodeSize) }); return falha(412) }
        return window.__lotes===2 ? f(u,o) : new Promise(()=>{}) };
      const A=notas.acervo; A.importarArquivo(new File([new Uint8Array(50)],'a.pdf',{type:'application/pdf'})); A.alterar(window.__o,{conteudo:{...A.itens.get(window.__o).conteudo}}); void A.gravarTudo(); await new Promise(r=>setTimeout(r,900)); return 1`,
    );
    afirmar(
      (await n.ev(`return window.__lotes`)) >= 2 &&
        noDisco(s).some((x) => x.includes("TRECHO QUE SAI")),
      "o trecho continua no disco, na nota de onde saiu ou na outra",
      js(s.item(id)),
    );
    n.erros.length = 0;
  },
});
