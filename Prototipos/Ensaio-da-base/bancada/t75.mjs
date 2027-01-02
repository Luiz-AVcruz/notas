// A página ampliada: o que é colocado nela depois de pronta, as quebras de linha em cada tamanho e a tela cheia do vídeo.
import { afirmar, dorme, rodar } from "./comum.mjs";

const txt = (text) => ({ type: "text", text }),
  p = (...c) => ({ type: "paragraph", content: c });
const nota = (n, ...blocos) =>
  n.ev(
    `const i=notas.acervo.criar('nota','Teste',{type:'doc',content:[{type:'titulo',content:[{type:'text',text:'Teste'}]},...${JSON.stringify(blocos)}]}); notas.acervo.mudarEstudo({abertas:[i.id],ativa:0}); await new Promise(r=>setTimeout(r,600)); return i.id`,
  );
const zoom = (n, z) =>
  n.ev(
    `notas.preferencias.mudar({zoom:${z}}); await new Promise(r=>setTimeout(r,200)); return [...notas.paginas][0].escala`,
  );
/** O tamanho de cada elemento, sem a ampliação. */
const medidas = (n, seletor) =>
  n.ev(
    `const z=[...notas.paginas][0].escala; return [...document.querySelectorAll(${JSON.stringify(seletor)})].map(e=>{ const r=e.getBoundingClientRect(); return [Math.round(r.width/z),Math.round(r.height/z)] })`,
  );
/** Onde cada linha começa: as primeiras letras e a posição, sem a ampliação. */
const linhas = (n) =>
  n.ev(
    `const g=[...notas.paginas][0], z=g.escala, d=g.raiz.vista.dom, D=d.getBoundingClientRect(), s=[], w=document.createTreeWalker(d,NodeFilter.SHOW_TEXT); let no; while(no=w.nextNode()){ let y=null; for(let i=0;i<no.data.length;i++){ const f=document.createRange(); f.setStart(no,i); f.setEnd(no,i+1); const r=f.getClientRects()[0]; if(!r?.height) continue; if(y===null||Math.abs(r.top-y)>8*z){ s.push([no.data.slice(i,i+12),(r.left-D.left)/z,(r.top-D.top)/z]); y=r.top } } } return s`,
  );

