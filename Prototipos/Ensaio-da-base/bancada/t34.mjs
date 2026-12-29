// Desfazer, excluir e restaurar misturados com espaços, início, modelos e tarefas marcadas por uma lista
import { abrirNota, afirmar, dorme, opcao, rodar } from "./comum.mjs";
const p = (t) => ({
    type: "paragraph",
    content: t ? [{ type: "text", text: t }] : [],
  }),
  corpo = (titulo, ...b) => ({
    type: "doc",
    content: [
      { type: "titulo", content: [{ type: "text", text: titulo }] },
      ...b,
    ],
  });
const criar = (n, titulo, ...b) =>
  n.ev(
    `return notas.acervo.criar('nota', ${JSON.stringify(titulo)}, ${JSON.stringify(corpo(titulo, ...b))}, { [notas.acervo.estudo().id]: '' }).id`,
  );
const abrir = (n, id) =>
  n.ev(
    `notas.acervo.mudarEstudo({ abertas: ['${id}'], ativa: 0 }); await new Promise((r) => setTimeout(r, 450)); return 1`,
  );
const inicio = async (n) => {
  await n.ev(
    `document.querySelector('[aria-label="Início"]').click(); return 1`,
  );
  await dorme(500);
};
const escrever = async (n, t) => {
  await n.ev(`notas.foco.ler().editor.vista.focus(); return 1`);
  await n.tecla("Control+End");
  await n.digitar(t);
  await dorme(60);
};
const texto = (n, id) =>
    n.ev(
      `return JSON.stringify(notas.acervo.itens.get('${id}')?.conteudo ?? null)`,
    ),
  espera = async (f, ms = 4000) => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      if (await f()) return true;
      await dorme(80);
    }
    return false;
  };
const botaoDoAviso = (n, trecho) =>
  n.ev(
    `const a=[...document.querySelectorAll('.avisos > div')].find(x=>x.textContent.includes(${JSON.stringify(trecho)})); a?.querySelector('button')?.click(); await new Promise(r=>setTimeout(r,250)); return !!a`,
  );
