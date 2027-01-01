// A biblioteca do estudo: cada um mostra só o que é dele, em partes, e uma nota pode aparecer em mais de um sem cópia.
import {
  abrirNota,
  afirmar,
  desdobrar,
  dorme,
  noFim,
  opcao,
  rodar,
} from "./comum.mjs";
/** A lista como se lê na tela: "Parte: nota, nota". Uma parte recolhida mostra só quantas há. */
const lista = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.biblioteca section')].map(s=>{ const h=s.querySelector('h2'), nome=h?.querySelector('span')?.textContent ?? ''; return (nome?nome+': ':'')+(s.querySelector('ul')?[...s.querySelectorAll('li')].map(l=>l.firstChild.textContent).join(', '):'('+h.querySelector('small').textContent+')') }).filter(Boolean).join(' | ')`,
  );
const escolher = async (n, texto) => {
  await n.digitar(texto);
  await dorme(80);
  const r = await n.ev(
    `return [...document.querySelectorAll('.escolher [role=option]')].map(o=>o.textContent)`,
  );
  await n.tecla("Enter");
  await dorme(200);
  return r;
};
const buscar = async (n, texto) => {
  await n.tecla("Control+k");
  await dorme(80);
  await n.digitar(texto);
  await dorme(200);
};
const doExemplo =
  "Mixagem: Compressor na caixa | Síntese: Ataque da nota, Filtros, LFO, Osciladores, Síntese subtrativa | Áudios: (2)";
