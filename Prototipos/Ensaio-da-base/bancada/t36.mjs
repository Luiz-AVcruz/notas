// Recuperação dos espaços a partir dos arquivos das notas.
import fs from "node:fs";
import { afirmar, dorme, noFim, rodar } from "./comum.mjs";

/** A página de antes da falha ainda poderia salvar a lista de espaços ao sair, e o teste não veria a recuperação. */
const calarPagina = (n) =>
  n.ev(`const f = window.fetch
  window.fetch = (u, o) => ['/api/estudos','/api/lote'].includes(String(u)) ? Promise.resolve(new Response('{}')) : f(u, o)
  return 1`);
async function conferirBiblioteca(n) {
  await n.recarregarPronto();
  const fora = await n.ev(`
    const a = notas.acervo, vistas = new Set(a.estudos.flatMap(e => [e.inicio, ...a.doEstudo(e.id).notas.map(i => i.id)]))
    return [...a.itens.values()].filter(i => i.tipo === 'nota' && !vistas.has(i.id)).map(i => i.titulo)`);
  afirmar(
    !fora.length,
    "todas as notas continuam acessíveis pela biblioteca ou pelo Início",
    fora,
  );
  afirmar(
    await n.ev(`return notas.acervo.itensIlegiveis.includes('estudos.json')`),
    "avisa qual arquivo não abriu",
  );
  afirmar(
    await n.ev(
      `return notas.acervo.estudos.some(e => e.id === 'exemplo' && notas.acervo.pastasDe(e.id).includes('Síntese'))`,
    ),
    "as pastas continuam no espaço de origem",
  );
}

await rodar({
  async semLista(n, s) {
    if (process.env.NUCLEO === "rust") return;
    await noFim(n);
    await n.digitar(" trecho pessoal");
    await n.ev(`return notas.acervo.salvarParaFechar()`);
    const antes = JSON.stringify(s.item("ataque"));
    afirmar(
      antes.includes("trecho pessoal"),
      "o exemplo foi editado e salvo antes da falha",
    );
    await calarPagina(n);
    s.parar();
    fs.renameSync(s.dados + "/estudos.json", s.dados + "/lista-original.json");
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
    afirmar(
      JSON.stringify(s.item("ataque")) === antes,
      "reiniciar sem estudos.json preserva o que foi escrito no exemplo",
    );
    await conferirBiblioteca(n);
  },
  async listaDanificada(n, s) {
    if (process.env.NUCLEO === "rust") return;
    await n.ev(`const a = notas.acervo
      a.criarEstudo('Outro')
      a.criar('nota', 'Outra pasta', a.notaVazia('Outra pasta'), { [a.estudo().id]: 'Manuscritos' })
      return a.salvarParaFechar()`);
    await calarPagina(n);
    fs.writeFileSync(s.dados + "/estudos.json", '{"quebrado":');
    await conferirBiblioteca(n);
    const pasta = s.dados + "/resgate/";
    afirmar(
      fs
        .readdirSync(pasta)
        .some((f) => fs.readFileSync(pasta + f, "utf8") === '{"quebrado":'),
      "o arquivo danificado fica guardado para recuperação",
    );
  },
});
