// O que acompanha uma pasta quando ela muda de nome ou sai, e quem aponta para uma nota mesclada.
import { afirmar, dorme, rodar } from "./comum.mjs";
const js = JSON.stringify;
const nota = (titulo, ...corpo) => ({
  type: "doc",
  content: [
    { type: "titulo", content: [{ type: "text", text: titulo }] },
    ...corpo,
    { type: "paragraph" },
  ],
});
const criar = (n, titulo, pasta, ...corpo) =>
  n.ev(
    `const {criar,estudo}=notas.acervo; return criar('nota',${js(titulo)},${js(nota(titulo, ...corpo))},{[estudo().id]:${js(pasta)}}).id`,
  );
const no = async (n, id, tipo) =>
  JSON.parse(
    await n.ev(
      `let a=null; notas.documentos.notaAberta(${js(id)}).mestre.doc.descendants(x=>{ if(x.type.name===${js(tipo)}) a??=x.attrs }); return JSON.stringify(a)`,
    ),
  );
const desfazer = async (n) => {
  await n.ev(`notas.documentos.desfazerOuRefazer([], false, () => undefined)`);
  await dorme(200);
};
await rodar({
  async pastaRenomeada(n) {
    await criar(n, "Escala", "Teste");
    const modelo = await criar(n, "Modelo de aula", "");
    const lista = await criar(n, "Listas", "", {
      type: "consulta",
      attrs: { mostra: "notas", fora: ["pasta:Teste"] },
    });
    await n.ev(
      `notas.acervo.marcarModelo(${js(modelo)}, true); notas.modelos.definirModeloDaPasta('Teste', ${js(modelo)}); notas.pastas.renomearPasta('Teste', 'Outra')`,
    );
    const doModelo = (p) =>
      n.ev(`return notas.modelos.modeloDaPasta(${js(p)})?.id ?? null`);
    afirmar(
      (await doModelo("Outra")) === modelo,
      "a pasta renomeada continua com o modelo dela",
    );
    afirmar(
      (await no(n, lista, "consulta")).fora[0] === "pasta:Outra",
      "e continua fora das listas de que foi tirada",
    );
    await desfazer(n);
    afirmar(
      (await no(n, lista, "consulta")).fora[0] === "pasta:Teste",
      "desfazer também a mantém fora das listas",
      js(await no(n, lista, "consulta")),
    );
    afirmar(
      (await doModelo("Teste")) === modelo,
      "e devolve o modelo ao nome antigo",
    );
  },
  async subpastaRemovida(n) {
    await criar(n, "Dentro", "Cima/Baixo");
    const lista = await criar(n, "Listas", "", {
      type: "consulta",
      attrs: { mostra: "notas", fora: ["pasta:Cima/Baixo"] },
    });
    await n.ev(
      `notas.pastas.definirIconeDaPasta('Cima/Baixo', 'estrela'); notas.pastas.removerPasta('Cima/Baixo')`,
    );
    afirmar(
      (await n.ev(`return notas.acervo.estudo().icones?.Cima ?? null`)) ===
        null,
      "remover uma subpasta não passa o ícone dela para a de cima",
    );
    afirmar(
      !(await no(n, lista, "consulta")).fora.length,
      "nem esconde a de cima nas listas de que ela tinha sido tirada",
    );
  },
  async mesclada(n) {
    const a = await criar(n, "Sai", ""),
      b = await criar(n, "Fica", "");
    const quadro = await criar(n, "Quadro", "", {
      type: "kanban",
      attrs: {
        colunas: [
          {
            nome: "A fazer",
            cartoes: [{ texto: "", nota: a }, { texto: "x" }],
          },
        ],
      },
    });
    await n.ev(`notas.mesclar.juntarNotas(${js(a)}, ${js(b)})`);
    const cartoes = async () =>
      (await no(n, quadro, "kanban")).colunas[0].cartoes;
    afirmar(
      (await cartoes())[0].nota === b && (await cartoes())[1].texto === "x",
      "o cartão do kanban passa a levar à nota que ficou",
      js(await cartoes()),
    );
    await desfazer(n);
    afirmar((await cartoes())[0].nota === a, "e volta ao desfazer");
  },
});
