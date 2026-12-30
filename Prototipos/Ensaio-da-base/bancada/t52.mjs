// Notas de mesmo título, cópia com propriedades, modelos que acompanham a pasta, o que apontava para uma nota mesclada e busca em dia.
import { afirmar, dorme, rodar } from "./comum.mjs";
const js = JSON.stringify;
const p = (...partes) => ({
  type: "paragraph",
  content: partes.map((x) =>
    typeof x === "string" ? { type: "text", text: x } : x,
  ),
});
const link = (id, texto = null) => ({ type: "vinculo", attrs: { id, texto } });
const embutida = (id, mais) => ({ type: "material", attrs: { id, ...mais } });
const nova = (n, titulo, corpo = [{ type: "paragraph" }], pasta = "") =>
  n.ev(
    `const {criar,estudo}=notas.acervo; return criar('nota',${js(titulo)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${js(titulo)}}]},...${js(corpo)}]},{[estudo().id]:${js(pasta)}}).id`,
  );
const doc = async (n, id) =>
  JSON.parse(
    await n.ev(
      `return JSON.stringify(notas.documentos.notaAberta(${js(id)}).mestre.doc.toJSON())`,
    ),
  );
const nos = (d, tipo) => [
  ...(d.type === tipo ? [d] : []),
  ...(d.content ?? []).flatMap((x) => nos(x, tipo)),
];
const texto = (d) => (d.text ?? "") + (d.content ?? []).map(texto).join("");
const desfazer = async (n) => {
  await n.ev(`notas.documentos.desfazerOuRefazer([], false, () => undefined)`);
  await dorme(250);
};
const refazer = async (n) => {
  await n.ev(`notas.documentos.desfazerOuRefazer([], true, () => undefined)`);
  await dorme(250);
};
const estudo = async (n) =>
  JSON.parse(await n.ev(`return JSON.stringify(notas.acervo.estudo())`));
