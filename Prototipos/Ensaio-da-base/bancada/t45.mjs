// Bloco interativo: criar, editar com o resultado ao lado, pedir a uma LLM, altura, cores, desfazer, isolamento e código que não termina.
import http from "node:http";
import { abrirNota, afirmar, dorme, escala, noFim, rodar } from "./comum.mjs";
/** Um servidor de fora, para ver se algo do bloco chega à rede. */
async function vigia() {
  const vistos = [],
    s = http.createServer((q, r) => {
      vistos.push(q.url);
      r.setHeader("access-control-allow-origin", "*");
      r.end("x");
    });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${s.address().port}`,
    vistos,
    fim: () => s.close(),
  };
}
const NOTA = "lfo",
  js = JSON.stringify;
const por = async (n, codigo, attrs = {}) => {
  await abrirNota(n, NOTA);
  await noFim(n);
  await n.ev(
    `window.__ditos=[]; if(!window.__ouve){window.__ouve=1; addEventListener('message',e=>{if(e.data?.dito!==undefined) __ditos.push(e.data.dito)})}; const ed=notas.foco.ler().editor; ed.inserirBloco(ed.vista.state.schema.nodes.interativo.create({codigo:${js(codigo)},...${js(attrs)}})); await new Promise(r=>setTimeout(r,900)); document.querySelector('.interativo').scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,500))`,
  );
};
const ditos = (n) => n.ev("return __ditos"),
  dizer = (x) =>
    `<script>const dizer=(x)=>parent.parent.postMessage({dito:x},'*');${x}</script>`;
const bloco = (n) =>
  n.ev(
    `const v=notas.foco.ler().editor?.vista ?? [...notas.paginas][0].raiz.vista; let a=null; notas.documentos.notaAberta(${js(NOTA)}).mestre.doc.descendants(x=>{if(x.type.name==='interativo') a={...x.attrs}}); return a`,
  );
const colar = (n, seletor, texto) =>
  n.ev(
    `const c=document.querySelector(${js(seletor)}), d=new DataTransfer(); d.setData('text/plain',${js(texto)}); c.focus(); c.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,1500)); return c.value`,
  );
await rodar({
  async editar(n) {
    await abrirNota(n, NOTA);
    await noFim(n);
    await n.digitar("/interativ");
    await dorme(200);
    await n.tecla("Enter");
    await dorme(400);
    afirmar(
      await n.ev(`return document.activeElement.id==='oficina-pedido'`),
      "/interativo abre o código, já no campo do pedido",
    );
    await n.digitar("como a fase muda");
    await n.ev(
      `navigator.clipboard.writeText=async(x)=>{window.__copiado=x}; [...document.querySelectorAll('.oficina button')].find(b=>b.textContent==='Copiar prompt').click(); await new Promise(r=>setTimeout(r,200))`,
    );
    let p = await n.ev("return window.__copiado");
    afirmar(
      /como a fase muda/.test(p) &&
        /Texto da nota:\n"""\n\S/.test(p) &&
        /--destaque/.test(p) &&
        !/Código atual/.test(p),
      "o pedido leva a pergunta, o texto da nota e as regras",
      p,
    );
    await n.ev(
      `document.querySelector('.oficina-pedido input').click(); await new Promise(r=>setTimeout(r,100)); [...document.querySelectorAll('.oficina button')].find(b=>b.textContent==='Copiar prompt').click(); await new Promise(r=>setTimeout(r,150))`,
    );
    p = await n.ev("return window.__copiado");
    afirmar(!/Texto da nota/.test(p), "sem marcar, o texto da nota não vai");
    const v = await colar(
      n,
      "#oficina-campo",
      'Aqui está:\n\n```css\nx\n```\n\n```html\n<!doctype html>\n<title>Fase &amp; tempo</title>\n<div style="height:210px">oi</div>\n```\n\nEspero que ajude!',
    );
    afirmar(
      v.startsWith("<!doctype html>") && v.endsWith("</div>"),
      "da resposta colada, fica só o código",
      v,
    );
    const h = await n.ev(
      `return document.querySelector('.oficina-palco iframe')?.offsetHeight`,
    );
    afirmar(h === 210, "o resultado aparece ao lado, na altura do conteúdo", h);
    await n.foto(`fotos/interativo-oficina-${n.motor}.png`);
    afirmar(
      (await bloco(n))?.codigo === v,
      "e o código já está guardado na nota",
    );
    await n.tecla("Escape");
    await dorme(900);
    const b = await bloco(n);
    afirmar(
      !(await n.ev(`return !!document.querySelector('.oficina')`)) &&
        b.altura === 210,
      "Esc volta à nota, com a altura guardada",
      b,
    );
    afirmar(
      /interativo/.test(
        await n.ev(
          `return notas.exportar.paraMarkdown(notas.documentos.notaAberta(${js(NOTA)}).mestre.doc.toJSON()).includes('\`\`\`\`html\\n<!doctype')?'interativo':'não'`,
        ),
      ),
      "em Markdown, sai como código",
    );
    await n.recarregarPronto();
    await dorme(500);
    await n.ev(
      `document.querySelector('.interativo').scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,900))`,
    );
    afirmar(
      (await n.ev(
        `return document.querySelector('.interativo iframe')?.offsetHeight`,
      )) === 210,
      "abre de novo do mesmo tamanho",
    );
  },
  async desfazer(n) {
    await abrirNota(n, NOTA);
    await noFim(n);
    await n.digitar("fim");
    await dorme(700);
    const antes = await n.doc();
    await n.tecla("Enter");
    await n.digitar("/interativ");
    await dorme(200);
    await n.tecla("Enter");
    await dorme(300);
    await n.ev(
      `[...document.querySelectorAll('.oficina button')].find(b=>b.textContent==='Usar exemplo').click(); await new Promise(r=>setTimeout(r,1800))`,
    );
    await n.foto(`fotos/interativo-exemplo-${n.motor}.png`);
    afirmar(
      !(await n.ev(
        `return document.querySelector('.oficina .aviso-do-bloco')?.textContent`,
      )),
      "o exemplo roda sem erro",
    );
    await n.ev(`document.querySelector('#oficina-campo').focus()`);
    await n.tecla("Control+Enter");
    await dorme(1500);
    await n.foto(`fotos/interativo-nota-${n.motor}.png`);
    await n.tecla("Control+z");
    await dorme(300);
    const um = await bloco(n);
    afirmar(
      !um?.codigo,
      "um Ctrl+Z desfaz o código inteiro",
      um?.codigo?.length,
    );
    for (let i = 0; i < 4 && (await n.doc()) !== antes; i++) {
      await n.tecla("Control+z");
      await dorme(150);
    }
    afirmar((await n.doc()) === antes, "e mais alguns voltam ao que era");
  },
  async isolamento(n, s) {
    const v = await vigia(),
      casa = s.url,
      F = v.url;
    await por(
      n,
      `<p>x</p>${dizer(`const r={};r.pai='barrado';for(const w of [parent,parent.parent,top])try{r.pai=w.document.title}catch{}try{localStorage.x=1;r.guarda='abriu'}catch{r.guarda='barrado'}try{r.biscoito=document.cookie+'!'}catch{r.biscoito='barrado'}r.casca=typeof __TAURI_INTERNALS__;r.origem=origin;try{webkit.messageHandlers.ipc.postMessage(JSON.stringify({cmd:'plugin:window|destroy',callback:1,error:2,payload:{label:'notas'},options:{},__TAURI_INVOKE_KEY__:'x'}));r.ipc='mandou'}catch{r.ipc='sem'};dizer(r)`)}
      <link rel=stylesheet href="${F}/css"><link rel=prefetch href="${F}/prefetch"><img src="${F}/img"><script src="${F}/js"></script><iframe src="${F}/frame"></iframe><style>p{background:url(${F}/bg)}</style><form action="${F}/form"><button id=b></button></form>
      <script>const t=(f)=>{try{const x=f();x?.catch?.(()=>{})}catch{}};t(()=>fetch('${F}/fetch',{mode:'no-cors'}));t(()=>fetch('${casa}api/acervo',{mode:'no-cors'}));t(()=>navigator.sendBeacon('${F}/beacon'));t(()=>new WebSocket('${F.replace("http", "ws")}/ws'));t(()=>window.open('${F}/open'));t(()=>import('${F}/imp'));t(()=>b.click());t(()=>{top.location='${F}/top'})</script>`,
    );
    const [r] = await ditos(n);
    afirmar(
      r?.pai === "barrado" &&
        r.guarda === "barrado" &&
        ["barrado", "!"].includes(r.biscoito) &&
        r.origem === "null" &&
        r.casca === "undefined",
      "não alcança a página, o que ela guarda nem a janela",
      r,
    );
    afirmar(await n.ev("return 1"), "e não consegue fechar a janela");
    afirmar(
      /sem internet/.test(
        await n.ev(
          `return document.querySelector('.interativo .aviso-do-bloco').textContent`,
        ),
      ),
      "avisa o que foi barrado",
    );
    for (const h of Object.values({
      endereço: `<script>location='${F}/nav'</script>`,
      espera: `<meta http-equiv=refresh content="0;url=${F}/refresh">`,
      link: `<a href="${F}/link" id=a>x</a><script>a.click()</script>`,
      casa: `<script>location='${casa}api/acervo'</script>`,
      dados: `<script>location='data:text/html,<img src=${F}/data>'</script>`,
    })) {
      await n.ev(
        `const ed=notas.foco.ler().editor??[...notas.paginas][0].raiz; let p; ed.vista.state.doc.descendants((x,q)=>{if(x.type.name==='interativo')p=q}); ed.vista.dispatch(ed.vista.state.tr.setNodeAttribute(p,'codigo',${js(h)})); await new Promise(r=>setTimeout(r,900))`,
      );
    }
    afirmar(
      !v.vistos.length,
      "nada chegou à rede, nem trocando o próprio endereço",
      v.vistos,
    );
    await n.ev(
      `await notas.acervo.gravarTudo?.(); await new Promise(r=>setTimeout(r,900))`,
    );
    afirmar(
      !(await n.ev(`return /outra janela/.test(document.body.innerText)`)),
      "e o Notas continua gravando",
    );
    v.fim();
    n.erros.splice(0);
  },
  // Precisa de internet. A página pode abrir o YouTube, por causa dos vídeos, e o bloco não.
  async semYouTube(n) {
    const Y =
        "https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?enablejsapi=1",
      respondeu = (janela) =>
        n.ev(
          `let sim=false; const ouvir=(e)=>{ if(/youtube/.test(e.origin)) sim=true }; addEventListener('message',ouvir); for(let i=0;i<14&&!sim;i++){ for(const w of ${janela}) w?.postMessage(JSON.stringify({event:'listening',id:1,channel:'widget'}),'*'); await new Promise(r=>setTimeout(r,250)) } removeEventListener('message',ouvir); return sim`,
        ),
      doBloco =
        "[document.querySelector('.interativo iframe').contentWindow,document.querySelector('.interativo iframe').contentWindow[0]]";
    for (const [nome, h] of Object.entries({
      "trocando o próprio endereço": `<script>location='${Y}'</script>`,
      "trocando o da moldura de fora": `<script>try{parent.location='${Y}'}catch{};try{parent.location.replace('${Y}')}catch{}</script>`,
      "numa moldura dele": `<iframe src="${Y}"></iframe>`,
      "por um link": `<a href="${Y}" target="_parent" id=a>x</a><script>a.click()</script>`,
    })) {
      await por(n, h);
      afirmar(
        !(await respondeu(doBloco)),
        `o bloco não abre o YouTube ${nome}`,
      );
      await n.recarregarPronto();
    }
    await n.ev(
      `const f=document.createElement('iframe'); f.id='controle'; f.src=${js(Y)}; document.body.append(f); return 1`,
    );
    afirmar(
      await respondeu("[document.querySelector('#controle').contentWindow]"),
      "e a página abre, então a conferência acima vale",
    );
    n.erros.splice(0);
  },
  async lacos(n) {
    await por(
      n,
      `<p>antes</p>${dizer(`dizer('comecou'); while(true){}`)}<p>depois</p>`,
    );
    await dorme(2600);
    afirmar(
      (await ditos(n))[0] === "comecou" &&
        /interrompido/.test(
          await n.ev(
            `return document.querySelector('.interativo .aviso-do-bloco').textContent`,
          ),
        ),
      "um laço sem fim é interrompido, e a página volta",
      await n.ev(`return document.querySelector('.interativo').innerText`),
    );
    // o que travou na abertura não abre sozinho de novo
    await n.ev(
      `await new Promise(r=>setTimeout(r,900)); localStorage.setItem('x','1')`,
    );
    afirmar(
      !(await n.ev(`return localStorage.getItem('notas:interativos-abrindo')`)),
      "depois de abrir, a marca sai",
    );
    const chave = await n.ev(
      `const s=${js(`<p>antes</p>${dizer(`dizer('comecou'); while(true){}`)}<p>depois</p>`)}; let h=5381; for(let i=0;i<s.length;i++) h=(h*33)^s.charCodeAt(i); return s.length+':'+(h>>>0)`,
    );
    await dorme(500);
    await n.ev(
      `addEventListener('pagehide',()=>localStorage.setItem('notas:interativos-abrindo',JSON.stringify([${js(chave)}])))`,
    );
    await n.recarregarPronto();
    await n.ev(
      `document.querySelector('.interativo').scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,500))`,
    );
    const t = await n.ev(
      `return [document.querySelector('.interativo').innerText, !!document.querySelector('.interativo iframe')]`,
    );
    afirmar(
      /pode travar/.test(t[0]) && !t[1],
      "se o Notas fechou durante a abertura, o bloco espera um clique",
      t,
    );
    await n.ev(
      `document.querySelector('.interativo .aviso-do-bloco button').click(); await new Promise(r=>setTimeout(r,2800))`,
    );
    afirmar(
      await n.ev(`return !!document.querySelector('.interativo iframe')`),
      "e abre quando se pede",
    );
    n.erros.splice(0);
  },
  async uso(n) {
    await por(
      n,
      `<button id=b style="position:absolute;left:20px;top:20px;width:120px;height:40px">b</button><div id=d style="height:120px"></div>${dizer(`b.onclick=()=>{d.style.height='260px';dizer('clicou')};addEventListener('tema',()=>dizer(getComputedStyle(document.documentElement).backgroundColor))`)}`,
    );
    const alto = () =>
      n.ev(`return document.querySelector('.interativo').offsetHeight`);
    let c = await n.caixa(".interativo");
    afirmar(
      (await alto()) === 120,
      "a altura acompanha o conteúdo",
      await alto(),
    );
    await n.ev("__ditos.length=0");
    // no Chromium, o clique da bancada não entra na moldura, que fica em outro processo
    if (n.motor === "webkit") {
      await n.cru("m", Math.round(c.x + 60), Math.round(c.y + 40));
      await dorme(150);
      await n.cru("b", 1);
      await n.cru("b", 0);
      await dorme(500);
      afirmar(
        (await ditos(n)).includes("clicou") && (await alto()) === 260,
        "um botão do bloco recebe o clique, e a altura muda com ele",
        [await ditos(n), await alto()],
      );
      const antes = await n.ev(
        `const a=document.querySelector('.area'); a.style.paddingTop='400px'; a.scrollTop+=400; return a.scrollTop`,
      );
      await n.cru("r", -3);
      await dorme(500);
      afirmar(
        (await n.ev(`return document.querySelector('.area').scrollTop`)) <
          antes,
        "a roda em cima do bloco rola a nota",
        antes,
      );
      await n.cru("t", "Escape");
      await dorme(300);
      afirmar(
        await n.ev(
          `return document.activeElement.classList.contains('ProseMirror')`,
        ),
        "Esc devolve o teclado à nota",
      );
    }
    await n.ev(
      `[...document.querySelectorAll('button')].find(b=>/Usar tema escuro/.test(b.title||b.getAttribute('aria-label')||''))?.click() ?? (document.documentElement.dataset.tema='escuro', notas.preferencias.mudar({})); await new Promise(r=>setTimeout(r,500))`,
    );
    const d = await ditos(n);
    afirmar(
      new Set(d.filter((x) => /^rgb/.test(x))).size >= 1,
      "as cores mudam com o tema",
      d,
    );
    await n.ev(
      `notas.ferramentaAtiva.mudar({ferramenta:'caneta'}); await new Promise(r=>setTimeout(r,150))`,
    );
    c = await n.caixa(".interativo");
    await n.riscar([
      [c.x + 60, c.y + 60],
      [c.x + 120, c.y + 90],
      [c.x + 180, c.y + 60],
    ]);
    await dorme(200);
    afirmar(
      (await bloco(n)).tracos?.length === 1,
      "com a caneta, risca por cima do bloco",
      (await bloco(n)).tracos,
    );
    await n.ev(
      `notas.ferramentaAtiva.mudar({ferramenta:'escrever'}); await new Promise(r=>setTimeout(r,150))`,
    );
    const a = await n.caixa(".interativo .alca-altura");
    const sobe = n.motor === "webkit" ? 120 : 50;
    await n.riscar([
      [a.cx, a.cy],
      [a.cx, a.cy - sobe / 2],
      [a.cx, a.cy - sobe],
    ]);
    await dorme(300);
    const b = await bloco(n);
    afirmar(
      b.fixa &&
        b.altura ===
          (n.motor === "webkit" ? 260 : 120) -
            Math.round((n.motor === "webkit" ? 120 : 50) / (await escala(n))),
      "puxar a borda para dentro do bloco fixa a altura",
      b,
    );
  },
  async erros(n) {
    const texto = () =>
      n.ev(
        `return document.querySelector('.interativo .aviso-do-bloco').textContent`,
      );
    await por(
      n,
      '<!doctype html>\n<p id=p>x</p>\n<script defer>\n  const a = 1\n  p.textContent = "certo" + a\n</script>\n<script>\n  let b = a\n  naoExiste(b)\n</script>',
    );
    afirmar(
      /naoExiste/.test(await texto()) && /linha 9/.test(await texto()),
      "um erro diz o motivo e a linha do código",
      await texto(),
    );
    await n.ev(
      `const v=notas.foco.ler().editor.vista; let p; v.state.doc.descendants((x,q)=>{if(x.type.name==='interativo')p=q}); v.dispatch(v.state.tr.setNodeAttribute(p,'codigo','<script>let a = ;</'+'script>')); await new Promise(r=>setTimeout(r,900))`,
    );
    afirmar(
      /linha 1/.test(await texto()),
      "um erro de escrita também",
      await texto(),
    );
    n.erros.splice(0);
  },
  async cresce(n) {
    await por(n, `<style>div{height:100vh;padding:20px}</style><div>x</div>`);
    // Num computador ocupado, cada passo demora. O que importa é parar.
    const alturas = [];
    for (
      let k = 0;
      k < 20 && !(k > 2 && new Set(alturas.slice(-3)).size === 1);
      k++
    ) {
      await dorme(500);
      alturas.push((await n.caixa(".interativo")).h);
    }
    afirmar(
      new Set(alturas.slice(-3)).size === 1 && alturas.at(-1) < 1000,
      "um conteúdo de 100vh não cresce sem parar",
      alturas,
    );
  },
});
