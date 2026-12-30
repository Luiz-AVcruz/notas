// Vídeo do YouTube na nota e na janela pequena. Precisa de internet. É o primeiro vídeo que o YouTube recebeu, de 19 segundos.
import { afirmar, dorme, rodar } from "./comum.mjs";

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

await rodar({
  async doYouTube(n) {
    const colar = (texto) =>
        n.ev(
          `const ed=notas.foco.ler().editor, d=new DataTransfer(); d.setData('text/plain',${JSON.stringify(texto)}); ed.vista.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); return 1`,
        ),
      onde = () =>
        n.ev(
          `const f=document.querySelector('iframe[title=YouTube]'); return f && (f.closest('.video-flutuante')?'canto':f.closest('.video')?'nota':'fora')`,
        );
    await notaNova(n, "Links");
    await colar(
      "https://www.youtube.com/watch?v=jNQXAC9IVRw&list=RDjNQXAC9IVRw",
    );
    await dorme(4500);
    const item = await n.ev(
      `const i=[...notas.acervo.itens.values()].find(i=>i.tipo==='video'); return i && {titulo:i.titulo, d:i.conteudo.duracao}`,
    );
    afirmar(
      (await onde()) === "nota" && /zoo/i.test(item?.titulo) && item.d > 15,
      "o endereço do YouTube colado numa linha vira o vídeo, com nome e duração",
      item,
    );
    await n.foto(`fotos/youtube-${n.motor}.png`);
    const b = await n.caixa(".controles-do-video .tocar");
    await n.clicar(b.cx, b.cy);
    await dorme(4000);
    const a = await S(n);
    await dorme(1000);
    const depois = await S(n);
    afirmar(
      a.tocando && depois.pos - a.pos > 0.7 && depois.pos - a.pos < 1.4,
      "toca pelo botão, e o tempo acompanha",
      [a.pos, depois.pos],
    );
    await n.ev(
      `notas.som.irAoInstante([...notas.acervo.itens.values()].find(i=>i.tipo==='video').id, 10); return 1`,
    );
    await dorme(1500);
    const la = await S(n);
    afirmar(la.pos > 9.5 && la.pos < 13, "vai ao segundo pedido", la.pos);
    await n.tecla("Alt+t");
    await dorme(700);
    afirmar(!(await S(n)).tocando, "Alt+T pausa");
    await n.foto(`fotos/youtube-tocou-${n.motor}.png`);
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      /youtube/.test(await n.doc()) && !(await onde()),
      "desfazer uma vez volta ao link",
      await n.doc(),
    );
  },
  async linkDoYouTube(n) {
    await notaNova(n, "No meio do texto");
    await n.digitar("Ver ");
    await n.ev(
      `const ed=notas.foco.ler().editor, d=new DataTransfer(); d.setData('text/plain','https://youtu.be/jNQXAC9IVRw?si=x'); ed.vista.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); return 1`,
    );
    await dorme(300);
    afirmar(
      !(await n.ev(`return !!document.querySelector('.video')`)),
      "no meio de um texto, continua link",
    );
    await n.ev(
      `const a=document.querySelector('.area a[href*=youtu]'), r=a.getBoundingClientRect(); window.__abriu=0; window.open=()=>{window.__abriu++}; const ed=notas.foco.ler().editor; const c={clientX:r.x+20,clientY:r.y+8,ctrlKey:true,bubbles:true,cancelable:true,button:0,detail:1}; for (const t of ['mousedown','mouseup','click']) a.dispatchEvent(new MouseEvent(t,c)); return 1`,
    );
    await dorme(4500);
    const s = await S(n),
      canto = await n.ev(
        `const f=document.querySelector('.video-flutuante:not([hidden]) iframe'); return {canto:!!f, fora:window.__abriu, nome:document.querySelector('.video-flutuante .nome').textContent}`,
      );
    afirmar(
      canto.canto && !canto.fora && s.tocando && s.pos > 0.3,
      "Ctrl+clique num link do YouTube toca na janela pequena, sem sair do Notas",
      { canto, pos: s.pos, tocando: s.tocando },
    );
    await n.foto(`fotos/youtube-canto-${n.motor}.png`);
    afirmar(
      !(await n.ev(
        `return [...document.querySelectorAll('.biblioteca li')].some(l=>/^Vídeos/.test(l.textContent)||/zoo/i.test(l.textContent))`,
      )),
      "e não entra na lista de vídeos",
    );
  },
  async youTubeEntreNotas(n) {
    await notaNova(n, "Aula do YouTube");
    await n.ev(
      `const ed=notas.foco.ler().editor, d=new DataTransfer(); d.setData('text/plain','https://youtu.be/jNQXAC9IVRw'); ed.vista.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); return 1`,
    );
    await dorme(4000);
    const t = await n.caixa(".video .tela");
    await n.cru?.("m", Math.round(t.cx), Math.round(t.cy));
    if (n.cru) {
      await n.cru("b", 1);
      await n.cru("b", 0);
    } else await n.clicar(t.cx, t.cy);
    await dorme(4000);
    const a = await S(n);
    afirmar(
      a.tocando && a.pos > 0.5,
      "clicar na imagem toca, e o Notas acompanha",
      a,
    );
    await n.ev(
      `[...document.querySelectorAll('.biblioteca li')].find(l=>l.firstChild.textContent==='Filtros').firstChild.click(); return 1`,
    );
    await dorme(4000);
    const b = await S(n);
    afirmar(
      b.tocando &&
        b.pos > a.pos &&
        (await n.ev(
          `return !!document.querySelector('.video-flutuante:not([hidden]) iframe')`,
        )),
      "em outra nota, continua no canto, de onde estava",
      [a.pos, b.pos],
    );
    await n.ev(
      `document.querySelector('.video-flutuante button[title]').click(); return 1`,
    );
    await dorme(500);
    afirmar(
      !(await S(n)).tocando &&
        (await n.ev(`return !document.querySelector('iframe[title=YouTube]')`)),
      "fechar a janela pequena para o vídeo",
    );
  },
});
