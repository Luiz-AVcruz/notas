// A barra da janela junto das abas: mover, maximizar, minimizar e fechar. Só na janela própria, com o Notas de uso:
//   NOTAS_DE_USO=1 SO=webkit node t30.mjs, dentro de ../medir/tela.mjs --largura 1920 --altura 1200
import { afirmar, dorme, rodar, soNaJanelaPropria } from "./comum.mjs";

soNaJanelaPropria();
/** Onde a janela está na tela: a posição do mouse na tela menos a posição dele na página. */
const canto = async (n, x = 800, y = 500) => {
  await n.cru("m", x - 9, y);
  await dorme(120);
  await n.cru("m", x, y);
  await dorme(250);
  return n.ev(
    `return [${x}-window.__gestos.x, ${y}-window.__gestos.y, innerWidth, innerHeight].map(Math.round)`,
  );
};
await rodar({
  async barraDaJanela(n) {
    await dorme(400);
    const a = await canto(n),
      em = async (s) => {
        const c = await n.caixa(s),
          [x, y] = await canto(n);
        return [c.cx + x, c.cy + y];
      };
    const clicar = async (s) => {
      const [x, y] = await em(s);
      await n.cru("m", Math.round(x), Math.round(y));
      await dorme(150);
      await n.cru("b", 1);
      await dorme(60);
      await n.cru("b", 0);
      await dorme(600);
    };
    afirmar(
      !!(await n.caixa(".botoes-da-janela")),
      "os botões estão na faixa das abas",
      a,
    );
    const f = await n.ev(
        `const b=document.querySelector('[aria-label="Nova aba"]').getBoundingClientRect(); return [b.right+22, b.top+15]`,
      ),
      p = [Math.round(f[0] + a[0]), Math.round(f[1] + a[1])];
    await n.cru("m", ...p);
    await dorme(150);
    await n.cru("b", 1);
    await dorme(100);
    for (let i = 1; i <= 12; i++) {
      await n.cru("m", p[0] + i * 6, p[1] + i * 5);
      await dorme(30);
    }
    await n.cru("b", 0);
    await dorme(500);
    const b = await canto(n);
    afirmar(
      b[0] - a[0] > 40 && b[1] - a[1] > 30 && b[2] === a[2],
      "arrastar o vazio das abas move a janela",
      [a, b],
    );
    await clicar(".toggle_maximize");
    const c = await canto(n);
    afirmar(
      c[2] > b[2] &&
        c[0] === 0 &&
        c[1] === 0 &&
        (await n.ev(
          `return !!document.querySelector('[aria-label="Restaurar"]')`,
        )),
      "maximizar",
      c,
    );
    const [vx, vy] = await em('[aria-label="Nova aba"]');
    await n.cru("m", Math.round(vx + 40), Math.round(vy));
    await dorme(500);
    for (let i = 0; i < 2; i++) {
      await n.cru("b", 1);
      await dorme(40);
      await n.cru("b", 0);
      await dorme(60);
    }
    await dorme(600);
    const d = await canto(n);
    afirmar(d[2] === b[2], "o duplo clique restaura", [b, d]);
    const [bx, by] = [d[0] + d[2] - 1, d[1] + Math.round(d[3] / 2)];
    await n.cru("m", bx, by);
    await dorme(200);
    await n.cru("b", 1);
    await dorme(100);
    for (let i = 1; i <= 10; i++) {
      await n.cru("m", bx - i * 10, by);
      await dorme(30);
    }
    await n.cru("b", 0);
    await dorme(600);
    const e = await canto(n, 700, 450);
    afirmar(e[2] < d[2] - 50, "a borda muda o tamanho", [d, e]);
    await clicar('[aria-label="Início"]');
    const g = await n.ev(
      `const r=document.querySelector('.botoes-da-janela').getBoundingClientRect(), b=document.activeElement; return [innerWidth-r.right, b.getAttribute('aria-label'), b.matches(':focus-visible')]`,
    );
    afirmar(
      g[0] >= 0 && g[0] < 12,
      "no início, os botões continuam no canto",
      g,
    );
    afirmar(!g[2] || g[1] === "Nota", "e o clique não deixa contorno", g);
    let fechou = false;
    await clicar(".botoes-da-janela .close").catch(() => {});
    await dorme(800);
    await Promise.race([
      n.ev("return 1").then(
        () => {},
        () => {
          fechou = true;
        },
      ),
      dorme(2500).then(() => {
        fechou = true;
      }),
    ]);
    afirmar(fechou, "fechar fecha");
  },
});
