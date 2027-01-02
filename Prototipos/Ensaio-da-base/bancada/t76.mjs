// O que está por cima da página: mudar o zoom no meio de um gesto ou de uma edição, janelas abertas, comandos, atalhos e o painel direito.
import { afirmar, dorme, rodar } from "./comum.mjs";

const txt = (text) => ({ type: "text", text }),
  p = (...c) => ({ type: "paragraph", content: c });
const nota = (n, titulo, ...blocos) =>
  n.ev(
    `const i=notas.acervo.criar('nota',${JSON.stringify(titulo)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${JSON.stringify(titulo)}}]},...${JSON.stringify(blocos)}]}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); await new Promise(r=>setTimeout(r,600)); return i.id`,
  );
const zoom = (n, z) =>
  n.ev(
    `notas.preferencias.mudar({zoom:${z}}); await new Promise(r=>setTimeout(r,250)); return [...notas.paginas][0].escala`,
  );
const escala = (n) => n.ev("return [...notas.paginas][0].escala");
const texto = (n) =>
  n.ev("return [...notas.paginas][0].raiz.vista.state.doc.textContent");
const comando = async (n, q) => {
  await n.tecla("Control+k");
  await dorme(200);
  await n.digitar(q);
  await dorme(300);
};

await rodar({
  async zoomNoMeioDoGesto(n) {
    const celula = (t) => ({ type: "celula", content: [p(txt(t))] });
    await nota(n, "Compassos", p(txt("Um compasso de quatro tempos.")), {
      type: "tabela",
      content: [{ type: "linha", content: ["um", "dois", "três"].map(celula) }],
    });
    const antes = await zoom(n, 0.8);
    const w = await n.ondeTexto("quatro tempos");
    await n.tecla("Alt+c");
    await n.mover(w.x, w.cy);
    await n.apertar();
    for (let i = 1; i <= 5; i++) await n.mover(w.x + i * 6, w.cy);
    await n.tecla("Control+=");
    await dorme(200);
    const durante = await escala(n);
    for (let i = 6; i <= 12; i++) await n.mover(w.x + i * 6, w.cy);
    await n.largar();
    await dorme(400);
    const risco = await n.ev(
      "const r=document.querySelector('.camada path').getBoundingClientRect(); return [r.width,r.height]",
    );
    afirmar(
      durante === antes && (await escala(n)) > antes && risco[1] < 6,
      "o zoom pedido no meio de um risco espera soltar, e o risco sai reto",
      [antes, durante, await escala(n), risco],
    );
    await n.tecla("Escape");
    await zoom(n, 0.8);
    const d = await n.ev(
      "const r=document.querySelector('.divisas-de-coluna > *').getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2]",
    );
    await n.mover(d[0], d[1]);
    await n.apertar();
    await n.mover(d[0] - 12, d[1]);
    await n.tecla("Control+=");
    await n.mover(d[0] - 50, d[1]);
    await dorme(100);
    const fim = await n.ev(
      "const r=document.querySelector('.divisas-de-coluna > *').getBoundingClientRect(); return r.left+r.width/2",
    );
    await n.largar();
    await dorme(300);
    afirmar(
      Math.abs(fim - (d[0] - 50)) < 2 && (await escala(n)) > antes,
      "e a divisa de uma tabela fica embaixo do mouse",
      [fim, d[0] - 50, await escala(n)],
    );
  },
  async campoEAlcaDepoisDoZoom(n) {
    await nota(
      n,
      "Campo",
      ...["um", "dois", "três", "quatro"].map((x) => p(txt(x))),
      p(txt("a fórmula "), { type: "formula", attrs: { tex: "x^2" } }),
    );
    await zoom(n, 0.8);
    await dorme(400);
    const f = await n.caixa(".formula");
    await n.clicar(f.cx, f.cy);
    await dorme(300);
    const folga = () =>
      n.ev(
        "const a=document.querySelector('.formula').getBoundingClientRect(), b=document.activeElement.closest('form').getBoundingClientRect(); return [b.top-a.bottom, b.left-a.left]",
      );
    const antes = await folga();
    await n.tecla("Control+=");
    await n.tecla("Control+=");
    await dorme(400);
    const depois = await folga();
    afirmar(
      antes[0] > 0 &&
        depois[0] > 0 &&
        depois[0] < 14 &&
        Math.abs(depois[1]) < 3,
      "o campo da fórmula continua embaixo dela depois do zoom",
      [antes, depois],
    );
    await n.tecla("Escape");
    const w = await n.ondeTexto("dois");
    await n.mover(w.cx, w.cy);
    await dorme(200);
    const some = () => n.ev("return document.querySelector('.alca').hidden");
    const vista = await some();
    await n.tecla("Control+-");
    await dorme(300);
    afirmar(
      !vista && (await some()),
      "a alça some quando o zoom muda, até o mouse mexer de novo",
    );
    const z = await n.ondeTexto("dois");
    await n.mover(z.cx + 4, z.cy);
    await dorme(200);
    const a = await n.caixa(".alca");
    await n.clicar(a.cx, a.cy);
    await dorme(200);
    const dica = await n.ev(
      "const a=document.querySelector('.alca'); return [a.title, a.getAttribute('aria-label'), !!document.querySelector('.flutuante.menu')]",
    );
    afirmar(
      !dica[0] && dica[1] && dica[2],
      "a dica da alça não cobre o menu que ela abre",
      dica,
    );
    await n.tecla("Escape");
  },
  async porBaixoDeUmaJanela(n) {
    const id = await nota(n, "Aula", p(txt("Piano.")));
    const w = await n.ondeTexto("Piano.");
    await n.clicar(w.x + w.w - 1, w.cy);
    await n.tecla("Control+Shift+n");
    await dorme(300);
    await n.digitar("ensaio");
    for (const t of ["Control+k", "Control+t", "Alt+ArrowLeft", "Alt+2"]) {
      await n.tecla(t);
      await dorme(150);
    }
    await n.digitar(" Acordes");
    await dorme(300);
    const r = await n.ev(
      "return [document.querySelector('.captura textarea')?.value, !!document.querySelector('.busca:not(.captura)'), notas.acervo.estudo().abertas]",
    );
    afirmar(
      r[0] === "ensaio Acordes" && !r[1] && r[2][0] === id,
      "com a nota rápida aberta, o teclado continua nela",
      r,
    );
    afirmar(
      !(await texto(n)).includes("Acordes"),
      "e nada é escrito na nota de trás",
    );
    await n.ev(
      "notas.menus.mudar({captura:false,config:'geral'}); await new Promise(r=>setTimeout(r,300)); return 1",
    );
    await n.tecla("Control+k");
    await dorme(200);
    afirmar(
      !(await n.caixa(".busca")),
      "a busca também não abre atrás das configurações",
    );
    await n.ev("notas.menus.mudar({config:null}); return 1");
    await dorme(200);
    await n.tecla("Control+k");
    await dorme(200);
    const abriu = !!(await n.caixa(".busca"));
    await n.tecla("Control+k");
    await dorme(200);
    afirmar(
      abriu && !(await n.caixa(".busca")),
      "sem janela aberta, Ctrl+K abre e fecha a busca",
    );
  },
  async comandoNaBusca(n) {
    await nota(n, "Busca", p(txt("corpo")));
    const total = () => n.ev("return notas.acervo.itens.size");
    const antes = await total();
    await comando(n, ">nova nota");
    const rodape = await n.ev(
      "return document.querySelector('.busca footer').textContent",
    );
    for (const t of ["Alt+Enter", "Shift+Enter", "Control+Enter"]) {
      await n.tecla(t);
      await dorme(200);
    }
    afirmar(
      (await total()) === antes && !/Alt\+Enter/.test(rodape),
      "num comando, só Enter executa, e o rodapé diz isso",
      [antes, await total(), rodape],
    );
    await n.tecla("Enter");
    await dorme(500);
    afirmar((await total()) === antes + 1, "e Enter cria a nota");
    await n.digitar("Exemplo");
    await n.tecla("Enter");
    await n.digitar("/codigo");
    await dorme(400);
    const primeira = await n.ev(
      "return document.querySelector('.sugestoes [aria-selected=true]')?.textContent",
    );
    afirmar(
      primeira?.includes("Bloco de código"),
      "/codigo escolhe o bloco de código",
      primeira,
    );
    await n.tecla("Escape");
  },
  async restaurarAtalho(n) {
    const r = await n.ev(
      `notas.preferencias.mudar({atalhos:{'Ctrl+F':'Ctrl+H','Ctrl+H':'Ctrl+Alt+H'}}); notas.menus.mudar({config:'atalhos'}); await new Promise(r=>setTimeout(r,400)); const b=[...document.querySelectorAll('.restaurar')].find(x=>x.getAttribute('aria-label').includes('substituir')); b.click(); await new Promise(r=>setTimeout(r,300)); return [...document.querySelectorAll('.combinacao')].map(x=>x.textContent.trim()).filter(x=>x==='Ctrl+H').length`,
    );
    afirmar(
      r === 1,
      "restaurar um atalho não deixa dois comandos com a mesma tecla",
      r,
    );
    await n.ev(
      "notas.preferencias.mudar({atalhos:{}}); notas.menus.mudar({config:null}); return 1",
    );
  },
  async painelSemEspaco(n) {
    const largura = await n.ev("return innerWidth");
    if (largura > 1720) return;
    const estado = () =>
      n.ev(
        "const b=document.querySelector('.faixa .painel-direito'); return [b.getAttribute('aria-pressed')==='true', document.querySelector('.lado-direito')?.getBoundingClientRect().width>0, localStorage.getItem('notas:detalhes'), b.title]",
      );
    const a = await nota(n, "Uma", p(txt("um"))),
      b = await nota(n, "Outra", p(txt("dois")));
    if ((await estado())[0]) await n.tecla("Alt+p");
    await dorme(300);
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['${a}','${b}'],ativa:0}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    const antes = await estado();
    await n.tecla("Alt+p");
    await dorme(300);
    const depois = await estado();
    afirmar(
      !antes[0] && !depois[0] && !depois[1] && depois[2] === antes[2],
      "sem espaço para o painel direito, o botão não aparece ligado",
      [antes, depois],
    );
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['${a}'],ativa:0}); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    await n.tecla("Alt+p");
    await dorme(400);
    const so = await estado();
    afirmar(so[0] && so[1], "com uma nota só, ele abre", so);
    await n.tecla("Alt+p");
  },
  async dicaDaNotaRapida(n) {
    await n.ev(
      "notas.menus.mudar({captura:true}); await new Promise(r=>setTimeout(r,300)); return 1",
    );
    const r = await n.ev(
      "const c=document.querySelector('.captura textarea'), s=getComputedStyle(c,'::placeholder'), d=document.createElement('i'); d.style.color='var(--suave)'; c.after(d); const cor=getComputedStyle(d).color; d.remove(); return [s.color,s.opacity,cor]",
    );
    afirmar(
      r[0] === r[2] && r[1] === "1",
      "a dica da nota rápida usa a cor das outras dicas",
      r,
    );
    await n.ev("notas.menus.mudar({captura:false}); return 1");
  },
});
