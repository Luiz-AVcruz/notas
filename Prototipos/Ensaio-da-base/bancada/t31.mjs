// Os espaços, o início como página, as listas que se atualizam e os modelos.
import { abrirNota, afirmar, dorme, opcao, rodar } from "./comum.mjs";
const inicio = async (n) => {
  await n.ev(`document.querySelector('[aria-label="Início"]').click()`);
  await dorme(600);
};
/** Cada lista da página: o título e o que há nela. */
const listas = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.consulta')].map(c=>(c.querySelector('h2, .filtros button')?.textContent ?? 'Próximo passo')+': '+[...c.querySelectorAll('.cartoes strong, .linhas strong, .tarefas li, .gravacoes strong, .nada')].map(x=>x.textContent).join(', ')).join(' | ')`,
  );
const lista = (attrs) => ({ type: "consulta", attrs }),
  p = (t) => ({
    type: "paragraph",
    content: t ? [{ type: "text", text: t }] : [],
  });
/** Uma nota com estas listas, aberta. */
const pagina = async (n, titulo, em, ...blocos) => {
  const id = await n.ev(
    `const i=notas.acervo.criar('nota',${JSON.stringify(titulo)},${JSON.stringify({ type: "doc", attrs: { larga: false }, content: [{ type: "titulo", content: [{ type: "text", text: titulo }] }, ...blocos, p("")] })},${JSON.stringify(em)}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); return i.id`,
  );
  await dorme(600);
  return id;
};
const tarefas = (...t) => ({
  type: "bullet_list",
  content: t.map(([feito, x]) => ({
    type: "list_item",
    attrs: { feito },
    content: [p(x)],
  })),
});
const clicar = async (n, seletor, k = 0) => {
  const c = await n.ev(
    `const e=document.querySelectorAll(${JSON.stringify(seletor)})[${k}]; e.scrollIntoView({block:'nearest'}); const r=e.getBoundingClientRect(); return [r.left+r.width/2,r.top+Math.min(r.height/2,20)]`,
  );
  await n.clicar(...c);
  await dorme(350);
};
await rodar({
  async inicioEPagina(n, s) {
    const antes = s.banco ? null : s.item("lfo").alterado;
    await inicio(n);
    let l = await listas(n);
    afirmar(
      /^Próximo passo: {1,2}\| Recentes: .*LFO/.test(
        l.replace("passo: |", "passo:  |"),
      ) && l.includes("Gravações: Acorde"),
      "o início já vem montado",
      l,
    );
    afirmar(
      await n.ev(
        `const e=notas.acervo.estudo(); return ![...document.querySelectorAll('.biblioteca li')].some(x=>x.textContent.startsWith(e.nome)) && document.title==='Notas'`,
      ),
      "e não aparece na lista de notas",
    );
    await n.tecla("Control+End");
    await n.digitar("Escrito no início");
    await dorme(200);
    afirmar(
      (await n.doc()).includes('paragraph("Escrito no início")'),
      "escreve-se nele como em qualquer nota",
      await n.doc(),
    );
    await abrirNota(n, "filtros");
    await inicio(n);
    afirmar((await n.doc()).includes("Escrito no início"), "e fica guardado");
    await clicar(n, ".consulta[data-mostra=gravacoes] h2");
    await n.tecla("Delete");
    await dorme(200);
    afirmar(
      !(await listas(n)).includes("Gravações"),
      "uma lista sai com Delete",
      await listas(n),
    );
    await n.tecla("Control+z");
    await dorme(200);
    afirmar((await listas(n)).includes("Gravações"), "e volta com Ctrl+Z");
    await dorme(1300);
    await n.recarregarPronto();
    await dorme(600);
    await inicio(n);
    afirmar(
      (await n.doc()).includes("Escrito no início") &&
        (await n.ev(
          `return [...notas.acervo.itens.values()].filter(i=>i.titulo===notas.acervo.estudo().nome).length`,
        )) === 1,
      "ao abrir de novo é o mesmo, sem criar outro",
    );
    if (!s.banco)
      afirmar(
        s.item("lfo").alterado === antes,
        "as outras notas não são regravadas",
      );
    await n.ev(
      `document.querySelector('[aria-label="Opções da nota"]').click()`,
    );
    await dorme(200);
    const o = await n.ev(
      `return [...document.querySelectorAll('.flutuante.menu button')].map(b=>b.firstChild.textContent||b.textContent)`,
    );
    afirmar(
      o.join().includes("Restaurar modelo original") &&
        !o.join().includes("Excluir"),
      "no menu dele dá para restaurar, e não excluir",
      o,
    );
    await n.ev(
      `[...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent.includes('Restaurar')).click()`,
    );
    await dorme(400);
    afirmar(
      !(await n.doc()).includes("Escrito"),
      "restaurar volta ao original",
    );
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(400);
    afirmar(
      (await n.doc()).includes("Escrito no início"),
      "e Ctrl+Z desfaz",
      await n.doc(),
    );
  },
  async abaVazia(n) {
    await n.ev(`document.querySelector('[aria-label="Nova aba"]').click()`);
    await dorme(500);
    await clicar(n, ".cartoes li > button");
    const a = await n.ev(
      `return notas.acervo.estudo().abertas.length+':'+notas.acervo.ehInicio(notas.acervo.estudo().abertas[0])`,
    );
    afirmar(a === "1:false", "a nota clicada toma o lugar do início", a);
    const id = await n.ev(`return notas.acervo.estudo().abertas[0]`),
      titulo = await n.ev(`return notas.acervo.itens.get('${id}').titulo`);
    await opcao(n, titulo, "Excluir");
    await dorme(500);
    afirmar(
      (await listas(n)).includes("Recentes"),
      "excluir a única nota aberta mostra o início",
      await listas(n),
    );
  },
  async opcoes(n) {
    await pagina(n, "Lista", { exemplo: "" }, lista({ mostra: "notas" }));
    await n.ev(`document.querySelector('.consulta .opcoes').click()`);
    await dorme(200);
    const por = async (nome, valor) => {
      await n.ev(
        `const l=[...document.querySelectorAll('.opcoes-da-consulta label')].find(l=>l.firstChild.textContent===${JSON.stringify(nome)}), s=l.querySelector('select'), o=[...s.options].find(o=>o.textContent===${JSON.stringify(valor)}); s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true}))`,
      );
      await dorme(200);
    };
    await por("De", "Síntese");
    await por("Ordenar por", "Nome");
    afirmar(
      (await listas(n)) ===
        "Síntese: Ataque da nota, Filtros, LFO, Osciladores, Síntese subtrativa",
      "as opções valem na hora",
      await listas(n),
    );
    await n.foto(`fotos/opcoes-da-lista-${n.motor}.png`);
    await por("Quantidade", "3");
    afirmar(
      (await listas(n)) === "Síntese: Ataque da nota, Filtros, LFO",
      "com limite",
      await listas(n),
    );
    await por("Mostrar", "Gravações");
    afirmar(
      /^Gravações · Síntese: Acorde/.test(await listas(n)),
      "e trocam o que ela mostra",
      await listas(n),
    );
    await n.tecla("Escape");
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(200);
    afirmar(
      (await listas(n)) === "Síntese: Ataque da nota, Filtros, LFO",
      "cada escolha se desfaz",
      await listas(n),
    );
  },
  async tirar(n) {
    const vivas = () =>
        n.ev(
          `return [...notas.acervo.itens.values()].map(i=>i.id+JSON.stringify(i.em ?? null)).sort().join()`,
        ),
      menu = async (seletor, nome) => {
        await n.ev(
          `const b=[...document.querySelectorAll(${JSON.stringify(seletor)})].find(x=>(x.querySelector('strong')??x).textContent.trim().startsWith(${JSON.stringify(nome)})), r=b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+9,clientY:r.top+9}))`,
        );
        await dorme(200);
        return n.ev(
          `return [...document.querySelectorAll('.flutuante.menu button')].map(b=>b.textContent).join()`,
        );
      },
      usar = async (nome) => {
        await n.ev(
          `[...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent===${JSON.stringify(nome)}).click()`,
        );
        await dorme(400);
      };
    await pagina(
      n,
      "Mesa",
      { exemplo: "" },
      lista({ mostra: "notas", ordem: "nome", quantas: 3, filtros: true }),
      lista({ mostra: "gravacoes" }),
      lista({ mostra: "favoritos" }),
    );
    await n.ev(`notas.acervo.mudarEstudo({favoritos:['lfo']})`);
    await dorme(200);
    const antes = await vivas(),
      l0 = await listas(n),
      nomes = l0.split(" | ")[0].split(": ")[1].split(", ");
    let m = await menu(".linhas li > button", nomes[1]);
    afirmar(
      /Remover/.test(m) && !/Excluir/.test(m),
      "o menu da nota remove, e não exclui",
      m,
    );
    await usar("Remover");
    afirmar(
      (await listas(n)).startsWith(`Notas: ${nomes[0]}, ${nomes[2]} |`),
      "só ela sai, e nenhuma outra toma o lugar",
      await listas(n),
    );
    afirmar((await vivas()) === antes, "e continua no acervo, na mesma pasta");
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      (await listas(n)) === l0,
      "um Ctrl+Z traz de volta",
      await listas(n),
    );
    await n.tecla("Control+Shift+z");
    await dorme(300);
    m = await menu(".filtros button[data-pasta]", "Mixagem");
    afirmar(
      /Remover/.test(m) && !/Excluir/.test(m),
      "uma pasta do filtro também só se remove",
      m,
    );
    await usar("Remover");
    afirmar(
      !(
        await n.ev(`return document.querySelector('.filtros').textContent`)
      ).includes("Mixagem") && (await vivas()) === antes,
      "e continua no acervo",
    );
    m = await menu(".gravacoes li", "Acorde com ataque de 5 ms");
    await usar("Remover");
    afirmar(
      (await listas(n)).includes("Gravações: Acorde com ataque de 300 ms |") &&
        (await vivas()) === antes,
      "uma gravação também",
      await listas(n),
    );
    await n.ev(`document.querySelector('.filtros button[data-pasta]').click()`);
    await dorme(200);
    await n.ev(`document.querySelector('.filtros button').click()`);
    await dorme(200);
    await menu(".consulta[data-mostra=favoritos] li > button", "LFO");
    await usar("Remover");
    afirmar(
      (await listas(n)).endsWith("Nenhum favorito") &&
        (await n.ev(`return !notas.acervo.estudo().favoritos.length`)) &&
        (await vivas()) === antes,
      "dos favoritos, deixa de ser favorita",
      await listas(n),
    );
    await n.foto(`fotos/home-arrumada-${n.motor}.png`);
    await dorme(1200);
    const l = await listas(n);
    await n.recarregarPronto();
    await dorme(500);
    afirmar((await listas(n)) === l, "tudo fica guardado", [
      l,
      await listas(n),
    ]);
  },
  async tarefas(n, s) {
    await n.ev(
      `notas.acervo.criar('nota','Treino',${JSON.stringify({ type: "doc", content: [{ type: "titulo", content: [{ type: "text", text: "Treino" }] }, tarefas([false, "Respirar"], [true, "Pronta"], [false, "Cantar"])] })},{exemplo:'Mixagem'})`,
    );
    await pagina(
      n,
      "Afazeres",
      { exemplo: "" },
      lista({ mostra: "tarefas", pasta: "Mixagem" }),
    );
    afirmar(
      (await listas(n)) === "Tarefas · Mixagem: Respirar, Cantar",
      "só as pendentes",
      await listas(n),
    );
    const feitas = () =>
      n.ev(
        `return JSON.stringify([...notas.acervo.itens.values()].find(i=>i.titulo==='Treino').conteudo).match(/"feito":(true|false)/g).join().replace(/"feito":/g,'')`,
      );
    await clicar(n, ".caixinha");
    await dorme(200);
    afirmar(
      (await feitas()) === "true,true,false",
      "marcar aqui marca na nota",
      await feitas(),
    );
    afirmar(
      await n.ev(`return !!document.querySelector('.tarefas .feita')`),
      "e ela fica riscada um instante",
    );
    await dorme(2800);
    afirmar(
      (await listas(n)) === "Tarefas · Mixagem: Cantar",
      "antes de sair",
      await listas(n),
    );
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      (await feitas()) === "false,true,false" &&
        (await listas(n)) === "Tarefas · Mixagem: Respirar, Cantar",
      "Ctrl+Z desmarca",
      [await feitas(), await listas(n)],
    );
    await clicar(n, ".tarefas li > button:nth-child(2)", 1);
    await dorme(500);
    await n.digitar("X");
    await dorme(200);
    const id = await n.ev(
      `return [...notas.acervo.itens.values()].find(i=>i.titulo==='Treino').id`,
    );
    afirmar(
      /Cantar?X|X?Cantar|XCantar/.test(await n.doc(id)),
      "clicar no texto leva até ela na nota",
      await n.doc(id),
    );
  },
  async pastas(n) {
    const id = await pagina(
      n,
      "Índice",
      { exemplo: "Mixagem" },
      lista({ mostra: "notas", pasta: "Síntese", ordem: "nome" }),
      lista({ mostra: "notas", pasta: "." }),
    );
    afirmar(
      (await listas(n)).endsWith("| Mixagem: Compressor na caixa"),
      "a pasta da página, sem ela mesma",
      await listas(n),
    );
    await n.ev(
      `const h=[...document.querySelectorAll('.biblioteca h2')].find(h=>h.textContent.startsWith('Síntese')); h.querySelector('.lateral').click(); await new Promise(r=>setTimeout(r,80)); [...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent==='Renomear').click(); await new Promise(r=>setTimeout(r,80))`,
    );
    await n.digitar("Som");
    await n.tecla("Enter");
    await dorme(400);
    afirmar(
      (await listas(n)).startsWith("Som: Ataque da nota, Filtros"),
      "a lista acompanha o novo nome da pasta",
      await listas(n),
    );
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(400);
    afirmar(
      (await listas(n)).startsWith("Síntese: Ataque da nota"),
      "e também a volta",
      await listas(n),
    );
    await n.ev(`notas.acervo.definirLugares('${id}',{exemplo:'Síntese'})`);
    await dorme(300);
    afirmar(
      /\| Síntese: .*LFO/.test(await listas(n)),
      "mudar a página de pasta muda a segunda",
      await listas(n),
    );
  },
  async espacos(n, s) {
    await n.ev(
      `document.querySelector('.espacos [aria-label="Novo espaço"]').click()`,
    );
    await dorme(200);
    await n.digitar("Canto");
    await n.ev(
      `document.querySelector('.icones-do-espaco button:nth-child(5)').click(); [...document.querySelectorAll('.editar-espaco select')].at(-1).value='dracula'; [...document.querySelectorAll('.editar-espaco select')].at(-1).dispatchEvent(new Event('change',{bubbles:true}))`,
    );
    await dorme(150);
    await n.foto(`fotos/novo-espaco-${n.motor}.png`);
    await n.ev(
      `[...document.querySelectorAll('.editar-espaco button')].find(b=>b.textContent==='Criar').click()`,
    );
    await dorme(600);
    const onde = () =>
      n.ev(
        `return notas.acervo.estudo().nome+' '+(document.documentElement.dataset.paleta??'padrao')`,
      );
    const canto = await onde();
    afirmar(
      canto === "Canto dracula",
      "o espaço novo abre com o tema dele",
      canto,
    );
    afirmar(
      (await listas(n)).includes("Recentes: Nenhuma nota"),
      "no início dele",
      await listas(n),
    );
    await n.tecla("Alt+1");
    await dorme(500);
    afirmar(
      (await onde()).startsWith("Envelopes") &&
        !(await onde()).endsWith("dracula"),
      "Alt+1 vai para o primeiro, com o tema geral",
      await onde(),
    );
    await clicar(n, ".espacos button", 1);
    afirmar(
      (await onde()) === "Canto dracula",
      "e o ícone na barra leva de volta",
      await onde(),
    );
    const lfo = { type: "vinculo", attrs: { id: "lfo" } };
    await pagina(
      n,
      "Som",
      { [await n.ev(`return notas.acervo.estudo().id`)]: "" },
      { type: "paragraph", content: [{ type: "text", text: "Ver " }, lfo] },
      lista({ mostra: "notas", espaco: "exemplo", pasta: "Mixagem" }),
    );
    afirmar(
      (await n.ev(
        `return document.querySelector('.vinculo').dataset.espaco`,
      )) === "Envelopes (exemplo)",
      "o link diz de que espaço é a nota",
    );
    afirmar(
      (await listas(n)) === "Mixagem: Compressor na caixa",
      "e uma lista pode mostrar outro espaço",
      await listas(n),
    );
    await n.foto(`fotos/outro-espaco-${n.motor}.png`);
    if (!s.banco) {
      await dorme(1200);
      const e = s.estudos().find((x) => x.nome === "Canto");
      afirmar(
        e.tema === "dracula" && !!e.icone && !!e.inicio,
        "tudo fica guardado",
        e,
      );
    }
  },
  async modelos(n) {
    await pagina(n, "Aula", { exemplo: "" }, p("Objetivo:"));
    await opcao(n, "Aula", "Usar como", "Modelo");
    await n.ev(
      `notas.menus.mudar({lista:{parte:'Mixagem',modelo:true,x:200,y:200}})`,
    );
    await dorme(200);
    const o = await n.ev(
      `return [...document.querySelectorAll('.escolher [role=option]')].map(o=>o.textContent)`,
    );
    afirmar(
      o.join() === "Página da pasta,Aula,Página inicial",
      "os modelos",
      o,
    );
    await n.digitar("aul");
    await n.tecla("Enter");
    await dorme(600);
    await n.digitar("Aula 1");
    await dorme(300);
    afirmar(
      (await n.doc()).startsWith('doc(titulo("Aula 1") paragraph("Objetivo:")'),
      "a nota nova tem o conteúdo e espera o nome",
      await n.doc(),
    );
    const r = await n.ev(
      `const i=[...notas.acervo.itens.values()].filter(i=>i.titulo.startsWith('Aula')); return i.map(x=>x.titulo+':'+Object.values(notas.acervo.lugares(x)).join()+':'+!!x.modelo).sort().join('|')`,
    );
    afirmar(
      r === "Aula 1:Mixagem:false|Aula::true",
      "na pasta pedida, e o modelo fica igual",
      r,
    );
    await n.ev(
      `notas.menus.mudar({lista:{parte:'Síntese',modelo:true,x:200,y:200}})`,
    );
    await dorme(200);
    await n.tecla("Enter");
    await dorme(600);
    afirmar(
      (await listas(n)).startsWith("Síntese: Ataque da nota") &&
        (await n.doc()).startsWith('doc(titulo("Síntese")'),
      "a página de uma pasta",
      [await listas(n), await n.doc()],
    );
    await n.foto(`fotos/pagina-da-pasta-${n.motor}.png`);
  },
  async usarComoInicio(n) {
    await inicio(n);
    await n.ev(`const e=notas.acervo.estudo().inicio; window.velho=e`);
    await opcao(n, "LFO", "Usar como", "Página inicial do espaço");
    await dorme(400);
    await inicio(n);
    afirmar(
      (await n.doc()).startsWith('doc(titulo("LFO")'),
      "qualquer nota pode ser o início",
      (await n.doc()).slice(0, 60),
    );
    afirmar(
      await n.ev(`return !notas.acervo.itens.has(velho)`),
      "o que veio pronto sai, se não foi mexido",
    );
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(500);
    afirmar(
      await n.ev(
        `return notas.acervo.estudo().inicio===velho && notas.acervo.itens.has(velho)`,
      ),
      "Ctrl+Z devolve",
    );
    await opcao(n, "LFO", "Usar como", "Página inicial do espaço");
    await opcao(n, "LFO", "Excluir");
    await dorme(400);
    await inicio(n);
    afirmar(
      (await listas(n)).includes("Recentes"),
      "excluir a nota que é o início faz nascer outro",
      await listas(n),
    );
    await n.ev(
      `[...document.querySelectorAll('.avisos button')].at(-1).click()`,
    );
    await dorme(500);
    await inicio(n);
    afirmar(
      (await n.doc()).startsWith('doc(titulo("LFO")'),
      "e trazê-la de volta a recoloca",
      (await n.doc()).slice(0, 60),
    );
  },
  larga: Object.assign(
    async (n) => {
      await abrirNota(n, "filtros");
      const larg = () =>
          n.ev(
            `return Math.round(document.querySelector('.ProseMirror').getBoundingClientRect().width)`,
          ),
        antes = await larg();
      await opcao(n, "Filtros", "Página larga");
      await dorme(400);
      const depois = await larg();
      afirmar(depois > antes * 1.1, "a página larga usa a janela", [
        antes,
        depois,
      ]);
      await n.ev(`notas.foco.ler().editor.vista.focus()`);
      await n.tecla("Control+z");
      await dorme(400);
      afirmar((await larg()) === antes, "e Ctrl+Z desfaz", await larg());
      afirmar(
        await n.ev(
          `const a=document.querySelector('.area'); return a.scrollWidth<=a.clientWidth+1`,
        ),
        "sem rolagem para o lado",
      );
    },
    { op: { largura: 1700, altura: 950 } },
  ),
  async inserir(n) {
    await pagina(n, "Solta", { exemplo: "Mixagem" }, p("Antes"));
    await n.tecla("Control+End");
    await n.digitar("/tarefas");
    await dorme(200);
    const o = await n.ev(
      `return [...document.querySelectorAll('.sugestoes [role=option], .flutuante [role=option]')].map(o=>o.textContent)`,
    );
    afirmar(
      o.some((x) => x.startsWith("Tarefas pendentes")),
      "o / oferece as listas",
      o,
    );
    await n.tecla("Escape");
    for (let k = 0; k < 8; k++) await n.tecla("Backspace");
    await n.digitar("/favoritos");
    await dorme(200);
    await n.tecla("Enter");
    await dorme(300);
    await n.digitar("Depois");
    await dorme(150);
    afirmar(
      /consulta.*paragraph\("Depois"\)/.test(await n.doc()),
      "e dá para continuar a escrever depois dela",
      await n.doc(),
    );
    const md = await n.ev(
      `return notas.exportar?.paraMarkdown?.(notas.foco.ler().editor.vista.state.doc.toJSON(), notas.foco.ler().editor.id) ?? null`,
    );
    if (md !== null)
      afirmar(!md.includes("undefined"), "o Markdown sai inteiro", md);
  },
  async arrastar(n) {
    await pagina(
      n,
      "Ordem",
      { exemplo: "" },
      p("Primeiro"),
      lista({ mostra: "favoritos" }),
      p("Último"),
    );
    const h = await n.caixa(".consulta h2"),
      ate = await n.ondeTexto("Primeiro");
    await n.mover(h.cx, h.cy);
    await dorme(200);
    const de = await n.caixa(".alca:not([hidden])");
    await n.mover(de.cx, de.cy);
    await n.apertar();
    for (let k = 1; k <= 8; k++) {
      await n.mover(
        de.cx + ((ate.x + 20 - de.cx) * k) / 8,
        de.cy + ((ate.y + 2 - de.cy) * k) / 8,
      );
      await dorme(40);
    }
    await dorme(150);
    await n.largar();
    await dorme(400);
    afirmar(
      /^doc\(titulo\("Ordem"\) consulta.* paragraph\("Primeiro"\)/.test(
        await n.doc(),
      ),
      "uma lista muda de lugar arrastando",
      await n.doc(),
    );
    await clicar(n, ".consulta h2");
    await n.ev(`document.querySelector('.consulta .opcoes').click()`);
    await dorme(200);
    await n.ev(
      `[...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent.includes('Adicionar coluna')).click()`,
    );
    await dorme(300);
    afirmar(
      await n.ev(`return !!document.querySelector('.coluna .consulta')`),
      "e cabe numa coluna",
      await n.doc(),
    );
  },
});
