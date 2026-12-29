// Datas, fórmulas, código, diagramas, kanban, etiquetas no texto, tabela de notas, modelos com perguntas, captura, juntar notas e versões.
import { abrirNota, afirmar, dorme, noFim, rodar } from "./comum.mjs";
const js = JSON.stringify;
const comandar = async (n, nome) => {
  await n.tecla("Control+k");
  await dorme(200);
  await n.digitar(`>${nome}`);
  await dorme(250);
  await n.tecla("Enter");
  await dorme(400);
};
const nova = (n, titulo, corpo, mais = "{}") =>
  n.ev(
    `const {criar,estudo}=notas.acervo; const i=criar('nota',${js(titulo)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${js(titulo)}}]},...${js(corpo)}]},{[estudo().id]:''}); Object.assign(i,${mais}); return i.id`,
  );
const p = (...partes) => ({
  type: "paragraph",
  ...(partes.length
    ? {
        content: partes.map((x) =>
          typeof x === "string" ? { type: "text", text: x } : x,
        ),
      }
    : {}),
});
const abrir = async (n, id) => {
  await n.ev(
    `notas.acervo.mudarEstudo({ abertas: [${js(id)}], ativa: 0 }); await new Promise(r=>setTimeout(r,450)); notas.foco.ler().editor?.vista.focus()`,
  );
};
const doc = async (n, id) =>
  JSON.parse(
    await n.ev(
      `return JSON.stringify(notas.documentos.notaAberta(${js(id)}).mestre.doc.toJSON())`,
    ),
  );
const nos = (d, tipo) => {
  const l = [];
  const a = (x) => {
    if (x.type === tipo) l.push(x);
    x.content?.forEach(a);
  };
  a(d);
  return l;
};
const texto = (d) => (d.text ?? "") + (d.content ?? []).map(texto).join("");
const fimDe = async (n) => {
  await n.ev(`notas.foco.ler().editor.vista.focus()`);
  await n.tecla("Control+End");
};
const doTitulo = (n, t) =>
  n.ev(
    `return [...notas.acervo.itens.values()].find(i=>i.titulo===${js(t)})?.id ?? null`,
  );
