// uso: SO=chromium node fuzz.mjs semente [n-ações] | node fuzz.mjs --lista arquivo.json   (reproduz uma lista de ações)
import fs from "node:fs";
import { abrir, servir, dorme } from "./bancada.mjs";
import { abrirNota } from "./comum.mjs";
const AQUI = import.meta.dirname;
export const dist =
  process.env.DIST ??
  fs.readFileSync(AQUI + "/dist-corrigida.txt", "utf8").trim();
export function prng(s) {
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const AJUDA = `
window.__f = {
  ids(){ return [...notas.acervo.itens.values()].filter(i=>i.tipo==='nota').map(i=>i.id) },
  arrumar(j){ if(Array.isArray(j)) return j.map(x=>this.arrumar(x)); if(j&&typeof j==='object'){ const o={}; for(const k in j) o[k]=this.arrumar(j[k]); if(o.type==='dobra') delete o.attrs.aberta; if(o.marks) o.marks=o.marks.toSorted((a,b)=>a.type===b.type?String(a.attrs?.id).localeCompare(String(b.attrs?.id)):0); return o } return j },
  foto(){ const o={}; for(const id of this.ids()) o[id]=JSON.stringify(this.arrumar(notas.documentos.notaAberta(id).mestre.doc.toJSON())); return o },
  conferir(){
    const mal=[]
    for(const id of this.ids()){
      const v=notas.documentos.notaAberta(id), d=v.mestre.doc
      try{ d.check() }catch(e){ mal.push('doc inválido '+id+': '+e.message) }
      for(const ed of v.vistas){ if(!ed.vista.state.doc.eq(d)) mal.push('vista diverge do mestre: '+id+' (caminho '+ed.caminho.join('>')+')')
        if(ed.vista.isDestroyed) mal.push('vista destruída registrada '+id)
        // o que está na tela é o que está no documento
        ed.vista.state.doc.descendants((x,p)=>{ if(!x.isTextblock) return true; const el=ed.vista.nodeDOM(p); if(!el){mal.push('bloco sem DOM '+id+'@'+p);return false} let v=false; x.descendants(y=>{ if(y.type.name==='vinculo') v=true }); if(!v && el.textContent.replace(/\\u200b|\\ufeff/g,'')!==x.textContent) mal.push('tela difere do doc '+id+'@'+p+': '+JSON.stringify(el.textContent.slice(0,60))+' x '+JSON.stringify(x.textContent.slice(0,60))); return false })
      }
      const vistos=new Map(), marcas=new Map()
      d.descendants((x,p)=>{ for(const t of x.attrs.tracos??[]){ if(vistos.has(t.id)) mal.push('traço repetido em '+id+': '+t.id.slice(0,8)+' ('+t.type+') em '+vistos.get(t.id)+' e '+x.type.name); vistos.set(t.id,x.type.name) }
        for(const m of x.marks) if(m.type.name==='risco'){ const j=JSON.stringify(m.attrs), a=marcas.get(m.attrs.id); if(a){ if(a!==j) mal.push('marca '+m.attrs.id+' com dois conteúdos'); continue } marcas.set(m.attrs.id,j); for(const t of m.attrs.tracos){ if(vistos.has(t.id)) mal.push('traço repetido em '+id+': '+t.id.slice(0,8)+' ('+t.type+') em '+vistos.get(t.id)+' e texto'); vistos.set(t.id,'texto') } } })
      for(const ed of v.vistas) { const n=[...ed.camada.pecas.keys()].filter(k=>!vistos.has(k)).length; if(n) mal.push('camada com traço que não existe '+id) }
    }
    const f=notas.foco.ler().editor; if(f&&f.vista.isDestroyed) mal.push('foco em editor destruído')
    // nada se escreve num trecho fechado, e o que está lá dentro não deixa traço à vista
    const fechado=(d,p)=>{ const r=d.resolve(p); for(let k=1;k<=r.depth;k++) if(r.node(k).type.name==='dobra'&&!r.node(k).attrs.aberta&&r.index(k)>0) return true; return false }
    if(f&&!f.vista.isDestroyed&&f.vista.hasFocus()){ const s=f.vista.state.selection; if(fechado(f.vista.state.doc,s.node?s.from:s.head)) mal.push('cursor escondido num trecho fechado: '+s.toJSON().type) }
    for(const p of notas.paginas) for(const e of p.editores) for(const q of e.camada.pecas.values()) if(!q.el.hidden&&fechado(e.vista.state.doc,q.ancora.tipo==='texto'?q.ancora.de:q.ancora.pos)) mal.push('traço à vista preso a algo escondido')
    return [...new Set(mal)]
  },
  palavras(){ const s=[]; document.querySelectorAll('.paginas .painel').forEach(p=>{ const a=p.querySelector('.area').getBoundingClientRect(); const w=document.createTreeWalker(p.querySelector('.folha'),NodeFilter.SHOW_TEXT); let no; while(no=w.nextNode()){ if(!no.parentElement.closest('.ProseMirror')||no.parentElement.closest('.audio,.origem,.ausente,.camada')) continue; for(const m of no.data.matchAll(/\\S+/g)){ const g=document.createRange(); g.setStart(no,m.index); g.setEnd(no,m.index+m[0].length); const r=g.getBoundingClientRect(); if(r.width&&r.top>a.top+5&&r.bottom<a.bottom-90&&r.left>a.left&&r.right<a.right) s.push({x:r.left,y:r.top,w:r.width,h:r.height,t:m[0]}) } } }); return s },
  caixas(sel){ const s=[]; document.querySelectorAll(sel).forEach(e=>{ const a=e.closest('.area')?.getBoundingClientRect(), r=e.getBoundingClientRect(); if(a&&r.width&&r.bottom>a.top+10&&r.top<a.bottom-100) s.push({x:r.left,y:Math.max(r.top,a.top),w:r.width,h:Math.min(r.bottom,a.bottom-95)-Math.max(r.top,a.top)}) }); return s },
  blocos(){ const s=[]; for(const p of notas.paginas) for(const e of p.editores){ const a=p.area.getBoundingClientRect(); const v=e.vista; v.state.doc.descendants((x,pos,pai)=>{ if(x.type.name==='titulo') return false; if(['doc','coluna'].includes(pai.type.name)&&!['colunas'].includes(x.type.name)){ const d=v.nodeDOM(pos); if(d&&d.getBoundingClientRect){ const r=d.getBoundingClientRect(); if(r.top>a.top+5&&r.top<a.bottom-120) s.push({x:r.left,y:r.top,w:r.width,h:Math.min(r.height,a.bottom-100-r.top),tipo:x.type.name}) } return false } return !x.isTextblock }) } return s },
}`;
const um = (l, r) => l[Math.floor(r * l.length)];
export const ACOES = {
  async cursor(n, r) {
    const p = um(await n.ev("return __f.palavras()"), r[0]);
    if (p) await n.clicar(p.x + p.w * r[1], p.y + p.h / 2);
  },
  async selecionar(n, r) {
    await ACOES.cursor(n, r);
    const k = Math.floor(r[2] * 14) + 1;
    const t =
      r[3] < 0.25
        ? "Shift+ArrowDown"
        : r[3] < 0.6
          ? "Shift+ArrowLeft"
          : "Shift+ArrowRight";
    for (let i = 0; i < (t.endsWith("Down") ? Math.ceil(k / 4) : k); i++)
      await n.tecla(t);
  },
  async digitar(n, r) {
    await n.digitar(um(["ab ", "casa", "x", " som é", "nota. ", "12 "], r[0]));
  },
  async regra(n, r) {
    await n.tecla("Enter");
    await n.digitar(
      um(
        [
          "- item",
          "1. um",
          "## tit",
          "> cit",
          "[] faz",
          "---",
          "**neg** ",
          "==rea==",
          "# T",
          ">> dob",
        ],
        r[0],
      ),
    );
  },
  async enter(n, r) {
    await n.tecla(r[0] < 0.2 ? "Shift+Enter" : "Enter");
  },
  async backspace(n, r) {
    for (let i = 0; i <= r[0] * 5; i++) await n.tecla("Backspace");
  },
  async del(n, r) {
    for (let i = 0; i <= r[0] * 3; i++) await n.tecla("Delete");
  },
  async marca(n, r) {
    await n.tecla(um(["Control+b", "Control+i", "Control+e"], r[0]));
  },
  async tab(n, r) {
    await n.tecla(r[0] < 0.5 ? "Tab" : "Shift+Tab");
  },
  async inicio(n, r) {
    await n.tecla(
      um(
        ["Home", "End", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
        r[0],
      ),
    );
  },
  async altseta(n, r) {
    for (let i = 0; i <= r[1] * 3; i++)
      await n.tecla(r[0] < 0.5 ? "Alt+ArrowUp" : "Alt+ArrowDown");
  },
  async nivel(n, r) {
    await n.tecla(
      um(
        ["Control+Alt+1", "Control+Alt+2", "Control+Alt+0", "Control+Enter"],
        r[0],
      ),
    );
  },
  async riscarTexto(n, r) {
    const l = await n.ev("return __f.palavras()"),
      p = um(l, r[0]);
    if (!p) return;
    await n.tecla(r[1] < 0.6 ? "Alt+c" : "Alt+s");
    await n.riscar(
      r[2] < 0.5
        ? [
            [p.x, p.y + p.h],
            [p.x + p.w, p.y + p.h + 1],
          ]
        : [
            [p.x - 3, p.y],
            [p.x + p.w + 4, p.y - 2],
            [p.x + p.w, p.y + p.h],
            [p.x - 4, p.y + p.h - 2],
          ],
      { passos: 3 },
    );
    if (r[3] < 0.4)
      await n.riscar(
        [
          [p.x + 5, p.y + p.h + 3],
          [p.x + p.w + 10, p.y + p.h + 6],
        ],
        { passos: 2 },
      );
    await n.tecla("Escape");
  },
  async riscarMargem(n, r) {
    const b = um(await n.ev("return __f.blocos()"), r[0]);
    if (!b) return;
    await n.tecla("Alt+c");
    const x = r[1] < 0.5 ? b.x - 22 : b.x + b.w + 14;
    await n.riscar(
      [
        [x, b.y + 4],
        [x + 6, b.y + 20],
      ],
      { passos: 3 },
    );
    await n.tecla("Escape");
  },
  async riscarVazio(n, r) {
    const vs = (await n.ev("return __f.blocos()")).filter(
        (b) => b.tipo === "paragraph",
      ),
      b = vs.at(-1);
    if (!b) return;
    await n.tecla(r[1] < 0.7 ? "Alt+c" : "Alt+m");
    await n.riscar(
      [
        [b.x + 40 + r[0] * 200, b.y + b.h + 20],
        [b.x + 120 + r[0] * 200, b.y + b.h + 50],
      ],
      { passos: 3 },
    );
    await n.tecla("Escape");
  },
  async riscarDesenho(n, r) {
    const e = um(
      await n.ev(`return __f.caixas('.espaco, .imagem, .audio')`),
      r[0],
    );
    if (!e) return;
    await n.tecla(r[3] < 0.7 ? "Alt+c" : "Alt+s");
    await n.riscar(
      [
        [e.x + e.w * r[1], e.y + e.h * r[2]],
        [e.x + e.w * r[2], e.y + e.h * r[1]],
      ],
      { passos: 3 },
    );
    await n.tecla("Escape");
  },
  async solto(n, r) {
    const b = um(await n.ev("return __f.blocos()"), r[0]);
    if (!b) return;
    await n.tecla("Alt+x");
    await n.clicar(b.x + b.w * r[1], b.y + b.h * r[2]);
    await dorme(30);
    await n.digitar("solto");
    await n.tecla("Enter");
  },
  async borracha(n, r) {
    const t = um(
      await n.ev(`return __f.caixas('.paginas .traco > svg > *')`),
      r[0],
    );
    if (!t) return;
    await n.tecla("Alt+b");
    await n.riscar(
      [
        [t.x - 5, t.y - 5],
        [t.x + t.w / 2, t.y + t.h / 2],
        [t.x + t.w + 5, t.y + t.h + 5],
      ],
      { passos: 5 },
    );
    await n.tecla("Escape");
  },
  async mover(n, r) {
    const p = await n.ev(
        `const s=[]; for(const p of notas.paginas) for(const e of p.editores) for(const q of e.camada.pecas.values()){ const [t]=e.camada.tracosNaPagina(q); if(!t) continue; const pt=t.points?t.points[Math.floor(t.points.length/2)]:[5,8]; const [x,y]=e.camada.tela(t.x+pt[0],t.y+pt[1]); const a=p.area.getBoundingClientRect(); if(y>a.top+5&&y<a.bottom-100&&x>a.left+5&&x<a.right-15) s.push([x,y]) } return s`,
      ),
      q = um(p, r[0]);
    if (!q) return;
    await n.riscar(
      [q, [q[0] + (r[1] - 0.5) * 400, q[1] + (r[2] - 0.5) * 300]],
      { passos: 5 },
    );
  },
  async apagarEscolhido(n, r) {
    await ACOES.mover(n, [r[0], 0.5, 0.5]);
    await n.tecla(um(["Delete", "Backspace", "Control+x", "Control+c"], r[1]));
  },
  async marcaTexto(n, r) {
    const p = um(await n.ev("return __f.palavras()"), r[0]);
    if (!p) return;
    await n.tecla("Alt+m");
    await n.riscar(
      [
        [p.x + 2, p.y + p.h / 2],
        [p.x + p.w + r[1] * 90, p.y + p.h / 2 + 1],
      ],
      { passos: 3 },
    );
    await n.tecla("Escape");
  },
  async menu(n, r) {
    const b = um(await n.ev("return __f.blocos()"), r[0]);
    if (!b) return;
    await n.mover(b.x + 8, b.y + Math.min(10, b.h / 2));
    await n.mover(b.x + 10, b.y + Math.min(11, b.h / 2));
    const a = await n.ev(
      `const e=[...document.querySelectorAll('.alca')].find(x=>!x.hidden); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}`,
    );
    if (!a) return;
    await n.clicar(a.x, a.y);
    const bs = await n.ev(
        `return [...document.querySelectorAll('.menu[role=menu] button')].map(b=>b.textContent)`,
      ),
      q = bs.filter((t) => !/Excalidraw|Abrir/.test(t));
    if (!q.length) return;
    const t = um(q, r[1]);
    await n.ev(
      `[...document.querySelectorAll('.menu[role=menu] button')].find(b=>b.textContent===${JSON.stringify(t)}).click(); await new Promise(r=>setTimeout(r,120))`,
    );
    return t;
  },
  async escolherBloco(n, r) {
    const e = um(await n.ev(`return __f.caixas('.espaco')`), r[0]);
    if (!e) return;
    await n.clicar(e.x + e.w * r[1], e.y + e.h * r[2]);
  },
  async copiar(n, r) {
    await n.tecla(r[0] < 0.5 ? "Control+x" : "Control+c");
  },
  async colar(n) {
    await n.tecla("Control+v");
    await dorme(40);
  },
  async tudo(n, r) {
    await n.tecla("Control+a");
    await n.tecla(
      r[0] < 0.4 ? "Control+x" : r[0] < 0.7 ? "Control+c" : "Delete",
    );
  },
  async desfazer(n, r) {
    for (let i = 0; i <= r[0] * 4; i++) await n.tecla("Control+z");
  },
  async refazer(n, r) {
    for (let i = 0; i <= r[0] * 4; i++) await n.tecla("Control+Shift+z");
  },
  async incorporar(n, r) {
    await n.tecla("End");
    await n.tecla("Enter");
    await n.digitar("![[" + um(["lf", "osc", "comp", "filt"], r[0]));
    await dorme(80);
    await n.tecla("Enter");
    await dorme(150);
  },
  async vincular(n, r) {
    await n.tecla("End");
    await n.digitar(" [[" + um(["lf", "osc", "comp"], r[0]));
    await dorme(80);
    await n.tecla("Enter");
  },
  async colunas(n) {
    await n.tecla("Enter");
    await n.digitar("/duas");
    await dorme(80);
    await n.tecla("Enter");
    await dorme(40);
  },
  async negrito(n, r) {
    await ACOES.selecionar(n, r);
    await n.tecla(
      um(["Control+b", "Control+i", "Control+e", "Control+Shift+h"], r[2]),
    );
  },
  async recortarColar(n, r) {
    await ACOES.selecionar(n, r);
    await n.tecla("Control+x");
    await ACOES.cursor(n, [r[3], r[2]]);
    await n.tecla("Control+v");
    await dorme(40);
  },
  async voltarIr(n, r) {
    for (let i = 0; i <= r[0] * 6; i++) await n.tecla("Control+z");
    for (let i = 0; i <= r[1] * 6; i++) await n.tecla("Control+Shift+z");
  },
  async rolar(n, r) {
    await n.ev(
      `for(const a of document.querySelectorAll('.area')) a.scrollTop=${r[0]}*(a.scrollHeight-a.clientHeight); await new Promise(r=>setTimeout(r,60))`,
    );
  },
  async entreNotas(n, r) {
    return n.ev(
      `const ps=[...notas.paginas]; const es=ps.flatMap(p=>[...p.editores]); const a=es[Math.floor(${r[0]}*es.length)], ds=es.filter(e=>e.id!==a.id&&e.pagina!==a.pagina); const b=ds[Math.floor(${r[1]}*ds.length)]; if(!b) return 'só uma'; const da=a.vista.state.doc, db=b.vista.state.doc; const cs=[]; da.forEach((x,p)=>{ if(p&&x.type.name!=='material'&&x.type.name!=='colunas') cs.push([x,p]) }); if(cs.length<2) return; const [no,pos]=cs[Math.floor(${r[2]}*(cs.length-1))]; notas.documentos.agruparNumPasso(()=>{ b.vista.dispatch(b.vista.state.tr.insert(db.firstChild.nodeSize,no).setMeta('passo',true)); a.vista.dispatch(a.vista.state.tr.delete(pos,pos+no.nodeSize).setMeta('passo',true)) }); return a.id+'>'+b.id`,
    );
  },
  async acervo(n, r) {
    const t = await n.ev(
      `const l=[...document.querySelectorAll('.biblioteca li')], i=l[Math.floor(${r[0]}*l.length)]; if(!i) return; const t=i.firstChild.textContent; i.firstChild.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true})); await new Promise(r=>setTimeout(r,120)); return t`,
    );
    if (r[1] < 0.6) {
      await n.tecla("Control+z");
      await dorme(150);
    }
    return t;
  },
  async pausa() {
    await dorme(550);
  },
  async trecho(n, r) {
    await n.tecla("End");
    await n.tecla("Enter");
    await n.digitar(">> " + um(["nome", "um dois", ""], r[0]));
    await n.tecla("Enter");
    await n.digitar(um(["dentro", "- lista", "a\nb"], r[1]));
  },
  async virar(n, r) {
    const b = um(await n.ev(`return __f.caixas('.abrir-dobra')`), r[0]);
    if (b) await n.clicar(b.x + b.w / 2, b.y + b.h / 2);
  },
};
const PESO = {
  cursor: 9,
  selecionar: 5,
  digitar: 9,
  regra: 3,
  enter: 5,
  backspace: 5,
  del: 3,
  marca: 2,
  tab: 2,
  inicio: 3,
  altseta: 4,
  nivel: 2,
  riscarTexto: 6,
  riscarMargem: 2,
  riscarVazio: 2,
  riscarDesenho: 3,
  solto: 2,
  borracha: 3,
  mover: 5,
  apagarEscolhido: 2,
  marcaTexto: 3,
  menu: 6,
  escolherBloco: 1,
  copiar: 2,
  colar: 3,
  tudo: 0.4,
  desfazer: 5,
  refazer: 1,
  negrito: 3,
  recortarColar: 4,
  voltarIr: 5,
  rolar: 4,
  entreNotas: 3,
  acervo: 1.5,
  incorporar: 1,
  vincular: 1,
  colunas: 1,
  pausa: 1,
  trecho: 4,
  virar: 8,
};
export function gerar(semente, q) {
  const r = prng(semente),
    nomes = Object.entries(PESO),
    soma = nomes.reduce((a, b) => a + b[1], 0),
    l = [],
    c4 = (x) => Math.round(x * 1e4) / 1e4;
  for (let i = 0; i < q; i++) {
    let k = r() * soma,
      nome;
    for (const [a, p] of nomes) {
      if ((k -= p) <= 0) {
        nome = a;
        break;
      }
    }
    l.push([nome ?? "digitar", [c4(r()), c4(r()), c4(r()), c4(r())]]);
  }
  return { cena: semente % 4, acoes: l };
}
export async function correr(
  { cena, acoes },
  { motor = "chromium", calado = false, fim = true, cadaUm } = {},
) {
  const s = await servir({ dist }),
    n = await abrir({ motor, url: s.url, largura: 1500, altura: 900 }),
    falhas = [],
    riscar0 = n.riscar,
    clicar0 = n.clicar,
    log = (...a) => calado || console.log(...a);
  const mover0 = n.mover;
  n.mover = (x, y, o) =>
    mover0(Math.max(2, Math.min(1496, x)), Math.max(2, Math.min(895, y)), o);
  n.riscar = (ps, o) =>
    riscar0(
      ps.map(([x, y]) => [
        Math.max(2, Math.min(1496, x)),
        Math.max(60, Math.min(895, y)),
      ]),
      o,
    );
  n.clicar = (x, y, o) =>
    clicar0(Math.max(2, Math.min(1496, x)), Math.max(60, Math.min(895, y)), o);
  const conta = {};
  let ultimo = "";
  try {
    await dorme(950);
    if (cena === 1) await abrirNota(n, "sintese");
    if (cena === 2) {
      await abrirNota(n, "sintese");
      await abrirNota(n, "osciladores", "lado");
    }
    if (cena === 3) {
      await abrirNota(n, "ataque", "aqui");
      await abrirNota(n, "filtros", "lado");
    }
    await dorme(500);
    await n.ev(AJUDA);
    const inicio = await n.ev("return __f.foto()");
    await ACOES.cursor(n, [0.3, 0.5]);
    let i = 0;
    for (const [nome, r] of acoes) {
      const antes = n.erros.length;
      let extra;
      try {
        extra = await ACOES[nome](n, r);
      } catch (e) {
        falhas.push({
          i,
          nome,
          r,
          mal: ["roteiro: " + e.message.slice(0, 200)],
        });
        break;
      }
      if (cadaUm) await cadaUm(n, i, nome, r, extra);
      await dorme(15);
      const agora = JSON.stringify(await n.ev("return __f.foto()"));
      (conta[nome] ??= [0, 0])[0]++;
      if (agora !== ultimo) conta[nome][1]++;
      ultimo = agora;
      let mal = await n.ev("return __f.conferir()");
      if (mal.length) {
        await dorme(120);
        mal = await n.ev("return __f.conferir()");
      }
      mal.push(
        ...n.erros
          .slice(antes)
          .filter((x) => !x.includes("Electron Security"))
          .map((x) => "console: " + x.slice(0, 500)),
      );
      if (mal.length) {
        falhas.push({ i, nome, r, extra, mal });
        break;
      }
      i++;
    }
    if (fim && !falhas.length) {
      // uma mudança a mais zera o que ainda poderia ser refeito
      await n.ev(
        `const e=[...notas.paginas][0]?.raiz; e?.vista.dispatch(e.vista.state.tr.insertText('fim',1).setMeta('passo',true))`,
      );
      const cheio = await n.ev("return __f.foto()");
      const andar = (qual, max = 3000) =>
          n.ev(
            `let k=0, vazio=0; const t=()=>new Promise(r=>setTimeout(r,${process.env.RITMO ?? 60})); while(vazio<4&&k<${max}){ let foi=0; for(const p of [...notas.paginas]) while(k<${max}&&p.${qual}()&&++k){ foi=1; await t() } if(!foi){ const e=notas.acervo.estudo().abertas, fora=__f.ids().filter(id=>notas.documentos.notaAberta(id).${qual === "desfazer" ? "feitos" : "refeitos"}.length&&!e.includes(id)); if(fora.length){ notas.acervo.mudarEstudo({abertas:[...e,...fora]}); foi=1; await new Promise(r=>setTimeout(r,500)) } } vazio=foi?0:vazio+1; await new Promise(r=>setTimeout(r,120)) } return k`,
          ),
        pilhas = () =>
          n.ev(
            `const o={}; for(const id of __f.ids()){ const v=notas.documentos.notaAberta(id); if(v.feitos.length||v.refeitos.length) o[id]={feitos:v.feitos.map(p=>p.ordem).join(),refeitos:v.refeitos.map(p=>p.ordem).join(),vistas:v.vistas.size} } return o`,
          );
      const dif = (a, b, so) =>
        Object.keys(so ?? a)
          .filter((id) => a[id] !== b[id])
          .map((id) => {
            let j = 0;
            while (a[id]?.[j] === b[id]?.[j] && j < (a[id]?.length ?? 0)) j++;
            return `${id}: esperado …${a[id]?.slice(Math.max(0, j - 80), j + 160)}… obtido …${b[id]?.slice(Math.max(0, j - 80), j + 160)}…`;
          });
      const passos = await andar("desfazer"),
        volta = await n.ev("return __f.foto()"),
        d1 = dif(inicio, volta);
      if (d1.length)
        falhas.push({
          i,
          nome: "DESFAZER TUDO",
          passos,
          mal: d1,
          pilhas: await pilhas(),
        });
      let mal = await n.ev("return __f.conferir()");
      if (mal.length) falhas.push({ nome: "após desfazer", mal });
      const q2 = await andar("refazer"),
        ida = await n.ev("return __f.foto()"),
        d2 = dif(cheio, ida);
      if (d2.length)
        falhas.push({
          i,
          nome: "REFAZER TUDO",
          passos: q2,
          mal: d2,
          pilhas: await pilhas(),
        });
      mal = await n.ev("return __f.conferir()");
      if (mal.length) falhas.push({ nome: "após refazer", mal });
      await dorme(2600);
      const final = await n.ev("return __f.foto()");
      const disco = {};
      for (const id of s.notas())
        disco[id] = JSON.stringify(s.item(id).conteudo);
      // o exemplo em disco não tem os atributos padrão: compara depois de passar pelo esquema
      const norm = await n.ev(
        `const d=${JSON.stringify(disco)}; const N=notas.documentos.notaAberta('ataque').mestre.doc.type.schema; const o={}; for(const k in d) o[k]=JSON.stringify(__f.arrumar(N.nodeFromJSON(JSON.parse(d[k])).toJSON())); return o`,
      );
      const d3 = dif(final, norm);
      if (d3.length) falhas.push({ nome: "DISCO", mal: d3 });
      await n.recarregarPronto();
      await dorme(300);
      await n.ev(AJUDA);
      const d4 = dif(final, await n.ev("return __f.foto()"));
      if (d4.length) falhas.push({ nome: "RECARREGAR", mal: d4 });
      const e = n.erros.filter((x) => !x.includes("Electron Security"));
      if (e.length) falhas.push({ nome: "console no fim", mal: e.slice(0, 3) });
      log(
        `  ${passos} passos desfeitos, ${q2} refeitos` +
          (process.env.CONTA ? " " + JSON.stringify(conta) : ""),
      );
    }
  } catch (e) {
    falhas.push({ nome: "bancada", mal: [e.stack.slice(0, 500)] });
  }
  await n.fechar().catch(() => {});
  s.parar();
  return falhas;
}
if (process.argv[1] === import.meta.filename) {
  const motor = process.env.SO ?? "chromium";
  if (process.argv[2] === "--lista") {
    const f = await correr(JSON.parse(fs.readFileSync(process.argv[3])), {
      motor,
    });
    console.log(JSON.stringify(f, null, 1));
    process.exit(f.length ? 1 : 0);
  }
  const [a, b] = (process.argv[2] ?? "1").split("-").map(Number),
    q = Number(process.argv[3] ?? 60);
  let falhou = false;
  for (let s = a; s <= (b || a); s++) {
    const c = gerar(s, q),
      f = await correr(c, { motor });
    console.log(
      `${motor} semente ${s} cena ${c.cena}: ${f.length ? "FALHA " + JSON.stringify(f).slice(0, 1500) : "ok"}`,
    );
    if (f.length) {
      falhou = true;
      fs.writeFileSync(
        `${AQUI}/tmp/fuzz-f-${motor}-${s}.json`,
        JSON.stringify({ ...c, falha: f }, null, 1),
      );
    }
  }
  process.exit(falhou ? 1 : 0);
}
