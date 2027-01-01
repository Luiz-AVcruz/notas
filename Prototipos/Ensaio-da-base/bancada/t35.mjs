// Ações ao acaso, sempre as mesmas para a mesma semente: nada pode sumir, ficar fora de alcance ou diferir do disco.
//   SEMENTES=1,2,3 PASSOS=120 node t35.mjs
import { afirmar, dorme, rodar } from "./comum.mjs";
const sementes = (process.env.SEMENTES ?? "1,2,3,4").split(",").map(Number),
  passos = Number(process.env.PASSOS ?? 120);
/** O mesmo conteúdo com as chaves em ordem: no JSON ela não diz nada, e o núcleo em Rust a troca. */
const emOrdem = (json) =>
  JSON.stringify(JSON.parse(json), (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : v,
  );
const NA_PAGINA = `
  const { acervo: A, documentos: V, pastas: P, modelos: M, espacos: E, foco } = notas, dorme = (ms) => new Promise((r) => setTimeout(r, ms))
  let x = SEMENTE * 7919 + 1; const azar = (n) => { x = (x * 48271) % 2147483647; return x % n }, um = (l) => l[azar(l.length)]
  const notasDe = () => [...A.itens.values()].filter((i) => i.tipo === 'nota'), aqui = () => A.doEstudo(A.estudo().id).notas, pagina = () => [...notas.paginas][0], quieto = async () => { V.gravarAlteradas(); await dorme(12) }
  const foto = () => { V.gravarAlteradas(); return JSON.stringify([[...A.itens.values()].map((i) => [i.id, i.titulo, i.conteudo, A.lugares(i), !!i.modelo]).sort((a, b) => a[0] < b[0] ? -1 : 1), A.estudos.map((e) => [e.id, e.nome, e.inicio, [...A.pastasDe(e.id)].sort()]).sort((a, b) => a[0] < b[0] ? -1 : 1)]) }
  // Um início em que ninguém mexeu pode ser refeito igual, com outro id.
  const semIntocados = (f) => { const [i, e] = JSON.parse(f), novos = new Set(i.filter((y) => JSON.stringify(y[2]).includes('"proximo"') && JSON.stringify(y[2]).length < 420 && !/§|tarefa/.test(JSON.stringify(y[2]))).map((y) => y[0])), existe = new Set(i.map((y) => y[0])); return JSON.stringify([i.filter((y) => !novos.has(y[0])), e.map((y) => [y[0], y[1], novos.has(y[2]) || !existe.has(y[2]) ? null : y[2], y[3]])]) }
  const falhas = [], feito = []; let conta = 0, idas = 0; const lixo = new Map(), sinais = (comLixo) => new Set([...JSON.stringify([...A.itens.values(), ...(comLixo ? lixo.values() : [])]).matchAll(/§\\d+/g)].map((m) => m[0]))
  const abrir = (id) => A.mudarEstudo({ abertas: [id], ativa: 0 }), abrirInicio = () => abrir(A.garantirInicio())
  const acoes = {
    criar: () => { const i = A.criar('nota', 'N' + ++conta, { type: 'doc', content: [{ type: 'titulo', content: [{ type: 'text', text: 'N' + conta }] }, { type: 'bullet_list', content: [{ type: 'list_item', attrs: { feito: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'tarefa' + conta }] }] }] }, { type: 'paragraph' }] }); abrir(i.id); return i.titulo },
    escrever: () => { const ed = foco.ler().editor; if (!ed || ed.vista.isDestroyed) return; const { doc, tr } = ed.vista.state, l = []; doc.descendants((n, p) => { if (n.isTextblock && n.type.name !== 'titulo') l.push(p + 1 + n.content.size) }); const s = '§' + ++conta + ' '; if (l.length) ed.vista.dispatch(tr.insertText(s, um(l))); return s },
    abrir: () => { const n = um(aqui()); if (n) abrir(n.id); return n?.titulo }, inicio: abrirInicio,
    apagar: () => { const n = um(aqui()); if (n) { lixo.set(n.id, n); P.apagar(n) } return n?.titulo },
    espaco: () => { const e = um(A.estudos); A.trocarEstudo(e.id); return e.nome }, novoEspaco: () => { if (A.estudos.length < 4) A.criarEstudo('E' + ++conta) },
    tirarEspaco: () => { const e = um(A.estudos); if (A.podeExcluirEstudo(e.id)) { const i = A.itens.get(e.inicio); if (i) lixo.set(i.id, i); E.excluirEspaco(e.id); return e.nome } },
    mover: () => { const n = um(aqui()), e = um(A.estudos); if (n) P.mover(n.id, { [e.id]: '' }); return n && [n.titulo, e.nome] },
    novaPasta: () => P.novaPasta(um(['', ...A.pastasDe(A.estudo().id)])), levar: () => { const n = um(aqui()), p = um(['', ...A.pastasDe(A.estudo().id)]); if (n) P.moverNotas([n.id], p); return n && [n.titulo, p] },
    renomearPasta: () => { const p = um(A.pastasDe(A.estudo().id)); if (p) P.renomearPasta(p, 'P' + ++conta); return p }, moverPasta: () => { const l = A.pastasDe(A.estudo().id), a = um(l), b = um(['', ...l]); if (a) P.moverPasta(a, b); return [a, b] }, removerPasta: () => { const p = um(A.pastasDe(A.estudo().id)); if (p) P.removerPasta(p); return p },
    excluirPasta: () => { const p = um(A.pastasDe(A.estudo().id)); if (p) { for (const n of P.notasDaPasta(p)) lixo.set(n.id, n); P.excluirPasta(p) } return p },
    renomear: () => { const n = um(aqui()); if (n) P.renomearItem(n, 'R' + ++conta); return n?.titulo }, tarefa: () => { const n = um(notasDe().filter((i) => A.tarefasDe(i).length)); if (n) { const t = um(A.tarefasDe(n)); V.marcarTarefa(n.id, t, !t.feita) } return n?.titulo },
    comoInicio: () => { const n = um([undefined, ...aqui()]), i = A.itens.get(A.estudo().inicio); if (i) lixo.set(i.id, i); M.usarComoInicio(n?.id); return n?.titulo }, modelo: () => { const n = um(aqui()); if (n) A.marcarModelo(n.id, !n.modelo); return n?.titulo }, usarModelo: () => { const m = um(M.modelos(false)); M.usarModelo(m, ''); return m.nome },
    restaurar: async () => { const l = await A.lerLixeira(), y = um(l); if (y) A.restaurar(y.item); return y?.item.titulo }, desfazer: () => { pagina()?.desfazer() }, refazer: () => { pagina()?.refazer() },
  }
  // Restaurar da lixeira não entra no Ctrl+Z, então refazer uma exclusão antiga leva a nota de volta para lá.
  const comLixeira = SEMENTE % 3 === 0; if (!comLixeira) delete acoes.restaurar
  const sorte = ['criar', 'escrever', 'escrever', 'escrever', 'escrever', 'escrever', 'abrir', 'abrir', 'inicio', 'desfazer', 'desfazer', 'desfazer', 'refazer', 'refazer', ...Object.keys(acoes)]
  for (let p = 0; p < PASSOS && falhas.length < 3; p++) {
    const nome = um(sorte), antes = sinais(); let que
    try { que = await acoes[nome]() } catch (e) { falhas.push(['erro', nome, String(e.stack).slice(0, 400)]) } await quieto(); feito.push(nome + (que ? ' ' + JSON.stringify(que) : '')); const conte = (t, d) => falhas.push([t, d, feito.slice(-9)])
    if (!/desfazer|refazer/.test(nome)) { const s = sinais(true), foram = [...antes].filter((y) => !s.has(y)); if (foram.length) conte('texto sumiu', foram) }
    for (const i of A.itens.values()) { const l = Object.keys(A.lugares(i)); if (!(l.length ? l.some((e) => A.estudos.some((y) => y.id === e)) : A.estudos.some((e) => e.inicio === i.id)) && i.tipo === 'nota') conte('fora de alcance', [i.titulo, l]) }
    for (const e of A.estudos) if (e.inicio !== undefined && !A.itens.has(e.inicio) && e.id === A.estudo().id && A.estudo().abertas.includes(e.inicio)) conte('início que não existe', e.nome)
    for (const pg of notas.paginas) for (const ed of pg.editores) if (A.itens.has(ed.id) && !ed.vista.state.doc.eq(V.notaAberta(ed.id).mestre.doc)) conte('página diferente do guardado', A.itens.get(ed.id).titulo)
    if (p % 4 === 3 && !comLixeira) { const a = semIntocados(foto()), q = pagina(); if (q) { q.desfazer(); await quieto(); const meio = semIntocados(foto()); if (meio !== a) { idas++; q.refazer(); await quieto(); const b = semIntocados(foto()); if (a !== b) { const [i, j] = [JSON.parse(a), JSON.parse(b)]; conte('desfazer e refazer não volta ao mesmo', [i[0].filter((y) => !j[0].some((z) => JSON.stringify(z) === JSON.stringify(y))), j[0].filter((y) => !i[0].some((z) => JSON.stringify(z) === JSON.stringify(y))), JSON.stringify(i[1]) === JSON.stringify(j[1]) ? '' : [i[1], j[1]]].map((y) => JSON.stringify(y).slice(0, 600))) } } } }
  }
  await dorme(300); for (let i = 0; i < 80 && document.querySelector('.situacao').textContent !== 'salvo'; i++) await dorme(60)
  return { falhas, passos: feito.length, idas, notas: notasDe().length, lixo: lixo.size, espacos: A.estudos.length, foto: foto() }`;
await rodar(
  Object.fromEntries(
    sementes.map((s) => [
      "semente" + s,
      async (n) => {
        const r = await n.ev(
          NA_PAGINA.replaceAll("SEMENTE", s).replace("PASSOS", passos),
        );
        afirmar(
          !r.falhas.length,
          `${r.passos} ações sem perder nada (${r.idas} idas e voltas, ${r.notas} notas, ${r.lixo} excluídas, ${r.espacos} espaços)`,
          JSON.stringify(r.falhas, null, 1).slice(0, 5000),
        );
        await n.recarregarPronto();
        await dorme(400);
        const d = emOrdem(
            await n.ev(
              `const A = notas.acervo; return JSON.stringify([[...A.itens.values()].map((i) => [i.id, i.titulo, i.conteudo, A.lugares(i), !!i.modelo]).sort((a, b) => a[0] < b[0] ? -1 : 1), A.estudos.map((e) => [e.id, e.nome, e.inicio, [...A.pastasDe(e.id)].sort()]).sort((a, b) => a[0] < b[0] ? -1 : 1)])`,
            ),
          ),
          tela = emOrdem(r.foto);
        const i = [...d].findIndex((c, k) => c !== tela[k]);
        afirmar(d === tela, "e o disco tem o mesmo que a tela", [
          tela.slice(Math.max(0, i - 200), i + 200),
          d.slice(Math.max(0, i - 200), i + 200),
        ]);
      },
    ]),
  ),
);
