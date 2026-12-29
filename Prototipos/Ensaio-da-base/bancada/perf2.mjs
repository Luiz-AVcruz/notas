import { rodar } from "./comum.mjs";
await rodar({
  async abrir(n) {
    if (n.motor !== "chromium") return;
    await n.ev(
      `const pal='a de que para com nota canto respirar garganta agudo grave'.split(' '); let k=0; const frase=(q)=>Array.from({length:q},()=>pal[k++%pal.length]).join(' '); const content=[{type:'titulo',content:[{type:'text',text:'Pesada'}]}]; let q=0; const traco=()=>{q++; const pts=Array.from({length:60},(_,i)=>[i*2,Math.sin(i/4)*9]); return {id:'z'+q,type:'freedraw',x:0,y:0,width:120,height:18,angle:0,strokeColor:'#1e1e1e',backgroundColor:'transparent',fillStyle:'solid',strokeWidth:.8,strokeStyle:'solid',roughness:0,opacity:100,groupIds:[],frameId:null,index:null,roundness:null,seed:q,version:1,versionNonce:q,isDeleted:false,boundElements:null,updated:1,link:null,locked:false,points:pts,pressures:[],simulatePressure:true,lastCommittedPoint:pts.at(-1)}}; for(let i=0;i<400;i++) content.push({type:'paragraph',content:[{type:'text',text:frase(14)+' '},{type:'text',text:'palavra riscada',marks:[{type:'risco',attrs:{id:'r'+i,margem:false,tracos:[traco()]}}]},{type:'text',text:' '+frase(24)}]}); window.it=notas.acervo.criar('nota','Pesada',{type:'doc',content})`,
    );
    await n.c("Profiler.enable");
    await n.c("Profiler.setSamplingInterval", { interval: 500 });
    await n.c("Profiler.start");
    const ms = await n.ev(
      `const t0=performance.now(); notas.acervo.mudarEstudo({abertas:[it.id],ativa:0}); while(!document.querySelector('[data-painel="'+it.id+'"] .ProseMirror p')) await new Promise(r=>requestAnimationFrame(r)); return performance.now()-t0`,
    );
    const { profile } = await n.c("Profiler.stop"),
      self = new Map(),
      porId = new Map(profile.nodes.map((x) => [x.id, x])),
      pai = new Map();
    for (const x of profile.nodes)
      for (const f of x.children ?? []) pai.set(f, x.id);
    profile.samples.forEach((id, i) => {
      const vistos = new Set();
      for (let k = id; k; k = pai.get(k)) {
        const f = porId.get(k).callFrame,
          nome = `${f.functionName || "(anônima)"}:${f.lineNumber}:${f.columnNumber}`;
        if (vistos.has(nome)) continue;
        vistos.add(nome);
        self.set(
          nome,
          (self.get(nome) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000,
        );
      }
    });
    console.log("    abriu em", Math.round(ms));
    for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 34))
      console.log("    ", v.toFixed(0).padStart(5), k);
  },
});
