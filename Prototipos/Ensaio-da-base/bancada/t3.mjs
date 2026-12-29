import { abrir, dorme, servir, construir } from "./bancada.mjs";
const dist = process.env.DIST ?? construir();
if (process.env.SO === "firefox") process.exit(0);
const s = await servir({ dist }),
  n = await abrir({ motor: "chromium", url: s.url });
await dorme(900);
const nova = async () => {
  await n.ev(
    `const a=document.querySelector('.area'); a.scrollTop=a.scrollHeight`,
  );
  await dorme(100);
  const u = await n.caixa(".ProseMirror > :last-child");
  await n.clicar(u.x + 300, u.y + u.h + 30);
  await n.tecla("Enter");
};
const morta = () =>
  n.c("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: "Dead",
    code: "Quote",
    windowsVirtualKeyCode: 222,
  });
const formas = {
  "compõe ´ e insere é": async () => {
    await morta();
    await n.c("Input.imeSetComposition", {
      text: "´",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await n.c("Input.insertText", { text: "é" });
  },
  "compõe ´, compõe é, insere é": async () => {
    await morta();
    await n.c("Input.imeSetComposition", {
      text: "´",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await n.c("Input.imeSetComposition", {
      text: "é",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await n.c("Input.insertText", { text: "é" });
  },
  "com pausa entre as teclas": async () => {
    await morta();
    await n.c("Input.imeSetComposition", {
      text: "´",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await dorme(120);
    await n.c("Input.imeSetComposition", {
      text: "é",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await n.c("Input.insertText", { text: "é" });
  },
};
for (const tocando of [false, true])
  for (const [nome, f] of Object.entries(formas))
    for (const antes of ["", "ao p"]) {
      if (tocando) {
        await n.ev(`notas.som.tocar('audio-lento', 0)`);
        await dorme(150);
      }
      await nova();
      if (antes) await n.digitar(antes);
      await f();
      await dorme(120);
      await n.digitar("!x");
      await dorme(150);
      console.log(
        tocando ? "tocando " : "parado  ",
        nome,
        "| antes:",
        JSON.stringify(antes),
        "→",
        (await n.doc()).slice(-48),
      );
      if (tocando) await n.ev(`notas.som.pausar()`);
    }
await n.fechar();
s.parar();
process.exit(0);
