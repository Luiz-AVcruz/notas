// Regressão do salvamento: envio demorado, áudio grande, áudio que não cabe, aviso de outra janela
import fs from "node:fs";
import { abrir } from "./bancada.mjs";
import { afirmar, dorme, noFim, rodar } from "./comum.mjs";
const nota = (n, content, nome = "Teste") =>
  n.ev(
    `const it=notas.acervo.criar('nota',${JSON.stringify(nome)},{type:'doc',content:[{type:'titulo',content:[{type:'text',text:${JSON.stringify(nome)}}]},...${JSON.stringify(content)}]}); notas.acervo.mudarEstudo({abertas:[it.id],ativa:0}); await new Promise(r=>setTimeout(r,450)); return it.id`,
  );
const p = (t) =>
  t
    ? { type: "paragraph", content: [{ type: "text", text: t }] }
    : { type: "paragraph" };
const situacao = (n) =>
  n.ev(`return document.querySelector('.situacao')?.textContent`);
/** Um WAV estéreo de 24 bits com esse tamanho, entrando como quando se solta o arquivo na página. */
const importar = (n, mb) =>
  n.ev(`const c = new DataView(new ArrayBuffer(44)), t = (p, x) => [...x].forEach((l, i) => c.setUint8(p + i, l.charCodeAt(0))), bytes = ${mb} * 1e6
  t(0, 'RIFF'); c.setUint32(4, 36 + bytes, true); t(8, 'WAVEfmt '); c.setUint32(16, 16, true); c.setUint16(20, 1, true); c.setUint16(22, 2, true); c.setUint32(24, 48000, true); c.setUint32(28, 288000, true); c.setUint16(32, 6, true); c.setUint16(34, 24, true); t(36, 'data'); c.setUint32(40, bytes, true)
  const pedaco = new Uint8Array(1e6); crypto.getRandomValues(pedaco.subarray(0, 65536)); return notas.acervo.importarArquivo(new File([c, ...Array(${mb}).fill(pedaco)], 'aula.wav', { type: 'audio/wav' })).conteudo.arquivo`);
const tamanho = (s, arq) => {
  try {
    return fs.statSync(`${s.dados}/midia/${arq}`).size;
  } catch {
    return 0;
  }
};
await rodar({
  async duranteOutraGravacao(n, s) {
    const id = await nota(n, [p("")]);
    await dorme(1200);
    // Uma gravação que demora, como a de um áudio grande. O que muda nesse meio tempo não pode ficar para trás.
    await n.ev(
      `const f = window.fetch; let vez = 0; window.fetch = async (u, o) => { if (o?.method === 'PUT' && !vez++) await new Promise(r => setTimeout(r, 2500)); return f(u, o) }; return 1`,
    );
    await noFim(n);
    await n.digitar("primeiro");
    await dorme(1300);
    await n.digitar(" segundo");
    await dorme(3500);
    await n.digitar(" terceiro");
    await dorme(2000);
    const d = JSON.stringify(s.item(id)?.conteudo);
    afirmar(
      d.includes("segundo") && d.includes("terceiro"),
      "o que se escreve enquanto outra gravação está a caminho também é salvo",
      { noDisco: d.match(/primeiro[^"]*/)?.[0], tela: await situacao(n) },
    );
  },
  async audioGrande(n, s) {
    const id = await nota(n, [p("")]);
    await dorme(1200);
    await noFim(n);
    const arq = await importar(n, 330);
    for (const t of ["primeiro", " segundo", " terceiro"]) {
      await n.digitar(t);
      await dorme(600);
    }
    await dorme(3000);
    const d = JSON.stringify(s.item(id).conteudo),
      tela = await situacao(n);
    afirmar(
      d.includes("primeiro segundo terceiro") && tela === "salvo",
      "o que se escreve logo depois de importar um áudio de 330 MB é salvo",
      { noDisco: d.match(/primeiro[^"]*/)?.[0], tela },
    );
    afirmar(
      tamanho(s, arq) === 330e6 + 44,
      "e o áudio chega inteiro ao disco",
      tamanho(s, arq),
    );
    n.erros.length = 0;
  },
  async audioSemLugar(n, s) {
    const id = await nota(n, [p("")]),
      pasta = s.dados + "/midia";
    await dorme(1200);
    await noFim(n);
    fs.chmodSync(pasta, 0o555);
    const arq = await importar(n, 20);
    try {
      await n.digitar("sem esperar por ele");
      await dorme(5000);
      const d = JSON.stringify(s.item(id).conteudo),
        tela = await situacao(n);
      afirmar(
        d.includes("sem esperar por ele") && tela.startsWith("Erro ao salvar"),
        "se um áudio não pode ser guardado, o texto é salvo assim mesmo, e a tela avisa",
        { d: d.slice(-120), tela },
      );
    } finally {
      fs.chmodSync(pasta, 0o755);
    }
    await dorme(4500);
    const tela = await situacao(n);
    afirmar(
      tamanho(s, arq) === 20e6 + 44 && tela === "salvo",
      "e o áudio entra sozinho quando volta a dar",
      { tam: tamanho(s, arq), tela },
    );
    n.erros.length = 0;
  },
  async avisoDeOutraJanela(n, s) {
    await noFim(n);
    const m = await abrir({ motor: n.motor, url: s.url });
    await dorme(900);
    await noFim(m);
    await m.digitar("outra janela");
    await dorme(1500);
    const ver = () =>
      n.ev(
        `return [!!window.mesma, !!document.querySelector('.janela-antiga')]`,
      );
    await n.ev(
      `window.mesma = 1; notas.acervo.mudarEstudo({ proximo: 'x' }); return 1`,
    );
    for (let i = 0; i < 50 && !(await ver())[1]; i++) await dorme(100);
    // Na janela própria, o teclado é da que está na frente. Fechada a outra, a vez de gravar continua sendo dela.
    m.erros.length = 0;
    await m.fechar();
    await dorme(500);
    await n.digitar("continuo digitando aqui");
    await dorme(1200);
    const v = await ver();
    afirmar(
      v[0] && v[1],
      "digitar com o aviso de outra janela na tela não recarrega a página",
      v,
    );
    if (v[0]) {
      await n.tecla("Tab");
      // O botão recarrega a página, que pode sair antes de responder à tecla.
      await n.tecla("Enter").catch(() => {});
      await dorme(2500);
      const u = await ver();
      afirmar(
        !u[0] && !u[1],
        "e pelo teclado se chega ao botão que continua nesta janela",
        u,
      );
    }
    n.erros.length = 0;
  },
});
