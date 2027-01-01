// O que só aparece no percurso inteiro: gravar e parar com o servidor fora, a resposta que se perde depois de gravar, quem escreve por dois reinícios, trechos parecidos com destinos diferentes, o traço que passa por versão e extração, duas edições do mesmo PDF e a cópia do dia sem o histórico.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PROJETO } from "./bancada.mjs";
import { afirmar, dorme, pdf, rodar } from "./comum.mjs";
const { preparar, entregar } = await import(PROJETO + "/trazer/trazer.mjs");
const { copiarTodoDia } = await import(PROJETO + "/copia.ts");

const js = JSON.stringify,
  TMP = path.join(os.homedir(), ".cache/notas-ensaio/tmp"),
  rust = process.env.NUCLEO === "rust";
const esperar = async (f, limite = 12000) => {
  for (let t = Date.now(); Date.now() - t < limite; await dorme(80)) {
    const r = await Promise.resolve()
      .then(f)
      .catch(() => null);
    if (r) return r;
  }
  return null;
};
/** O começo de todo código que roda na página. */
const P = `const A=notas.acervo,D=notas.documentos,S=notas.som,T=notas.TextSelection,txt=(t)=>({type:'text',text:t}),p=(...c)=>({type:'paragraph',...(c.length?{content:c.map(txt)}:{})}),
  nova=(t,...c)=>A.criar('nota',t,{type:'doc',content:[{type:'titulo',content:[txt(t)]},...c]}).id,
  espera=(ms)=>new Promise(r=>setTimeout(r,ms)), ver=async(id)=>{A.mudarEstudo({abertas:[id],ativa:0}); await espera(500)},
  vista=(id)=>D.vistasDe(id)[0].vista, noFim=(id)=>{const v=vista(id); v.focus(); v.dispatch(v.state.tr.setSelection(T.atEnd(v.state.doc))); return v},
  achar=(id,serve)=>{let r; vista(id).state.doc.descendants((no,x)=>{if(r===undefined&&serve(no)) r=x}); return r};`;
const ev = (n, c) => n.ev(P + c);
const reabrir = async (n) => {
  afirmar(
    await ev(n, `return A.salvarParaFechar()`),
    "salva tudo antes de fechar",
  );
  await n.recarregarPronto();
  await dorme(500);
};
/** Anota pela janela da nota rápida. */
const anotar = (n, texto, destino, salvar = true) =>
  ev(
    n,
    `notas.menus.mudar({captura:true}); await espera(250);
    const campo=(s,v)=>{const c=document.querySelector(s); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c),'value').set.call(c,v); c.dispatchEvent(new Event('input',{bubbles:true}))};
    campo('.captura textarea',${js(texto)}); campo('.captura footer input',${js(destino)}); await espera(120); ${salvar ? "document.querySelector('form.captura').requestSubmit(); await espera(350);" : ""} return 1`,
  );

