// Defeitos da revisão de 29/12/2026: desfazer, cursor por aba, campos, tarefas repetidas e modelos.
import { afirmar, dorme, rodar } from "./comum.mjs";

const AJUDA = `const {acervo:A,documentos:D,pastas:P,menus:M}=notas,
  pausa=(ms)=>new Promise(r=>setTimeout(r,ms)),
  texto=(t)=>({type:'text',text:t}), par=(...c)=>c.length?{type:'paragraph',content:c}:{type:'paragraph'},
  fazer=(nome,...blocos)=>{const d=A.notaVazia(nome); d.content=[d.content[0],...blocos,par()]; return A.criar('nota',nome,d).id},
  abrir=async(...ids)=>{A.mudarEstudo({abertas:ids,ativa:0}); await pausa(450)},
  ed=(id)=>D.vistasDe(id)[0],
  onde=(id,serve)=>{let p; ed(id).vista.state.doc.descendants((no,x)=>{if(p===undefined&&serve(no))p=x}); return p},
  achar=(titulo)=>[...A.itens.values()].find(i=>i.titulo===titulo);`;
const ev = (n, js) => n.ev(AJUDA + js);

await rodar({
  async extracao(n) {
    const extrair = (nome) =>
      ev(
        n,
        `const id=fazer('Origem ${nome}',par(texto('Trecho ${nome}'))); await abrir(id); const p=onde(id,no=>no.type.name==='paragraph'); const e=ed(id); e.vista.focus(); notas.extracao.extrair(e,p); await pausa(300); return [id, achar('Trecho ${nome}').id]`,
      );
    const [, solta] = await extrair("solta");
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      !(await ev(n, `return A.itens.has('${solta}')`)),
      "desfazer a extração tira a nota que nasceu dela",
    );
    await n.tecla("Control+Shift+z");
    await dorme(300);
    afirmar(
      await ev(n, `return A.itens.has('${solta}')`),
      "refazer a traz de volta",
    );
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      !(await ev(n, `return A.itens.has('${solta}')`)),
      "e desfazer de novo a tira outra vez",
    );
    const [origem, citada] = await extrair("citada");
    await ev(
      n,
      `fazer('Outra',par({type:'vinculo',attrs:{id:'${citada}'}})); await pausa(100); ed('${origem}').vista.focus(); return 1`,
    );
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      await ev(
        n,
        `return A.itens.has('${citada}') && ed('${origem}').vista.state.doc.textContent.includes('Trecho citada')`,
      ),
      "a que outra nota cita continua no acervo",
    );
    const [origem2, comDados] = await extrair("com dados");
    await ev(
      n,
      `A.definirDadosDaNota('${comDados}',{propriedades:{estado:'lido'}}); ed('${origem2}').vista.focus(); return 1`,
    );
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      await ev(n, `return A.itens.has('${comDados}')`),
      "a que ganhou uma propriedade também",
    );
  },
  async cartao(n) {
    const id = await ev(
      n,
      `const id=fazer('Quadro',{type:'kanban',attrs:{colunas:[{nome:'Ideias',cartoes:[{texto:'Virar nota'}]}]}}); await abrir(id); return id`,
    );
    const antes = await ev(n, `return A.itens.size`);
    await ev(
      n,
      `document.querySelector('.cartao button[aria-label="Criar nota a partir do cartão"]').click(); await pausa(300); ed('${id}').vista.focus(); return 1`,
    );
    afirmar(
      (await ev(n, `return A.itens.size`)) === antes + 1,
      "o cartão vira uma nota",
    );
    await n.tecla("Control+z");
    await dorme(300);
    afirmar(
      await ev(
        n,
        `return A.itens.size===${antes} && ed('${id}').vista.state.doc.child(1).attrs.colunas[0].cartoes[0].texto==='Virar nota'`,
      ),
      "Ctrl+Z traz o cartão e tira a nota",
    );
    await n.tecla("Control+Shift+z");
    await dorme(300);
    afirmar(
      await ev(
        n,
        `const c=ed('${id}').vista.state.doc.child(1).attrs.colunas[0].cartoes[0]; return A.itens.size===${antes + 1} && A.itens.has(c.nota)`,
      ),
      "refazer devolve a nota e a ligação",
    );
  },
  async favoritos(n) {
    const r = await ev(
      n,
      `const a=fazer('Fav um'),b=fazer('Fav dois'),f=()=>(A.estudo().favoritos??[]).join(), era=f(); D.renomearNota(a,'Fav três'); P.favoritar(a,b); const com=f(); const d=(r)=>D.desfazerOuRefazer([],r,()=>undefined); d(false); const sem=f(),nome=A.itens.get(a).titulo; d(true); const volta=f(); P.moverParaFavoritos([b],{de:a,depois:false}); const mudou=f(); d(false); return {era,com,sem,nome,volta,mudou,fim:f()}`,
    );
    afirmar(
      r.sem === r.era && r.nome === "Fav três" && r.volta === r.com,
      "favoritar várias notas se desfaz e se refaz",
      r,
    );
    afirmar(
      r.mudou !== r.com && r.fim === r.com,
      "mudar a ordem dos favoritos também se desfaz",
      r,
    );
  },
  async cursorPorAba(n) {
    const id = await ev(
      n,
      `const id=fazer('Longa',...Array.from({length:80},(_,k)=>par(texto('Linha '+k+' de uma nota comprida')))); await abrir(id); return id`,
    );
    const por = (pos) =>
      ev(
        n,
        `const v=ed('${id}').vista; v.focus(); v.dispatch(v.state.tr.setSelection(notas.TextSelection.create(v.state.doc,${pos})).scrollIntoView()); await pausa(500); return 1`,
      );
    const estado = () =>
      ev(
        n,
        `return [ed('${id}').vista.state.selection.head, Math.round(document.querySelector('.area').scrollTop)]`,
      );
    const rolar = (y) =>
      ev(
        n,
        `const a=document.querySelector('.area'); a.dispatchEvent(new WheelEvent('wheel',{bubbles:true})); a.scrollTop=${y}; await pausa(500); return Math.round(a.scrollTop)`,
      );
    const irPara = (i) =>
      ev(
        n,
        `document.querySelectorAll('.aba')[${i}].querySelector('button').click(); await pausa(1300); return A.estudo().aba`,
      );
    await por(40);
    await rolar(100);
    await ev(
      n,
      `const e=A.estudo(); A.mudarEstudo({abas:[{id:'uma',abertas:['${id}'],ativa:0},{id:'duas',abertas:['${id}'],ativa:0}],aba:0}); await pausa(500); return 1`,
    );
    await por(40);
    await rolar(100);
    await irPara(1);
    await por(300);
    await rolar(700);
    const duas = await estado();
    await irPara(0);
    const uma = await estado();
    afirmar(
      uma[0] === 40 && uma[1] === 100,
      "cada aba guarda o seu cursor e a sua altura",
      { uma, duas },
    );
    await ev(
      n,
      `const v=ed('${id}').vista; v.dispatch(v.state.tr.insertText('abc',12)); await pausa(100); return 1`,
    );
    await irPara(1);
    const depois = await estado();
    afirmar(
      depois[0] === 303 && Math.abs(depois[1] - 700) < 3,
      "o cursor guardado acompanha o que se escreveu antes dele",
      depois,
    );
  },
  async tarefas(n) {
    const id = await ev(
      n,
      `const li=(feito,dia)=>({type:'list_item',attrs:{feito},content:[par(texto('Ensaio repetido '),{type:'data',attrs:{dia}})]}); const t=fazer('Tarefas',{type:'bullet_list',content:[li(true,'2026-12-27'),li(false,'2026-12-28'),li(false,'2026-12-29')]}); await abrir(fazer('Lista de tarefas',{type:'consulta',attrs:{mostra:'tarefas',ordem:'alterada',quantas:0}})); return t`,
    );
    const marcas = () =>
      n.ev(
        `return [...document.querySelectorAll('.tarefas [role="checkbox"]')].filter(x=>x.ariaLabel==='Ensaio repetido').map(x=>x.ariaChecked).join()`,
      );
    afirmar((await marcas()) === "false,false", "só as duas pendentes", {
      m: await marcas(),
    });
    await n.ev(
      `[...document.querySelectorAll('.tarefas [role="checkbox"]')].findLast(x=>x.ariaLabel==='Ensaio repetido').click(); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    afirmar(
      (await marcas()) === "false,true",
      "marcar uma não traz de volta a que já estava feita",
      await marcas(),
    );
    afirmar(
      await ev(
        n,
        `return A.tarefasDe(A.itens.get('${id}')).map(t=>t.feita).join()==='true,false,true'`,
      ),
      "e marca a que se clicou",
    );
  },
  async tabela(n) {
    const r = await ev(
      n,
      `const cel=(c,tipo='celula')=>({type:tipo,content:[c?par(c):par()]}),linha=(c)=>({type:'linha',content:[c]}),dia=(d)=>({type:'data',attrs:{dia:d}}); const id=fazer('Tabela',{type:'tabela',content:[linha(cel(texto('Dia'),'cabecalho')),linha(cel(dia('2026-12-31'))),linha(cel(null)),linha(cel(dia('2026-02-03'))),linha(cel(dia('2025-12-30')))]}); await abrir(id); const v=ed(id).vista, p=onde(id,no=>no.type.name==='celula'); v.dispatch(v.state.tr.setSelection(notas.TextSelection.create(v.state.doc,p+2))); const ordem=()=>v.state.doc.toJSON().content[1].content.slice(1).map(l=>l.content[0].content[0].content?.[0].attrs.dia??'').join(); notas.tabelas.ordenarPelaColuna(1)(v.state,v.dispatch); const sobe=ordem(); notas.tabelas.ordenarPelaColuna(-1)(v.state,v.dispatch); return [sobe,ordem()]`,
    );
    afirmar(
      r[0] === "2025-12-30,2026-02-03,2026-12-31," &&
        r[1] === "2026-12-31,2026-02-03,2025-12-30,",
      "uma coluna de datas fica em ordem de dia, com as vazias no fim",
      r,
    );
  },
  async localizar(n) {
    const id = await ev(
      n,
      `const id=fazer('Acentos',par(texto('um cafe\\u0301 e outro café'))); await abrir(id); ed(id).vista.focus(); return id`,
    );
    await n.tecla("Control+h");
    await dorme(300);
    await n.digitar("café");
    await dorme(200);
    await ev(
      n,
      `const c=document.querySelectorAll('.localizar input')[1]; c.focus(); return 1`,
    );
    await n.digitar("chá");
    await ev(
      n,
      `[...document.querySelectorAll('.localizar button')].find(b=>b.textContent==='Tudo').click(); await pausa(200); return 1`,
    );
    const lido = await ev(
      n,
      `return ed('${id}').vista.state.doc.child(1).textContent`,
    );
    afirmar(
      lido === "um chá e outro chá",
      "substituir leva junto o acento escrito à parte",
      lido,
    );
  },
  async pastaRecriada(n) {
    const r = await ev(
      n,
      `const e=A.estudo().id, m=fazer('Modelo'); A.marcarModelo(m,true); A.criar('nota','Dentro',A.notaVazia('Dentro'),{[e]:'Velha/Sub'}); A.mudarEstudo({pastas:['Velha','Velha/Sub'],cores:{Velha:3},icones:{'Velha/Sub':'estrela'},modeloDe:{Velha:m},ordemDe:{Velha:'criada'},ordens:{'':['pasta:Velha','x'],Velha:['y']}}); const ler=()=>{const s=A.estudo(); return JSON.stringify([s.cores,s.icones,s.modeloDe,s.ordemDe,s.ordens])}, antes=ler(); P.excluirPasta('Velha'); const sem=ler(); D.desfazerOuRefazer([],false,()=>undefined); return {antes,sem,volta:ler(),nota:!!achar('Dentro')}`,
    );
    afirmar(
      !/Velha/.test(r.sem),
      "excluir a pasta tira cor, ícone, modelo e ordem dela",
      r.sem,
    );
    afirmar(r.volta === r.antes && r.nota, "e desfazer devolve tudo", r);
  },
  async salvarCampo(n, s) {
    const id = await ev(
      n,
      `const id=fazer('Com campo',par(texto('corpo'))); A.definirDadosDaNota(id,{propriedades:{autor:'Ana'}}); await abrir(id); return id`,
    );
    if (!(await n.ev(`return !!document.querySelector('.lado-direito')`))) {
      await n.tecla("Alt+p");
      await dorme(400);
    }
    const campo = await n.caixa('.propriedades input[aria-label="autor"]');
    await n.clicar(campo.cx, campo.cy);
    await n.tecla("Control+a");
    await n.digitar("Bia");
    await n.tecla("Control+s");
    await dorme(500);
    afirmar(
      s.item(id).propriedades.autor === "Bia",
      "Ctrl+S grava o que ainda está no campo",
      s.item(id).propriedades,
    );
    afirmar(
      await n.ev(
        `return document.activeElement.ariaLabel==='autor' && document.activeElement.value==='Bia'`,
      ),
      "e o cursor continua nele",
    );
  },
  async modeloComAtributos(n) {
    const r = await ev(
      n,
      `const m=fazer('Modelo de fórmula',{type:'equacao',attrs:{tex:'x = {{pergunta:Valor}}'}},{type:'interativo',attrs:{codigo:'<b>{{pergunta:Valor}}</b><i>{{outra}}</i>',altura:100}},par({type:'vinculo',attrs:{id:'nada',texto:'Ver {{pergunta:Valor}}'}}),par(texto('{{pergunta:Vazia}}'))); A.marcarModelo(m,true); let nova; const modelo=notas.modelos.modelos(false).find(x=>x.id===m); modelo.fazer('',(id)=>{nova=id}); await pausa(100); M.ler().perguntas.pronto({Valor:'42',Vazia:''}); await pausa(200); return JSON.stringify(A.itens.get(nova).conteudo.content.slice(1))`,
    );
    afirmar(
      r.includes('"x = 42"') &&
        r.includes("<b>42</b><i>{{outra}}</i>") &&
        r.includes("Ver 42") &&
        !r.includes("pergunta"),
      "a resposta entra também em fórmula, bloco interativo e link",
      r,
    );
  },
});