await rodar({
  async datas(n) {
    const id = await nova(n, "Prazos", [p()]);
    await abrir(n, id);
    await fimDe(n);
    await n.digitar("Entregar @aman");
    await dorme(250);
    afirmar(
      (
        await n.ev(
          `return document.querySelector('.sugestoes, .flutuante [role=option]')?.textContent ?? ''`,
        )
      )
        .toLowerCase()
        .includes("amanhã"),
      "escrever @ sugere o dia",
    );
    await n.tecla("Enter");
    await dorme(200);
    const amanha = await n.ev(
      `const d=new Date(); d.setDate(d.getDate()+1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')`,
    );
    let d = await doc(n, id);
    afirmar(
      nos(d, "data")[0]?.attrs.dia === amanha &&
        texto(d).endsWith("Entregar  "),
      "Enter põe a data e um espaço",
      texto(d),
    );
    await n.ev(`document.querySelector('.ProseMirror .dia').click()`);
    await dorme(250);
    await n.foto(`fotos/data-${n.motor}.png`);
    await n.digitar("30/12/2020");
    await n.tecla("Enter");
    await dorme(250);
    d = await doc(n, id);
    afirmar(
      nos(d, "data")[0]?.attrs.dia === "2020-12-30",
      "clicar e escrever outro dia troca",
      nos(d, "data")[0]?.attrs,
    );
    await n.tecla("Control+z");
    await dorme(200);
    afirmar(
      nos(await doc(n, id), "data")[0]?.attrs.dia === amanha,
      "Ctrl+Z desfaz",
    );
    const md = await n.ev(
      `return notas.exportar?.paraMarkdown ? notas.exportar.paraMarkdown(notas.documentos.notaAberta(${js(id)}).mestre.doc.toJSON(), ${js(id)}) : null`,
    );
    if (md) afirmar(md.includes(amanha), "o Markdown tem a data", md);
  },
  async formulas(n) {
    const id = await nova(n, "Contas", [p()]);
    await abrir(n, id);
    await fimDe(n);
    await n.digitar("Sendo $x^2$ e custa R$ 5 ou R$ 6");
    await dorme(500);
    let d = await doc(n, id);
    afirmar(
      nos(d, "formula").length === 1 &&
        nos(d, "formula")[0].attrs.tex === "x^2" &&
        texto(d).includes("R$ 5 ou R$ 6"),
      "$x^2$ vira fórmula e preços não",
      texto(d),
    );
    await dorme(900);
    afirmar(
      await n.ev(`return !!document.querySelector('.formula .katex')`),
      "desenhada",
    );
    await n.tecla("Enter");
    await n.digitar("$$");
    await dorme(350);
    afirmar(
      await n.ev(
        `return document.activeElement?.closest('.campo-da-formula') != null`,
      ),
      "$$ abre o campo de uma fórmula de bloco",
    );
    await n.digitar("\\frac{a}{b}");
    await dorme(300);
    await n.foto(`fotos/formula-${n.motor}.png`);
    await n.tecla("Enter");
    await dorme(300);
    d = await doc(n, id);
    afirmar(
      nos(d, "equacao")[0]?.attrs.tex === "\\frac{a}{b}",
      "Enter guarda",
      nos(d, "equacao"),
    );
    afirmar(
      await n.ev(`return !!document.querySelector('.equacao .mfrac')`),
      "e desenha",
    );
    await n.ev(`document.querySelector('.equacao > span').click()`);
    await dorme(200);
    await n.ev(`document.querySelector('.campo-da-formula textarea').select()`);
    await n.tecla("Delete");
    await n.tecla("Enter");
    await dorme(250);
    afirmar(!nos(await doc(n, id), "equacao").length, "vazia, sai da nota");
  },
  async codigo(n) {
    const id = await nova(n, "Scripts", [p()]);
    await abrir(n, id);
    await fimDe(n);
    await n.digitar("```");
    await dorme(150);
    await n.digitar("js");
    await n.tecla("Enter");
    await dorme(150);
    await n.digitar("const a = 12 // oi");
    await dorme(250);
    let d = await doc(n, id);
    afirmar(
      nos(d, "code_block")[0]?.attrs.linguagem === "javascript" &&
        texto(nos(d, "code_block")[0]) === "const a = 12 // oi",
      "``` e o nome escolhem a linguagem",
      nos(d, "code_block")[0],
    );
    afirmar(
      await n.ev(
        `return ['palavra','numero','comentario'].every(c=>document.querySelector('.codigo .cor-'+c))`,
      ),
      "com cores",
    );
    await n.ev(
      `const s=document.querySelector('.codigo select'); s.value='mermaid'; s.dispatchEvent(new Event('change',{bubbles:true})); const v=notas.foco.ler().editor.vista; let q; v.state.doc.descendants((no,pos)=>{if(no.type.name==='code_block')q=[pos,no.nodeSize]}); v.dispatch(v.state.tr.insertText('graph LR\\n A[Voz] --> B[Mesa]',q[0]+1,q[0]+q[1]-1))`,
    );
    await dorme(500);
    await n.ev(
      `const v=notas.foco.ler().editor.vista, S=v.state.selection.constructor; v.dispatch(v.state.tr.setSelection(S.near(v.state.doc.resolve(1))))`,
    );
    for (
      let i = 0;
      i < 20 &&
      !(await n.ev(`return !!document.querySelector('.diagrama svg')`));
      i++
    )
      await dorme(300);
    afirmar(
      await n.ev(
        `return !!document.querySelector('.codigo.desenhado .diagrama svg') && getComputedStyle(document.querySelector('.codigo > pre')).display==='none'`,
      ),
      "Mermaid vira desenho e o código se esconde",
    );
    await n.foto(`fotos/diagrama-${n.motor}.png`);
    const c = await n.caixa(".diagrama svg");
    await n.clicar(c.x + c.w / 2, c.y + c.h / 2);
    await dorme(250);
    afirmar(
      await n.ev(
        `return getComputedStyle(document.querySelector('.codigo > pre')).display!=='none'`,
      ),
      "clicar no desenho mostra o código",
    );
    await n.tecla("Control+End");
    await n.ev(
      `const v=notas.foco.ler().editor.vista; let q; v.state.doc.descendants((no,pos)=>{if(no.type.name==='code_block')q=[pos,no.nodeSize]}); v.dispatch(v.state.tr.insertText('graph LR\\n A[[[ -->',q[0]+1,q[0]+q[1]-1))`,
    );
    await dorme(1200);
    afirmar(
      await n.ev(
        `return !!document.querySelector('.diagrama.com-erro') && !document.querySelector('.codigo.desenhado')`,
      ),
      "com erro, o código e o motivo ficam à vista",
    );
  },
  async kanban(n) {
    const id = await nova(n, "Projeto", [p()]);
    await abrir(n, id);
    await fimDe(n);
    await n.digitar("/kanban");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(400);
    const quadro = async () =>
      nos(await doc(n, id), "kanban")[0]?.attrs.colunas;
    afirmar(
      (await quadro())?.map((c) => c.nome).join() ===
        "A fazer,Em andamento,Concluído",
      "/kanban insere três colunas",
      await quadro(),
    );
    await n.ev(`document.querySelector('.novo-cartao').click()`);
    await dorme(200);
    await n.digitar("Gravar voz");
    await n.tecla("Enter");
    await dorme(200);
    await n.digitar("Mixar #som");
    await n.tecla("Enter");
    await dorme(200);
    await n.digitar("[[Filtros]]");
    await n.tecla("Enter");
    await dorme(200);
    await n.tecla("Escape");
    await dorme(200);
    let q = await quadro();
    afirmar(
      q[0].cartoes.length === 3 &&
        q[0].cartoes[0].texto === "Gravar voz" &&
        q[0].cartoes[2].nota === "filtros",
      "Enter abre o próximo cartão, e [[nota]] é a própria nota",
      q[0].cartoes,
    );
    const c = (s) =>
        n.ev(
          `const r=document.querySelector(${js(s)}).getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2, r.height]`,
        ),
      arrastar = async (a, b) => {
        if (n.motor === "chromium")
          await n.arrastarHtml([
            a,
            [a[0] + 6, a[1] + 4],
            [b[0], b[1], 200],
            [b[0] + 1, b[1] + 1],
          ]);
        else {
          await n.mover(a[0], a[1]);
          await n.apertar();
          for (let i = 1; i <= 8; i++) {
            await n.mover(
              a[0] + ((b[0] - a[0]) * i) / 8,
              a[1] + ((b[1] - a[1]) * i) / 8,
            );
            await dorme(40);
          }
          await dorme(150);
          await n.largar();
        }
        await dorme(400);
      };
    await arrastar(
      (await c(".colunas-do-quadro > section .cartao")).slice(0, 2),
      (
        await c(".colunas-do-quadro > section:nth-child(2) .cartoes-da-coluna")
      ).slice(0, 2),
    );
    q = await quadro();
    afirmar(
      q[0].cartoes.length === 2 && q[1].cartoes[0]?.texto === "Gravar voz",
      "arrastar muda de coluna",
      q,
    );
    await n.foto(`fotos/kanban-${n.motor}.png`);
    await n.ev(
      `document.querySelector('.cartao [aria-label^="Criar nota"]').click()`,
    );
    await dorme(300);
    q = await quadro();
    afirmar(
      q[0].cartoes[0].nota &&
        (await n.ev(
          `return notas.acervo.itens.get(${js(q[0].cartoes[0].nota)}).titulo`,
        )) === "Mixar #som",
      "um cartão vira nota",
      q[0].cartoes[0],
    );
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(300);
    await n.tecla("Control+z");
    await dorme(300);
    q = await quadro();
    afirmar(
      q[0].cartoes[0]?.texto === "Gravar voz",
      "Ctrl+Z desfaz um passo por vez",
      q,
    );
    const coluna = await c(
        ".colunas-do-quadro > section:nth-child(1) header small",
      ),
      alvo = await n.ev(
        `const r=document.querySelector('.colunas-do-quadro > section:nth-child(3)').getBoundingClientRect(); return [r.right-14,r.top+30]`,
      );
    await arrastar(coluna.slice(0, 2), alvo);
    afirmar(
      (await quadro()).map((x) => x.nome).join() ===
        "Em andamento,Concluído,A fazer",
      "a coluna também se arrasta",
      (await quadro()).map((x) => x.nome),
    );
  },
  async etiquetas(n) {
    await nova(n, "Outra", [p("Com #técnica aqui")]);
    const id = await nova(n, "Aula", [p()]);
    await abrir(n, id);
    await fimDe(n);
    await n.digitar("Hoje foi #téc");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(250);
    afirmar(
      texto(await doc(n, id)).trim() === "AulaHoje foi #técnica",
      "completa com as que já existem",
      texto(await doc(n, id)),
    );
    afirmar(
      (await n.ev(
        `return document.querySelector('.ProseMirror .tag')?.textContent`,
      )) === "#técnica",
      "com cor no texto",
    );
    const c = await n.caixa(".ProseMirror .tag");
    await n.clicar(c.x + c.w / 2, c.y + c.h / 2);
    await dorme(500);
    afirmar(
      (await n.ev(
        `return document.querySelector('.painel-de-busca input')?.value`,
      )) === "#técnica",
      "clicar busca por ela",
    );
  },
  async tabela(n) {
    await nova(
      n,
      "Hyperballad",
      [p()],
      `{propriedades:{artista:'Björk',nota:9}}`,
    );
    await nova(
      n,
      "Idioteque",
      [p()],
      `{propriedades:{artista:'Radiohead',nota:10}}`,
    );
    const id = await nova(n, "Músicas", [p()]);
    await abrir(n, id);
    await fimDe(n);
    await n.digitar("/tabela de notas");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(500);
    const linhas = () =>
      n.ev(
        `return [...document.querySelectorAll('.tabela-de-notas tbody tr')].map(l=>l.querySelector('td button span').textContent)`,
      );
    afirmar(
      (await linhas()).includes("Idioteque") &&
        (await n.ev(
          `return [...document.querySelectorAll('.tabela-de-notas th')].map(x=>x.textContent).join()`,
        )) === "Nota,artista,nota",
      "as propriedades viram colunas",
      await linhas(),
    );
    await n.ev(
      `[...document.querySelectorAll('.tabela-de-notas th button')].at(-1).click()`,
    );
    await dorme(300);
    await n.ev(
      `[...document.querySelectorAll('.tabela-de-notas th button')].at(-1).click()`,
    );
    await dorme(300);
    afirmar(
      (await linhas())[0] === "Idioteque",
      "clicar no nome ordena",
      await linhas(),
    );
    await n.foto(`fotos/tabela-de-notas-${n.motor}.png`);
    await n.ev(
      `const l=[...document.querySelectorAll('.tabela-de-notas tbody tr')].find(l=>l.textContent.includes('Hyperballad')); const i=l.querySelector('td:last-child input'); i.focus(); i.select()`,
    );
    await n.digitar("11");
    await n.tecla("Enter");
    await dorme(350);
    afirmar(
      (await linhas())[0] === "Hyperballad" &&
        (await n.ev(
          `return [...notas.acervo.itens.values()].find(i=>i.titulo==='Hyperballad').propriedades.nota`,
        )) === 11,
      "a célula muda a propriedade",
      await linhas(),
    );
  },
  async prazos(n) {
    const tarefa = (t, dia) => ({
        type: "list_item",
        attrs: { feito: false },
        content: [p(t, ...(dia ? [{ type: "data", attrs: { dia } }] : []))],
      }),
      lista = await n.ev(
        `return Object.keys(notas.acervo.itens.values().next().value.conteudo).length ? 1 : 0`,
      );
    await nova(n, "Afazeres", [
      {
        type: "bullet_list",
        content: [
          tarefa("Sem prazo"),
          tarefa("Velha ", "2020-01-02"),
          tarefa("Futura ", "2999-01-02"),
        ],
      },
    ]);
    const id = await nova(n, "Agenda", [p()]);
    await abrir(n, id);
    await fimDe(n);
    await n.digitar("/atrasadas");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(500);
    const t = await n.ev(
      `return [...document.querySelectorAll('.tarefas section')].map(s=>s.querySelector('h3').textContent+': '+[...s.querySelectorAll('li > button:nth-child(2)')].map(b=>b.textContent).join())`,
    );
    afirmar(
      lista === 1 &&
        t[0]?.startsWith("Atrasadas: Velha") &&
        t.at(-1)?.startsWith("Sem data: "),
      "atrasadas primeiro e sem data por último",
      t,
    );
    await n.foto(`fotos/prazos-${n.motor}.png`);
  },
  async modelos(n) {
    const m = await nova(
      n,
      "Nova música",
      [
        p("Artista: {{pergunta:Artista}}"),
        p("Tipo: {{pergunta:Tipo|estudo, show}} em {{data:DD/MM/AAAA}}"),
        p("Sobre {{titulo}}"),
      ],
      `{propriedades:{artista:'{{pergunta:Artista}}',situação:'a estudar'},doModelo:{titulo:'{{pergunta:Artista}} ao vivo'}}`,
    );
    await n.ev(`notas.acervo.marcarModelo(${js(m)}, true)`);
    await comandar(n, "Nova nota: Nova música");
    afirmar(
      (await n.ev(
        `return [...document.querySelectorAll('.perguntas label > span')].map(x=>x.textContent).join()`,
      )) === "Artista,Tipo",
      "pergunta cada coisa uma vez",
    );
    await n.foto(`fotos/perguntas-${n.motor}.png`);
    await n.digitar("Björk");
    await n.ev(`document.querySelector('.perguntas select').value='show'`);
    await n.tecla("Enter");
    await dorme(600);
    const id = await doTitulo(n, "Björk ao vivo");
    afirmar(!!id, "o título sai das respostas");
    if (!id) return;
    const hoje = await n.ev(
        `const d=new Date(); return [d.getDate(),d.getMonth()+1].map(x=>String(x).padStart(2,'0')).join('/')+'/'+d.getFullYear()`,
      ),
      t = texto(await doc(n, id));
    afirmar(
      t ===
        `Björk ao vivoArtista: BjörkTipo: show em ${hoje}Sobre Björk ao vivo`,
      "texto preenchido",
      t,
    );
    afirmar(
      (await n.ev(
        `const p=notas.acervo.itens.get(${js(id)}).propriedades; return p.artista+p['situação']`,
      )) === "Björka estudar",
      "propriedades também",
    );
    afirmar(
      !(await n.ev(`return !!notas.acervo.itens.get(${js(id)}).modelo`)),
      "a nota não é um modelo",
    );
    const outra = await nova(
      n,
      "Ensaio",
      [p("Antes")],
      `{propriedades:{situação:'pronta'}}`,
    );
    await abrir(n, outra);
    await fimDe(n);
    await n.tecla("Enter");
    await n.digitar("/template");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(400);
    await n.digitar("Elis");
    await n.tecla("Enter");
    await dorme(500);
    const d = texto(await doc(n, outra));
    afirmar(
      d.startsWith("EnsaioAntesArtista: Elis") && d.endsWith("Sobre Ensaio"),
      "inserir na nota aberta",
      d,
    );
    afirmar(
      (await n.ev(
        `const p=notas.acervo.itens.get(${js(outra)}).propriedades; return p.artista+p['situação']`,
      )) === "Elispronta",
      "sem trocar a propriedade que ela já tinha",
    );
    await n.ev(`const m=notas.modelos; m.definirModeloDaPasta('', ${js(m)})`);
    await n.tecla("Control+n");
    await dorme(400);
    afirmar(
      await n.ev(`return !!document.querySelector('.perguntas')`),
      "a pasta com modelo usa ele em Ctrl+N",
    );
    await n.tecla("Escape");
    await dorme(200);
    afirmar(
      !(await n.ev(`return !!document.querySelector('.perguntas')`)),
      "Esc desiste",
    );
    await abrir(n, m);
    await fimDe(n);
    await n.digitar(" {{ho");
    await dorme(300);
    await n.tecla("Enter");
    await dorme(250);
    afirmar(
      texto(await doc(n, m)).endsWith(" {{hora}}"),
      "no modelo, {{ completa",
      texto(await doc(n, m)),
    );
  },
  async captura(n) {
    await n.tecla("Control+Shift+n");
    await dorme(300);
    await n.digitar("- [ ] Ligar para o estúdio @amanhã");
    await n.foto(`fotos/captura-${n.motor}.png`);
    await n.tecla("Enter");
    await dorme(500);
    const id = await doTitulo(n, "Caixa de entrada");
    afirmar(!!id, "cria a nota Caixa de entrada");
    if (!id) return;
    let d = await doc(n, id);
    afirmar(
      nos(d, "list_item").length === 1 && nos(d, "data").length === 1,
      "com tarefa e data",
      js(d),
    );
    await n.tecla("Control+Shift+n");
    await dorme(300);
    await n.digitar("- [ ] Trocar as cordas");
    await n.tecla("Enter");
    await dorme(500);
    d = await doc(n, id);
    afirmar(
      nos(d, "list_item").length === 2 &&
        d.content.filter((x) => /list/.test(x.type)).length === 1,
      "a segunda entra na mesma lista",
      js(d),
    );
    await n.ev(
      `[...document.querySelectorAll('.avisos button')].find(b=>/Desfazer/.test(b.textContent))?.click()`,
    );
    await dorme(400);
    afirmar(
      nos(await doc(n, id), "list_item").length === 1,
      "desfazer tira só ela",
    );
  },
  async juntar(n) {
    const a = await nova(n, "Parte B", [p("Fim da história")]),
      b = await nova(n, "Parte A", [p("Começo")]),
      c = await nova(n, "Cita", [
        p("Veja ", { type: "vinculo", attrs: { id: a } }),
      ]);
    await dorme(200);
    await n.ev(`notas.mesclar.juntarNotas(${js(a)}, ${js(b)})`);
    await dorme(500);
    let d = texto(await doc(n, b));
    afirmar(
      d === "Parte AComeçoParte BFim da história" &&
        !(await n.ev(`return notas.acervo.itens.has(${js(a)})`)),
      "uma entra no fim da outra",
      d,
    );
    afirmar(
      nos(await doc(n, c), "vinculo")[0]?.attrs.id === b,
      "os links acompanham",
    );
    await n.ev(
      `[...document.querySelectorAll('.avisos button')].find(x=>/Desfazer/.test(x.textContent))?.click()`,
    );
    await dorme(500);
    d = texto(await doc(n, b));
    afirmar(
      d === "Parte AComeço" &&
        (await n.ev(`return notas.acervo.itens.has(${js(a)})`)) &&
        nos(await doc(n, c), "vinculo")[0]?.attrs.id === a,
      "desfazer devolve tudo",
      d,
    );
  },
  async versoes(n) {
    await abrirNota(n, "filtros");
    await dorme(500);
    const antes = await n.doc("filtros");
    await noFim(n);
    await n.digitar("PRIMEIRA MUDANÇA");
    await n.ev(`await notas.acervo.gravarTudo()`);
    await n.digitar(" SEGUNDA");
    await n.ev(`await notas.acervo.gravarTudo()`);
    const lista = await n.ev(
      `return (await (await fetch('/api/versoes/filtros')).json()).length`,
    );
    afirmar(lista === 1, "uma versão a cada dez minutos", lista);
    await comandar(n, "Histórico de versões");
    await dorme(500);
    await n.foto(`fotos/versoes-${n.motor}.png`);
    afirmar(
      (await n.ev(`return document.querySelectorAll('.versoes li').length`)) ===
        1,
      "aparece na lista",
    );
    await n.ev(`document.querySelector('.versoes .principal').click()`);
    await dorme(700);
    afirmar((await n.doc("filtros")) === antes, "restaurar volta ao que era");
    afirmar(
      (await n.ev(
        `return (await (await fetch('/api/versoes/filtros')).json()).length`,
      )) === 2,
      "e guarda o que havia",
    );
    await n.ev(`notas.foco.ler().editor?.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(400);
    afirmar(
      (await n.doc("filtros")).includes("SEGUNDA"),
      "Ctrl+Z desfaz a volta",
    );
  },
});
