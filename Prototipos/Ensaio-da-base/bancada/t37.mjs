// Atrasos controlados no envio de uma nota e falhas ao guardar a cópia de uma janela antiga.
import fs from "node:fs";
import { afirmar, rodar } from "./comum.mjs";

const editar = `const v = notas.foco.ler().editor.vista
  v.dispatch(v.state.tr.insertText(' trecho recente', v.state.doc.content.size - 1))`;
const atrasar = `const a = notas.acervo
  await a.salvarParaFechar()
  const enviar = window.fetch
  let liberar
  const espera = new Promise(r => { liberar = r })
  window.fetch = async (url, op) => {
    if (url === '/api/lote' && op.body.includes('Envio demorado')) await espera
    return enviar(url, op)
  }
  a.alterar('lfo', { titulo: 'Envio demorado' })`;
const resgate = (s) =>
  fs
    .readdirSync(s.dados + "/resgate")
    .some(
      (f) =>
        f.endsWith("-ataque.json") &&
        fs
          .readFileSync(s.dados + "/resgate/" + f, "utf8")
          .includes("trecho recente"),
    );

await rodar({
  async salvarAgora(n, s) {
    const pedido = await n.ev(`await notas.acervo.salvarParaFechar()
      ${editar}
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }))
      const imediato = JSON.stringify(notas.acervo.itens.get('ataque')).includes('trecho recente')
      await new Promise(r => setTimeout(r, 0))
      for (let i = 0; i < 50 && document.querySelector('.situacao').textContent !== 'salvo'; i++) await new Promise(r => setTimeout(r, 20))
      return imediato`);
    afirmar(pedido, "Ctrl+S inclui as letras que ainda estão no editor");
    afirmar(
      JSON.stringify(s.item("ataque")).includes("trecho recente"),
      "o texto está no disco quando o salvamento termina",
    );
  },
  async editarAoFechar(n, s) {
    const salvo = await n.ev(`${atrasar}
      const saida = a.salvarParaFechar()
      await new Promise(r => setTimeout(r, 20))
      ${editar}
      liberar()
      return saida`);
    afirmar(
      salvo && JSON.stringify(s.item("ataque")).includes("trecho recente"),
      "fechar espera também pela edição feita enquanto salvava",
    );
  },
  async lixeiraOcupada(n) {
    const achou = await n.ev(`${atrasar}
      const envio = a.gravarTudo()
      a.excluir('filtros')
      const lista = a.lerLixeira()
      setTimeout(liberar, 150)
      const itens = await lista
      await envio
      return itens.some(x => x.item.id === 'filtros')`);
    afirmar(
      achou,
      "abrir a lixeira durante outro envio já mostra a nota que acabou de sair",
    );
  },
  async exclusaoRecusada(n) {
    const [avisou, atual] =
      await n.ev(`const a = notas.acervo, enviar = window.fetch
      const voltar = a.excluir('lfo')
      await a.gravarTudo()
      voltar()
      a.alterar('lfo', { titulo: 'Mais recente' })
      await a.gravarTudo()
      window.fetch = (url, op) => url === '/api/lote' && JSON.parse(op.body).apagar.length ? Promise.resolve(new Response('', { status: 500 })) : enviar(url, op)
      a.excluir('lfo')
      const avisou = await a.lerLixeira().then(() => false, () => true)
      window.fetch = enviar
      const lista = await a.lerLixeira()
      return [avisou, lista.find(x => x.item.id === 'lfo')?.item.titulo]`);
    afirmar(
      avisou,
      "a lixeira avisa se a exclusão falhar em vez de oferecer uma cópia antiga",
    );
    afirmar(
      atual === "Mais recente",
      "quando o servidor volta a aceitar a exclusão, a versão certa aparece",
      atual,
    );
  },
  async resgateFalhou(n, s) {
    await n.ev(`await notas.acervo.salvarParaFechar()
      await fetch('/api/acervo')
      const enviar = window.enviar = window.fetch
      window.fetch = (url, op) => url.startsWith('/api/resgate') ? Promise.resolve(new Response('', { status: 500 })) : url === '/api/lote' ? Promise.resolve(new Response('{}', { status: 409 })) : enviar(url, op)
      ${editar}
      return 1`);
    const salvo = await n.ev(`return notas.acervo.salvarParaFechar()`);
    afirmar(
      !salvo && !resgate(s),
      "uma falha no resgate impede fechar sem aviso",
    );
    const aviso =
      await n.ev(`document.querySelector('.janela-antiga button').click()
      for (let i = 0; i < 40; i++) {
        if (document.querySelector('.janela-antiga [role=alert]')) return true
        await new Promise(r => setTimeout(r, 25))
      }
      return false`);
    afirmar(aviso, "continuar avisa da falha sem recarregar a janela");
    const repetiu = await n.ev(
      `window.fetch = window.enviar; return notas.acervo.salvarParaFechar()`,
    );
    afirmar(repetiu && resgate(s), "tentar de novo grava o texto que faltava");
    afirmar(
      !JSON.stringify(s.item("ataque")).includes("trecho recente"),
      "a janela antiga não sobrescreve a nova",
    );
  },
  async excluirNaJanelaAntiga(n, s) {
    await n.ev(`await notas.acervo.salvarParaFechar()
      await fetch('/api/acervo')
      ${editar}
      notas.acervo.excluir('ataque')
      return notas.acervo.salvarParaFechar()`);
    afirmar(
      resgate(s) &&
        !JSON.stringify(s.item("ataque")).includes("trecho recente"),
      "se outra janela assumiu, a versão excluída vai para o resgate",
    );
  },
});
