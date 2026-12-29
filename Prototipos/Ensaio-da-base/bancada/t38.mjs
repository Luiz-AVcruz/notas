// O que um Ctrl+Z em outra página pode desfazer.
import { abrirNota, afirmar, dorme, opcao, rodar } from "./comum.mjs";

const desfazer = async (n, refazer = false) => {
  await n.ev("notas.foco.ler().editor.vista.focus(); return 1");
  await n.tecla(refazer ? "Control+Shift+z" : "Control+z");
  await dorme(150);
};
const emOutra = async (n) => {
  await abrirNota(n, "filtros");
  await desfazer(n);
};

await rodar({
  async tituloEditado(n) {
    await n.ev(`notas.pastas.renomearItem(notas.acervo.itens.get('ataque'), 'Resumo')
      const v = notas.foco.ler().editor.vista
      v.dispatch(v.state.tr.insertText(' pessoal', 7))
      return 1`);
    await emOutra(n);
    const titulo = () =>
      n.ev(
        "return notas.documentos.notaAberta('ataque').mestre.doc.firstChild.textContent",
      );
    afirmar(
      (await titulo()) === "Resumo pessoal",
      "desfazer em outra página preserva o título editado depois de renomear",
      await titulo(),
    );
    await abrirNota(n, "ataque");
    await desfazer(n);
    afirmar(
      (await titulo()) === "Resumo",
      "na própria nota, desfaz primeiro a digitação",
    );
    await desfazer(n);
    afirmar(
      (await titulo()) === "Ataque da nota",
      "depois desfaz a troca de nome",
    );
    await desfazer(n, true);
    await desfazer(n, true);
    afirmar(
      (await titulo()) === "Resumo pessoal",
      "refazer recupera o título inteiro",
    );
  },
  async meioDoTitulo(n) {
    const nomes =
      await n.ev(`const ed = notas.foco.ler().editor, v = ed.vista, a = notas.acervo
      const titulo = () => v.state.doc.firstChild.textContent
      notas.pastas.renomearItem(a.itens.get(ed.id), 'Resumo')
      v.dispatch(v.state.tr.insertText('X', 4))
      const antes = titulo()
      ed.pagina.desfazer()
      ed.pagina.desfazer()
      ed.pagina.refazer()
      ed.pagina.refazer()
      return [antes, titulo()]`);
    afirmar(
      nomes[0] === "ResXumo" && nomes[1] === nomes[0],
      "refazer respeita a posição de quem digitou no meio do título",
      nomes,
    );
  },
  async copiaEditada(n) {
    await opcao(n, "LFO", "Duplicar");
    const id = await n.ev(`const ed = notas.foco.ler().editor, v = ed.vista
      v.dispatch(v.state.tr.insertText('meu texto ', v.state.doc.firstChild.nodeSize + 1))
      return ed.id`);
    await emOutra(n);
    const guardada = await n.ev(`await notas.acervo.salvarParaFechar()
      const item = notas.acervo.itens.get('${id}')
      return item?.titulo === 'LFO (cópia)' && JSON.stringify(item.conteudo).includes('meu texto')`);
    afirmar(guardada, "a cópia editada continua na biblioteca");
    await n.recarregarPronto();
    afirmar(
      await n.ev(
        `return notas.acervo.itens.has('${id}') && notas.documentos.notaAberta('${id}').mestre.doc.textContent.includes('meu texto')`,
      ),
      "a cópia volta com o texto ao reabrir",
    );
  },
  async extracao(n) {
    const antes = await n.doc("ataque");
    const id =
      await n.ev(`const editor = notas.foco.ler().editor, pos = editor.vista.state.doc.firstChild.nodeSize
      notas.menus.mudar({ bloco: { editor, pos, x: 200, y: 200 } })
      await new Promise(r => setTimeout(r, 100))
      ;[...document.querySelectorAll('.menu button')].find(b => b.textContent.startsWith('Extrair')).click()
      return editor.vista.state.doc.nodeAt(pos).attrs.id`);
    await emOutra(n);
    const inteira = () =>
      n.ev(
        `return notas.acervo.itens.has('${id}') && notas.documentos.notaAberta('ataque').mestre.doc.child(1).attrs.id === '${id}'`,
      );
    afirmar(
      await inteira(),
      "desfazer em outra página não exclui a nota que continua incorporada",
    );
    await abrirNota(n, "ataque");
    await desfazer(n);
    afirmar(
      (await n.doc("ataque")) === antes &&
        !(await n.ev(`return notas.acervo.itens.has('${id}')`)),
      "na origem, desfaz a extração inteira",
    );
    await abrirNota(n, "filtros");
    await desfazer(n, true);
    afirmar(
      !(await n.ev(`return notas.acervo.itens.has('${id}')`)),
      "refazer em outra página não cria uma cópia solta",
    );
    await abrirNota(n, "ataque");
    await desfazer(n, true);
    afirmar(await inteira(), "na origem, refaz a extração inteira");
  },
  async modeloRecente(n) {
    const copiou =
      await n.ev(`const a = notas.acervo, v = notas.foco.ler().editor.vista
      a.marcarModelo('ataque', true)
      const modelo = notas.modelos.modelos(false).find(m => m.nome === 'Ataque da nota')
      v.dispatch(v.state.tr.insertText('acréscimo', v.state.doc.content.size - 1))
      let id; modelo.fazer('', (x) => { id = x })
      return JSON.stringify(a.itens.get(id).conteudo).includes('acréscimo')`);
    afirmar(
      copiou,
      "uma nota de modelo inclui a última edição mesmo antes do salvamento automático",
    );
  },
  async outraNaoTrava(n) {
    const escrever = async (t) => {
      await n.ev(
        "[...[...notas.paginas][0].editores][0].vista.focus(); return 1",
      );
      await n.tecla("Control+End");
      await n.digitar(t);
      await dorme(300);
    };
    const tem = (id, t) =>
      n.ev(
        `return notas.acervo.itens.has('${id}') && notas.documentos.notaAberta('${id}').mestre.doc.textContent.includes('${t}')`,
      );
    const vezes = async (k, refazer) => {
      for (let i = 0; i < k; i++) await desfazer(n, refazer);
    };
    await abrirNota(n, "filtros");
    await escrever("EMFILTROS");
    await opcao(n, "LFO", "Duplicar");
    const id = await n.ev("return notas.foco.ler().editor.id");
    await escrever("NACOPIA");
    await emOutra(n);
    afirmar(
      !(await tem("filtros", "EMFILTROS")) && (await tem(id, "NACOPIA")),
      "uma cópia editada depois não impede de desfazer em outra página",
    );
    await desfazer(n, true);
    afirmar(
      (await tem("filtros", "EMFILTROS")) && (await tem(id, "NACOPIA")),
      "nem de refazer",
    );
    await n.ev(
      `notas.acervo.mudarEstudo({ abertas: ['${id}'], ativa: 0 }); await new Promise(r => setTimeout(r, 450)); [...[...notas.paginas][0].editores][0].vista.focus(); return 1`,
    );
    await vezes(2);
    afirmar(
      !(await n.ev(`return notas.acervo.itens.has('${id}')`)),
      "na própria cópia, desfaz o texto e depois a criação",
    );
    await abrirNota(n, "ataque");
    await n.ev(`const editor = notas.foco.ler().editor
      notas.menus.mudar({ bloco: { editor, pos: editor.vista.state.doc.firstChild.nodeSize, x: 200, y: 200 } })
      await new Promise(r => setTimeout(r, 100))
      ;[...document.querySelectorAll('.menu button')].find(b => b.textContent.startsWith('Extrair')).click()
      return 1`);
    const extraida = await n.ev(
      "return notas.documentos.notaAberta('ataque').mestre.doc.child(1).attrs.id",
    );
    await emOutra(n);
    afirmar(
      !(await tem("filtros", "EMFILTROS")) &&
        (await n.ev(`return notas.acervo.itens.has('${extraida}')`)),
      "uma extração também não",
    );
  },
});
