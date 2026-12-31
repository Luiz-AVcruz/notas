// Transforma uma parte da nota em nota própria, pelo menu, e derruba o núcleo em seguida. O trecho tem de existir em um lugar só.
// uso: node extrair.mjs [vezes] [junta | separada]   separada: a página do protótipo, que manda uma nota por vez
import fs from "node:fs";
import path from "node:path";
import { abrir, dorme, servir } from "../bancada/bancada.mjs";
import { ENSAIO, OP, pagina, temporaria } from "../pagina-solta/pasta.mjs";
const vezes = Number(process.argv[2] ?? 20),
  junta = process.argv[3] !== "separada",
  conta = {},
  mais = (x) => (conta[x] = (conta[x] ?? 0) + 1);
Object.assign(process.env, { NUCLEO: "rust", NOTAS_GUARDAR: "sqlite" });
const s = await servir({
    dist: junta ? pagina() : path.join(ENSAIO, "pagina"),
    dados: temporaria("extrair"),
  }),
  n = await abrir({ motor: "chromium", url: s.url, ...OP });
await dorme(900);
const salvo = () =>
  n.ev(
    `for (let i = 0; i < 100; i++) { if (/Salvo/i.test(document.querySelector('.situacao')?.textContent ?? '')) return true; await new Promise(r => setTimeout(r, 60)) } return document.querySelector('.situacao')?.textContent`,
  );
for (let v = 0; v < vezes; v++) {
  const nome = `Parte ${v}`,
    id = await n.ev(
      `const p = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }), i = notas.acervo.criar('nota', 'Origem ${v}', { type: 'doc', content: [{ type: 'titulo', content: [{ type: 'text', text: 'Origem ${v}' }] }, { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '${nome}' }] }, p('conteúdo número ${v} fim')] }); notas.acervo.mudarEstudo({ abertas: [i.id], ativa: 0 }); while (!document.querySelector('[data-painel="' + i.id + '"] .ProseMirror')) await new Promise(r => requestAnimationFrame(r)); return i.id`,
    );
  await salvo();
  const t = await n.ondeTexto(nome);
  await n.mover(t.x + 10, t.cy);
  await dorme(120);
  const h = await n.caixa(".alca");
  await n.clicar(h.cx, h.cy);
  await dorme(120);
  const b = await n.ev(
    `const b=[...document.querySelectorAll('.menu button')].find(x=>x.textContent.startsWith('Extrair seção')); const r=b.getBoundingClientRect(); return [r.left+10,r.top+8]`,
  );
  const clique = n.clicar(...b);
  await dorme(10 + ((v * 53) % 1100));
  s.parar();
  await clique;
  await dorme(60);
  const notas = s.notas().map(s.item),
    com = notas.filter((i) =>
      JSON.stringify(i.conteudo).includes(`conteúdo número ${v} fim`),
    ),
    origem = notas.find((i) => i.id === id),
    nova = notas.find((i) => i.titulo === nome);
  const liga = nova && JSON.stringify(origem.conteudo).includes(`"${nova.id}"`);
  mais(
    com.length === 1 &&
      (!nova ? com[0].id === id : liga && com[0].id === nova.id)
      ? nova
        ? "salvou as duas"
        : "não salvou nenhuma, e a tela tenta de novo"
      : com.length === 2
        ? "PELA METADE: trecho nas duas"
        : "PELA METADE: trecho em nenhuma",
  );
  s.voltar();
  await dorme(250);
  const voltou = await salvo();
  const fim = s
    .notas()
    .map(s.item)
    .filter((i) =>
      JSON.stringify(i.conteudo).includes(`conteúdo número ${v} fim`),
    );
  mais(
    voltou === true && fim.length === 1 && fim[0].titulo === nome
      ? "depois que o núcleo voltou, tudo salvo"
      : `NÃO SE RECUPEROU: ${voltou} ${fim.length}`,
  );
}
console.log(junta ? "tudo num pedido só" : "uma nota por vez", conta);
await n.fechar();
s.parar();
await dorme(100);
fs.rmSync(s.dados, { recursive: true, force: true });
process.exit(
  Object.keys(conta).some((o) => o.startsWith("NÃO SE RECUPEROU")) ? 1 : 0,
);
