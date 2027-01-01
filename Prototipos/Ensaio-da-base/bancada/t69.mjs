// Ações ao acaso com falhas no meio: resposta que se perde, servidor que cai, página recarregada antes de salvar. Nada do que já estava escrito pode sumir.
//   SEMENTES=1,2,3 PASSOS=60 node t69.mjs
import fs from "node:fs";
import path from "node:path";
import { afirmar, dorme, rodar } from "./comum.mjs";
const sementes = (process.env.SEMENTES ?? "1,2,3,4").split(",").map(Number),
  PASSOS = Number(process.env.PASSOS ?? 60);
const NA_PAGINA = `
window.__c = (() => {
  const { acervo: A, documentos: V, pastas: P, extracao: X, mesclar: J, espacos: E, foco, menus } = notas,
    dorme = (ms) => new Promise((r) => setTimeout(r, ms)), pagina = () => [...notas.paginas][0],
    txt = (text) => ({ type: 'text', text }), p = (t) => ({ type: 'paragraph', content: [txt(t)] });
  let azar, conta = CONTA, restaurou = false;
  const recebeu = new Set();
  const um = (l) => l[azar(l.length)], marca = () => '§' + ++conta + '§',
    notasDe = () => [...A.itens.values()].filter((i) => i.tipo === 'nota' && i.id !== A.estudo().inicio), quadros = () => [...A.itens.values()].filter((i) => i.tipo === 'quadro'),
    abrir = async (id) => { A.mudarEstudo({ abertas: [id], ativa: 0 }); for (let k = 0; k < 40 && foco.ler().editor?.id !== id && !(A.itens.get(id)?.tipo === 'quadro' && k > 5); k++) await dorme(25) },
    campo = (s, v) => { const c = document.querySelector(s); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c), 'value').set.call(c, v); c.dispatchEvent(new Event('input', { bubbles: true })) };
  const busca = window.fetch.bind(window); let modo = 'bom';
  window.fetch = async (u, o) => {
    if (o?.method !== 'PUT' || modo === 'bom') return busca(u, o);
    const s = azar(4); await dorme(azar(150));
    if (s === 0) return new Response('{}', { status: 500 });
    const r = await busca(u, o); await dorme(azar(150));
    if (s === 1) throw new TypeError('a resposta se perdeu');
    return r;
  };
  const espacosTodos = () => A.estudos, pastas = () => A.pastasDe(A.estudo().id).filter(Boolean);
  const tracos = (q) => q.conteudo.elementos ?? [];
  const acoes = {
    criar: async () => { const m = marca(), i = A.criar('nota', 'N ' + m, { type: 'doc', content: [{ type: 'titulo', content: [txt('N ' + m)] }, { type: 'heading', attrs: { level: 1 }, content: [txt('T ' + marca())] }, p(marca()), p(marca())] }); await abrir(i.id) },
    escrever: async () => { let ed = foco.ler().editor; if (!ed || ed.vista.isDestroyed || !A.itens.has(ed.id)) { const n = um(notasDe()); if (!n) return; await abrir(n.id); ed = foco.ler().editor } if (!ed || ed.vista.isDestroyed) return; const { doc, tr } = ed.vista.state, l = []; doc.descendants((x, pos) => { if (x.isTextblock) l.push(pos + 1 + x.content.size) }); ed.vista.dispatch(tr.insertText(' ' + marca(), um(l))) },
    abrir: async () => { const n = um(notasDe()); if (n) await abrir(n.id) },
    quadro: async () => { A.criar('quadro', 'Q ' + marca(), { elementos: [] }) },
    desenhar: async () => { const q = um(quadros()); if (!q) return; const m = marca(); A.alterar(q.id, { conteudo: { ...q.conteudo, elementos: [...tracos(q), { id: 'e' + m, type: 'text', text: m, originalText: m, x: 0, y: 40 * tracos(q).length, width: 40, height: 20, version: 1, versionNonce: conta, isDeleted: false }] } }) },
    extrair: async () => { const n = um(notasDe()); if (!n) return; await abrir(n.id); const ed = foco.ler().editor; if (!ed || ed.id !== n.id) return; const l = []; ed.vista.state.doc.forEach((x, pos) => { if (x.type.name !== 'titulo') l.push(pos) }); if (l.length) X.extrair(ed, um(l)); return 'par' },
    mesclar: async () => { const a = um(notasDe()), b = um(notasDe()); if (a && a !== b) { recebeu.add(b.id); J.juntarNotas(a.id, b.id); return 'par' } },
    duplicar: async () => { const n = um([...notasDe(), ...quadros()]); if (n) { X.duplicar(n.id); return 'par' } },
    apagar: async () => { const n = um([...notasDe(), ...quadros()]); if (n) { P.apagar(n); return 'par' } },
    restaurar: async () => { const y = um(await A.lerLixeira().catch(() => [])); if (y) { restaurou = true; A.restaurar(y.item) } },
    renomear: async () => { const n = um([...notasDe(), ...quadros()]); if (n) { P.renomearItem(n, n.titulo.replace(/^\\S*/, 'R' + ++conta)); return 'par' } },
    rapida: async () => { const n = um(notasDe()); if (!n) return; recebeu.add(n.id); menus.mudar({ captura: true }); for (let k = 0; k < 40 && !document.querySelector('.captura textarea'); k++) await dorme(50); campo('.captura textarea', '- ' + marca() + '\\n\\n<G7> ' + marca()); campo('.captura footer input', n.titulo); await dorme(60); document.querySelector('form.captura').requestSubmit(); await dorme(150); if (document.querySelector('.captura')) { campo('.captura textarea', ''); menus.mudar({ captura: false }); await dorme(60); return 'aberta' } return 'par' },
    versao: async () => { const n = um([...notasDe(), ...quadros()]); if (!n) return; menus.mudar({ versoes: n.id }); await dorme(200); const l = [...document.querySelectorAll('.versoes li button')]; if (l.length) { um(l).click(); await dorme(60); document.querySelector('.versoes .principal')?.click(); await dorme(500) } menus.mudar({ versoes: null }); await dorme(50); return 'par' },
    arquivo: async () => { A.importarArquivo(new File([new Uint8Array(300 + azar(3000))], 'som' + marca() + '.wav', { type: 'audio/wav' })) },
    levar: async () => { const a = um(notasDe()), b = um(notasDe()); if (!a || a === b) return; A.mudarEstudo({ abertas: [a.id, b.id], ativa: 0 }); await dorme(350); const [ea, eb] = [a, b].map((i) => V.vistasDe(i.id)[0]); if (!ea || !eb) return; const l = []; ea.vista.state.doc.forEach((x, pos) => { if (x.type.name !== 'titulo') l.push([pos, x]) }); if (l.length < 2) return; const [pos, no] = um(l), m = V.vistasDe(b.id)[0]; V.agruparNumPasso(() => { const t = eb.vista.state.tr; eb.vista.dispatch(t.insert(t.doc.content.size, no).setMeta('passo', true)); ea.vista.dispatch(ea.vista.state.tr.delete(pos, pos + no.nodeSize).setMeta('passo', true)) }); await dorme(60); return 'par' },
    colar: async () => { const n = um(notasDe()); if (!n) return; await abrir(n.id); const ed = foco.ler().editor; if (!ed || ed.id !== n.id) return; const v = ed.vista, d = new DataTransfer(); v.focus(); v.dispatch(v.state.tr.setSelection(notas.TextSelection.atEnd(v.state.doc))); d.setData('text/plain', um(['- [ ] ', '# ', '> ', '', '1. ']) + marca() + '\\n\\n[[N]] <X> ' + marca()); v.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); await dorme(60); return 'par' },
    guardarEmPasta: async () => { const n = um(notasDe()); if (!n) return; const l = pastas(); P.mover(n.id, { ...A.lugares(n), [A.estudo().id]: l.length && azar(3) ? um(l) : P.novaPasta() }); return l.length ? 'par' : '' },
    mudarPasta: async () => { const l = pastas(); if (!l.length) return; const a = um(l); [() => P.renomearPasta(a, 'P' + ++conta), () => P.removerPasta(a), () => P.excluirPasta(a), () => P.moverPasta(a, um([...l, '']))][azar(4)](); await dorme(30); return 'par' },
    espaco: async () => { const l = espacosTodos(); if (l.length < 3) A.criarEstudo('E' + ++conta); else A.trocarEstudo(um(l).id); await dorme(200) },
    tirarEspaco: async () => { const e = A.estudo(); if (!A.podeExcluirEstudo(e.id)) return; E.excluirEspaco(e.id); await dorme(150); return 'par' },
    tarefa: async () => { const l = []; for (const i of notasDe()) V.notaAberta(i.id).mestre.doc.descendants((x, pos) => { if (x.type.name === 'list_item' && typeof x.attrs.feito === 'boolean') l.push([i.id, pos, x]) }); if (!l.length) return; const [id, pos, x] = um(l); V.marcarTarefa(id, { pos, letras: x.firstChild.textContent }, !x.attrs.feito); return 'par' },
    kanban: async () => { const n = um(notasDe()); if (!n) return; await abrir(n.id); const ed = foco.ler().editor; if (!ed || ed.id !== n.id) return; const { doc, tr, schema } = ed.vista.state, cartao = { texto: marca() }; let onde = -1; doc.descendants((x, pos) => { if (x.type.name === 'kanban') onde = pos }); if (onde < 0) tr.insert(doc.content.size, schema.nodes.kanban.create({ colunas: [{ nome: 'A fazer', cartoes: [cartao] }, { nome: 'Feito', cartoes: [] }] })); else { const c = structuredClone(doc.nodeAt(onde).attrs.colunas), k = c[azar(2)].cartoes.shift(); if (k) c[1].cartoes.push(k); c[0].cartoes.push(cartao); tr.setNodeAttribute(onde, 'colunas', c) } ed.vista.dispatch(tr.setMeta('passo', true)); return 'par' },
    propriedade: async () => { const n = um([...notasDe(), ...quadros()]); if (n) A.definirDadosDaNota(n.id, { propriedades: { ...n.propriedades, ['campo' + ++conta]: marca() } }) },
    vaivem: async () => { if (restaurou) return; await acoes.escrever(); await dorme(20); const a = foto(), k = 2 + azar(7), { abertas, ativa } = A.estudo(); for (let i = 0; i < k; i++) { pagina()?.desfazer(); await dorme(15) } for (let i = 0; i < k; i++) { pagina()?.refazer(); await dorme(15) } let b = foto(); /* A página pode ter mudado porque a nota aberta deixou de existir no caminho. O que falta refazer espera na nota dela. */ if (a !== b) { A.mudarEstudo({ abertas, ativa }); await dorme(500); for (let i = 0; i < k && a !== b; i++) for (const q of [...notas.paginas]) { if (a === b) break; q.refazer(); await dorme(15); b = foto() } } return a === b || soFoiParaOFim(a, b) ? '' : ['vaivem', k, a, b] },
    desfazer: async () => { pagina()?.desfazer(); return 'volta' }, refazer: async () => { pagina()?.refazer(); return 'volta' },
  };
  /* O editor põe uma linha vazia no fim, para se poder escrever depois do último bloco. */
  const semFim = (d) => { const u = d.content.at(-1); return u.type === 'paragraph' && !u.content ? { ...d, content: d.content.slice(0, -1) } : d };
  const ordenar = (j) => JSON.stringify(j, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v),
    foto = () => { V.gravarAlteradas(); return ordenar([...A.itens.values()].filter((i) => !A.ehInicioSemPasta(i)).map((i) => [i.id, i.titulo, i.tipo === 'nota' ? semFim(V.notaAberta(i.id).mestre.doc.toJSON()) : i.conteudo, A.lugares(i)]).sort((a, b) => a[0] < b[0] ? -1 : 1)) },
    /* Refeita depois de se acrescentar algo à nota, a parte que veio de uma mescla ou da nota rápida fica no fim. Só essa mudança passa, e só na nota que a recebeu: blocos seguidos que foram para o fim. */
    soFoiParaOFim = (a, b) => {
      const [x, y] = [a, b].map((f) => JSON.parse(f)), blocos = (c) => c.content.map((n) => JSON.stringify(n)).filter((n) => n !== '{"type":"paragraph"}');
      return x.length === y.length && x.every(([id, titulo, c, lugares], i) => {
        const [id2, titulo2, c2, lugares2] = y[i];
        if (JSON.stringify([id, titulo, lugares]) !== JSON.stringify([id2, titulo2, lugares2])) return false;
        if (JSON.stringify(c) === JSON.stringify(c2)) return true;
        if (!recebeu.has(id) || !Array.isArray(c?.content) || !Array.isArray(c2?.content)) return false;
        const p = blocos(c), q = blocos(c2).join('|');
        return p.some((_, de) => p.some((_, k) => [...p.slice(0, de), ...p.slice(de + k), ...p.slice(de, de + k)].join('|') === q));
      });
    },
    marcas = () => { V.gravarAlteradas(); return [...new Set(JSON.stringify([...A.itens.values()]).match(/§\\d+§/g) ?? [])] };
  return { marcas, foto, conta: () => conta, modo: (m) => { modo = m }, salvar: async () => { modo = 'bom'; for (let k = 0; k < 60; k++) { if (await A.salvarParaFechar()) return true; await dorme(150) } return false },
    async passo(semente) {
      let x = semente; azar = (n) => { x = (x * 48271) % 2147483647; return x % n };
      const nome = um(['escrever', 'escrever', 'escrever', 'criar', 'desenhar', 'desenhar', ...Object.keys(acoes)]), antes = marcas(), a = foto(), r = { nome, erro: null, ida: null };
      try { r.que = await acoes[nome]() } catch (e) { r.erro = String(e.stack).slice(0, 500) }
      r.voltou = nome === 'vaivem' || r.que === 'volta';
      await dorme(20); const b = foto();
      if (r.que === 'par' && a !== b && azar(2)) { r.voltou = true; pagina()?.desfazer(); await dorme(60); const c = foto(); pagina()?.refazer(); await dorme(60); const d = foto(); if (c !== b) r.ida = [c === a, d === b, a, b, c, d] }
      const agora = new Set(marcas()); r.sumiu = r.que === 'volta' ? [] : antes.filter((m) => !agora.has(m)); return r
    } }
})(); return 1`;
const tudoNoDisco = (d) =>
  fs
    .readdirSync(d, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(json|db|db-wal)$/.test(f.name))
    .map((f) => {
      try {
        return fs.readFileSync(path.join(f.parentPath, f.name), "utf8");
      } catch (e) {
        // O que está em "trocados" pode sair enquanto se lê.
        if (e.code === "ENOENT") return "";
        throw e;
      }
    })
    .join("\n");
