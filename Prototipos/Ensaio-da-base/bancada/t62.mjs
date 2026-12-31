// Começar um parágrafo por um sinal que sai de uma tecla morta: crase, til e acentos, no teclado ABNT2.
import { afirmar, dorme, noFim, rodar } from "./comum.mjs";
const ultimo = async (n) => (await n.doc()).slice(-130);
/** Escreve isto num parágrafo que acabou de nascer, depois de outro. */
const depoisDe = async (n, antes, texto) => {
  await noFim(n);
  await n.tecla("Enter");
  await n.digitar(`${antes}\n${texto}`);
  await dorme(120);
  return ultimo(n);
};
await rodar({
  async blocoDeCodigo(n) {
    const d = await depoisDe(n, "# Parte\ntexto", "```const a");
    afirmar(
      /paragraph\("texto"\) code_block\("const a"\)/.test(d),
      "três crases abrem o bloco de código depois de outro parágrafo",
      d,
    );
  },
  async acentos(n) {
    const d = await depoisDe(n, "# Parte\ntexto", "É assim\nàs vezes\nôps");
    afirmar(
      /paragraph\("É assim"\) paragraph\("às vezes"\) paragraph\("ôps"\)/.test(
        d,
      ),
      "um parágrafo que começa com acento não ganha uma quebra de linha",
      d,
    );
  },
  async naLista(n) {
    const d = await depoisDe(n, "[] um", "êxito\n`x` y");
    afirmar(
      /list_item\(paragraph\("um"\)\) list_item\(paragraph\("êxito"\)\) list_item\(paragraph\("x"\{code\} " y"\)\)\)/.test(
        d,
      ),
      "numa lista, cada item continua um item",
      d,
    );
  },
  async desfazer(n) {
    await depoisDe(n, "# Parte\ntexto", "é");
    await n.tecla("Control+z");
    await dorme(150);
    const d = await ultimo(n);
    afirmar(!/quebra/.test(d) && !/"é"/.test(d), "e Ctrl+Z desfaz a letra", d);
  },
  async riscadoNoComeco(n) {
    const d = await depoisDe(n, "# Parte\ntexto", "~~fora~~ dentro");
    afirmar(
      /paragraph\("fora"\{tachado\} " dentro"\)/.test(d),
      "~~ risca também no começo do parágrafo",
      d,
    );
  },
  async outrosBlocos(n) {
    let d = await depoisDe(n, "# Parte\ntexto", "# Útil\n```é = 1");
    afirmar(
      /heading1\("Útil"\) code_block\("é = 1"\)/.test(d),
      "título de seção e código também",
      d,
    );
    await n.ev(
      `const i=notas.acervo.criar('nota','',{type:'doc',content:[{type:'titulo'},{type:'paragraph'}]}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); return 1`,
    );
    await dorme(500);
    const c = await n.caixa(".paginas .titulo");
    await n.clicar(c.x + 30, c.cy);
    await n.digitar("Ênfase\né aqui");
    await dorme(120);
    d = await n.doc();
    afirmar(
      /^doc\(titulo\("Ênfase"\) paragraph\("é aqui"\)/.test(d),
      "e o título da nota",
      d,
    );
  },
});
