// Integridade do acervo: o que fica no disco quando algo falha, muda por fora ou acontece ao mesmo tempo em dois lugares.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afirmar, dorme, rodar } from "./comum.mjs";

const COPIAS = fs.mkdtempSync(
  path.join(os.homedir(), ".cache/notas-ensaio/tmp/copias-"),
);
process.env.NOTAS_COPIAS = COPIAS; // antes de o servidor abrir
const js = JSON.stringify;
const x = (text, ...marks) => ({
  type: "text",
  text,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
});
const p = (...content) => ({ type: "paragraph", content });
const h = (...content) => ({ type: "heading", attrs: { level: 2 }, content });
const nota = async (n, titulo, ...blocos) => {
  const id = await n.ev(
    `const i=notas.acervo.criar('nota',${js(titulo)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${js(titulo)}}]},...${js(blocos)}]}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); await notas.acervo.gravarTudo(); return i.id`,
  );
  await dorme(500);
  await n.ev(`notas.foco.ler().editor?.vista.focus(); return 1`);
  return id;
};
const extrairBloco = async (n, texto) => {
  const t = await n.ondeTexto(texto);
  await n.mover(t.x + 10, t.cy);
  await n.mover(t.x + 12, t.cy);
  await dorme(150);
  const a = await n.caixa(".alca:not([hidden])");
  await n.clicar(a.cx, a.cy);
  await dorme(150);
  const b = await n.ev(
    `const b=[...document.querySelectorAll('.menu button')].find(x=>x.textContent.startsWith('Extrair')); const r=b.getBoundingClientRect(); return [r.left+10,r.top+8]`,
  );
  await n.clicar(...b);
  await dorme(400);
};
const daNota = (n, id) =>
  n.ev(
    `await notas.acervo.gravarTudo(); return JSON.stringify(notas.acervo.itens.get(${js(id)}).conteudo)`,
  );
const novas = (n, antes) =>
  n.ev(
    `return [...notas.acervo.itens.values()].filter(i=>!${js(antes)}.includes(i.id))`,
  );
const ids = (n) => n.ev(`return [...notas.acervo.itens.keys()]`);
const acervo = (s) => fetch(s.url + "api/acervo").then((r) => r.json());
const esperar = async (f, limite = 9000) => {
  for (let t = Date.now(); Date.now() - t < limite; await dorme(60)) {
    const r = await Promise.resolve()
      .then(f)
      .catch(() => null);
    if (r) return r;
  }
  return null;
};
const responde = (s) => esperar(() => fetch(s.url).then((r) => r.ok));
const clicarAviso = (n, nome) =>
  n.ev(
    `const b=[...document.querySelectorAll('.avisos button')].find(b=>b.textContent===${js(nome)}); b?.click(); return !!b`,
  );