/** O que muda de uma foto para a outra, em volta do primeiro ponto diferente de cada item. */
const diferencas = (a, b) => {
  const [x, y] = [a, b].map(
    (f) => new Map(JSON.parse(f).map((i) => [i[0], JSON.stringify(i)])),
  );
  return [...new Set([...x.keys(), ...y.keys()])].flatMap((id) => {
    const [p = "(não existe)", q = "(não existe)"] = [x.get(id), y.get(id)];
    if (p === q) return [];
    const i = [...p].findIndex((c, k) => c !== q[k]);
    return [
      [
        p.slice(0, 40),
        ...[p, q].map((t) => t.slice(Math.max(0, i - 90), i + 260)),
      ],
    ];
  });
};
await rodar(
  Object.fromEntries(
    sementes.map((s) => [
      "falhas" + s,
      async (n, srv) => {
        let x = s * 7919 + 1;
        const azar = (k) => (x = (x * 48271) % 2147483647) % k,
          feito = [],
          falhas = [],
          falha = (...f) => falhas.push([...f, feito.slice(-8)]);
        const preparar = (conta) =>
            n.ev(NA_PAGINA.replace("CONTA", conta), 20000),
          marcas = () => n.ev(`return __c.marcas()`);
        await preparar(0);
        let certas = [];
        for (let p = 0; p < PASSOS && falhas.length < 3; p++) {
          if (azar(6) === 0)
            await n.ev(`__c.modo('${azar(2) ? "ruim" : "bom"}'); return 1`);
          const r = await n.ev(`return __c.passo(${1 + azar(2147480000)})`);
          feito.push(
            r.nome + (typeof r.que === "string" && r.que ? `:${r.que}` : ""),
          );
          if (Array.isArray(r.que))
            falha(
              "ir e voltar no desfazer não volta ao mesmo",
              r.que[1],
              diferencas(r.que[2], r.que[3]),
            );
          if (r.erro) falha("erro", r.erro);
          if (r.ida && !(r.ida[0] && r.ida[1]))
            falha(
              "desfazer e refazer não volta ao mesmo",
              r.ida.slice(0, 2),
              diferencas(
                r.ida[0] ? r.ida[3] : r.ida[2],
                r.ida[0] ? r.ida[5] : r.ida[4],
              ),
            );
          if (r.sumiu.length) {
            await n.ev(`return __c.salvar()`);
            const d = tudoNoDisco(srv.dados),
              foi = r.sumiu.filter((m) => !d.includes(m));
            if (foi.length) falha("sumiu de tudo", foi);
          }
          const sorte = azar(14);
          if (sorte > 2) continue;
          if (sorte === 0) {
            // Salva, fecha e abre: tem de ser igual.
            if (!(await n.ev(`return __c.salvar()`))) falha("não salvou");
            const a = await n.ev(`return __c.foto()`),
              conta = await n.ev(`return __c.conta()`);
            await n.recarregarPronto();
            await dorme(300);
            await preparar(conta);
            const b = await n.ev(`return __c.foto()`);
            if (a !== b) {
              const i = [...a].findIndex((c, k) => c !== b[k]);
              falha(
                "abriu diferente do que foi salvo",
                a.slice(Math.max(0, i - 200), i + 200),
                b.slice(Math.max(0, i - 200), i + 200),
              );
            }
            feito.push("[abriu]");
          } else if (sorte === 1) {
            // Recarrega sem esperar salvar, com o servidor respondendo.
            await n.ev(`return __c.salvar()`);
            const r = await n.ev(`return __c.passo(${1 + azar(2147480000)})`);
            const antes = await marcas(),
              conta = await n.ev(`return __c.conta()`);
            await n.recarregarPronto();
            await dorme(400);
            await preparar(conta);
            const agora = await marcas(),
              foi = antes.filter((m) => !agora.includes(m));
            feito.push(r.nome, "[recarregou]");
            if (foi.length) falha("recarregar perdeu", foi);
          } else {
            // O servidor cai enquanto grava. O que já estava salvo e continua na tela tem de estar lá quando volta.
            if (await n.ev(`return __c.salvar()`)) certas = await marcas();
            await n.ev(
              `window.__queda = __c.passo(${1 + azar(2147480000)}); return 1`,
            );
            await dorme(azar(400));
            srv.parar();
            await dorme(100);
            const d = tudoNoDisco(srv.dados),
              foi = certas.filter((m) => !d.includes(m));
            srv.voltar();
            for (let k = 0; k < 100; k++) {
              if (
                await fetch(srv.url).then(
                  (q) => q.ok,
                  () => false,
                )
              )
                break;
              await dorme(80);
            }
            // Quem desfaz e refaz tira o texto da tela por um instante, e a queda pode ser nele. Aí vale o que há na tela e no disco depois da volta.
            const { nome, voltou } = await n.ev(`return await window.__queda`);
            feito.push(nome, "[caiu]");
            if (foi.length && !voltou) falha("a queda perdeu", foi);
            await dorme(600);
            if (!(await n.ev(`return __c.salvar()`)))
              falha("não salvou depois da queda");
          }
          certas = await marcas();
          const d = tudoNoDisco(srv.dados);
          if (sorte === 2) {
            const foi = certas.filter((m) => !d.includes(m));
            if (foi.length) falha("na tela e não no disco", foi);
          }
        }
        // O que as falhas de propósito causam é esperado. Um erro de programa, não.
        const erros = n.erros.filter((e) =>
          /TypeError: Cannot|RangeError|ReferenceError|Minified React/.test(e),
        );
        n.erros.length = 0;
        if (erros.length) falha("erro na página", erros.slice(0, 2));
        afirmar(
          !falhas.length,
          `${feito.length} ações com falhas no meio, sem perder nada`,
          JSON.stringify(falhas, null, 1).slice(0, 7000),
        );
      },
    ]),
  ),
);