// ---------- gravação ----------
/** Guarda na página tudo o que o gravador entrega, para comparar com o que chegou ao disco. */
const GUARDAR_CAPTURA = `const comecar=MediaRecorder.prototype.start; MediaRecorder.prototype.start=function(...a){window.__partes=[]; this.addEventListener('dataavailable',e=>{if(e.data.size) __partes.push(e.data)}); return comecar.apply(this,a)};`;
const gravar = async (n) => {
  await n.tecla("Alt+g");
  const id = await esperar(() =>
    ev(n, `const s=S.som.ler(); return s.gravando&&s.audio`),
  );
  await dorme(600);
  return id;
};
const pararDeGravar = async (n) => {
  await n.tecla("Alt+g");
  await esperar(() => ev(n, `return !S.som.ler().gravando`));
};
/** Escreve a palavra no fim da nota e a sublinha. Devolve o segundo da gravação em cada gesto. */
const marcar = async (n, id, palavra) => {
  const agora = `return S.posicao(S.som.ler().audio)`;
  await ev(n, `noFim(${js(id)}); return 1`);
  await dorme(120);
  const escrita = await ev(n, agora);
  await n.digitar(palavra);
  await dorme(300);
  const c = await n.ondeTexto(palavra);
  await n.tecla("Alt+c");
  await dorme(120);
  await ev(
    n,
    `addEventListener('pointerdown',()=>{window.__risco=S.posicao(S.som.ler().audio)},{once:true,capture:true}); return 1`,
  );
  await n.riscar([
    [c.x, c.y + c.h],
    [c.x + c.w, c.y + c.h + 1],
  ]);
  await dorme(350);
  await n.tecla("Escape");
  await dorme(120);
  return { escrita, risco: await n.ev(`return window.__risco`) };
};
/** As palavras e os traços de uma nota, com o momento de cada um. */
const ligados = (conteudo) => {
  // Os campos podem voltar do disco em outra ordem.
  const campos = (m) =>
      m ? { audio: m.audio, t: m.t, fim: m.fim, exato: m.exato } : null,
    textos = [],
    tracos = [],
    andar = (x) => {
      if (x.text)
        textos.push([
          x.text,
          campos(x.marks?.find((m) => m.type === "momento")?.attrs),
        ]);
      for (const y of [x, ...(x.marks ?? [])].flatMap(
        (m) => m.attrs?.tracos ?? [],
      ))
        tracos.push([y.id, campos(y.customData?.momento)]);
      x.content?.forEach(andar);
    };
  andar(conteudo);
  return { textos, tracos };
};
/** Se a palavra e o traço apontam para esta gravação, no segundo em que foram feitos. */
const confere = (conteudo, audio, palavra, quando) => {
  const { textos, tracos } = ligados(conteudo),
    perto = (m, t) => m?.audio === audio && Math.abs(m.t - t) < 0.9;
  return (
    textos.some(([t, m]) => t.includes(palavra) && perto(m, quando.escrita)) &&
    tracos.some(([, m]) => perto(m, quando.risco))
  );
};

