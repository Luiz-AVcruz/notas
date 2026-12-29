// Fechar a janela própria sem perder o que acabou de ser escrito ou gravado: SO=webkit node t33.mjs, dentro de ../medir/tela.mjs
import fs from "node:fs";
import { afirmar, dorme, rodar } from "./comum.mjs";
process.env.NOTAS_DE_USO = "1"; // antes de a janela abrir
const escrever = async (n, t) => {
  await n.ev(`notas.foco.ler().editor.vista.focus(); return 1`);
  await n.tecla("Control+End");
  await n.tecla("Enter");
  await n.digitar(t);
};
/** "botao" é o da faixa das abas. "sistema" é o caminho de Alt+F4 e do fechar da barra de tarefas. */
const pedirParaFechar = (n, como = "botao") =>
  n.ev(
    `setTimeout(() => ${como === "botao" ? `document.querySelector('.botoes-da-janela .close').click()` : `__TAURI_INTERNALS__.invoke('plugin:window|close', { label: 'notas' })`}, 0); return 1`,
  );
const fechou = async (n, limite = 9000) => {
  const t = Date.now();
  while (n.viva() && Date.now() - t < limite) await dorme(20);
  return n.viva() ? false : Date.now() - t;
};
const texto = (s, id = "ataque") => JSON.stringify(s.item(id));
const midia = (s, id) => {
  const f = fs.readdirSync(s.dados + "/midia").find((x) => x.startsWith(id));
  return f ? fs.statSync(`${s.dados}/midia/${f}`).size : 0;
};
const caixa = (n) =>
    n.ev(`return document.querySelector('.janela-antiga')?.innerText ?? ''`),
  apertar = (n, nome) =>
    n.ev(
      `setTimeout(() => [...document.querySelectorAll('.janela-antiga button')].find((b) => b.textContent === ${JSON.stringify(nome)}).click(), 0); return 1`,
    );
const casos = {
  async botao(n, s) {
    await escrever(n, "última coisa escrita");
    await pedirParaFechar(n);
    const t = await fechou(n);
    afirmar(
      t !== false && texto(s).includes("última coisa escrita"),
      "escrever e fechar na hora salva",
      t,
    );
  },
  async sistema(n, s) {
    await escrever(n, "última coisa escrita");
    await pedirParaFechar(n, "sistema");
    const t = await fechou(n);
    afirmar(
      t !== false && texto(s).includes("última coisa escrita"),
      "e também por Alt+F4",
      t,
    );
  },
  async gravando(n, s) {
    await escrever(n, "x");
    await n.tecla("Alt+g");
    await dorme(3300);
    const id = await n.ev(`return notas.som.som.ler().audio`);
    await n.digitar("anotado");
    await pedirParaFechar(n);
    const t = await fechou(n),
      c = s.item(id).conteudo;
    afirmar(
      t !== false && c.arquivo && c.duracao > 3 && midia(s, id) > 20000,
      "fechar durante uma gravação termina e guarda o áudio",
      { t, c, tam: midia(s, id) },
    );
    afirmar(
      /anotado/.test(texto(s)),
      "e o que foi escrito nela",
      texto(s).slice(-300),
    );
  },
  async semServidor(n, s) {
    await escrever(n, "sem servidor");
    s.parar();
    await dorme(300);
    await pedirParaFechar(n);
    await dorme(1200);
    const a = await caixa(n);
    afirmar(
      n.viva() && a.includes("Não foi possível salvar"),
      "se não dá para salvar, a janela pergunta antes de fechar",
      a,
    );
    await apertar(n, "Cancelar");
    await dorme(150);
    afirmar(n.viva() && !(await caixa(n)), "cancelar volta para a nota");
    await pedirParaFechar(n, "sistema");
    await dorme(1200);
    s.voltar();
    for (let i = 0; i < 60; i++) {
      if (
        await fetch(s.url).then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      await dorme(100);
    }
    if (await caixa(n)) await apertar(n, "Tentar novamente").catch(() => {});
    const t = await fechou(n);
    afirmar(
      t !== false && texto(s).includes("sem servidor"),
      "e, com o servidor de volta, salva e fecha",
      t,
    );
    n.erros.length = 0;
  },
  async desistir(n, s) {
    await escrever(n, "descartado");
    s.parar();
    await dorme(300);
    await pedirParaFechar(n);
    await dorme(1200);
    await apertar(n, "Fechar sem salvar");
    const t = await fechou(n);
    afirmar(
      t !== false && !texto(s).includes("descartado"),
      "dá para fechar sem salvar",
      t,
    );
    n.erros.length = 0;
  },
  async travada(n, s) {
    await escrever(n, "antes de travar");
    await n.ev(
      `setTimeout(() => { __TAURI_INTERNALS__.invoke('plugin:window|close', { label: 'notas' }); const t = Date.now(); setTimeout(() => { while (Date.now() - t < 7000); }, 0) }, 0); return 1`,
    );
    afirmar(
      (await fechou(n, 5500)) === false,
      "uma página travada não fecha sozinha, porque pode ter texto por salvar",
    );
    const t = await fechou(n, 9000);
    afirmar(
      t !== false && texto(s).includes("antes de travar"),
      "quando ela volta a responder, salva e fecha",
      t,
    );
  },
  async desistirDaTravada(n) {
    await n.ev(
      `setTimeout(() => { __TAURI_INTERNALS__.invoke('plugin:window|close', { label: 'notas' }); const t = Date.now(); setTimeout(() => { while (Date.now() - t < 30000); }, 0) }, 0); return 1`,
    );
    // A página está travada: as teclas vão para a pergunta da janela, sem passar por ela.
    await dorme(4500);
    await n.cru("t", "Left");
    await dorme(300);
    await n.cru("t", "Return");
    const t = await fechou(n, 6000);
    afirmar(t !== false, "e dá para fechar sem esperar", t);
  },
  async excalidraw(n, s) {
    const conta = () =>
        (texto(s).match(/"type":"(line|freedraw)"/g) ?? []).length,
      antes = conta();
    await n.ev(
      `document.querySelector('.area').scrollTop = 0; document.querySelector('.abrir-quadro').click(); return 1`,
    );
    for (
      let i = 0;
      i < 50 &&
      !(await n.ev(`return !!document.querySelector('.quadro canvas')`));
      i++
    )
      await dorme(120);
    await dorme(900);
    const [x, y] = await n.ev(
      `const r = document.querySelector('.quadro canvas').getBoundingClientRect(); return [r.width * .5, r.height * .5].map(Math.round)`,
    );
    await n.tecla("7");
    await n.riscar([
      [x, y],
      [x + 80, y + 40],
      [x + 140, y],
    ]);
    await pedirParaFechar(n);
    const t = await fechou(n);
    afirmar(
      t !== false && conta() === antes + 1,
      "um traço recém-feito no Excalidraw fica ao fechar",
      { t, antes, agora: conta() },
    );
  },
  async queda(n, s) {
    await escrever(n, "antes da queda");
    await n.tecla("Alt+g");
    await dorme(4600);
    const id = await n.ev(`return notas.som.som.ler().audio`);
    n.derrubar();
    await fechou(n);
    await dorme(200);
    const c = s.item(id).conteudo;
    afirmar(
      texto(s).includes("antes da queda") && c.arquivo && midia(s, id) > 20000,
      "uma queda no meio da gravação deixa em disco o que já foi gravado",
      { c, tam: midia(s, id) },
    );
  },
};
if (process.env.SO !== "webkit") {
  console.log("t33 é só da janela própria");
  process.exit(0);
}
await rodar(casos);