const casos = {
  /** Uma ação que mexe em várias notas chega ao disco inteira ou não chega. */
  async lote(n, s) {
    const id = await nota(n, "Origem", h(x("Parte")), p(x("miolo")));
    await n.ev(
      `window.pedidos=[]; const f=window.fetch; window.fetch=(u,o)=>{ if(o?.method==='PUT'||o?.method==='DELETE') pedidos.push([u,o.body]); return f(u,o) }; return 1`,
    );
    const antes = await ids(n);
    await extrairBloco(n, "Parte");
    await n.ev(`return notas.acervo.gravarTudo()`);
    const [nova] = await novas(n, antes),
      pedidos = await n.ev(`return pedidos`),
      junto = pedidos.filter(([, c]) => c?.includes?.(`"id":"${nova?.id}"`));
    afirmar(
      junto.length >= 1 &&
        junto.every(([u]) => u === "/api/lote") &&
        JSON.parse(junto[0][1]).itens.some((i) => i.id === id),
      "a nota extraída e a nota de origem vão no mesmo pedido",
      pedidos.map(([u]) => u),
    );
  },
  async loteInterrompido(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    const a = s.item("lfo"),
      b = s.item("filtros");
    await n.ev(
      `const f=window.fetch; window.fetch=(u,o)=>String(u).startsWith('/api/')?new Promise(()=>{}):f(u,o); return 1`,
    );
    s.parar();
    await dorme(200);
    // Como o disco fica se o Notas parar depois de anotar o lote e antes de gravar o segundo arquivo.
    fs.writeFileSync(
      s.dados + "/itens/lfo.json",
      js({ ...a, titulo: "LFO novo" }),
    );
    fs.writeFileSync(
      s.dados + "/gravando.json",
      js({
        itens: [
          { ...a, titulo: "LFO novo" },
          { ...b, titulo: "Filtros novo" },
          s.item("osciladores"),
        ],
        apagar: ["osciladores"],
      }),
    );
    s.voltar();
    await responde(s);
    const { itens } = await acervo(s),
      titulo = (id) => itens.find((i) => i.id === id)?.titulo;
    afirmar(
      titulo("lfo") === "LFO novo" &&
        titulo("filtros") === "Filtros novo" &&
        !titulo("osciladores"),
      "ao voltar, o resto do lote é gravado",
      [titulo("lfo"), titulo("filtros"), titulo("osciladores")],
    );
    afirmar(
      !fs.existsSync(s.dados + "/gravando.json"),
      "e não é repetido depois",
    );
  },
  async janelaAntiga(n, s) {
    const antes = js(s.item("lfo")),
      { sessao } = await acervo(s),
      corpo = js({ ...s.item("lfo"), titulo: "ATRASADO" });
    // Um pedido que começou antes de outra janela abrir e terminou depois.
    const resposta = await new Promise((ok, falha) => {
      const r = http.request(
        s.url + "api/itens/lfo",
        { method: "PUT", headers: { "x-notas": String(sessao) } },
        (res) => {
          res.resume();
          ok(res.statusCode);
        },
      );
      r.on("error", falha);
      r.write(corpo.slice(0, 20));
      setTimeout(async () => {
        await acervo(s);
        r.end(corpo.slice(20));
      }, 200);
    });
    afirmar(
      resposta === 409 && js(s.item("lfo")) === antes,
      "um envio atrasado da janela antiga não passa por cima da nova",
      resposta,
    );
    const futuro = await fetch(s.url + "api/itens/lfo", {
      method: "PUT",
      headers: { "x-notas": "99999999999999" },
      body: corpo,
    });
    afirmar(futuro.status === 409, "nem um número de janela inventado");
    n.erros.length = 0;
  },
  async recarregarLogoDepois(n, s) {
    await n.ev(
      `notas.acervo.alterar('lfo',{titulo:'Mudado na saída'}); notas.acervo.mudarEstudo({ proximo: 'Na saída' }); return 1`,
    );
    await n.recarregarPronto();
    await dorme(400);
    afirmar(
      s.item("lfo").titulo === "Mudado na saída",
      "a nota mudada logo antes de recarregar fica salva",
      s.item("lfo").titulo,
    );
    afirmar(
      (await n.ev(`return notas.acervo.estudo().proximo`)) === "Na saída",
      "e o espaço também",
    );
  },
  async mudancaDeFora(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    const arquivo = s.dados + "/itens/lfo.json",
      deFora = s.item("lfo");
    deFora.conteudo.content.push(p(x("ESCRITO POR FORA")));
    fs.writeFileSync(arquivo, js(deFora));
    await n.ev(
      `notas.acervo.alterar('lfo',{titulo:'LFO daqui'}); await notas.acervo.gravarTudo(); return 1`,
    );
    const versoes = await fetch(s.url + "api/versoes/lfo").then((r) =>
      r.text(),
    );
    afirmar(
      s.item("lfo").titulo === "LFO daqui" &&
        versoes.includes("ESCRITO POR FORA"),
      "o que outro programa escreveu fica no histórico antes de ser trocado",
    );
    const aviso = await n.ev(
      `const ler=()=>document.querySelector('.avisos')?.innerText ?? ''; for (let k=0; k<20 && !ler(); k++) await new Promise(r=>setTimeout(r,100)); return ler()`,
    );
    afirmar(/Outro programa mudou/.test(aviso), "e um aviso conta isso", aviso);
    await n.ev(
      `notas.acervo.alterar('lfo',{titulo:'LFO de novo'}); await notas.acervo.gravarTudo(); return 1`,
    );
    const quantas = await fetch(s.url + "api/versoes/lfo").then((r) =>
      r.json(),
    );
    afirmar(
      quantas.length === JSON.parse(versoes).length,
      "gravar de novo não confunde a própria mudança com a de outro programa",
      quantas.length,
    );
  },
  async restaurarSemCopia(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    const id = await nota(n, "Com versões", p(x("primeiro")));
    const editar = (t) =>
      n.ev(
        `const v=notas.documentos.vistasDe(${js(id)})[0].vista; v.dispatch(v.state.tr.insertText(${js(t)}, v.state.doc.content.size-1)); await notas.acervo.gravarTudo(); return 1`,
      );
    await editar(" segundo");
    const abrir = async () => {
      await n.ev(`notas.menus.mudar({versoes:${js(id)}}); return 1`);
      await esperar(() =>
        n.ev(`return !!document.querySelector('.versoes .principal')`),
      );
    };
    const restaurar = async () => {
      await n.ev(
        `document.querySelector('.versoes .principal').click(); return 1`,
      );
      await dorme(600);
    };
    // Sem poder guardar a versão de agora, restaurar perderia o texto.
    await abrir();
    const pasta = `${s.dados}/versoes/${id}`;
    fs.renameSync(pasta, pasta + "-fora");
    fs.writeFileSync(pasta, "");
    await restaurar();
    const dito = await n.ev(
        `return document.querySelector('.versoes')?.innerText ?? ''`,
      ),
      intacto = await daNota(n, id);
    afirmar(
      intacto.includes("segundo") && /Não foi possível restaurar/.test(dito),
      "sem conseguir guardar o texto de agora, não restaura e avisa",
      [dito, intacto],
    );
    n.erros.length = 0;
    fs.rmSync(pasta);
    fs.renameSync(pasta + "-fora", pasta);
    await restaurar();
    afirmar(
      !(await daNota(n, id)).includes("segundo"),
      "com o disco de volta, restaura",
    );
    await n.ev(
      `const v=notas.documentos.vistasDe(${js(id)})[0].vista; v.dispatch(v.state.tr.insert(v.state.doc.content.size, v.state.schema.nodes.paragraph.create(null, v.state.schema.text('ESCRITO DEPOIS')))); return 1`,
    );
    afirmar(await clicarAviso(n, "Desfazer"), "o aviso oferece desfazer");
    await dorme(300);
    const depois = await daNota(n, id);
    afirmar(
      depois.includes("ESCRITO DEPOIS"),
      "desfazer a restauração não apaga o que se escreveu depois",
      depois,
    );
    afirmar(depois.includes("segundo"), "e devolve o texto de antes", depois);
  },
  async extrairSemPerder(n) {
    const longo = `Um título bem comprido que passa do limite de sessenta letras e termina em FINAL`;
    for (const [nome, bloco, onde, trecho] of [
      [
        "um título com fórmula",
        h(x("Energia "), { type: "formula", attrs: { tex: "E=mc^2" } }),
        "Energia",
        "E=mc^2",
      ],
      [
        "um título com negrito",
        h(x("Muito "), x("importante", "strong")),
        "Muito",
        "strong",
      ],
      ["um título comprido", h(x(longo)), "Um título", "FINAL"],
      [
        "um item de lista com fórmula",
        {
          type: "bullet_list",
          content: [
            {
              type: "list_item",
              content: [
                p(x("Massa "), { type: "formula", attrs: { tex: "m=1" } }),
              ],
            },
          ],
        },
        "Massa",
        "m=1",
      ],
    ]) {
      await nota(n, "Extrair", bloco, p(x("miolo")));
      const antes = await ids(n);
      await extrairBloco(n, onde);
      const [nova] = await novas(n, antes);
      afirmar(
        js(nova?.conteudo ?? {}).includes(trecho),
        `${nome} continua inteiro na nota nova`,
        js(nova),
      );
    }
    await nota(n, "Extrair", h(x("Simples")), p(x("miolo")));
    const antes = await ids(n);
    await extrairBloco(n, "Simples");
    const [nova] = await novas(n, antes);
    afirmar(
      js(nova.conteudo).split("Simples").length === 2,
      "um título simples não aparece repetido",
    );
  },
  async kanbanEmDoisLugares(n) {
    const colunas = [
      {
        nome: "A",
        cartoes: [{ texto: "um" }, { texto: "dois" }, { texto: "três" }],
      },
      { nome: "B", cartoes: [] },
    ];
    const id = await nota(
      n,
      "Quadro",
      { type: "kanban", attrs: { colunas } },
      p(x("fim")),
    );
    const ler = async () =>
      JSON.parse(await daNota(n, id))
        .content.find((b) => b.type === "kanban")
        .attrs.colunas.map((c) => c.cartoes.map((k) => k.texto).join());
    const mudarPorFora = (f) =>
      n.ev(
        `const v=notas.documentos.vistasDe(${js(id)})[0].vista; let pos; v.state.doc.descendants((x,k)=>{ if(x.type.name==='kanban') pos=k }); const cs=v.state.doc.nodeAt(pos).attrs.colunas; v.dispatch(v.state.tr.setNodeAttribute(pos,'colunas',(${f})(cs))); await new Promise(r=>setTimeout(r,150)); return 1`,
      );
    const editar = async (qual, texto) => {
      const c = await n.ondeTexto(qual);
      await n.clicar(c.cx, c.cy);
      await dorme(150);
      await n.tecla("Control+a");
      await n.digitar(texto);
    };
    await editar("dois", "DOIS");
    await mudarPorFora(
      `cs=>cs.with(0,{...cs[0],cartoes:cs[0].cartoes.slice(1)})`,
    );
    await n.tecla("Enter");
    await dorme(200);
    let l = await ler();
    afirmar(
      l[0] === "DOIS,três",
      "com outro cartão excluído antes, a edição fica no cartão certo",
      l,
    );
    await editar("DOIS", "RESGATADO");
    await mudarPorFora(
      `cs=>cs.with(0,{...cs[0],cartoes:cs[0].cartoes.slice(1)})`,
    );
    await n.tecla("Enter");
    await dorme(200);
    l = await ler();
    afirmar(
      l[0] === "três,RESGATADO",
      "se o próprio cartão saiu, o texto não toma o lugar de outro nem se perde",
      l,
    );
    await editar("três", "TRÊS");
    await mudarPorFora(`cs=>[{nome:'Z',cartoes:[{texto:'z'}]},...cs]`);
    await n.tecla("Enter");
    await dorme(200);
    l = await ler();
    afirmar(
      js(l) === js(["z", "TRÊS,RESGATADO", ""]),
      "nem quando entra uma coluna antes",
      l,
    );
  },
  async notaDanificada(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    const ruim = (id, conteudo, mais = {}) =>
      fs.writeFileSync(
        `${s.dados}/itens/${id}.json`,
        js({ id, tipo: "nota", titulo: id, em: {}, conteudo, ...mais }),
      );
    ruim("ruim1", { type: "doc", content: 3 });
    ruim("ruim2", { type: "doc", content: [null] });
    ruim("ruim3", { type: "doc", content: [{ type: "vinculo" }] });
    ruim("ruim4", { type: "doc", content: [] }, { em: 7 });
    ruim("ruim5", {
      type: "doc",
      content: [{ type: "kanban", attrs: { colunas: [null] } }],
    });
    ruim(
      "numeros",
      { type: "doc", content: [] },
      { alterado: 5, criado: 5, em: { exemplo: "" } },
    );
    await n.recarregarPronto();
    const { ilegiveis, total } = await n.ev(
      `return { ilegiveis: notas.acervo.itensIlegiveis, total: notas.acervo.itens.size }`,
    );
    afirmar(
      total > 5 &&
        [1, 2, 3, 4, 5].every((k) => ilegiveis.includes(`ruim${k}.json`)),
      "uma nota danificada não impede de abrir as outras",
      ilegiveis,
    );
    afirmar(
      await n.ev(`return !!document.querySelector('.biblioteca li')`),
      "a biblioteca aparece",
    );
    afirmar(
      fs.existsSync(s.dados + "/itens/ruim1.json"),
      "e o arquivo dela continua no lugar",
    );
  },
  async sobras(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    s.parar();
    const morto = spawnSync("true").pid,
      velha = `${s.dados}/itens/lfo.json.${morto}.abc123.tmp`,
      viva = `${s.dados}/itens/lfo.json.${process.pid}.abc123.tmp`;
    fs.writeFileSync(velha, "{");
    fs.writeFileSync(viva, "{");
    s.voltar();
    await responde(s);
    afirmar(!fs.existsSync(velha), "a sobra de uma gravação interrompida sai");
    afirmar(fs.existsSync(viva), "a de um processo ainda aberto fica");
    n.erros.length = 0;
  },
  async copiaDiaria(n, s) {
    if (process.env.NUCLEO === "rust") return; // o núcleo tem outra cópia, conferida em integridade.py
    const d = new Date(),
      dois = (k) => String(k).padStart(2, "0"),
      hoje = `Notas-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.tar.zst`;
    s.parar();
    for (const a of fs.readdirSync(COPIAS)) fs.rmSync(path.join(COPIAS, a));
    for (let k = 1; k <= 28; k++)
      fs.writeFileSync(
        `${COPIAS}/Notas-2020-0${1 + (k % 2)}-${dois(k)}.tar.zst`,
        "",
      );
    fs.writeFileSync(`${COPIAS}/outra-coisa.txt`, "");
    s.voltar();
    const feita = await esperar(
      () =>
        fs.existsSync(`${COPIAS}/${hoje}`) &&
        !fs.existsSync(
          path.join(path.dirname(s.dados), `.${path.basename(s.dados)}-copia`),
        ),
      14000,
    );
    afirmar(feita, "a cópia do dia aparece sozinha", fs.readdirSync(COPIAS));
    const lista = execFileSync("tar", ["--zstd", "-tf", `${COPIAS}/${hoje}`], {
      encoding: "utf8",
    });
    afirmar(
      /^dados\/itens\/lfo\.json$/m.test(lista) &&
        /^dados\/estudos\.json$/m.test(lista) &&
        /^dados\/midia\/.+/m.test(lista),
      "com as notas, os espaços e os áudios",
      lista.slice(0, 300),
    );
    const ficaram = fs
      .readdirSync(COPIAS)
      .filter((a) => a.startsWith("Notas-"));
    afirmar(
      ficaram.length === 16 &&
        ficaram.includes("Notas-2020-01-02.tar.zst") &&
        ficaram.includes("Notas-2020-02-01.tar.zst"),
      "ficam as 14 mais recentes e a primeira de cada mês",
      ficaram,
    );
    afirmar(
      fs.existsSync(`${COPIAS}/outra-coisa.txt`),
      "e nada mais é apagado",
    );
    n.erros.length = 0;
  },
};
await rodar(casos);
