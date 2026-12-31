// Perda de conteúdo ao combinar operações: salvar com arquivo a caminho, restaurar com resposta atrasada, voltar de uma parada, nota rápida, cópia diária e arquivos estragados.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afirmar, dorme, rodar } from "./comum.mjs";

const COPIAS = fs.mkdtempSync(
  path.join(os.homedir(), ".cache/notas-ensaio/tmp/copias-"),
);
process.env.NOTAS_COPIAS = COPIAS; // antes de o servidor abrir
const js = JSON.stringify;
const noDisco = (s) => s.notas().map((id) => js(s.item(id)));
const acervo = (s) => fetch(s.url + "api/acervo").then((r) => r.json());
const esperar = async (f, limite = 12000) => {
  for (let t = Date.now(); Date.now() - t < limite; await dorme(80)) {
    const r = await Promise.resolve()
      .then(f)
      .catch(() => null);
    if (r) return r;
  }
  return null;
};
const responde = (s) => esperar(() => fetch(s.url).then((r) => r.ok));
const nota = async (n, titulo, ...textos) => {
  const id = await n.ev(
    `const i=notas.acervo.criar('nota',${js(titulo)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${js(titulo)}}]},...${js(textos)}.map(t=>({type:'paragraph',content:t?[{type:'text',text:t}]:undefined}))]}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); await notas.acervo.gravarTudo(); return i.id`,
  );
  await dorme(500);
  return id;
};
/** Segura a resposta dos pedidos que casam, até window.__soltar(). */
const segurar = (n, metodo, trecho) =>
  n.ev(
    `const f=window.fetch; window.__presos=0; const espera=new Promise(r=>window.__soltar=r); window.fetch=async(u,o)=>{ if(o?.method===${js(metodo)} && String(u).includes(${js(trecho)})){ window.__presos++; const r=await f(u,o); await espera; return r } return f(u,o) }; return 1`,
  );
const abrirNotaRapida = async (n) => {
  await n.ev(`notas.menus.mudar({captura:true}); return 1`);
  await dorme(250);
};
const escreverNaRapida = (n, texto) =>
  n.ev(
    `const c=document.querySelector('.captura textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(c,${js(texto)}); c.dispatchEvent(new Event('input',{bubbles:true})); await new Promise(r=>setTimeout(r,80)); return 1`,
  );
const parar = async (n, s) => {
  await n.ev(
    `const f=window.fetch; window.fetch=(u,o)=>String(u).startsWith('/api/')?new Promise(()=>{}):f(u,o); return 1`,
  );
  s.parar();
  await dorme(200);
};

