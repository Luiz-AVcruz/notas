// Vídeo dentro da nota. O arquivo é gerado aqui, e a janela de escolher arquivos é trocada por um roteiro que devolve o caminho.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afirmar, dorme, rodar } from "./comum.mjs";

const BASE = path.join(os.homedir(), ".cache/notas-ensaio/tmp");
fs.mkdirSync(BASE, { recursive: true });
const PASTA = fs.mkdtempSync(path.join(BASE, "videos-")),
  AULA = path.join(PASTA, "Curso", "Aula de apoio.mp4"),
  PEDIDO = path.join(PASTA, "escolhido");
process.on("exit", () => fs.rmSync(PASTA, { recursive: true, force: true }));
fs.mkdirSync(path.dirname(AULA));
const gerado = spawnSync(
  "ffmpeg",
  `-v error -f lavfi -i testsrc2=size=640x360:rate=25:duration=40 -f lavfi -i sine=frequency=440:duration=40 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -g 50 -c:a aac -movflags +faststart`
    .split(" ")
    .concat(AULA),
);
if (gerado.status) throw Error(String(gerado.stderr));
fs.writeFileSync(
  AULA.replace(".mp4", ".srt"),
  "1\n00:00:01,000 --> 00:00:04,000\nHoje vamos falar de apoio\n\n2\n00:00:05,000 --> 00:00:09,500\n<i>Solte o ar</i> devagar\n\n3\n00:00:20,000 --> 00:00:26,000\nAgora o agudo sustentado\n",
);
fs.writeFileSync(path.join(PASTA, "zenity"), `#!/bin/sh\ncat "${PEDIDO}"\n`, {
  mode: 0o755,
});
process.env.PATH = `${PASTA}:${process.env.PATH}`;

const notaNova = async (n, titulo) => {
  await n.tecla("Control+n");
  await dorme(450);
  await n.digitar(titulo);
  await n.tecla("Enter");
  await dorme(150);
  // As outras páginas do exemplo saem da frente, para a única à vista ser esta.
  await n.ev(
    `for (const p of [...document.querySelectorAll('.painel')].slice(0,-1)) p.querySelector('.fechar')?.click(); await new Promise(r=>setTimeout(r,150)); return 1`,
  );
};
const S = (n) =>
  n.ev(
    `const s=notas.som.som.ler(); return {...s, pos: s.audio?notas.som.posicao(s.audio):null}`,
  );
const V = (n) =>
  n.ev(
    `const v=document.querySelector('video'); return v ? {t:v.currentTime, para:v.paused, d:v.duration, onde:v.closest('.video-flutuante')?'canto':v.closest('.video')?'nota':'fora', w:v.videoWidth, e:v.error?.message??null} : null`,
  );
async function comVideo(n, titulo = "Aula 1") {
  await notaNova(n, titulo);
  fs.writeFileSync(PEDIDO, AULA + "\n");
  await n.digitar("/vídeo");
  await dorme(250);
  await n.tecla("Enter");
  await dorme(1500);
}

