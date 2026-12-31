// Desfazer e refazer ao acaso, no meio de digitação, nota rápida, mescla e versão restaurada. Depois de cada comando, a nota tem de estar exatamente como estava naquele ponto.
//   SEMENTES=5,6  as sequências; sem isso, 1 a 6 e a 216, que já falhou
//   PASSOS=80     quantos comandos em cada uma
import { afirmar, rodar } from "./comum.mjs";
const SEMENTES = (process.env.SEMENTES ?? "1,2,3,4,5,6,216")
    .split(",")
    .map(Number),
  PASSOS = Number(process.env.PASSOS ?? 80);

const NA_PAGINA = (semente) => `
const { acervo: A, documentos: D, mesclar: J, menus: M } = notas,
  espera = (ms) => new Promise((r) => setTimeout(r, ms)),
  txt = (text) => ({ type: 'text', text }), p = (...c) => ({ type: 'paragraph', content: c }),
  nova = (t, ...c) => A.criar('nota', t, { type: 'doc', content: [{ type: 'titulo', content: [txt(t)] }, ...c] }).id,
  id = nova('Diário', p(txt('começo'))), outra = nova('Outra', p(txt('x')));
let x = ${semente} * 7919 + 1, conta = 0;
const azar = (k) => (x = (x * 48271) % 2147483647) % k, um = (l) => l[azar(l.length)], marca = () => 'M' + ++conta + '_',
  agora = () => JSON.stringify(D.notaAberta(id).mestre.doc.content.toJSON()),
  ver = async (n) => { if (A.estudo().abertas[0] === n && D.vistasDe(n).length) return; A.mudarEstudo({ abertas: [n], ativa: 0 }); for (let k = 0; k < 60 && !D.vistasDe(n).length; k++) await espera(25); await espera(40) },
  campo = (s, v) => { const c = document.querySelector(s); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c), 'value').set.call(c, v); c.dispatchEvent(new Event('input', { bubbles: true })) },
  ate = async (f) => { for (let k = 0; k < 60 && !f(); k++) await espera(25); return f() };
const acoes = {
  digitar: async () => { await ver(id); const v = D.vistasDe(id)[0].vista, l = []; v.state.doc.descendants((n, pos) => { if (n.type.name === 'paragraph') l.push(pos + 1 + azar(n.content.size + 1)) }); v.dispatch(v.state.tr.insertText(marca(), um(l)).setMeta('passo', true)) },
  apagar: async () => { await ver(id); const v = D.vistasDe(id)[0].vista, l = []; v.state.doc.descendants((n, pos) => { if (n.isText && n.text.length > 3 && pos > 9) l.push([pos, n.text.length]) }); if (!l.length) return; const [pos, t] = um(l), de = azar(t - 2); v.dispatch(v.state.tr.delete(pos + de, pos + de + 2).setMeta('passo', true)) },
  rapida: async () => { await ver(um([id, outra])); M.mudar({ captura: true }); if (!(await ate(() => document.querySelector('.captura textarea')))) return; campo('.captura textarea', um(['', '- ']) + marca()); campo('.captura footer input', 'Diário'); await espera(40); document.querySelector('form.captura').requestSubmit(); await ate(() => !document.querySelector('.captura')) },
  mesclar: async () => { const de = nova('Trazida ' + marca(), p(txt(marca()))); await ver(id); J.juntarNotas(de, id) },
  versao: async () => { await ver(id); await A.gravarTudo(); await fetch('/api/versoes/' + id, { method: 'POST', headers: A.cabecalho() }); M.mudar({ versoes: id }); if (!(await ate(() => document.querySelector('.versoes .principal')))) return M.mudar({ versoes: null }); const l = [...document.querySelectorAll('.versoes li button')]; um(l)?.click(); await espera(60); document.querySelector('.versoes .principal').click(); await ate(() => !document.querySelector(".versoes")); M.mudar({ versoes: null }) },
};
await ver(id);
const pagina = () => [...notas.paginas][0];
let estados = [agora()], onde = 0; const feito = [], soltas = new Set();
for (let k = 0; k < ${PASSOS}; k++) {
  const s = azar(10), nome = s < 3 ? 'desfazer' : s < 5 ? 'refazer' : um(['digitar', 'digitar', 'apagar', 'rapida', 'rapida', 'mesclar', 'versao']);
  if (nome === 'desfazer' || nome === 'refazer') {
    const vai = onde + (nome === 'desfazer' ? -1 : 1);
    if (vai < 0 || vai >= estados.length) continue;
    // O que não é digitação também se desfaz de outra nota.
    await ver(soltas.has(estados[Math.max(onde, vai)]) && azar(2) ? outra : id);
    feito.push(nome); pagina()[nome](); await espera(30);
    if (agora() !== estados[vai]) return { avisos: document.querySelector('.avisos')?.innerText, passos: D.notaAberta(id).pilha, feito, era: estados[vai], ficou: agora() };
    onde = vai;
  } else {
    await acoes[nome](); await espera(20);
    if (agora() === estados[onde]) continue;
    feito.push(nome); estados = [...estados.slice(0, onde + 1), agora()]; onde++;
    if (nome === 'rapida') soltas.add(estados[onde]);
  }
}
return { feito, certo: true };`;

await rodar(
  Object.fromEntries(
    SEMENTES.map((semente) => [
      `historia${semente}`,
      async (n) => {
        const r = await n.ev(NA_PAGINA(semente), 80000),
          voltas = r.feito.filter((x) => /fazer$/.test(x)).length;
        afirmar(
          r.certo && voltas > PASSOS / 8,
          `${r.feito.length} comandos, e ${voltas} vezes desfeito ou refeito no ponto certo`,
          { ...r, feito: r.feito.slice(-12) },
        );
      },
    ]),
  ),
);
