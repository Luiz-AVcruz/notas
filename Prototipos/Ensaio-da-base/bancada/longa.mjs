// Gravação longa: MIN minutos, escrevendo em momentos conhecidos
import fs from "node:fs";
import { afirmar, dorme, rodar } from "./comum.mjs";
const MIN = Number(process.env.MIN ?? 4);
await rodar({
  async longa(n, s) {
    await n.ev(
      `const it=notas.acervo.criar('nota','Ensaio',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Ensaio'}]},{type:'paragraph'}]}); notas.acervo.mudarEstudo({abertas:[it.id],ativa:0}); await new Promise(r=>setTimeout(r,450)); window.enviados=0; const f=window.fetch; window.fetch=(u,o)=>{ if(String(u).includes('/api/midia/')&&o?.body) enviados+=o.body.size; return f(u,o) }; return 1`,
    );
    await n.tecla("Alt+g");
    await dorme(400);
    const id = await n.ev(`return notas.som.som.ler().audio`),
      t0 = Date.now(),
      marcas = [20, 75, 150, MIN * 60 - 20].filter((t) => t < MIN * 60 - 5),
      reais = [];
    for (const t of marcas) {
      await dorme(Math.max(0, t * 1000 - (Date.now() - t0)));
      const agora = await n.ev(`return notas.som.posicao('${id}')`);
      await n.digitar(`marca ${t}`);
      reais.push([t, +agora.toFixed(1)]);
      await n.tecla("Enter");
    }
    await dorme(Math.max(0, MIN * 60000 - (Date.now() - t0)));
    const antes = fs.statSync(
      `${s.dados}/midia/${fs.readdirSync(s.dados + "/midia").find((x) => x.startsWith(id))}`,
    ).size;
    await n.tecla("Alt+g");
    await dorme(2500);
    const arq = fs
        .readdirSync(s.dados + "/midia")
        .find((x) => x.startsWith(id)),
      tam = fs.statSync(`${s.dados}/midia/${arq}`).size,
      r = await n.ev(
        `const b=await notas.som.carregarSom('${id}'); const m=[]; notas.documentos.notaAberta(notas.foco.ler().editor.id).mestre.doc.descendants(x=>{ const k=x.marks?.find(k=>k.type.name==='momento'); if(k&&/marca/.test(x.text??'')) m.push([x.text,k.attrs.t]) }); return {dura:b.duration, marcas:m, enviados}`,
      );
    console.log(
      "   ",
      JSON.stringify({
        arq,
        tam,
        antes,
        enviados: r.enviados,
        dura: r.dura,
        reais,
        marcas: r.marcas,
      }),
    );
    afirmar(
      Math.abs(r.dura - MIN * 60) < 3,
      "a gravação longa toca inteira",
      r.dura,
    );
    afirmar(
      r.marcas.length === marcas.length &&
        r.marcas.every(([, t], i) => Math.abs(t - reais[i][1]) < 0.6),
      "o texto fica ligado ao segundo em que foi escrito",
    );
    afirmar(r.enviados < tam * 2.4, "sem reenviar a gravação a cada pedaço", [
      r.enviados,
      tam,
    ]);
  },
});