if (process.env.NUCLEO === "rust") {
  // Escolher, tocar e ler a legenda de um arquivo do computador é do servidor.ts. O ensaio em Rust não tem essas rotas.
  console.log("o núcleo em Rust não toca vídeo do computador\n0/0");
  process.exit(0);
}
await rodar({
  async vizinhoDeMesmoNome(n, s) {
    const um = path.join(PASTA, "Um"),
      dois = path.join(PASTA, "Dois"),
      LEGENDA = AULA.replace(".mp4", ".srt");
    for (const p of [um, dois]) fs.mkdirSync(p);
    for (const k of ["01", "02", "03"]) fs.copyFileSync(AULA, `${um}/${k}.mp4`);
    for (const k of ["02", "03"]) fs.copyFileSync(LEGENDA, `${um}/${k}.srt`);
    await notaNova(n, "Curso");
    fs.writeFileSync(
      PEDIDO,
      ["01", "02", "03"].map((k) => `${um}/${k}.mp4\n`).join(""),
    );
    await n.digitar("/vídeo");
    await dorme(250);
    await n.tecla("Enter");
    await dorme(1800);
    await n.ev(`return notas.acervo.gravarTudo()`);
    // O 01 e o 03 vão para outra pasta, onde já há um 02 que é outro vídeo.
    for (const a of ["01.mp4", "03.mp4", "03.srt"])
      fs.renameSync(`${um}/${a}`, `${dois}/${a}`);
    fs.renameSync(`${um}/02.mp4`, `${PASTA}/02.mp4`);
    fs.copyFileSync(AULA, `${dois}/02.mp4`);
    await n.recarregarPronto();
    await dorme(1800);
    fs.writeFileSync(PEDIDO, `${dois}/01.mp4\n`);
    await n.ev(
      `document.querySelector('.sem-video button').click(); await new Promise(r=>setTimeout(r,1800)); return notas.acervo.gravarTudo()`,
    );
    const ler = () =>
        n.ev(
          `return Object.fromEntries([...notas.acervo.itens.values()].filter(i=>i.tipo==='video').map(i=>[i.titulo,i.conteudo.caminho.split('/').at(-2)]))`,
        ),
      r = await ler();
    afirmar(
      r["01"] === "Dois" && r["02"] === "Um" && r["03"] === "Dois",
      "localizar leva só o vizinho com a mesma legenda",
      r,
    );
  },
  async escolherETocar(n, s) {
    await comVideo(n);
    let v = await V(n);
    afirmar(
      v && v.w === 640 && Math.abs(v.d - 40) < 0.3 && !v.e,
      "o vídeo escolhido abre na nota",
      v,
    );
    const item = await n.ev(
      `return [...notas.acervo.itens.values()].find(i=>i.tipo==='video')`,
    );
    afirmar(
      item.titulo === "Aula de apoio" && item.conteudo.caminho === AULA,
      "guarda o nome e o caminho original",
      item,
    );
    afirmar(
      item.conteudo.falas?.length === 3 &&
        item.conteudo.falas[1][2] === "Solte o ar devagar",
      "a legenda ao lado do arquivo entra junto, sem as marcações",
      item.conteudo.falas,
    );
    afirmar(
      !fs.readdirSync(path.join(s.dados, "midia")).some((x) => /mp4/.test(x)),
      "o vídeo não é copiado para o acervo",
    );
    await n.foto(`fotos/video-${n.motor}.png`);
    const b = await n.caixa(".controles-do-video .tocar");
    await n.clicar(b.cx, b.cy);
    await dorme(1700);
    v = await V(n);
    const e = await S(n);
    afirmar(!v.para && v.t > 0.7 && e.tocando, "toca no botão", { v, e });
    afirmar(
      (await n.ev(
        `return document.querySelector('.legenda-na-tela')?.textContent`,
      )) === "Hoje vamos falar de apoio",
      "a legenda aparece na imagem",
    );
    await n.tecla("Alt+t");
    await dorme(250);
    v = await V(n);
    afirmar(v.para && !(await S(n)).tocando, "Alt+T pausa", v);
    const faixa = await n.caixa(".controles-do-video .onda");
    await n.clicar(faixa.x + faixa.w / 2, faixa.cy);
    await dorme(400);
    v = await V(n);
    afirmar(
      Math.abs(v.t - 20) < 0.4,
      "clicar na faixa vai ao ponto com o vídeo parado",
      v,
    );
    await n.tecla("Alt+t");
    await dorme(500);
    await n.clicar(faixa.x + faixa.w / 4, faixa.cy);
    await dorme(500);
    v = await V(n);
    afirmar(!v.para && v.t > 9.8 && v.t < 12, "e sem parar de tocar", v);
    await n.tecla("Alt+r");
    await dorme(100);
    afirmar((await V(n)).t < v.t - 1.5, "Alt+R volta 3 segundos");
    await n.ev(`notas.som.mudarVelocidade(0.5); return 1`);
    afirmar(
      (await n.ev(`return document.querySelector('video').playbackRate`)) ===
        0.5,
      "a velocidade vale na hora",
    );
    await n.tecla("Alt+t");
  },
  async repetirTrecho(n) {
    await comVideo(n);
    const faixa = await n.caixa(".controles-do-video .onda");
    await n.mover(faixa.x + faixa.w * 0.25, faixa.cy);
    await n.apertar();
    await n.mover(faixa.x + faixa.w * 0.26, faixa.cy);
    await n.mover(faixa.x + faixa.w * 0.275, faixa.cy);
    await n.largar();
    await dorme(200);
    const { laco } = await S(n);
    afirmar(
      laco && Math.abs(laco[0] - 10) < 0.3 && Math.abs(laco[1] - 11) < 0.3,
      "arrastar na faixa escolhe o trecho",
      laco,
    );
    await n.tecla("Alt+t");
    let maior = 0,
      voltou = false,
      antes = 0;
    for (let i = 0; i < 24; i++) {
      await dorme(110);
      const { t } = await V(n);
      if (t < antes - 0.3) voltou = true;
      maior = Math.max(maior, t);
      antes = t;
    }
    afirmar(voltou && maior < laco[1] + 0.35, "o trecho repete", {
      voltou,
      maior,
    });
    await n.tecla("Alt+t");
  },
  async marcarEBuscar(n) {
    await comVideo(n);
    await n.digitar("Ideia principal");
    await n.ev(
      `const v=[...notas.acervo.itens.values()].find(i=>i.tipo==='video'); notas.som.irAoInstante(v.id, 20); return 1`,
    );
    await dorme(300);
    await n.tecla("Control+j");
    await dorme(300);
    afirmar(
      /momento:20[^}]*/.test(await n.doc()),
      "Ctrl+J marca o segundo do vídeo no texto",
      await n.doc(),
    );
    afirmar(
      await n.ev(
        `return !!document.querySelector('.controles-do-video .marca-na-onda')`,
      ),
      "a marca aparece na faixa",
    );
    await n.ev(
      `notas.som.irAoInstante(notas.som.som.ler().audio, 3); return 1`,
    );
    const etq = await n.caixa(".etiqueta");
    await n.clicar(etq.cx, etq.cy);
    // Com a máquina ocupada, o vídeo demora a sair do lugar.
    let v;
    for (let i = 0; i < 20; i++) {
      await dorme(250);
      v = await V(n);
      if (!v.para) break;
    }
    afirmar(!v.para && v.t >= 19.9 && v.t < 22, "clicar na marca toca dali", v);
    await n.tecla("Alt+t");
    const b = await n.caixa('[aria-label="Transcrição"]');
    await n.clicar(b.cx, b.cy);
    await dorme(200);
    const fala = await n.caixa(".transcricao button:nth-child(2)");
    await n.clicar(fala.cx, fala.cy);
    await dorme(400);
    v = await V(n);
    afirmar(Math.abs(v.t - 5) < 0.2, "clicar numa fala vai a ela", v);
    await n.foto(`fotos/video-transcricao-${n.motor}.png`);
    await n.tecla("Control+k");
    await dorme(300);
    await n.digitar("agudo sustentado");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(600);
    v = await V(n);
    afirmar(
      Math.abs(v.t - 20) < 0.2,
      "a busca acha a fala e abre no segundo dela",
      v,
    );
  },
  async cantoDaJanela(n) {
    await comVideo(n);
    for (let i = 0; i < 45; i++) await n.tecla("Enter");
    await n.ev(
      `document.querySelector('.area').scrollTop=0; await new Promise(r=>setTimeout(r,300)); const v=[...notas.acervo.itens.values()].find(i=>i.tipo==='video'); notas.som.tocar(v.id); await new Promise(r=>setTimeout(r,600)); return 1`,
    );
    const aqui = await V(n);
    afirmar(aqui.onde === "nota", "à vista, toca na nota", {
      ...aqui,
      rolagem: await n.ev(
        `const a=document.querySelector('.area'), v=document.querySelector('.video').getBoundingClientRect(); return [a.scrollTop,a.scrollHeight,a.clientHeight,v.top,v.bottom]`,
      ),
    });
    await n.ev(
      `const a=document.querySelector('.area'); a.scrollTop=a.scrollHeight; await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    const no = await V(n);
    afirmar(
      no.onde === "canto" && !no.para,
      "ao rolar, vai para o canto sem parar",
      no,
    );
    await n.foto(`fotos/video-canto-${n.motor}.png`);
    await notaNova(n, "Outra nota");
    await dorme(500);
    const la = await V(n);
    afirmar(
      la.onde === "canto" && !la.para && la.t > no.t,
      "continua ao abrir outra nota",
      la,
    );
    const nome = await n.caixa(".video-flutuante .nome");
    await n.clicar(nome.cx, nome.cy);
    await dorme(900);
    const volta = await V(n);
    afirmar(
      volta.onde === "nota" && !volta.para,
      "o nome leva de volta à nota",
      volta,
    );
    await n.ev(
      `const a=document.querySelector('.area'); a.scrollTop=a.scrollHeight; await new Promise(r=>setTimeout(r,500)); return 1`,
    );
    const x = await n.caixa('[aria-label="Fechar vídeo"]');
    await n.clicar(x.cx, x.cy);
    await dorme(250);
    afirmar(
      !(await S(n)).tocando &&
        (await n.ev(
          `return document.querySelector('.video-flutuante').hidden`,
        )),
      "fechar para o vídeo",
    );
  },
  async erroNoMeio(n) {
    await comVideo(n);
    const errar = () =>
        n.ev(
          `document.querySelector('video').dispatchEvent(new Event('error')); return 1`,
        ),
      /** Espera o vídeo tocar depois deste segundo. */
      passar = async (t) => {
        let v;
        for (let k = 0; k < 40 && !(v && !v.para && v.t > t); k++) {
          await dorme(150);
          v = await V(n);
        }
        return v;
      },
      b = await n.caixa(".controles-do-video .tocar");
    await n.ev(
      `notas.som.irAoInstante([...notas.acervo.itens.values()].find(i=>i.tipo==='video').id, 12); return 1`,
    );
    await n.clicar(b.cx, b.cy);
    await passar(12.5);
    await errar();
    await dorme(700);
    let v = await passar(13);
    afirmar(
      !v.para && v.t > 13 && v.t < 20 && (await S(n)).tocando,
      "depois de um erro, o vídeo volta sozinho de onde estava",
      v,
    );
    await errar();
    await dorme(900);
    const dito = await n.ev(
      `return document.querySelector('.sem-video')?.innerText`,
    );
    afirmar(
      /parou/.test(dito) && /Tentar de novo/.test(dito),
      "se o erro se repete, diz que o vídeo parou, sem culpar o formato",
      dito,
    );
    afirmar(!(await S(n)).tocando, "e não aparece como se tocasse");
    // O outro botão abriria um programa no computador.
    if (!/Tentar de novo/.test(dito)) return;
    const c = await n.caixa(".sem-video button");
    await n.clicar(c.cx, c.cy);
    v = await passar(13);
    afirmar(
      !v.para && v.t > 13 && v.t < 24 && (await S(n)).tocando,
      "tentar de novo toca de onde parou",
      v,
    );
  },
  async formatoQueNaoAbre(n) {
    await notaNova(n, "Outro formato");
    const falso = path.join(PASTA, "Falso.mp4");
    fs.writeFileSync(falso, "isto não é um vídeo\n".repeat(500));
    fs.writeFileSync(PEDIDO, falso + "\n");
    await n.digitar("/vídeo");
    await dorme(250);
    await n.tecla("Enter");
    await dorme(2200);
    const dito = await n.ev(
      `return document.querySelector('.sem-video')?.textContent`,
    );
    afirmar(
      dito?.includes("Este formato de vídeo não abre aqui."),
      "um arquivo que nunca abriu continua com o aviso do formato",
      dito,
    );
  },
  async mudouDeLugar(n) {
    await comVideo(n);
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    const novo = path.join(PASTA, "Curso novo");
    fs.renameSync(path.dirname(AULA), novo);
    try {
      await n.recarregar();
      await dorme(2200);
      afirmar(
        (
          await n.ev(`return document.querySelector('.sem-video')?.textContent`)
        )?.includes("O vídeo não está mais em"),
        "avisa que o vídeo mudou de lugar",
      );
      fs.writeFileSync(PEDIDO, path.join(novo, "Aula de apoio.mp4") + "\n");
      const b = await n.caixa(".sem-video button");
      await n.clicar(b.cx, b.cy);
      await dorme(1500);
      const v = await V(n);
      afirmar(v?.w === 640 && !v.e, "localizar traz o vídeo de volta", v);
    } finally {
      fs.renameSync(novo, path.dirname(AULA));
    }
  },
  async soltarOuColar(n) {
    await notaNova(n, "Soltos");
    const area = await n.caixa(".area");
    await n.ev(
      `window.__soltarArquivos([${JSON.stringify(AULA)}], ${area.cx}, ${area.y + 260}); return 1`,
    );
    await dorme(1300);
    afirmar(
      (await V(n))?.w === 640,
      "um vídeo solto na janela própria entra pelo caminho",
      await n.doc(),
    );
    await n.ev(
      `const ed=notas.foco.ler().editor, d=new DataTransfer(); d.setData('text/plain',${JSON.stringify("file://" + encodeURI(AULA))}); ed.vista.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); return 1`,
    );
    await dorme(900);
    afirmar(
      (await n.ev(
        `return [document.querySelectorAll('.video').length, [...notas.acervo.itens.values()].filter(i=>i.tipo==='video').length].join()`,
      )) === "2,1",
      "colar o caminho de um vídeo que já existe usa o mesmo item",
    );
  },
  async soltoForaDaNota(n) {
    await n.ev(`window.__soltarArquivos(['/tmp/x.mp4'], 100, 300); return 1`);
    await dorme(300);
    afirmar(
      await n.ev(
        `return /Solte o arquivo dentro/.test(document.body.textContent)`,
      ),
      "solto fora de uma nota, o arquivo não some em silêncio",
    );
  },
  async quadroDoVideo(n) {
    await comVideo(n);
    await n.ev(
      `const v=[...notas.acervo.itens.values()].find(i=>i.tipo==='video'); notas.som.irAoInstante(v.id, 12.4); return 1`,
    );
    await dorme(500);
    const m = await n.caixa(".controles-do-video");
    await n.ev(
      `document.elementFromPoint(${m.x + 3},${m.cy}).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:${m.x + 3},clientY:${m.cy}})); return 1`,
    );
    await dorme(250);
    await n.ev(
      `[...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent.startsWith('Inserir imagem deste')).click(); return 1`,
    );
    await dorme(900);
    const img = await n.ev(
      `const i=document.querySelector('.imagem img'); return i && {w:i.naturalWidth, e:document.querySelector('.etiqueta')?.dataset.rotulo}`,
    );
    afirmar(
      img?.w === 640 && img.e === "0:12,4",
      "a imagem do instante entra marcada com ele",
      img,
    );
  },
  async noQuadroLivre(n) {
    await comVideo(n);
    await n.ev(
      `const v=[...notas.acervo.itens.values()].find(i=>i.tipo==='video'); const q=notas.acervo.criar('quadro','Mapa',{elementos:[{id:'v1',type:'embeddable',link:'notas:'+v.id,x:0,y:0,width:400,height:262,angle:0,strokeColor:'transparent',backgroundColor:'transparent',fillStyle:'solid',strokeWidth:1,strokeStyle:'solid',roughness:0,opacity:100,groupIds:[],frameId:null,roundness:null,seed:1,version:1,versionNonce:1,isDeleted:false,boundElements:null,updated:1,locked:false}]}); await new Promise(r=>setTimeout(r,200)); [...document.querySelectorAll('.biblioteca li')].find(l=>l.firstChild.textContent==='Mapa').firstChild.dispatchEvent(new MouseEvent('auxclick',{button:1,bubbles:true})); return 1`,
    );
    await dorme(3000);
    const b = await n.caixa(".cartao-do-quadro .tocar");
    await n.clicar(b.cx, b.cy);
    await dorme(1500);
    const v = await n.ev(
      `const v=document.querySelector('.cartao-do-quadro video'); return v && {t:v.currentTime,para:v.paused,w:v.getBoundingClientRect().width}`,
    );
    afirmar(
      v && !v.para && v.t > 0.4 && v.w > 200,
      "o vídeo toca dentro do cartão do quadro",
      v,
    );
    afirmar(
      !(
        await n.ev(
          `return document.querySelector('.barras')?.textContent ?? ''`,
        )
      ).includes("Marcar"),
      "e não oferece marcar tempo, que só vale numa nota",
    );
    await n.foto(`fotos/video-no-quadro-${n.motor}.png`);
  },
  async controlesNoCanto(n) {
    await comVideo(n);
    await n.ev(
      `const v=[...notas.acervo.itens.values()].find(i=>i.tipo==='video'); notas.som.tocar(v.id); [...document.querySelectorAll('.biblioteca li')].find(l=>l.firstChild.textContent==='Filtros').firstChild.click(); return 1`,
    );
    await dorme(1500);
    afirmar(
      await n.ev(
        `return !document.querySelector('.barras .tocador') && !document.querySelector('.video-flutuante').hidden`,
      ),
      "o vídeo no canto é o único com controles",
    );
    const r = await n.caixa(".video-flutuante .trilho");
    await n.clicar(r.x + r.w / 2, r.cy);
    await dorme(300);
    const [pos, dur] = await n.ev(
      `const id=notas.som.som.ler().audio; return [notas.som.posicao(id), notas.som.duracaoDe(id)]`,
    );
    afirmar(
      pos > dur * 0.4 && pos < dur * 0.8,
      "clicar na faixa do canto vai ao ponto",
      [pos, dur],
    );
    await n.foto(`fotos/canto-${n.motor}.png`);
    afirmar(
      Math.abs(
        await n.ev(
          `notas.som.mudarVolume(0.5); await new Promise(r=>setTimeout(r,300)); const v=document.querySelector('.video-flutuante video').volume-0.25; notas.som.mudarVolume(1); return v`,
        ),
      ) < 0.001,
      "o volume vale para o vídeo",
    );
    const p = await n.ondeTexto("Um passa-baixas");
    await n.clicar(p.cx, p.cy);
    const m = await n.caixa(".video-flutuante .ligar");
    await n.clicar(m.cx, m.cy);
    await dorme(200);
    afirmar(
      await n.ev(
        `const ed=notas.foco.ler().editor; let tem=false; ed.vista.state.doc.descendants(x=>{ if (/"t":/.test(JSON.stringify([x.attrs, x.marks]))) tem=true }); return tem`,
      ),
      "e o botão dele marca o tempo na nota",
    );
  },
});