await rodar({
  async pararSemServidor(n, s) {
    const a = await ev(
      n,
      `${GUARDAR_CAPTURA} const id=nova('Ensaio um',p('Abertura'),p()); await ver(id); noFim(id); await A.gravarTudo(); return id`,
    );
    const audio = await gravar(n),
      primeira = await marcar(n, a, "Primeira");
    await dorme(900);
    const b = await ev(
      n,
      `const id=nova('Ensaio dois',p('Segundo caderno'),p()); await ver(id); await A.gravarTudo(); return id`,
    );
    s.parar();
    await dorme(500);
    const segunda = await marcar(n, b, "Segunda");
    await dorme(1200);
    await pararDeGravar(n);
    await dorme(900);
    s.voltar();
    await esperar(async () => (await fetch(s.url)).ok);
    await esperar(() => ev(n, `return A.gravarTudo()`), 20000);
    await dorme(800);
    const { arquivo, duracao } = s.item(audio).conteudo,
      disco = fs.readFileSync(path.join(s.dados, "midia", arquivo)),
      captura = Buffer.from(
        await n.ev(
          `const d=new Uint8Array(await new Blob(__partes).arrayBuffer()); let t=''; for(let k=0;k<d.length;k+=12000) t+=String.fromCharCode(...d.subarray(k,k+12000)); return btoa(t)`,
        ),
        "base64",
      );
    afirmar(
      captura.length > 20000 && disco.equals(captura),
      "parar de gravar com o servidor fora não perde nem um byte do áudio",
      { disco: disco.length, captura: captura.length },
    );
    const ouvida = await n.ev(
      `const b=await (await fetch('/api/midia/${arquivo}')).arrayBuffer(); return (await new OfflineAudioContext(1,1,44100).decodeAudioData(b)).duration`,
    );
    afirmar(
      Math.abs(ouvida - duracao) < 0.8 && ouvida > segunda.risco,
      "o arquivo toca inteiro e dura o que o Notas diz",
      { ouvida, duracao, segunda },
    );
    await reabrir(n);
    const notas = [s.item(a).conteudo, s.item(b).conteudo];
    afirmar(
      confere(notas[0], audio, "Primeira", primeira) &&
        confere(notas[1], audio, "Segunda", segunda),
      "as duas notas guardam o segundo de cada palavra e de cada traço",
      { primeira, segunda, notas: notas.map(ligados) },
    );
    n.erros.length = 0;
  },
  async respostaPerdidaComTresRapidas(n, s) {
    const textos = ["AULA_A piano", "AULA_B piano", "ARRANJO_C"],
      vezes = (t) =>
        s
          .notas()
          .map((id) => s.item(id))
          .flatMap((i) =>
            Array(js(i.conteudo).split(t).length - 1).fill(i.titulo),
          ),
      campo = `document.querySelector('.captura textarea')?.value ?? null`;
    await ev(
      n,
      `await A.gravarTudo(); const f=window.fetch; window.fetch=async(u,o)=>{const r=await f(u,o); if(String(u).includes('/api/lote')) throw new TypeError('a resposta se perdeu'); return r}; return 1`,
    );
    await anotar(n, textos[0], "Diário de aula");
    await dorme(400);
    await anotar(n, textos[1], "Diário de aula");
    await esperar(() => textos.slice(0, 2).every((t) => vezes(t).length));
    await anotar(n, textos[2], "Outra nota", false);
    await n.recarregar().catch(() => {});
    await dorme(2500);
    afirmar(
      textos.slice(0, 2).every((t) => vezes(t).length === 1),
      "as que o servidor gravou estão no disco uma vez só",
      textos.map(vezes),
    );
    const voltaram = [];
    for (let k = 0; k < 4; k++) {
      const t = await n.ev(`return ${campo}`);
      if (!t) break;
      voltaram.push(t);
      await ev(
        n,
        `document.querySelector('form.captura').requestSubmit(); await espera(500); return A.gravarTudo()`,
      );
    }
    // A primeira também pode voltar: a nota mudou depois dela, e na dúvida o Notas prefere repetir a perder.
    afirmar(
      voltaram.includes(textos[2]) && !voltaram.includes(textos[1]),
      "a que faltava salvar volta como rascunho, e a última gravada não",
      voltaram,
    );
    await reabrir(n);
    const [um, dois, tres] = textos.map(vezes);
    afirmar(
      um.length > 0 &&
        um.every((t) => t === "Diário de aula") &&
        js([dois, tres]) === js([["Diário de aula"], ["Outra nota"]]),
      "nenhuma se perde, e cada uma fica só na nota escolhida",
      { um, dois, tres },
    );
    n.erros.length = 0;
  },
  async escritaPorDoisReinicios(n, s) {
    if (s.banco || rust) return; // só o servidor de arquivos troca o arquivo inteiro
    const id = await ev(
        n,
        `const id=nova('De fora',p('ESCRITO_AQUI')); await ver(id); await A.gravarTudo(); return id`,
      ),
      f = `${s.dados}/itens/${id}.json`,
      velha = Math.floor(Date.now() / 1000) - 120;
    fs.utimesSync(f, velha, velha);
    await n.recarregarPronto();
    const antes = fs.statSync(f),
      deles = Buffer.from(
        fs.readFileSync(f, "utf8").replace("ESCRITO_AQUI", "ESCRITO_FORA"),
      ),
      fd = fs.openSync(f, "r+");
    await ev(
      n,
      `const v=noFim(${js(id)}); v.dispatch(v.state.tr.insertText(' MAIS_TEXTO')); await A.gravarTudo(); const f=window.fetch; window.fetch=(u,o)=>String(u).startsWith('/api/')?new Promise(()=>{}):f(u,o); return 1`,
    );
    for (let k = 0; k < 2; k++) {
      s.parar();
      await dorme(300);
      s.voltar();
      await esperar(async () => (await fetch(s.url + "api/acervo?espiar")).ok);
      await dorme(1200);
    }
    fs.writeSync(fd, deles, 0, deles.length, 0);
    fs.futimesSync(fd, velha, velha);
    const depois = fs.fstatSync(fd);
    fs.closeSync(fd);
    afirmar(
      depois.size === antes.size && depois.mtimeMs === antes.mtimeMs,
      "o arquivo de fora tem o mesmo tamanho e a mesma data",
      { antes: [antes.size, antes.mtimeMs], depois: [depois.size] },
    );
    await esperar(() => !fs.readdirSync(s.dados + "/trocados").length, 20000);
    await n.recarregarPronto();
    const versoes = await (await fetch(`${s.url}api/versoes/${id}`)).json();
    afirmar(
      versoes.some((v) => js(v.conteudo).includes("ESCRITO_FORA")),
      "o que outro programa escreve depois de dois reinícios vira uma versão da nota",
      versoes.map((v) => js(v.conteudo)),
    );
    afirmar(
      js(s.item(id)).includes("MAIS_TEXTO"),
      "e a nota fica com o que se escreveu aqui",
    );
    n.erros.length = 0;
  },
  async parecidosComODestinoCerto(n, s) {
    const f = (t) => ["formula", t],
      c = (t) => ["code", t],
      l = (rotulo, para) => ["link", rotulo, para ?? rotulo],
      v = (rotulo, titulo) => ["vinculo", rotulo, titulo ?? rotulo],
      // O que se escreve e o que tem de sair, na ordem. Sem o segundo, o texto fica como foi escrito.
      casos = [
        [
          "**Correção** $x-1$ e `x-1`, depois $x-10$ e `x-10`, por fim $x-1$ e `x-1`.",
          [f("x-1"), c("x-1"), f("x-10"), c("x-10"), f("x-1"), c("x-1")],
        ],
        [
          "- **Regra** $>0$ e `>=0`\n- **Exemplo** $>0$ e `>=0`",
          [f(">0"), c(">=0"), f(">0"), c(">=0")],
        ],
        [
          "| **Passo** | **Cálculo** | **Código** |\n|---|---|---|\n| A | $x+1$ | `x+1` |\n| B | $x+10$ | `x+10` |\n| C | $x+1$ | `x+1` |",
          [f("x+1"), c("x+1"), f("x+10"), c("x+10"), f("x+1"), c("x+1")],
        ],
        ["**Fórmula**\n\n$$\nx\n- 1\n$$\n\n**Aplicar** $$x\n- 1$$ ponto", null],
        ["**Exemplo** `x\n+ 1` ponto\n\n```txt\nx\n+ 1\n```", null],
        ["> **Aula** `x\n> - 1` ponto\n\n```txt\nx\n- 10\n```", null],
        [
          "**Aula** ~5 min em https://escola.org/~ana/aula_1 ou https://escola.org/~ana/aula_10 e https://escola.org/~ana/aula_1.",
          [
            l("https://escola.org/~ana/aula_1"),
            l("https://escola.org/~ana/aula_10"),
            l("https://escola.org/~ana/aula_1"),
          ],
        ],
        [
          "**Atalhos** [A](https://a.test/a_b) e [B](https://a.test/a_b2) e [C](https://a.test/a_b).",
          [
            l("A", "https://a.test/a_b"),
            l("B", "https://a.test/a_b2"),
            l("C", "https://a.test/a_b"),
          ],
        ],
        [
          "**Ler** [primeiro][a] e [segundo][b].\n\n- [primeiro][b]\n\n[a]: https://a.test/~m/Jo%C3%A3o?q=1&z=2#fim\n[b]: https://a.test/~m/Jo%C3%A3o?q=1&z=20#fim",
          [
            l("primeiro", "https://a.test/~m/Jo%C3%A3o?q=1&z=2#fim"),
            l("segundo", "https://a.test/~m/Jo%C3%A3o?q=1&z=20#fim"),
            l("primeiro", "https://a.test/~m/Jo%C3%A3o?q=1&z=20#fim"),
          ],
        ],
        [
          "**Busca** https://a.test/x*y e https://a.test/x*y0, veja `https://a.test/x*y`.",
          [
            l("https://a.test/x*y"),
            l("https://a.test/x*y0"),
            c("https://a.test/x*y"),
          ],
        ],
        [
          "**Consulta** [A](https://a.test/nome_(1)) e [B](https://a.test/nome_(10)) e [A](https://a.test/nome_(1))",
          [
            l("A", "https://a.test/nome_(1)"),
            l("B", "https://a.test/nome_(10)"),
            l("A", "https://a.test/nome_(1)"),
          ],
        ],
        [
          "**Ver** [[Lição 1]], [[Lição 10|a primeira]] e [[Lição 1|a décima]]\n\n- [[Lição 10]]",
          [
            v("Lição 1"),
            v("a primeira", "Lição 10"),
            v("a décima", "Lição 1"),
            v("Lição 10"),
          ],
        ],
      ];
    await ev(n, `nova('Lição 1',p('x')); nova('Lição 10',p('x')); return 1`);
    for (const [k, [t]] of casos.entries()) {
      await anotar(n, t, "Escrito " + k);
      await ev(
        n,
        `const id=nova('Colado ${k}',p('Antes'),p('x')), d=new DataTransfer(); await ver(id); const v=noFim(id); d.setData('text/plain',${js(t)}); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await espera(250); return 1`,
      );
    }
    await reabrir(n);
    const itens = s.notas().map((id) => s.item(id)),
      titulo = (id) => itens.find((i) => i.id === id)?.titulo,
      achados = (doc) => {
        const r = [],
          andar = (x) => {
            if (x.type === "formula" || x.type === "equacao")
              r.push(f(x.attrs.tex));
            if (x.type === "vinculo")
              r.push(
                v(x.attrs.texto ?? titulo(x.attrs.id), titulo(x.attrs.id)),
              );
            for (const m of x.marks ?? [])
              if (m.type === "link") r.push(l(x.text, m.attrs.href));
              else if (m.type === "code") r.push(c(x.text));
            x.content?.forEach(andar);
          };
        andar(doc);
        return r;
      },
      linhas = (doc) =>
        doc.content
          .slice(1)
          .map((x) => x.content?.map((t) => t.text).join("") ?? "")
          .join("\n");
    for (const [via, comeco] of [
      ["Escrito", ""],
      ["Colado", "Antes\nx"],
    ]) {
      const ruins = [];
      for (const [k, [t, quer]] of casos.entries()) {
        const { id, conteudo } =
          itens.find((i) => i.titulo === `${via} ${k}`) ?? {};
        const aberta = await ev(
          n,
          `return D.notaAberta(${js(id)}).mestre.doc.toJSON()`,
        );
        for (const doc of [conteudo, aberta]) {
          const veio = quer ? achados(doc) : linhas(doc).trim(),
            certo = quer ?? comeco + t;
          if (js(veio) !== js(certo)) ruins.push({ k, certo, veio });
        }
      }
      afirmar(
        !ruins.length,
        `${via === "Escrito" ? "na nota rápida" : "na colagem"}, trechos parecidos saem na ordem e cada um com o seu destino`,
        ruins,
      );
    }
  },
  async tracoPorVersaoEExtracao(n, s) {
    const id = await ev(
        n,
        `const id=nova('Duas etapas',p('Abertura'),p()); await ver(id); await A.gravarTudo(); return id`,
      ),
      audio = await gravar(n),
      quando = await marcar(n, id, "Amostra");
    await pararDeGravar(n);
    await dorme(500);
    const estado = async (de = id) => {
        await ev(n, `D.gravarAlteradas(); return A.gravarTudo()`);
        return ligados(s.item(de).conteudo);
      },
      tecla = async (t) => {
        await n.tecla(t);
        await dorme(450);
      };
    const original = await estado();
    afirmar(
      confere(s.item(id).conteudo, audio, "Amostra", quando) &&
        (await ev(
          n,
          `return (await fetch('/api/versoes/${id}',{method:'POST',headers:A.cabecalho()})).ok`,
        )),
      "a palavra e o traço ficam ligados à gravação, e a versão é guardada",
      { original, quando },
    );
    await ev(
      n,
      `const v=vista('${id}'); v.focus(); v.dispatch(v.state.tr.setSelection(T.create(v.state.doc,achar('${id}',x=>x.isText&&x.text.includes('Amostra'))+3))); return 1`,
    );
    await n.digitar("XYZ");
    await dorme(400);
    const editada = await estado(),
      qual = await ev(
        n,
        `const v=await (await fetch('/api/versoes/${id}')).json(); notas.menus.mudar({versoes:'${id}'}); return v.findIndex(x=>JSON.stringify(x.conteudo).includes('Amostra'))`,
      );
    await esperar(() =>
      n.ev(
        `return !!document.querySelectorAll('.versoes aside li button')[${qual}]`,
      ),
    );
    await ev(
      n,
      `document.querySelectorAll('.versoes aside li button')[${qual}].click(); await espera(400); document.querySelector('.versoes .principal').click(); return 1`,
    );
    await esperar(() => n.ev(`return !document.querySelector('.versoes')`));
    await dorme(450);
    const restaurada = await estado();
    await tecla("Control+z");
    const desfeita = await estado();
    await tecla("Control+Shift+z");
    const refeita = await estado();
    afirmar(
      js(editada) !== js(original) &&
        js([restaurada, desfeita, refeita]) ===
          js([original, editada, original]),
      "restaurar a versão, desfazer e refazer devolvem o mesmo traço e os mesmos tempos",
      { original, editada, restaurada, desfeita, refeita },
    );
    const filha = await ev(
      n,
      `const antes=new Set(A.itens.keys()); vista('${id}').focus(); notas.extracao.extrair(D.vistasDe('${id}')[0],achar('${id}',x=>x.type.name==='paragraph'&&x.textContent.includes('Amostra'))); await espera(450); return [...A.itens.keys()].find(k=>!antes.has(k))`,
    );
    const extraida = await estado(filha);
    await tecla("Control+z");
    const volta = await estado(),
      sumiu = await ev(n, `return !A.itens.has('${filha}')`);
    await tecla("Control+Shift+z");
    await reabrir(n);
    afirmar(
      sumiu && js(volta) === js(original),
      "desfazer a extração devolve o parágrafo como estava",
      { sumiu, volta, original },
    );
    afirmar(
      confere(s.item(filha).conteudo, audio, "Amostra", quando) &&
        js(ligados(s.item(filha).conteudo)) === js(extraida) &&
        js(extraida.tracos) === js(original.tracos),
      "e a nota extraída fica com o traço e os tempos, também depois de refazer e reabrir",
      { extraida, original },
    );
  },
  async duasEdicoesDoPdf(n, s) {
    const cofre = fs.mkdtempSync(TMP + "/cofre-"),
      por = (nome, t) => {
        fs.mkdirSync(path.dirname(path.join(cofre, nome)), { recursive: true });
        fs.writeFileSync(path.join(cofre, nome), t);
      },
      livro = (edicao) =>
        pdf([1, 2, 3, 4, 5].map((k) => ({ linhas: [`${edicao} folha ${k}`] }))),
      um = livro("PRIMEIRA"),
      dois = livro("SEGUNDAS"),
      trazer = async (nome, dados, pagina) => {
        por("Anexos/Livro.pdf", dados);
        por(`${nome}/${nome}.md`, `ver [[Livro.pdf#page=${pagina}]]`);
        await ev(n, `return A.salvarParaFechar()`);
        const lote = preparar(`${cofre}/${nome}`, "Turma " + nome);
        await entregar(lote, s.url.replace(/\/$/, ""));
        await n.recarregarPronto();
        const id = lote.itens.find((i) => i.tipo === "nota").id;
        return [
          id,
          await ev(n, `return A.referencias(A.itens.get('${id}'))[0]`),
        ];
      },
      /** Clica no link da nota e lê a página em que o livro abriu. */
      seguir = async (id) => {
        await ev(
          n,
          `A.trocarEstudo(Object.keys(A.itens.get('${id}').em)[0]); await espera(300); await ver('${id}'); return 1`,
        );
        const c = await esperar(() => n.caixa(".vinculo"));
        await n.clicar(c.cx, c.cy);
        await dorme(900);
        return esperar(() =>
          n.ev(
            `const p=document.querySelector('.barra-do-pdf input')?.value; return document.querySelector('[data-pagina="'+p+'"] .texto-do-pdf span')?.textContent`,
          ),
        );
      },
      noDisco = (id) =>
        fs.readFileSync(
          path.join(s.dados, "midia", s.item(id).conteudo.arquivo),
        );
    por(".obsidian/app.json", "{}");
    const [a, antigo] = await trazer("Alfa", um, 2);
    await ev(
      n,
      `notas.pastas.renomearItem(A.itens.get('${antigo}'),'Volume vermelho'); return A.gravarTudo()`,
    );
    const [b, mesmo] = await trazer("Beta", um, 4),
      [c, novo] = await trazer("Gama", dois, 3);
    afirmar(
      um.length === dois.length && mesmo === antigo && novo !== antigo,
      "o mesmo livro não entra duas vezes, e outra edição de mesmo nome e tamanho entra à parte",
      { antigo, mesmo, novo },
    );
    const paginas = async () => [
        await seguir(a),
        await seguir(b),
        await seguir(c),
      ],
      certas = ["PRIMEIRA folha 2", "PRIMEIRA folha 4", "SEGUNDAS folha 3"],
      antes = await paginas();
    afirmar(
      js(antes) === js(certas),
      "cada link abre a edição e a página certas",
      antes,
    );
    await ev(
      n,
      `notas.pastas.apagar(A.itens.get('${antigo}')); await espera(300); return A.gravarTudo()`,
    );
    await n.recarregarPronto();
    await ev(
      n,
      `A.restaurar((await A.lerLixeira()).find(i=>i.item.id==='${antigo}').item); return A.gravarTudo()`,
    );
    await reabrir(n);
    const depois = await paginas();
    afirmar(
      js(depois) === js(certas) &&
        noDisco(antigo).equals(um) &&
        noDisco(novo).equals(dois),
      "excluir uma edição e trazê-la de volta não troca uma pela outra",
      depois,
    );
    n.erros.length = 0;
  },
  async copiaComHistoricoELixeira(n, s) {
    if (rust) return; // o núcleo tem outra cópia, conferida em integridade.py
    const base = fs.mkdtempSync(TMP + "/copia-"),
      raiz = base + "/dados",
      copias = base + "/copias",
      hoje = `${copias}/Notas-${new Date().toLocaleDateString("sv-SE")}.tar.zst`,
      hora = Date.now() - 360000,
      antigos = [`versoes/lfo/${hora}.json`, `lixeira/${hora}-antiga.json`];
    await ev(n, `return A.gravarTudo()`);
    fs.cpSync(s.dados, raiz, { recursive: true });
    fs.mkdirSync(copias);
    for (const [k, nome] of antigos.entries()) {
      fs.mkdirSync(path.dirname(`${raiz}/${nome}`), { recursive: true });
      fs.writeFileSync(
        `${raiz}/${nome}`,
        js({ ...s.item("lfo"), titulo: "Antiga " + k }),
      );
      fs.utimesSync(`${raiz}/${nome}`, hora / 1000, hora / 1000);
    }
    execFileSync("tar", [
      ...["--zstd", "-cf", hoje],
      ...["--exclude=dados/versoes", "--exclude=dados/lixeira"],
      ...["-C", base, "dados"],
    ]);
    const incompleta = fs.statSync(hoje).ino;
    process.env.NOTAS_COPIAS = copias;
    copiarTodoDia(raiz, (f) => f());
    await esperar(() => fs.statSync(hoje).ino !== incompleta, 14000);
    const volta = base + "/volta";
    fs.mkdirSync(volta);
    execFileSync("tar", ["--zstd", "-xf", hoje, "-C", volta]);
    const ler = (onde, nome) =>
      fs.existsSync(`${onde}/${nome}`) &&
      fs.readFileSync(`${onde}/${nome}`, "utf8");
    afirmar(
      antigos.every((a) => ler(volta + "/dados", a) === ler(raiz, a)),
      "uma cópia do dia sem o histórico e a lixeira é refeita, e os dois voltam dela iguais",
      antigos.map((a) => !!ler(volta + "/dados", a)),
    );
  },
});
