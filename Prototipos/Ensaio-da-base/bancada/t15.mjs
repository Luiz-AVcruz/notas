// Conferências minhas em situações de uso: colar texto de fora, lista de tarefas, código, link, desfazer depois de recarregar painel
import {
  abrirNota,
  afirmar,
  dorme,
  fim,
  noFim,
  rodar,
  topo,
} from "./comum.mjs";
await rodar({
  async escrita(n) {
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar("[] afinar\nsegunda");
    let d = await n.doc();
    afirmar(
      /bullet_list\(list_item\(paragraph\("afinar"\)\) list_item\(paragraph\("segunda"\)\)\)/.test(
        d,
      ),
      "tarefa com [] e Enter continua a lista",
      d.slice(-150),
    );
    const c = await n.ev(
      `const l=document.querySelectorAll('li[data-feito]')[0].getBoundingClientRect(); return [l.left-15,l.top+13]`,
    );
    await n.clicar(...c);
    afirmar(
      (await n.ev(
        `return document.querySelectorAll('li[data-feito]')[0].dataset.feito`,
      )) === "true",
      "clicar na caixinha marca",
    );
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar("# Parte nova");
    d = await n.doc();
    afirmar(/heading1\("Parte nova"\)/.test(d), "# vira título", d.slice(-120));
    await n.tecla("Enter");
    await n.digitar("texto com **forte** e ==marca== aqui");
    d = await n.doc();
    afirmar(
      /"texto com " "forte"\{strong\} " e " "marca"\{realce\} " aqui"/.test(d),
      "negrito e realce digitados",
      d.slice(-140),
    );
    await n.tecla("Enter");
    await n.digitar("```");
    await n.digitar("const a = 1");
    afirmar(
      /code_block\("const a = 1"\)/.test(await n.doc()),
      "bloco de código",
      (await n.doc()).slice(-90),
    );
    await n.tecla("Control+Enter").catch(() => {});
    await n.foto(`fotos/escrita-${n.motor}.png`);
  },
  async colarHtml(n) {
    await noFim(n);
    await n.tecla("Enter");
    await n.ev(
      `const html='<h2>De fora</h2><p>Um <b>texto</b> com <a href="https://exemplo.org/a">link</a> e <a href="javascript:alert(1)">ruim</a>.</p><ul><li>um</li><li>dois</li></ul><img src=x onerror="window.x=1">'; await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob(['x'],{type:'text/plain'})})])`,
    );
    await n.tecla("Control+v");
    await dorme(300);
    const d = await n.doc();
    afirmar(
      /heading2\("De fora"\) paragraph\("Um " "texto"\{strong\} " com " "link"\{link\} " e ruim\."\) bullet_list/.test(
        d,
      ),
      "colar da internet mantém o básico e descarta o perigoso",
      d.slice(-260),
    );
    afirmar(
      await n.ev(
        `return window.x === undefined && !document.querySelector('.ProseMirror img[src="x"]')`,
      ),
      "nada do código colado roda",
    );
  },
  async fecharEVoltar(n) {
    // desfazer continua valendo depois de fechar e reabrir a página
    await abrirNota(n, "lfo");
    await dorme(300);
    const antes = await n.doc("lfo"),
      p = await n.ondeTexto("Um LFO");
    await n.clicar(p.x + 2, p.cy);
    await n.tecla("Home");
    await n.digitar("Nota: ");
    await abrirNota(n, "filtros");
    await dorme(300);
    await abrirNota(n, "lfo");
    await dorme(400);
    const q = await n.ondeTexto("Um LFO");
    await n.clicar(q.x + 2, q.cy);
    await n.tecla("Control+z");
    afirmar(
      (await n.doc("lfo")) === antes,
      "fechar e reabrir a nota não perde o desfazer",
      (await n.doc("lfo")).slice(0, 90),
    );
  },
  async gravarNoTitulo(n) {
    await topo(n);
    const t = await n.caixa(".titulo");
    await n.clicar(t.x + 20, t.cy);
    await n.tecla("Alt+g");
    await dorme(700);
    await n.tecla("Alt+g");
    await dorme(500);
    const d = await n.doc();
    afirmar(
      /^doc\(titulo\("Ataque da nota"\) material#\w+ paragraph/.test(d),
      "gravar com o cursor no título põe a gravação logo abaixo",
      d.slice(0, 120),
    );
  },
});
