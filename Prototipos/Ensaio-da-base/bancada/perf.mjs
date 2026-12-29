import { afirmar, dorme, rodar } from "./comum.mjs";
await rodar({
  async pesada(n) {
    const r = await n.ev(`
      const pal='a de que para com nota canto respirar garganta agudo grave intervalo semitom compasso ritmo variavel laco retorno memoria estudo frase apoio diafragma vogal'.split(' ');
      let s=7; const rnd=()=>(s=(s*16807)%2147483647)/2147483647, frase=(k)=>Array.from({length:k},()=>pal[Math.floor(rnd()*pal.length)]).join(' ');
      let q=0; const traco=(x,y)=>{ const pts=[[0,0]]; let a=0,b=0; for(let i=0;i<60;i++){a+=rnd()*4-1;b+=rnd()*3-1.5;pts.push([+a.toFixed(2),+b.toFixed(2)])} q++; return {id:'p'+q,type:'freedraw',x,y,width:60,height:30,angle:0,strokeColor:'#1e1e1e',backgroundColor:'transparent',fillStyle:'solid',strokeWidth:.8,strokeStyle:'solid',roughness:0,opacity:100,groupIds:[],frameId:null,index:null,roundness:null,seed:q,version:1,versionNonce:q,isDeleted:false,boundElements:null,updated:1,link:null,locked:false,points:pts,pressures:[],simulatePressure:true,lastCommittedPoint:pts.at(-1)} };
      const content=[{type:'titulo',content:[{type:'text',text:'Nota pesada'}]}];
      for(let i=0;i<400;i++){ const partes=[{type:'text',text:frase(14)+' '}]; if(i%2===0) partes.push({type:'text',text:'palavra riscada',marks:[{type:'risco',attrs:{id:'r'+i,margem:false,tracos:[traco(0,0)]}}]}); partes.push({type:'text',text:' '+frase(24)}); content.push({type:'paragraph',content:partes}) }
      for(let k=0;k<3;k++) content.splice(40+k*60,0,{type:'espaco',attrs:{altura:300,tracos:Array.from({length:60},()=>traco(rnd()*500,rnd()*260))}});
      const it=notas.acervo.criar('nota','Nota pesada',{type:'doc',content}); 
      const t0=performance.now(); notas.acervo.mudarEstudo({abertas:[it.id],ativa:0}); 
      while(!document.querySelector('[data-painel="'+it.id+'"] .ProseMirror')) await new Promise(r=>requestAnimationFrame(r)); const abriu=performance.now()-t0;
      let maior=0, ult=performance.now(); const fimQ=performance.now()+4000; while(performance.now()<fimQ){ await new Promise(r=>requestAnimationFrame(r)); const a=performance.now(); maior=Math.max(maior,a-ult); ult=a }
      const ed=[...notas.paginas].at(-1).raiz, v=ed.vista; const desenhados=[...ed.camada.pecas.values()].filter(p=>p.el.childElementCount).length;
      const pos=v.state.doc.content.size>>1; const $p=v.state.doc.resolve(pos); v.focus(); v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near? v.state.selection.constructor.near($p):v.state.selection));
      const ts=[]; for(let i=0;i<60;i++){ await new Promise(r=>requestAnimationFrame(r)); const a=performance.now(); v.dispatch(v.state.tr.insertText('a')); v.dom.getBoundingClientRect(); ts.push(performance.now()-a) }
      ts.sort((a,b)=>a-b);
      return {json:JSON.stringify(it.conteudo).length, abriu:Math.round(abriu), maiorTravada:Math.round(maior), desenhados, tecla_mediana:+ts[30].toFixed(1), tecla_p95:+ts[57].toFixed(1), tecla_max:+ts[59].toFixed(1)}`);
    console.log("   ", JSON.stringify(r));
    afirmar(
      r.tecla_p95 < 40,
      "digitar numa nota de 16 mil palavras com 380 riscos",
      r,
    );
    const perfil = await n.ev(
      `const ed=[...notas.paginas].at(-1).raiz, m=(f,k=20)=>{const a=performance.now(); for(let i=0;i<k;i++) f(); return +((performance.now()-a)/k).toFixed(2)}; return {sincronizar:m(()=>ed.camada.sincronizar()), posicionar:m(()=>ed.camada.posicionar()), ajustar:m(()=>ed.pagina.ajustar()), json:m(()=>JSON.stringify(ed.vista.state.doc.toJSON()),5)}`,
    );
    console.log("    custos (ms):", JSON.stringify(perfil));
  },
});