await rodar({
  async excluirLogoDepois(n, s) {
    if (s.banco || process.env.NUCLEO === "rust") return; // o núcleo em Rust ainda não recebe a nota no pedido de exclusão
    const id = await criar(n, "Recente", p("antigo"));
    await abrir(n, id);
    await dorme(1200);
    await escrever(n, " e novo");
    await opcao(n, "Recente", "Excluir");
    await dorme(900);
    const l = await n.ev(
      `return JSON.stringify((await notas.acervo.lerLixeira()).find((x) => x.item.id === '${id}')?.item.conteudo)`,
    );
    afirmar(
      l?.includes("antigo e novo"),
      "o que se escreve logo antes de excluir vai junto para a lixeira",
      l,
    );
    await n.recarregarPronto();
    await dorme(500);
    await n.ev(`notas.menus.mudar({ lixeira: true }); return 1`);
    await dorme(500);
    await n.ev(
      `[...document.querySelectorAll('.lixeira li')].find((l) => l.textContent.includes('Recente')).querySelector('button').click(); return 1`,
    );
    await dorme(500);
    afirmar(
      (await n.doc()).includes("antigo e novo"),
      "e volta inteiro",
      await n.doc(),
    );
    const novo = await criar(n, "Nem chegou ao disco", p("conteúdo"));
    await n.ev(`notas.acervo.excluir('${novo}'); return 1`);
    afirmar(
      await espera(() =>
        n.ev(
          `return document.querySelector('.situacao').textContent === 'salvo'`,
        ),
      ),
      "excluir uma nota recém-criada não deixa erro ao salvar",
    );
    const m = await n.ev(
      `return (await notas.acervo.lerLixeira()).some((x) => x.item.id === '${novo}')`,
    );
    afirmar(m, "e ela também vai para a lixeira");
  },
  async restaurarModelo(n) {
    await inicio(n);
    const id = await n.ev(`return notas.acervo.estudo().inicio`);
    await escrever(n, "antes");
    await n.ev(
      `document.querySelector('[aria-label="Opções da nota"]').click(); return 1`,
    );
    await dorme(200);
    await n.ev(
      `[...document.querySelectorAll('.flutuante.menu button')].find((b) => b.textContent.includes('Restaurar')).click(); return 1`,
    );
    await dorme(400);
    afirmar(
      !(await texto(n, id)).includes("antes"),
      "restaurar o modelo troca a página",
    );
    await escrever(n, "escrito depois");
    await dorme(300);
    await abrirNota(n, "filtros");
    await dorme(400);
    await n.ev(`notas.foco.ler().editor.vista.focus(); return 1`);
    await n.tecla("Control+z");
    await dorme(400);
    afirmar(
      (await texto(n, id)).includes("escrito depois"),
      "Ctrl+Z em outra nota não apaga o que se escreveu no início depois de restaurar",
      (await texto(n, id)).slice(-300),
    );
    await inicio(n);
    await n.ev(`notas.foco.ler().editor.vista.focus(); return 1`);
    for (let i = 0; i < 3 && !(await texto(n, id)).includes('"antes"'); i++) {
      await n.tecla("Control+z");
      await dorme(350);
    }
    const t = await texto(n, id);
    afirmar(
      t.includes('"antes"') && !t.includes("escrito depois"),
      "e no início ele volta passo a passo até a página de antes",
      t.slice(-300),
    );
    await n.tecla("Control+Shift+z");
    await n.tecla("Control+Shift+z");
    await dorme(400);
    afirmar(
      (await texto(n, id)).includes("escrito depois"),
      "refazer traz de novo",
    );
  },
  async espacoQueSaiu(n) {
    const de = await n.ev(`return notas.acervo.estudo().id`);
    await n.ev(`notas.acervo.criarEstudo('Passageiro'); return 1`);
    await dorme(500);
    const e = await n.ev(`return notas.acervo.estudo().id`),
      id = await criar(n, "Nota do passageiro", p("importante"));
    await abrir(n, id);
    await opcao(n, "Nota do passageiro", "Excluir");
    await dorme(300);
    await n.ev(
      `const b=document.querySelector('[data-espaco="${e}"]'); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 60, clientY: 200 })); await new Promise((r) => setTimeout(r, 250)); [...document.querySelectorAll('.menu button')].find((x) => x.textContent.startsWith('Excluir')).click(); await new Promise((r) => setTimeout(r, 400)); return 1`,
    );
    afirmar(
      await n.ev(`return !notas.acervo.estudos.some((x) => x.id === '${e}')`),
      "o espaço vazio sai",
    );
    await botaoDoAviso(n, "Nota do passageiro");
    const l = await n.ev(
      `const i = notas.acervo.itens.get('${id}'); return i && Object.keys(notas.acervo.lugares(i)).map((x) => notas.acervo.estudos.some((e) => e.id === x))`,
    );
    afirmar(
      l?.length && l.every(Boolean),
      "desfazer a exclusão de uma nota cujo espaço saiu a traz para um espaço que existe",
      { l, de },
    );
  },
  async inicioExcluido(n) {
    const id = await criar(n, "Minha capa", p("capa"));
    await n.ev(`notas.modelos.usarComoInicio('${id}'); return 1`);
    await abrir(n, id);
    await dorme(200);
    await n.ev(
      `notas.pastas.apagar(notas.acervo.itens.get('${id}')); return 1`,
    );
    await dorme(300);
    await inicio(n);
    const novo = await n.ev(`return notas.acervo.estudo().inicio`);
    await escrever(n, "escrito no início novo");
    await dorme(400);
    await abrirNota(n, "filtros");
    await dorme(400);
    await n.ev(`notas.foco.ler().editor.vista.focus(); return 1`);
    await n.tecla("Control+z");
    await dorme(400);
    const r = await n.ev(
      `const A = notas.acervo; return [A.estudo().inicio === '${id}', A.itens.has('${id}'), A.doEstudo(A.estudo().id).notas.some((i) => i.id === '${novo}')]`,
    );
    afirmar(
      novo !== id && r.every(Boolean),
      "desfazer a exclusão do início devolve o antigo e deixa o novo como nota",
      r,
    );
  },
});
