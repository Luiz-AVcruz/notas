import { afirmar, dorme, fim, rodar } from "./comum.mjs";
await rodar({
  async ondaNaFoto(n) {
    await fim(n);
    await dorme(500);
    const o = await n.caixa(".onda"),
      clip = {
        x: Math.round(o.x),
        y: Math.round(o.y),
        width: Math.round(o.w),
        height: Math.round(o.h),
      };
    await n.foto(`fotos/onda1-${n.motor}.png`, clip);
    const info = await n.ev(
      `const c=document.querySelector('.onda canvas'); return {w:c.width,h:c.height,cor:getComputedStyle(c).color, gl: (()=>{try{const g=document.createElement('canvas').getContext('webgl');return g?g.getParameter(g.VERSION):'sem webgl'}catch(e){return String(e)}})()}`,
    );
    console.log("   ", JSON.stringify(info));
    const px = await n.ev(
      `const c=document.querySelector('.onda canvas'); const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let k=0; for(let i=3;i<d.length;i+=4) if(d[i]) k++; return k`,
    );
    await dorme(200);
    await n.foto(`fotos/onda2-${n.motor}.png`, clip);
    console.log("    pixels no canvas:", px);
  },
});
