// Defeitos da revisão de 29/12/2026: o que a busca deixava de fora, a busca num acervo grande e o áudio longo.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afirmar, dorme, rodar } from "./comum.mjs";

const MINUTOS = 11;
/** Um tom que cresce do silêncio ao máximo, em 16 bits. */
function wavLongo() {
  const taxa = 8000,
    n = taxa * 60 * MINUTOS,
    b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(taxa, 24);
  b.writeUInt32LE(taxa * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++)
    b.writeInt16LE(Math.round(Math.sin(i * 0.3) * 30000 * (i / n)), 44 + i * 2);
  return b;
}
async function comAudioLongo(n, s, ext, dados) {
  const agora = new Date().toISOString(),
    id = `longo${ext}`,
    arquivo = `longo${ext}.${ext}`,
    base = { criado: agora, alterado: agora },
    { id: espaco } = s.estudos()[0],
    itens = [],
    guardar = (i) => itens.push({ ...base, em: { [espaco]: "" }, ...i });
  fs.writeFileSync(path.join(s.dados, "midia", arquivo), dados);
  guardar({ id, tipo: "audio", titulo: "Aula longa", conteudo: { arquivo } });
  guardar({
    id: "aula",
    tipo: "nota",
    titulo: "Aula",
    conteudo: {
      type: "doc",
      content: [
        { type: "titulo", content: [{ type: "text", text: "Aula" }] },
        { type: "material", attrs: { id } },
        { type: "paragraph" },
      ],
    },
  });
  if (s.banco) {
    const { sessao } = await fetch(s.url + "api/acervo").then((r) => r.json());
    await fetch(s.url + "api/lote", {
      method: "PUT",
      headers: { "x-notas": String(sessao) },
      body: JSON.stringify({ itens }),
    });
  } else
    for (const i of itens)
      fs.writeFileSync(
        path.join(s.dados, "itens", `${i.id}.json`),
        JSON.stringify(i),
      );
  await n.recarregarPronto();
  await dorme(500);
  await n.ev(
    `window.abertos=[]; const d=BaseAudioContext.prototype.decodeAudioData; BaseAudioContext.prototype.decodeAudioData=function(...x){abertos.push(this.sampleRate); return d.apply(this,x)}; notas.acervo.mudarEstudo({abertas:['aula'],ativa:0}); return 1`,
  );
  let c;
  for (let k = 0; k < 40 && !c?.picos; k++) {
    await dorme(500);
    c = await n.ev(`return notas.acervo.itens.get('${id}').conteudo`);
  }
  return { id, c };
}
async function tocaBem(n, id) {
  const ler = () =>
    n.ev(
      `const S=notas.som; return {...S.som.ler(), t:S.posicao('${id}'), aviso:document.querySelector('.aviso')?.textContent}`,
    );
  await n.ev(`void notas.som.tocar('${id}'); return 1`);
  await dorme(1800);
  const a = await ler();
  afirmar(a.tocando && a.t > 0.3, "toca", a);
  await n.ev(`notas.som.irAoInstante('${id}',400); return 1`);
  await dorme(1500);
  const b = await ler();
  afirmar(b.tocando && b.t > 400 && b.t < 403, "vai para o meio dele", b);
  await n.ev(`notas.som.repetir('${id}',[500,500.6],true); return 1`);
  await dorme(2600);
  const c = await ler();
  afirmar(
    c.tocando && c.t >= 499.9 && c.t < 501.2,
    "repete um trecho escolhido",
    c,
  );
  await n.ev(`notas.som.pausar(); return 1`);
  const parado = (await ler()).t;
  await dorme(500);
  const d = await ler();
  afirmar(!d.tocando && d.t === parado, "pausa onde estava", d);
  await n.ev(
    `notas.som.repetir('${id}',null); void notas.som.tocar('audio-lento'); return 1`,
  );
  await dorme(700);
  const e = await ler();
  afirmar(
    e.audio === "audio-lento" && e.tocando,
    "e dá lugar a um áudio curto",
    e,
  );
}