await rodar({
  async cadaEstudoComASua(n) {
    afirmar(
      (await lista(n)) === doExemplo,
      "as notas aparecem em partes, e os áudios recolhidos",
      await lista(n),
    );
    await n.foto(`fotos/partes-${n.motor}.png`);
    await n.ev(`notas.acervo.criarEstudo('Canto')`);
    await dorme(450);
    afirmar(
      (await lista(n)) === "",
      "um espaço novo começa vazio",
      await lista(n),
    );
    await buscar(n, "vibrato");
    const r = await n.ev(
      `return document.querySelector('.achados strong').textContent`,
    );
    afirmar(
      r === "LFOEnvelopes (exemplo) · Síntese",
      "a busca acha em todos e diz onde fica",
      r,
    );
    await n.tecla("Enter");
    await dorme(500);
    afirmar(
      (await lista(n)) === "De outro espaço: LFO",
      "uma nota de fora, aberta aqui, aparece separada",
      await lista(n),
    );
    const d = await n.ev(
      `return document.querySelector('.biblioteca li button').title`,
    );
    afirmar(
      d.startsWith("Fica em Envelopes (exemplo) · Síntese."),
      "e conta de onde é",
      d,
    );
    await n.ev(`notas.acervo.trocarEstudo('exemplo')`);
    await dorme(400);
    afirmar(
      (await lista(n)) === doExemplo,
      "o primeiro continua igual",
      await lista(n),
    );
  },
  async mover(n, s) {
    await opcao(n, "LFO", "Mover para…");
    const o = await n.ev(
      `return [...document.querySelectorAll('.escolher [role=option]')].map(o=>o.textContent)`,
    );
    afirmar(o.join() === "Mixagem,Sem pasta", "mostra as outras partes", o);
    await n.foto(`fotos/mover-${n.motor}.png`);
    const r = await escolher(n, "Modulação");
    afirmar(
      r.join() === "Criar a pasta “Modulação”",
      "um nome novo cria a parte",
      r,
    );
    afirmar(
      /Modulação: LFO \| Síntese: Ataque da nota, Filtros, Osciladores/.test(
        await lista(n),
      ),
      "e a nota vai para ela",
      await lista(n),
    );
    await opcao(n, "Filtros", "Mover para…");
    await escolher(n, "modula");
    afirmar(
      /Modulação: Filtros, LFO \|/.test(await lista(n)),
      "escrever parte do nome basta",
      await lista(n),
    );
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(100);
    afirmar(
      /Modulação: LFO \|/.test(await lista(n)),
      "Ctrl+Z devolve ao lugar",
      await lista(n),
    );
    await opcao(n, "LFO", "Mover para…");
    await escolher(n, "sem");
    afirmar(
      (await lista(n)).includes("subtrativa | LFO |") &&
        /Modulação:  \|/.test(await lista(n)),
      "sem parte, fica depois das pastas, e a pasta vazia continua lá",
      await lista(n),
    );
    await dorme(1200);
    if (!s.banco)
      afirmar(
        s.item("lfo").em.exemplo === "" &&
          s.item("filtros").em.exemplo === "Síntese",
        "o lugar fica guardado",
        [s.item("lfo").em, s.item("filtros").em],
      );
  },
  async nomeDaParte(n) {
    const nomear = async (de, para) => {
      await n
        .ev(
          `[...document.querySelectorAll('.biblioteca h2')].find(h=>h.textContent.startsWith(${JSON.stringify(de)})).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}))`,
        )
        .catch(() => {});
      await n.ev(
        `[...document.querySelectorAll('.biblioteca h2')].find(h=>h.textContent.startsWith(${JSON.stringify(de)})).querySelector('.lateral').click(); await new Promise(r=>setTimeout(r,80)); [...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent==='Renomear').click(); await new Promise(r=>setTimeout(r,80))`,
      );
      await n.digitar(para);
      await n.tecla("Enter");
      await dorme(150);
    };
    await nomear("Mixagem", "Mistura");
    afirmar(
      /^Mistura: Compressor na caixa/.test(await lista(n)),
      "muda o nome da parte",
      await lista(n),
    );
    await nomear("Mistura", "Síntese");
    afirmar(
      /^Síntese: Ataque da nota, Compressor na caixa, Filtros/.test(
        await lista(n),
      ),
      "o nome de outra parte junta as duas",
      await lista(n),
    );
    await n.ev(`notas.foco.ler().editor.vista.focus()`);
    await n.tecla("Control+z");
    await dorme(100);
    afirmar(
      /^Mistura: Compressor na caixa \| Síntese: Ataque/.test(await lista(n)),
      "e Ctrl+Z separa",
      await lista(n),
    );
    await n.ev(
      `[...document.querySelectorAll('.biblioteca h2')].find(h=>h.textContent.startsWith('Mistura')).querySelector('.lateral').click(); await new Promise(r=>setTimeout(r,80)); [...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent==='Excluir só a pasta').click(); await new Promise(r=>setTimeout(r,150))`,
    );
    afirmar(
      /^Síntese: .*subtrativa \| Compressor na caixa \|/.test(await lista(n)),
      "desfazer a parte solta as notas, sem tirar nenhuma",
      await lista(n),
    );
  },
  async nasceNoLugar(n) {
    await abrirNota(n, "compressor");
    await n.ev(
      `document.querySelector('.biblioteca [aria-label="Nova nota"]').click(); await new Promise(r=>setTimeout(r,400))`,
    );
    await n.digitar("Gate");
    await dorme(500);
    afirmar(
      /^Mixagem: Compressor na caixa, Gate \|/.test(await lista(n)),
      "nota nova nasce na parte da nota em que se está",
      await lista(n),
    );
    await n.ev(
      `notas.acervo.mudarEstudo({abertas:['lfo'],ativa:0}); await new Promise(r=>setTimeout(r,400))`,
    );
    await noFim(n);
    await n.tecla("Enter");
    await n.digitar("ver [[Vibrato lento");
    await dorme(100);
    await n.tecla("Enter");
    await dorme(400);
    afirmar(
      /Síntese: .*Vibrato lento/.test(await lista(n)),
      "a que nasce de um vínculo também",
      await lista(n),
    );
    await n.ev(
      `[...document.querySelectorAll('.biblioteca h2')].find(h=>h.textContent.startsWith('Mixagem')).querySelector('.lateral').click(); await new Promise(r=>setTimeout(r,80)); [...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent==='Nova nota').click(); await new Promise(r=>setTimeout(r,400))`,
    );
    await n.digitar("Reverb");
    await dorme(500);
    afirmar(
      /^Mixagem: Compressor na caixa, Gate, Reverb/.test(await lista(n)),
      "e dá para criar direto numa parte",
      await lista(n),
    );
  },
  async emDoisEstudos(n, s) {
    await n.ev(`notas.acervo.criarEstudo('Canto')`);
    await dorme(400);
    await n.ev(`notas.acervo.trocarEstudo('exemplo')`);
    await dorme(400);
    await opcao(n, "LFO", "Espaço", "Adicionar a outro espaço…");
    await escolher(n, "can");
    afirmar(
      (await lista(n)) === doExemplo,
      "mostrar em outro espaço não tira daqui",
      await lista(n),
    );
    await n.ev(
      `notas.acervo.trocarEstudo(notas.acervo.estudos.find(e=>e.nome==='Canto').id)`,
    );
    await dorme(400);
    afirmar((await lista(n)) === "LFO", "e ela aparece lá", await lista(n));
    await abrirNota(n, "lfo");
    await n.digitar(" Escrito no Canto.");
    await n.ev(`notas.acervo.trocarEstudo('exemplo')`);
    await dorme(300);
    await abrirNota(n, "lfo");
    afirmar(
      (await n.doc("lfo")).includes("Escrito no Canto."),
      "é a mesma nota nos dois, não uma cópia",
    );
    await opcao(n, "LFO", "Espaço", "Remover deste espaço");
    const a = await n.ev(
      `return document.querySelector('.avisos').textContent`,
    );
    afirmar(
      !/Síntese: .*LFO/.test(await lista(n)) && a.includes("continua em Canto"),
      "tirar de um espaço deixa no outro, e o aviso diz onde",
      { a, l: await lista(n) },
    );
    await dorme(1300);
    if (s.banco) return;
    const em = Object.values(s.item("lfo").em);
    afirmar(
      em.length === 1 && em[0] === "",
      "e o disco concorda",
      s.item("lfo").em,
    );
    await opcao(n, "Osciladores", "Mover para…");
    await escolher(n, "canto");
    const b = await n.ev(
      `return document.querySelector('.avisos').textContent`,
    );
    afirmar(
      !/Osciladores/.test(await lista(n)) &&
        b.includes("“Osciladores” agora fica em Canto."),
      "mover para outro espaço avisa para onde foi",
      b,
    );
  },
  async recolher(n) {
    await n.ev(
      `[...document.querySelectorAll('.biblioteca h2 > button')].find(b=>b.textContent.startsWith('Síntese')).click()`,
    );
    await dorme(150);
    afirmar(
      (await lista(n)) ===
        "Mixagem: Compressor na caixa | Síntese: (5) | Áudios: (2)",
      "recolher mostra só quantas há",
      await lista(n),
    );
    await dorme(1900);
    await n.recarregarPronto();
    await dorme(500);
    afirmar(
      /Síntese: \(5\)/.test(await lista(n)),
      "e continua assim ao abrir de novo",
      await lista(n),
    );
    await buscar(n, "vibrato");
    await n.tecla("Enter");
    await dorme(600);
    const v = await n.ev(
      `const l=document.querySelector('.biblioteca li.ativa'), r=l?.getBoundingClientRect(); return {nota:l?.firstChild.textContent, vista:!!r&&r.top>80&&r.bottom<innerHeight}`,
    );
    afirmar(
      v.nota === "LFO" && v.vista,
      "ir para uma nota abre a parte dela, para mostrar onde se está",
      v,
    );
    await desdobrar(n, "Áudios");
    afirmar(
      /Áudios: Acorde com ataque de 5 ms, Acorde com ataque de 300 ms$/.test(
        await lista(n),
      ),
      "os áudios abrem do mesmo jeito",
      await lista(n),
    );
  },
  async deAntes(n, s) {
    if (s.banco) return;
    const fs = await import("node:fs"),
      pasta = s.dados + "/itens/";
    // Uma gravação no meio deixa na pasta um arquivo que some em seguida.
    await n.ev(`await notas.acervo.gravarTudo(); return 1`);
    for (const f of fs.readdirSync(pasta).filter((f) => f.endsWith(".json"))) {
      const d = JSON.parse(fs.readFileSync(pasta + f));
      delete d.em;
      fs.writeFileSync(pasta + f, JSON.stringify(d));
    }
    await n.recarregarPronto();
    await dorme(500);
    afirmar(
      (await lista(n)) ===
        "Ataque da nota, Compressor na caixa, Filtros, LFO, Osciladores, Síntese subtrativa | Áudios: (2)",
      "notas de antes das partes ficam no espaço que já existia",
      await lista(n),
    );
    await n.ev(`notas.acervo.criarEstudo('Canto')`);
    await dorme(400);
    afirmar(
      (await lista(n)) === "",
      "e não invadem um espaço novo",
      await lista(n),
    );
    afirmar(!("em" in s.item("lfo")), "nada é regravado só por abrir");
  },
  async espacos(n, s) {
    const abrir = async () => {
        await n.ev(`document.querySelector('.estudos > button').click()`);
        await dorme(100);
      },
      nomeNoAlto = () =>
        n.ev(
          `return document.querySelector('.estudos > button > span:not(.simbolo), .estudos > button > strong')?.textContent`,
        );
    await n.ev(`notas.acervo.criarEstudo('Teste')`);
    await dorme(400);
    await abrir();
    const botoes = () =>
      n.ev(
        `return [...document.querySelectorAll('.um-estudo')].map(e=>e.querySelector('strong')?.textContent+':'+[...e.querySelectorAll('.lateral')].map(b=>b.title.split(' ')[0]).join('+')).join(' ')`,
      );
    afirmar(
      (await botoes()) === "Envelopes (exemplo):Editar Teste:Editar+Excluir",
      "só o espaço sem notas oferece excluir",
      await botoes(),
    );
    await n.ev(
      `document.querySelectorAll('.um-estudo')[1].querySelector('.lateral').click()`,
    );
    await dorme(200);
    await n.ev(`document.querySelector('.editar-espaco input').select()`);
    await n.digitar("Rascunho");
    await n.tecla("Enter");
    await dorme(300);
    afirmar(
      (await nomeNoAlto()) === "Rascunho",
      "muda o nome do espaço",
      await nomeNoAlto(),
    );
    afirmar(
      (await n.ev(`return document.querySelector('.titulo').textContent`)) ===
        "Rascunho",
      "e o título do início acompanha",
    );
    await n.foto(`fotos/espacos-nome-${n.motor}.png`);
    await abrir();
    await n.ev(`document.querySelector('.um-estudo [title^=Excluir]').click()`);
    await dorme(400);
    const e = await n.ev(
      `return notas.acervo.estudos.map(e=>e.nome).join()+'|'+notas.acervo.estudo().nome`,
    );
    afirmar(
      e === "Envelopes (exemplo)|Envelopes (exemplo)",
      "sem notas, o espaço pode sair, e volta-se ao outro",
      e,
    );
    afirmar(
      !(await n.ev(
        `return [...notas.acervo.itens.values()].some(i=>i.titulo==='Rascunho')`,
      )),
      "com o início dele",
    );
    await n.ev(
      `[...document.querySelectorAll('.avisos button')].at(-1).click()`,
    );
    await dorme(200);
    afirmar(
      await n.ev(
        `return notas.acervo.estudos.length===2 && [...notas.acervo.itens.values()].some(i=>i.titulo==='Rascunho')`,
      ),
      "e o aviso traz os dois de volta",
    );
  },
  async filtrar(n) {
    const c = await n.caixa(".biblioteca .cabeca input");
    await n.clicar(c.cx, c.cy);
    await n.digitar("ataque");
    await dorme(150);
    afirmar(
      (await lista(n)) ===
        "Síntese: Ataque da nota | Áudios: Acorde com ataque de 5 ms, Acorde com ataque de 300 ms",
      "filtrar mostra também o que estava recolhido",
      await lista(n),
    );
    await n.tecla("Escape");
    await n.digitar("vibrato");
    await dorme(150);
    await n.ev(`document.querySelector('.biblioteca .nada button').click()`);
    await dorme(250);
    const b = await n.ev(
      `return {texto:document.querySelector('.busca input').value, achou:document.querySelector('.achados strong')?.textContent}`,
    );
    afirmar(
      b.texto === "vibrato" && b.achou === "LFOSíntese",
      "sem título assim, leva o texto para a busca, que olha tudo e diz a parte",
      b,
    );
  },
  async arrastarParaParte(n) {
    if (!n.arrastarHtml) return; // no Firefox, mouse-firefox.mjs
    const p = (t) =>
      n.ev(
        `const e=[...document.querySelectorAll('.biblioteca li > button:first-child, .biblioteca h2 > button:first-child')].find(x=>x.textContent===${JSON.stringify(t)}); const r=e.getBoundingClientRect(); return [r.left+20,r.top+12]`,
      );
    await n.arrastarHtml([await p("LFO"), await p("Compressor na caixa")]);
    await dorme(150);
    afirmar(
      /^Mixagem: Compressor na caixa, LFO \|/.test(await lista(n)),
      "soltar uma nota sobre outra leva para a parte dela",
      await lista(n),
    );
    await n.arrastarHtml([await p("LFO"), await p("Síntese")]);
    await dorme(150);
    afirmar(
      (await lista(n)) === doExemplo,
      "soltar no nome da parte também",
      await lista(n),
    );
    await n.arrastarHtml([await p("LFO"), [120, 640]]);
    await dorme(150);
    afirmar(
      (await lista(n)).includes("subtrativa | LFO |"),
      "no vazio da lista, fica sem parte",
      await lista(n),
    );
    afirmar(
      (await n.ev(`return notas.acervo.estudo().abertas.join()`)) === "ataque",
      "e arrastar não abre a nota",
    );
  },
});