await rodar({
  async riscoVivo(n) {
    await nota(n, p(txt("uma linha para riscar")), p(txt("outra")));
    for (const z of [1, 0.6]) {
      await zoom(n, z);
      const w = await n.ondeTexto("linha para");
      await n.tecla("Alt+c");
      await n.mover(w.x, w.cy);
      await n.apertar();
      for (let i = 1; i <= 8; i++) await n.mover(w.x + i * 9, w.cy + (i % 3));
      await dorme(80);
      const [vivo] = await medidas(n, ".camada .vivo"),
        onde = await n.ev(
          `const r=document.querySelector('.camada .vivo > *')?.getBoundingClientRect(); return r && [r.left,r.top+r.height/2,r.width]`,
        );
      afirmar(
        vivo?.[0] === 1 &&
          vivo[1] === 1 &&
          onde &&
          Math.abs(onde[0] - w.x) < 6 &&
          Math.abs(onde[1] - w.cy) < 6 &&
          onde[2] > 50,
        `o risco aparece embaixo do mouse enquanto se desenha, a ${z * 100}%`,
        [vivo, onde, w],
      );
      await n.foto(`fotos/risco-vivo-${z}-${n.motor}.png`);
      await n.largar();
      await dorme(250);
      await n.tecla("Escape");
    }
  },
  async doYouTube(n) {
    await nota(n, p(txt("antes")));
    const v = await n.ev(
      `const v=notas.acervo.criar('video','Aula',{youtube:'jNQXAC9IVRw',duracao:19}); const ed=[...notas.paginas][0].raiz; ed.inserirBloco(ed.vista.state.schema.nodes.material.create({id:v.id})); await new Promise(r=>setTimeout(r,900)); return v.id`,
    );
    for (const z of [1, 0.6, 1.2]) {
      await zoom(n, z);
      await dorme(300);
      const [tela] = await medidas(n, ".folha .tela"),
        [moldura] = await medidas(n, ".folha .tela > iframe");
      afirmar(
        v &&
          moldura &&
          tela[0] > 300 &&
          Math.abs(moldura[0] - tela[0]) < 2 &&
          Math.abs(moldura[1] - tela[1]) < 2,
        `a moldura do YouTube ocupa a tela do vídeo, a ${z * 100}%`,
        [tela, moldura],
      );
    }
  },
  async blocoInterativo(n) {
    const codigo = `<div style="width:100px;height:90px"></div><script>const dizer=()=>parent.parent.postMessage({bloco:[innerWidth,innerHeight,document.querySelector('div').getBoundingClientRect().width]},'*');addEventListener('resize',dizer);addEventListener('load',dizer)</script>`;
    await nota(n, p(txt("antes")));
    await n.ev(
      `addEventListener('message',e=>{ if(e.data?.bloco) window.__bloco=e.data.bloco }); const ed=[...notas.paginas][0].raiz; ed.inserirBloco(ed.vista.state.schema.nodes.interativo.create({codigo:${JSON.stringify(codigo)}})); await new Promise(r=>setTimeout(r,1500)); return 1`,
    );
    for (const z of [1, 0.6, 1.2]) {
      await zoom(n, z);
      await dorme(400);
      const [bloco] = await medidas(n, ".folha .interativo"),
        [moldura] = await medidas(n, ".folha .interativo iframe"),
        dentro = await n.ev("return window.__bloco");
      afirmar(
        dentro &&
          Math.abs(moldura[0] - bloco[0]) < 3 &&
          Math.abs(dentro[0] - moldura[0]) < 3 &&
          Math.abs(dentro[1] - moldura[1]) < 3 &&
          Math.abs(dentro[1] - 90) < 3 &&
          Math.abs(dentro[2] - 100) < 0.5,
        `o bloco interativo tem dentro o tamanho que tem na página, a ${z * 100}%`,
        [bloco, moldura, dentro],
      );
    }
  },
  async formulas(n) {
    const f = {
      type: "formula",
      attrs: { tex: "\\sqrt{x+1}+\\overbrace{a+b+c}^{n}+\\widehat{abc}" },
    };
    await nota(n, p(txt("solta "), f), {
      type: "dobra",
      attrs: { aberta: false },
      content: [
        { type: "resumo", content: [txt("fechado")] },
        p(txt("dentro "), f),
      ],
    });
    await n.ev(
      `for (let i=0;i<40&&!document.querySelector('.formula .katex svg');i++) await new Promise(r=>setTimeout(r,100)); return 1`,
    );
    const abrir = (sim) =>
      n.ev(
        `const {vista}=[...notas.paginas][0].raiz; vista.state.doc.descendants((x,q)=>{ if(x.type.name==='dobra') vista.dispatch(vista.state.tr.setNodeMarkup(q,null,{...x.attrs,aberta:${sim}})) }); await new Promise(r=>setTimeout(r,350)); return 1`,
      );
    const inteiras = async () => {
      const m = await medidas(n, ".folha .formula .katex svg");
      return [m.length, m.filter(([l, a]) => !l || !a).length];
    };
    await abrir(true);
    const [total, zeradas] = await inteiras();
    afirmar(
      total >= 6 && !zeradas,
      "raiz, chave e chapéu aparecem nas fórmulas",
      [total, zeradas],
    );
    await abrir(false);
    await abrir(true);
    afirmar(
      !(await inteiras())[1],
      "e continuam depois de fechar e abrir o trecho",
      await inteiras(),
    );
    await zoom(n, 1.2);
    afirmar(!(await inteiras())[1], "e com outro zoom", await inteiras());
    await n.foto(`fotos/formulas-ampliadas-${n.motor}.png`);
  },
  async quebras(n) {
    for (const id of ["ataque", "sintese"]) {
      await n.ev(
        `notas.acervo.mudarEstudo({abertas:['${id}'],ativa:0}); await new Promise(r=>setTimeout(r,500)); return 1`,
      );
      await zoom(n, 1 / 1.18);
      const base = await linhas(n),
        fora = [];
      for (const z of [0.5, 0.7, 0.8, 0.9, 1, 1.1, 1.3]) {
        const escala = await zoom(n, z),
          agora = await linhas(n);
        if (
          agora.length !== base.length ||
          agora.some(
            (l, i) =>
              l[0] !== base[i][0] ||
              Math.abs(l[1] - base[i][1]) > 2 ||
              Math.abs(l[2] - base[i][2]) > 2,
          )
        )
          fora.push(escala);
      }
      afirmar(
        base.length > 20 && !fora.length,
        `o texto de "${id}" quebra nos mesmos lugares em todo zoom`,
        fora,
      );
    }
    await n.ev(
      `notas.preferencias.mudar({fonteDaNota:'DejaVu Sans'}); return 1`,
    );
    await nota(
      n,
      p(
        txt(
          "A voz mais alta pode entrar antes da virada e acompanha o piano no refrão da música.",
        ),
      ),
    );
    const comecos = [];
    for (const z of [0.8, 0.9, 1, 1.1, 1.25]) {
      await zoom(n, z);
      comecos.push((await linhas(n)).map((l) => l[0]).join("|"));
    }
    afirmar(
      new Set(comecos).size === 1,
      "uma linha que cabe por menos de um pixel não muda de lugar com o zoom",
      comecos,
    );
    await n.ev(`notas.preferencias.mudar({fonteDaNota:''}); return 1`);
  },
});