await rodar({
  async buscaNoQueFaltava(n) {
    const r = await n.ev(
      `const A=notas.acervo, d=A.notaVazia('Com equação'); d.content.splice(1,0,{type:'equacao',attrs:{tex:'E = \\\\mathrm{zwquk}'}}); const id=A.criar('nota','Com equação',d).id; return [A.buscar('zwquk').map(x=>x.item.id).join()===id, A.buscar('zwquk')[0]?.trechos[0]?.pos]`,
    );
    afirmar(
      r[0] && r[1] === 13,
      "a busca acha o que está numa equação e leva até ela",
      r,
    );
    await n.ev(
      `const A=notas.acervo; for(let k=0;k<230;k++) A.criar('nota','Zfila '+k,A.notaVazia('Zfila '+k)); return 1`,
    );
    await n.tecla("Control+Shift+f");
    await dorme(300);
    await n.digitar("zfila");
    await dorme(500);
    const quantos = () =>
      n.ev(
        `return [document.querySelectorAll('.painel-de-busca section').length, document.querySelector('.painel-de-busca .mostrar-mais')?.textContent]`,
      );
    const antes = await quantos();
    await n.ev(
      `document.querySelector('.painel-de-busca .mostrar-mais').click(); await new Promise(r=>setTimeout(r,300)); return 1`,
    );
    const depois = await quantos();
    afirmar(
      antes[0] === 200 && /30/.test(antes[1]) && depois[0] === 230,
      "os resultados depois dos 200 primeiros também aparecem",
      [antes, depois],
    );
  },
  async acervoGrande(n) {
    await n.ev(
      `const A=notas.acervo, e=A.estudo().id, frase='A frequência de corte do filtro define o que passa, e a ressonância reforça o que está perto dela. '; for(let k=0;k<3000;k++){const d=A.notaVazia('Grande '+k); d.content=[d.content[0],...Array.from({length:30},(_,p)=>({type:'paragraph',content:[{type:'text',text:frase+k+' '+p}]}))]; const i={id:'g'+k,tipo:'nota',titulo:'Grande '+k,criado:'2026-01-01',alterado:'2026-01-01',conteudo:d,em:{[e]:'Pasta '+(k%40)}}; A.itens.set(i.id,i)} A.avisarLista(); return 1`,
    );
    await dorme(1500);
    await n.tecla("Control+k");
    await dorme(4000);
    const r = await n.ev(
      `const A=notas.acervo, medir=(q)=>{const t=performance.now(), n=A.buscar(q).length; return [Math.round(performance.now()-t), n]}; return [medir('frequência'), medir('ressonância corte'), medir('filtro')]`,
    );
    afirmar(
      r.every(([ms, achadas]) => ms < 250 && achadas >= 3000),
      "buscar em 3.000 notas não para a tela",
      r,
    );
    console.log("     ", JSON.stringify(r));
    await n.tecla("Escape");
    const cor = await n.ev(
      `const A=notas.acervo, t=performance.now(); let q=0; const o=new PerformanceObserver(l=>{for(const x of l.getEntries()) q=Math.max(q,x.duration)}); try{o.observe({entryTypes:['longtask']})}catch{} notas.menus.mudar({grafo:true}); await new Promise(r=>setTimeout(r,2500)); return [Math.round(q), !!document.querySelector('canvas')]`,
    );
    console.log("      maior espera ao abrir o grafo:", cor[0], "ms");
    afirmar(cor[0] < 1500, "nem abrir o grafo com elas", cor);
  },
  async wavLongo(n, s) {
    const { id, c } = await comAudioLongo(n, s, "wav", wavLongo());
    afirmar(
      Math.round(c.duracao) === MINUTOS * 60 && c.picos?.length === 480,
      "lê a duração e desenha a onda",
      { duracao: c.duracao, picos: c.picos?.length },
    );
    afirmar(
      c.picos[20] < 0.1 &&
        Math.abs(c.picos[240] - 0.5) < 0.05 &&
        c.picos[479] > 0.95,
      "a onda acompanha o som",
      [c.picos[20], c.picos[240], c.picos[479]],
    );
    await tocaBem(n, id);
    const abertos = await n.ev(`return window.abertos.length`);
    afirmar(
      abertos <= 1,
      "sem abrir o arquivo inteiro na memória",
      await n.ev(`return window.abertos`),
    );
  },
  async semDuracao(n, s) {
    // Como uma gravação do microfone: o arquivo não diz quanto dura.
    const dados = execFileSync(
      "ffmpeg",
      `-v error -f lavfi -i sine=440:duration=${MINUTOS * 60} -c:a libopus -b:a 160k -f webm -`.split(
        " ",
      ),
      { maxBuffer: 1 << 28 },
    );
    const { id, c } = await comAudioLongo(n, s, "webm", dados);
    afirmar(c.picos?.length === 480, "desenha a onda", c.duracao);
    console.log(
      "      duração lida:",
      c.duracao,
      await n.ev(`return window.abertos`),
    );
    await tocaBem(n, id);
    afirmar(
      await n.ev(
        `return window.abertos.every(x=>x===8000||x===undefined) || window.abertos.filter(x=>x!==8000).length<=1`,
      ),
      "sem abrir o arquivo inteiro na memória",
      await n.ev(`return window.abertos`),
    );
  },
  async midiaSolta(n) {
    const r = await n.ev(
      `const A=notas.acervo, c=document.createElement('canvas'); c.width=c.height=20; c.getContext('2d').fillRect(0,0,20,20); const b=await new Promise(r=>c.toBlob(r)), i=A.importarArquivo(new File([b],'quadrado.png',{type:'image/png'})), nome=i.conteudo.arquivo, antes=!!A.midiaLocal(nome), blob=A.enderecoDe(nome); await A.gravarTudo(); const url=A.enderecoDe(nome), img=new Image(); img.src=url; await img.decode(); return {antes, blob:blob.slice(0,5), depois:!!A.midiaLocal(nome), url, largura:img.naturalWidth}`,
    );
    afirmar(
      r.antes &&
        r.blob === "blob:" &&
        !r.depois &&
        r.url.startsWith("/api/midia/") &&
        r.largura === 20,
      "a imagem gravada sai da memória e passa a vir do disco",
      r,
    );
  },
});
