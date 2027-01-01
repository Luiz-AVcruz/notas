import { abrir, afirmar, construir, encerrar, servir } from "./bancada.mjs";
export { afirmar };
export { dorme } from "./bancada.mjs";
export const fim = async (n) => {
  await n.ev(
    `const a=document.querySelector('.area'); a.scrollTop=a.scrollHeight; await new Promise(r=>setTimeout(r,120))`,
  );
};
export const noFim = async (n) => {
  await fim(n);
  const u = await n.caixa(".ProseMirror > :last-child");
  await n.clicar(u.x + 300, u.y + u.h + 30);
};
/** Quanto a página está ampliada ou reduzida na tela. */
export const escala = (n) =>
  n.ev(
    "return notas.foco.ler().editor?.pagina.escala ?? [...notas.paginas][0].escala",
  );
export const topo = (n) =>
  n.ev(
    `document.querySelector('.area').scrollTop=0; await new Promise(r=>setTimeout(r,120))`,
  );
export const abrirNota = (n, id, como = "aqui") =>
  n.ev(
    `[...document.querySelectorAll('.biblioteca li > button:first-child')]; const t=notas.acervo.itens.get(${JSON.stringify(id)}).titulo; const b=[...document.querySelectorAll('.biblioteca li')].find(l=>l.firstChild.textContent===t); ${como === "lado" ? `b.querySelector('.lateral').click()` : `b.firstChild.click()`}; await new Promise(r=>setTimeout(r,450)); return notas.acervo.estudo().abertas`,
  );
/** Abre as opções de um item da biblioteca e escolhe uma. */
export const opcao = (n, titulo, ...nomes) =>
  n.ev(
    `const l=[...document.querySelectorAll('.biblioteca li')].find(l=>l.firstChild.textContent===${JSON.stringify(titulo)}); l.querySelector('[aria-label^="Opções"]').click(); await new Promise(r=>setTimeout(r,60)); for (const nome of ${JSON.stringify(nomes)}) { [...document.querySelectorAll('.flutuante.menu button')].findLast(b=>b.textContent===nome).click(); await new Promise(r=>setTimeout(r,150)) } return 1`,
  );
/** Abre as partes recolhidas da biblioteca, ou só a que tem este nome. */
export const desdobrar = (n, nome = "") =>
  n.ev(
    `for (const b of [...document.querySelectorAll('.biblioteca h2 > button[aria-expanded=false]')]) if (b.textContent.startsWith(${JSON.stringify(nome)})) b.click(); await new Promise(r=>setTimeout(r,150)); return 1`,
  );
/** Para o que depende da janela própria, como a barra dela e o arraste vindo de outro programa. Nos outros motores não há o que testar. */
export function soNaJanelaPropria() {
  if ((process.env.SO ?? "chromium") === "webkit") return;
  console.log("só vale na janela própria: use na-tela.sh");
  process.exit(0);
}
export async function rodar(testes) {
  const dist = process.env.DIST ?? construir(),
    so = process.argv.slice(2).join(",");
  let rodados = 0;
  for (const motor of (process.env.SO ?? "chromium").split(",")) {
    console.log("\n== " + motor);
    for (const [nome, f] of Object.entries(testes)) {
      if (so && !so.split(",").includes(nome)) continue;
      rodados++;
      const s = await servir({ dist }),
        n = await abrir({ motor, url: s.url, ...(f.op ?? {}) });
      console.log(" " + nome);
      try {
        await new Promise((r) => setTimeout(r, 950));
        await f(n, s);
      } catch (e) {
        afirmar(false, nome + " lançou erro", e.stack?.slice(0, 700));
      }
      const e = n.erros.filter(
        (x) => !/Electron Security|ResizeObserver loop completed/.test(x),
      );
      if (e.length) {
        afirmar(false, nome + ": erros no console", e.slice(0, 4));
      }
      await n.fechar();
      s.parar();
    }
  }
  encerrar(rodados);
}
