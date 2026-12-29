// Configurações: atalhos que se trocam, recursos que se desligam, CSS próprio, altura da linha e pontuação.
import { abrirNota, afirmar, dorme, noFim, rodar } from "./comum.mjs";
const js = JSON.stringify,
  config = async (n, s) => {
    await n.ev(`notas.menus.mudar({ config: ${js(s)} })`);
    await dorme(300);
  };
const prefs = (n) =>
  n.ev(`return JSON.parse(localStorage.getItem('notas:preferencias') ?? '{}')`);
await rodar({
  async atalhos(n) {
    await abrirNota(n, "filtros");
    await config(n, "atalhos");
    const botao = (nome) =>
        n.ev(
          `document.querySelector('[aria-label^=${js(`Atalho de “${nome}”`)}]').click(); document.querySelector('[aria-label^=${js(`Atalho de “${nome}”`)}]').focus()`,
        ),
      lateral = () =>
        n.ev(
          `return document.querySelector('.barra-lateral')?.getBoundingClientRect().width > 0`,
        );
    await botao("Barra lateral");
    await n.tecla("Control+Shift+l");
    await dorme(250);
    afirmar(
      (await prefs(n)).atalhos["Ctrl+\\"] === "Ctrl+Shift+L",
      "clicar e apertar guarda",
      (await prefs(n)).atalhos,
    );
    await n.foto(`fotos/atalhos-${n.motor}.png`);
    await botao("Modo foco");
    await n.tecla("Control+b");
    await dorme(250);
    afirmar(
      !(await prefs(n)).atalhos["Alt+F"],
      "uma tecla do texto é recusada",
    );
    await botao("Abrir o grafo");
    await n.tecla("Control+Shift+g");
    await dorme(250);
    await n.tecla("Escape");
    await dorme(250);
    const antes = await lateral();
    await n.tecla("Control+Shift+l");
    await dorme(500);
    afirmar((await lateral()) !== antes, "o atalho novo vale");
    await n.tecla("Control+Shift+l");
    await dorme(500);
    await n.tecla("Control+Shift+g");
    await dorme(600);
    afirmar(
      await n.ev(`return !!document.querySelector('.grafo-grande')`),
      "um comando sem atalho ganha um",
    );
    await n.tecla("Escape");
    await dorme(300);
    await n.tecla("Control+k");
    await dorme(200);
    await n.digitar(">barra lateral");
    await dorme(300);
    afirmar(
      (
        await n.ev(
          `return document.querySelector('.busca .achados, .busca')?.textContent`,
        )
      ).includes("Ctrl+Shift+L"),
      "o Ctrl+K mostra o que vale",
    );
    await n.tecla("Escape");
    await dorme(200);
    await config(n, "atalhos");
    await botao("Tela cheia");
    await n.tecla("Control+Shift+l");
    await dorme(250);
    const a = (await prefs(n)).atalhos;
    afirmar(
      a["F11"] === "Ctrl+Shift+L" && a["Ctrl+\\"] === "",
      "quem tinha a combinação a perde",
      a,
    );
  },
  async recursos(n) {
    await abrirNota(n, "filtros");
    await dorme(500);
    await noFim(n);
    await n.digitar("uma #etiqueta ");
    await dorme(200);
    afirmar(
      await n.ev(`return !!document.querySelector('.ProseMirror .tag')`),
      "ligada, tem cor",
    );
    await config(n, "recursos");
    await n.foto(`fotos/recursos-${n.motor}.png`);
    for (const x of ["Etiquetas", "Quadro kanban", "Nota rápida"])
      await n.ev(
        `document.querySelector('.secao [aria-label=${js(x)}]').click()`,
      );
    await dorme(300);
    await n.tecla("Escape");
    await dorme(300);
    afirmar(
      await n.ev(
        `return !document.querySelector('.ProseMirror .tag') && !document.querySelector('[data-guia=etiquetas]')`,
      ),
      "desligada, some do texto e da lateral",
    );
    await n.tecla("Control+Shift+n");
    await dorme(300);
    afirmar(
      !(await n.ev(`return !!document.querySelector('.captura')`)),
      "o atalho dela para",
    );
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar("/kanban");
    await dorme(300);
    afirmar(
      !(
        await n.ev(
          `return document.querySelector('.flutuante')?.textContent ?? ''`,
        )
      ).includes("kanban"),
      "e some do /",
    );
  },
  async aparencia(n) {
    await abrirNota(n, "filtros");
    await config(n, "aparencia");
    await n.ev(`document.querySelector('.css-proprio').focus()`);
    await n.digitar(".ProseMirror .titulo { letter-spacing: 7px }");
    await dorme(250);
    afirmar(
      (await n.ev(
        `return getComputedStyle(document.querySelector('.ProseMirror .titulo')).letterSpacing`,
      )) === "7px",
      "o CSS vale enquanto se escreve",
    );
    await n.recarregarPronto();
    await dorme(400);
    afirmar(
      (await n.ev(
        `return getComputedStyle(document.querySelector('.ProseMirror .titulo')).letterSpacing`,
      )) === "7px",
      "e continua depois de abrir de novo",
    );
    await config(n, "editor");
    const alto = () =>
        n.ev(
          `return parseFloat(getComputedStyle(document.querySelector('.texto')).lineHeight)`,
        ),
      a = await alto();
    await n.ev(
      `const i=document.querySelector('[aria-label="Espaçamento entre linhas"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'1.2'); i.dispatchEvent(new Event('input',{bubbles:true}))`,
    );
    await dorme(250);
    afirmar(Math.abs((await alto()) / a - 1.2) < 0.02, "altura da linha", [
      a,
      await alto(),
    ]);
    await n.ev(
      `document.querySelector('[aria-label="Pontuação inteligente"]').click()`,
    );
    await n.tecla("Escape");
    await dorme(250);
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar('Ele -- "oi"... a -> b');
    await dorme(250);
    afirmar(
      (
        await n.ev(
          `return notas.documentos.notaAberta('filtros').mestre.doc.textContent`,
        )
      ).endsWith("Ele — “oi”… a → b"),
      "pontuação",
      (
        await n.ev(
          `return notas.documentos.notaAberta('filtros').mestre.doc.textContent`,
        )
      ).slice(-24),
    );
    await n.tecla("Enter");
    await n.digitar("---");
    await dorme(250);
    afirmar(
      await n.ev(`return !!document.querySelector('.ProseMirror hr')`),
      "--- ainda faz a linha",
    );
  },
});