const abrirCaptura = async (n) => {
  await n.ev(`notas.menus.menus.mudar({ captura: true })`).catch(async () => {
    await n.tecla("Control+Shift+n");
  });
  await dorme(300);
};
/** O teclado simulado da janela própria não tem todos os sinais que a lista põe no campo. */
const escreverDestino = async (n, nome) => {
  await n.ev(
    `const c=document.querySelector('.captura footer input'); c.focus(); c.select(); document.execCommand('insertText', false, ${js(nome)})`,
  );
  await dorme(200);
};
await rodar({
  async mesmoTitulo(n) {
    const a = await nova(n, "Estudos", undefined, "Canto"),
      b = await nova(n, "Estudos", undefined, "Piano");
    await n.ev(
      `notas.preferencias.mudarPreferencias?.({ notaDeCaptura: ${js(b)} }) ?? notas.preferencias.mudar({ notaDeCaptura: ${js(b)} })`,
    );
    await abrirCaptura(n);
    await n.digitar("Escala de dó");
    await n.tecla("Enter");
    await dorme(400);
    afirmar(
      texto(await doc(n, b)).includes("Escala") &&
        !texto(await doc(n, a)).includes("Escala"),
      "a nota rápida entra na nota escolhida, e não na outra de mesmo título",
      [texto(await doc(n, a)), texto(await doc(n, b))],
    );
    await abrirCaptura(n);
    await n.digitar("Respiração");
    await escreverDestino(n, "Estudos");
    afirmar(
      await n.ev(
        `return document.querySelector('.captura .principal').disabled && /mais de uma nota/.test(document.querySelector('.captura').textContent)`,
      ),
      "só o título não basta quando duas notas o têm",
    );
    await n.foto(`fotos/captura-ambigua-${n.motor}.png`);
    const opcoes = await n.ev(
      `return [...document.querySelectorAll('.captura datalist option')].map(o=>o.value).filter(v=>v.startsWith('Estudos'))`,
    );
    afirmar(
      opcoes.length === 2 && new Set(opcoes).size === 2,
      "a lista mostra onde cada uma fica",
      opcoes,
    );
    await escreverDestino(n, opcoes.find((o) => o.includes("Canto")) ?? "?");
    // O primeiro Enter pode só fechar a lista de sugestões, conforme o motor.
    await n.ev(`document.querySelector('.captura .principal').click()`);
    await dorme(400);
    afirmar(
      texto(await doc(n, a)).includes("Respiração") &&
        !texto(await doc(n, b)).includes("Respiração"),
      "e escolher uma delas salva nela",
      [texto(await doc(n, a)), texto(await doc(n, b))],
    );
  },
  async linkPeloTitulo(n) {
    const longe = await nova(n, "Escala", undefined, "Canto"),
      perto = await nova(n, "Escala", undefined, "Piano"),
      aberta = await nova(n, "Aula", undefined, "Piano");
    const colar = async (escrito) => {
      await n.ev(
        `notas.acervo.mudarEstudo({ abertas: [${js(aberta)}], ativa: 0 }); await new Promise(r=>setTimeout(r,450)); const v=notas.foco.ler().editor.vista; v.focus(); v.dispatch(v.state.tr.setSelection(notas.TextSelection.atEnd(v.state.doc))); const d=new DataTransfer(); d.setData('text/plain', ${js(escrito)}); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))`,
      );
      await dorme(300);
      return nos(await doc(n, aberta), "vinculo").at(-1)?.attrs.id;
    };
    const veio = await colar("Ver [[Escala]] hoje");
    afirmar(veio === perto, "um link colado leva à nota da mesma pasta", {
      veio,
      perto,
      longe,
    });
    afirmar(
      (await colar("Ver [[Canto/Escala]] hoje")) === longe,
      "ou à da pasta escrita no link",
    );
  },
  async duplicar(n) {
    const a = await nova(n, "Música", [p("Letra")]);
    await n.ev(
      `notas.acervo.definirDadosDaNota(${js(a)}, { icone: 'estrela', propriedades: { artista: 'Björk', nota: 9, tags: ['voz'] } })`,
    );
    const l = await n.caixa(".biblioteca");
    afirmar(!!l, "a barra lateral está à vista");
    await n.ev(
      `const l=[...document.querySelectorAll('.biblioteca li')].find(l=>l.firstChild.textContent==='Música'); l.querySelector('[aria-label^="Opções"]').click(); await new Promise(r=>setTimeout(r,100)); [...document.querySelectorAll('.flutuante.menu button')].findLast(b=>b.textContent==='Duplicar').click(); await new Promise(r=>setTimeout(r,300))`,
    );
    const copia = JSON.parse(
      await n.ev(
        `return JSON.stringify([...notas.acervo.itens.values()].find(i=>i.titulo==='Música (cópia)') ?? null)`,
      ),
    );
    afirmar(
      js(copia?.propriedades) ===
        js({ artista: "Björk", nota: 9, tags: ["voz"] }) &&
        copia.icone === "estrela",
      "a cópia leva as propriedades e o ícone",
      copia,
    );
  },
  async modeloDaPasta(n) {
    await nova(n, "Dentro", undefined, "Velha/Sub");
    const m = await nova(n, "Modelo"),
      outro = await nova(n, "De outro espaço");
    await n.ev(
      `const a=notas.acervo; a.definirDadosDaNota(${js(m)}, { modelo: true, doModelo: { pasta: 'Velha/Sub', titulo: 'Aula' } });
       const casa=a.estudo().id; a.criarEstudo('Outro'); const la=a.estudo().id; a.mudarEstudo({ pastas: ['Velha'] });
       a.definirLugares(${js(outro)}, { [la]: '' }); a.definirDadosDaNota(${js(outro)}, { modelo: true, doModelo: { pasta: 'Velha' } }); a.trocarEstudo(casa);
       notas.pastas.renomearPasta('Velha', 'Nova')`,
    );
    const pastaDe = (id) =>
      n.ev(`return notas.acervo.itens.get(${js(id)}).doModelo?.pasta ?? null`);
    afirmar(
      (await pastaDe(m)) === "Nova/Sub",
      "o destino do modelo acompanha a pasta renomeada",
      await pastaDe(m),
    );
    afirmar(
      (await n.ev(
        `return notas.acervo.itens.get(${js(m)}).doModelo.titulo`,
      )) === "Aula",
      "sem perder o título escolhido",
    );
    afirmar(
      (await pastaDe(outro)) === "Velha",
      "o de outro espaço, que tem uma pasta com o mesmo nome, fica como está",
    );
    await desfazer(n);
    afirmar((await pastaDe(m)) === "Velha/Sub", "desfazer volta o destino");
    await refazer(n);
    afirmar((await pastaDe(m)) === "Nova/Sub", "e refazer também");
    await n.ev(`notas.pastas.removerPasta('Nova/Sub')`);
    afirmar(
      (await pastaDe(m)) === "Nova",
      "sem a pasta, vale a de cima",
      await pastaDe(m),
    );
  },
  async mesclar(n) {
    const de = await nova(n, "Sai"),
      para = await nova(n, "Fica", [
        p("Começo"),
        embutida(de),
        p("Meio ", link(de)),
      ]),
      terceira = await nova(n, "Terceira", [p("t")]);
    await n.ev(
      `const {Node}=notas; const d=notas.documentos; d.mudarPorFora(${js(de)}, tr=>{ const s=tr.doc.type.schema; tr.insert(tr.doc.content.size, [s.nodeFromJSON(${js(p("Eu ", link(de)))}), s.nodeFromJSON(${js(embutida(para))})]) })`,
    );
    const lista = await nova(n, "Lista", [
      {
        type: "consulta",
        attrs: {
          mostra: "notas",
          so: true,
          ordem: "manual",
          sequencia: [terceira, de],
        },
      },
      {
        type: "consulta",
        attrs: {
          mostra: "notas",
          so: true,
          ordem: "manual",
          sequencia: [de, para],
        },
      },
    ]);
    await n.ev(
      `const a=notas.acervo; a.mudarEstudo({ favoritos: [${js(terceira)}, ${js(de)}], layouts: [{ nome: 'L', aba: 0, painel: {}, abas: [{ id: 'x', abertas: [${js(de)}, ${js(terceira)}], ativa: 1 }] }] }); notas.mesclar.juntarNotas(${js(de)}, ${js(para)})`,
    );
    await dorme(400);
    const conferir = async (quando) => {
      const d = await doc(n, para);
      afirmar(
        !js(d).includes(js(de)) && !nos(d, "material").length,
        `${quando}, nada na nota que ficou aponta para a que saiu, nem ela aparece dentro de si mesma`,
        d,
      );
      afirmar(
        nos(d, "vinculo").length === 4 &&
          nos(d, "vinculo").every((v) => v.attrs.id === para) &&
          nos(d, "vinculo")[0].attrs.texto === "Sai",
        "o que estava incorporado vira link com o nome que tinha",
        nos(d, "vinculo"),
      );
      const [l1, l2] = nos(await doc(n, lista), "consulta");
      afirmar(
        js(l1.attrs.sequencia) === js([terceira, para]) &&
          js(l2.attrs.sequencia) === js([para]),
        "a lista manual mostra a que ficou, uma vez só",
        [l1.attrs.sequencia, l2.attrs.sequencia],
      );
      const e = await estudo(n);
      afirmar(
        js(e.favoritos) === js([terceira, para]) &&
          js(e.layouts[0].abas[0].abertas) === js([para, terceira]),
        "os favoritos e os layouts também",
        [e.favoritos, e.layouts],
      );
    };
    await conferir("ao mesclar");
    await desfazer(n);
    const d = await doc(n, para),
      e = await estudo(n);
    afirmar(
      nos(d, "material")[0]?.attrs.id === de &&
        nos(d, "vinculo").length === 1 &&
        js(e.favoritos) === js([terceira, de]) &&
        js(nos(await doc(n, lista), "consulta")[1].attrs.sequencia) ===
          js([de, para]),
      "desfazer devolve tudo",
      [d, e.favoritos],
    );
    await refazer(n);
    await conferir("ao refazer");
  },
  async mesclarDesenho(n) {
    const traco = {
      id: "t1",
      type: "text",
      text: "olha",
      originalText: "olha",
      x: 5,
      y: 5,
      width: 40,
      height: 20,
      isDeleted: false,
    };
    const de = await nova(n, "Sai", [p("x")]),
      para = await nova(n, "Fica", [embutida(de, { tracos: [traco] })]);
    await n.ev(`notas.mesclar.juntarNotas(${js(de)}, ${js(para)})`);
    await dorme(300);
    afirmar(
      js(await doc(n, para)).includes('"olha"'),
      "o que foi escrito sobre a nota incorporada continua na página",
      await doc(n, para),
    );
    n.erros.length = 0;
  },
  async buscaEmDia(n) {
    const alvo = await nova(n, "Xilofone");
    const cita = await nova(n, "Percussão", [
      p("Veja ", link(alvo)),
      {
        type: "bullet_list",
        content: [
          {
            type: "list_item",
            attrs: { feito: false },
            content: [p("Afinar ", link(alvo))],
          },
        ],
      },
    ]);
    const acha = (q) =>
      n.ev(`return notas.acervo.buscar(${js(q)}).map(a=>a.item.id)`);
    afirmar(
      (await acha("xilofone")).includes(cita) &&
        (await acha("tarefa:xilofone")).includes(cita),
      "a busca acha a nota pelo título do link",
    );
    await n.ev(`notas.documentos.renomearNota(${js(alvo)}, 'Marimba')`);
    await dorme(500);
    afirmar(
      (await acha("marimba")).includes(cita) &&
        !(await acha("xilofone")).includes(cita),
      "e pelo título novo depois de renomear",
      [await acha("marimba"), await acha("xilofone")],
    );
    afirmar(
      (await acha("tarefa:marimba")).includes(cita),
      "também nas tarefas",
    );
    await n.ev(
      `notas.acervo.definirDadosDaNota(${js(cita)}, { propriedades: { situação: 'aberta' } })`,
    );
    await n.tecla("Control+k");
    await dorme(200);
    await n.digitar("[situação:aberta]");
    await dorme(300);
    const aVista = () =>
      n.ev(
        `return [...document.querySelectorAll('#achados strong')].some(e=>e.textContent.startsWith('Percussão'))`,
      );
    afirmar(await aVista(), "o filtro por propriedade mostra a nota");
    await n.ev(
      `notas.acervo.definirDadosDaNota(${js(cita)}, { propriedades: { situação: 'pronta' } })`,
    );
    await dorme(300);
    afirmar(!(await aVista()), "e ela sai quando a propriedade muda");
    await n.tecla("Escape");
    await dorme(150);
    await n.tecla("Control+Shift+f");
    await dorme(300);
    await n.digitar("[situação:pronta]");
    await dorme(300);
    const noPainel = () =>
      n.ev(
        `return [...document.querySelectorAll('.painel-de-busca .nome')].some(e=>e.textContent.startsWith('Percussão'))`,
      );
    afirmar(await noPainel(), "o painel de busca mostra a nota");
    await n.ev(
      `notas.acervo.definirDadosDaNota(${js(cita)}, { propriedades: { situação: 'aberta' } })`,
    );
    await dorme(300);
    afirmar(!(await noPainel()), "e também a tira quando a propriedade muda");
  },
});