await rodar({
  /** O arquivo ainda sobe quando a nota já perdeu o trecho para outra. */
  async extrairDuranteOEnvio(n, s) {
    const id = await nota(n, "Origem", "TEXTO QUE MUDA DE NOTA", "resto");
    await segurar(n, "PUT", "/api/midia/");
    // Do segundo lote em diante, nada chega: é o Notas parando logo depois do primeiro.
    await n.ev(
      `const f=window.fetch; window.__lotes=0; window.fetch=(u,o)=>String(u)==='/api/lote' && ++window.__lotes>1 ? new Promise(()=>{}) : f(u,o); return 1`,
    );
    await n.ev(
      `const A=notas.acervo; A.importarArquivo(new File([new Uint8Array(5000)],'a.pdf',{type:'application/pdf'})); A.alterar(${js(id)},{conteudo:{...A.itens.get(${js(id)}).conteudo}}); void A.gravarTudo(); await new Promise(r=>setTimeout(r,250)); return 1`,
    );
    await n.ev(
      `const A=notas.acervo; const nova=A.criar('nota','Extraída',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Extraída'}]},{type:'paragraph',content:[{type:'text',text:'TEXTO QUE MUDA DE NOTA'}]}]}); notas.documentos.mudarPorFora(${js(id)},tr=>{ const a=tr.doc.child(0).nodeSize; tr.delete(a,a+tr.doc.child(1).nodeSize) }); window.__soltar(); await new Promise(r=>setTimeout(r,900)); return nova.id`,
    );
    const lotes = await n.ev(`return window.__lotes`);
    afirmar(
      lotes >= 1 &&
        noDisco(s).some((x) => x.includes("TEXTO QUE MUDA DE NOTA")),
      "o texto continua no disco depois do primeiro salvamento",
      lotes,
    );
  },
  async restaurarComRespostaAtrasada(n, s) {
    const id = await nota(n, "Aula", "versão antiga");
    const escrever = (t) =>
      n.ev(
        `notas.documentos.mudarPorFora(${js(id)},tr=>tr.insertText(${js(t)},tr.doc.content.size-1)); await notas.acervo.gravarTudo(); return 1`,
      );
    await escrever(" e mais");
    await n.ev(`notas.menus.mudar({versoes:${js(id)}}); return 1`);
    await dorme(600);
    await segurar(n, "POST", "/api/versoes/");
    await n.ev(
      `document.querySelector('.versoes .principal').click(); await new Promise(r=>setTimeout(r,400)); document.querySelector('.fechar-dialogo').click(); return 1`,
    );
    afirmar(
      (await n.ev(`return window.__presos`)) === 1,
      "a restauração espera a resposta",
    );
    await escrever(" ESCRITO DEPOIS");
    await n.ev(
      `window.__soltar(); await new Promise(r=>setTimeout(r,600)); await notas.acervo.gravarTudo(); return 1`,
    );
    afirmar(
      js(s.item(id)).includes("ESCRITO DEPOIS"),
      "fechar o histórico cancela a restauração pedida",
    );
    // Com o histórico ainda aberto, a nota também pode mudar.
    await n.ev(`notas.menus.mudar({versoes:${js(id)}}); return 1`);
    await dorme(600);
    await segurar(n, "POST", "/api/versoes/");
    await n.ev(
      `document.querySelector('.versoes .principal').click(); await new Promise(r=>setTimeout(r,400)); return 1`,
    );
    await escrever(" E MAIS UMA VEZ");
    await n.ev(
      `window.__soltar(); await new Promise(r=>setTimeout(r,600)); await notas.acervo.gravarTudo(); return 1`,
    );
    afirmar(
      js(s.item(id)).includes("E MAIS UMA VEZ"),
      "e o que muda enquanto a versão é guardada não é trocado",
    );
    n.erros.length = 0;
  },
  async mudancaDeForaDepoisDaParada(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    const a = s.item("lfo"),
      b = s.item("filtros");
    await parar(n, s);
    const lote = {
      itens: [
        { ...a, titulo: "LFO do lote" },
        { ...b, titulo: "Filtros do lote" },
      ],
    };
    fs.writeFileSync(s.dados + "/gravando.json", js(lote));
    await dorme(50);
    fs.writeFileSync(
      s.dados + "/itens/lfo.json",
      js({ ...a, titulo: "LFO MUDADO POR FORA" }),
    );
    s.voltar();
    await responde(s);
    const r = await acervo(s),
      versoes = await fetch(s.url + "api/versoes/lfo").then((x) => x.text());
    afirmar(
      r.itens.find((i) => i.id === "filtros").titulo === "Filtros do lote",
      "ao voltar, o lote termina",
    );
    afirmar(
      versoes.includes("LFO MUDADO POR FORA"),
      "e o que outro programa escreveu no meio fica no histórico",
    );
    afirmar(js(r.deFora) === js(["lfo"]), "só essa nota é avisada", r.deFora);
    n.erros.length = 0;
  },
  async notaRapidaEntreReguas(n, s) {
    const caso = async (texto, ...pedacos) => {
      await abrirNotaRapida(n);
      await escreverNaRapida(n, texto);
      await n.ev(
        `document.querySelector('form.captura').requestSubmit(); await new Promise(r=>setTimeout(r,300)); await notas.acervo.gravarTudo(); return 1`,
      );
      const tudo = noDisco(s).join("\n");
      afirmar(
        pedacos.every((x) => tudo.includes(x)),
        `a nota rápida guarda tudo de ${js(texto)}`,
        pedacos.filter((x) => !tudo.includes(x)),
      );
    };
    await caso(
      "---\nAtenção à mudança de tom\n---\nDepois",
      "Atenção à mudança de tom",
      "Depois",
    );
    await caso("---\ntom: ré menor\n---\nfim", "tom: ré menor");
    const id = await nota(n, "Colada", "");
    const colar = (t) =>
      n.ev(
        `const v=notas.documentos.vistasDe(${js(id)})[0].vista,d=new DataTransfer(); v.focus(); d.setData('text/plain',${js(t)}); v.dom.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})); await new Promise(r=>setTimeout(r,200)); await notas.acervo.gravarTudo(); return JSON.stringify(notas.acervo.itens.get(${js(id)}).conteudo)`,
      );
    const c = await colar("---\nSem dois pontos aqui\n---\n## Parte\n- item");
    afirmar(
      c.includes("Sem dois pontos aqui") && c.includes("Parte"),
      "colar Markdown que começa com régua não perde as linhas",
      c,
    );
    const d = await colar(
      "---\ntags:\n  - harmonia\n  - tríades\n---\n## Outra\n- x",
    );
    afirmar(
      d.includes("harmonia") && d.includes("tríades"),
      "e as propriedades em lista também entram",
      d,
    );
  },
  async notaRapidaAoFechar(n, s) {
    await abrirNotaRapida(n);
    await escreverNaRapida(n, "RASCUNHO QUE FICA");
    await n.recarregarPronto();
    await dorme(400);
    afirmar(
      (await n.ev(
        `return document.querySelector('.captura textarea')?.value`,
      )) === "RASCUNHO QUE FICA",
      "a nota rápida volta com o que se escrevia",
    );
    await n.ev(`document.querySelector('.captura textarea').focus(); return 1`);
    await n.tecla("Control+s");
    await dorme(900);
    afirmar(
      noDisco(s).join().includes("RASCUNHO QUE FICA") &&
        !(await n.ev(`return !!document.querySelector('.captura')`)),
      "Ctrl+S salva a nota rápida",
    );
    await abrirNotaRapida(n);
    afirmar(
      (await n.ev(
        `return document.querySelector('.captura textarea').value`,
      )) === "",
      "e a próxima começa vazia",
    );
    await escreverNaRapida(n, "ESCRITO AO FECHAR");
    await n.ev(`return notas.acervo.salvarParaFechar()`);
    afirmar(
      noDisco(s).join().includes("ESCRITO AO FECHAR"),
      "fechar o Notas salva o que estava nela",
    );
  },
  async arquivosEstragados(n, s) {
    if (s.banco) return; // só vale para o acervo em arquivos
    // Sem isto, a página ainda pode gravar os espaços por cima do arquivo estragado.
    await n.ev(`return notas.acervo.gravarTudo()`);
    const { em, criado, alterado } = s.item("lfo"),
      q = {
        id: "quadroruim",
        tipo: "quadro",
        titulo: "Quadro ruim",
        criado,
        alterado,
        em,
        conteudo: { elementos: [{ id: "a", type: "embeddable", link: 42 }] },
      };
    fs.writeFileSync(s.dados + "/itens/quadroruim.json", js(q));
    const estudos = s.estudos(),
      nome = estudos[0].nome;
    estudos[0].pastas = "isto não é uma lista";
    estudos[0].favoritos = ["lfo", 7];
    const estragado = js(estudos);
    fs.writeFileSync(s.dados + "/estudos.json", estragado);
    await n.recarregarPronto();
    await dorme(500);
    const r = await n.ev(
      `const e=notas.acervo.estudo(); return {nome:e.nome, favoritos:e.favoritos, ilegiveis:notas.acervo.itensIlegiveis, linhas:document.querySelectorAll('.biblioteca li').length}`,
    );
    afirmar(
      r.linhas > 3 && r.ilegiveis.includes("quadroruim.json"),
      "um quadro estragado não impede de abrir, e é apontado",
      r,
    );
    afirmar(
      r.nome === nome &&
        js(r.favoritos) === js(["lfo"]) &&
        r.ilegiveis.includes("estudos.json"),
      "um campo estragado do espaço sai sozinho, e o resto do espaço fica",
      r,
    );
    afirmar(
      fs
        .readdirSync(s.dados + "/resgate")
        .some(
          (a) =>
            fs.readFileSync(`${s.dados}/resgate/${a}`, "utf8") === estragado,
        ),
      "e o arquivo como estava vai para o resgate",
    );
    n.erros.length = 0;
  },
  async copiaDoDia(n, s) {
    if (process.env.NUCLEO === "rust") return; // o núcleo tem outra cópia, conferida em integridade.py
    const d = new Date(),
      dois = (k) => String(k).padStart(2, "0"),
      hoje = `${COPIAS}/Notas-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.tar.zst`;
    await parar(n, s);
    for (const a of fs.readdirSync(COPIAS)) fs.rmSync(path.join(COPIAS, a));
    fs.writeFileSync(hoje, "");
    fs.writeFileSync(`${COPIAS}/Fotos-da-viagem.tar.zst.parcial`, "fotos");
    fs.writeFileSync(`${COPIAS}/Notas-2020-01-01.tar.zst.parcial`, "sobra");
    s.voltar();
    const feita = await esperar(
      () =>
        fs.statSync(hoje).size > 0 &&
        execFileSync("tar", ["--zstd", "-tf", hoje], {
          encoding: "utf8",
        }).includes("dados/itens/lfo.json"),
      16000,
    );
    afirmar(feita, "uma cópia vazia do dia é refeita");
    afirmar(
      fs.existsSync(`${COPIAS}/Fotos-da-viagem.tar.zst.parcial`) &&
        !fs.existsSync(`${COPIAS}/Notas-2020-01-01.tar.zst.parcial`),
      "só saem as sobras do próprio Notas",
      fs.readdirSync(COPIAS),
    );
    n.erros.length = 0;
  },
});
