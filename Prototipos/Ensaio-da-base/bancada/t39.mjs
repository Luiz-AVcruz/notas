// Fonte, largura do texto e o que aparece em cada barra.
import { abrirNota, afirmar, dorme, rodar } from "./comum.mjs";

const preferir = (n, m) =>
  n.ev(
    `notas.preferencias.mudar(${JSON.stringify(m)}); localStorage.setItem('notas:preferencias', JSON.stringify(notas.preferencias.ler())); await new Promise(r => setTimeout(r, 350)); return 1`,
  );
const clicarEm = (n, seletor, texto) =>
  n.ev(
    `const e = [...document.querySelectorAll(${JSON.stringify(seletor)})].find(b => b.textContent.trim().startsWith(${JSON.stringify(texto)})); if (!e) return false; e.click(); await new Promise(r => setTimeout(r, 150)); return true`,
  );
const direito = (n, seletor) =>
  n.ev(
    `const e = document.querySelector(${JSON.stringify(seletor)}), r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 })); await new Promise(r => setTimeout(r, 150)); return [...document.querySelectorAll('.menu button')].map(b => b.textContent)`,
  );
const paineis = (n, abertos) =>
  n.ev(
    `for (const s of ['.painel-direito', '.atividades [aria-label="Barra lateral"]']) { const b = document.querySelector(s); if ((b.getAttribute('aria-pressed') === 'true') !== ${abertos}) b.click() } await new Promise(r => setTimeout(r, 350)); return 1`,
  );
const fonteDe = (n, seletor) =>
  n.ev(
    `return getComputedStyle(document.querySelector(${JSON.stringify(seletor)})).fontFamily`,
  );
const larguraDoTexto = (n) =>
  n.ev(
    `const p = [...notas.paginas][0]; return [p.raiz.vista.dom.firstChild.getBoundingClientRect().width / p.escala, p.escala, p.area.scrollWidth - p.area.clientWidth]`,
  );
/** Quanto cada risco sobre texto está longe do ponto a que se prende. Não muda se ele acompanha o texto. */
const riscos = (n) =>
  n.ev(
    `const c = [...notas.paginas][0].raiz.camada; return [...c.pecas.values()].filter(p => !p.el.hidden).map(p => { const o = c.origem(p.ancora), r = p.el.getBoundingClientRect(), l = c.local(r.left, r.top); return [Math.round(l[0] - o[0] - p.dx), Math.round(l[1] - o[1] - p.dy)] })`,
  );

await rodar({
  async fontes(n, s) {
    const lista = await fetch(s.url + "api/fontes").then((r) => r.json());
    afirmar(
      lista.todas.length > 1 &&
        lista.codigo.length > 0 &&
        lista.codigo.every((f) => lista.todas.includes(f)),
      "lista as fontes instaladas e as de largura fixa",
      lista.codigo.slice(0, 4),
    );
    const outra = lista.todas.find((f) => f === "Noto Serif") ?? lista.todas[0],
      antes = [await fonteDe(n, ".ProseMirror p"), await fonteDe(n, ".faixa")];
    const texto = await n.doc("ataque");
    await n.ev(
      `notas.menus.mudar({ config: 'aparencia' }); await new Promise(r => setTimeout(r, 500)); const s = document.querySelector('select[aria-label="Fonte das notas"]'); s.value = ${JSON.stringify(outra)}; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 400)); return 1`,
    );
    afirmar(
      (await fonteDe(n, ".ProseMirror p")).includes(outra) &&
        (await fonteDe(n, ".amostra-da-fonte")).includes(outra),
      "muda a fonte da nota e a da amostra",
    );
    afirmar(
      (await fonteDe(n, ".faixa")) === antes[1],
      "a interface continua com a dela",
    );
    afirmar(
      (await riscos(n)).every(([x, y]) => !x && !y),
      "os riscos acompanham o texto",
      await riscos(n),
    );
    await preferir(n, {
      fonteDaInterface: outra,
      fonteDoCodigo: lista.codigo[0],
    });
    afirmar(
      (await fonteDe(n, ".faixa")).includes(outra) &&
        (await fonteDe(n, ".amostra-da-fonte code")).includes(lista.codigo[0]),
      "muda a da interface e a do código",
    );
    await n.recarregarPronto();
    afirmar(
      (await fonteDe(n, ".ProseMirror p")).includes(outra),
      "continua depois de reabrir",
    );
    await preferir(n, {
      fonteDaNota: 'Não existe "aqui"',
      fonteDaInterface: "",
      fonteDoCodigo: "",
    });
    afirmar(
      (await fonteDe(n, ".ProseMirror p")).includes("Quattro"),
      "uma fonte desinstalada dá lugar à do Notas",
      await fonteDe(n, ".ProseMirror p"),
    );
    await preferir(n, { fonteDaNota: "" });
    afirmar(
      (await fonteDe(n, ".ProseMirror p")) === antes[0] &&
        (await fonteDe(n, ".faixa")) === antes[1] &&
        (await n.doc("ataque")) === texto,
      "Padrão devolve as fontes, e o texto não muda",
    );
  },
  async largura(n) {
    await paineis(n, false);
    const [normal] = await larguraDoTexto(n);
    await preferir(n, { larguraDoTexto: 760 });
    const [larga] = await larguraDoTexto(n);
    await preferir(n, { larguraDoTexto: 500 });
    const [estreita] = await larguraDoTexto(n);
    afirmar(
      Math.round(normal) === 632 &&
        Math.round(larga) === 760 &&
        Math.round(estreita) === 500,
      "a coluna fica com a largura escolhida",
      [normal, larga, estreita],
    );
    afirmar(
      (await riscos(n)).every(([x, y]) => !x && !y),
      "os riscos acompanham o texto",
      await riscos(n),
    );
    await preferir(n, { larguraDoTexto: 1180 });
    const m = await larguraDoTexto(n);
    afirmar(
      m[0] > 760 && m[2] <= 0 && Math.abs(m[1] - 1.18) < 0.01,
      "larga demais para a janela, cede sem encolher a letra",
      m,
    );
    await preferir(n, { larguraDoTexto: -5 });
    afirmar(
      Math.round((await larguraDoTexto(n))[0]) === 480,
      "um valor estragado fica no limite",
    );
    await preferir(n, { larguraDoTexto: 632 });
    afirmar(Math.round((await larguraDoTexto(n))[0]) === 632, "volta à normal");
  },
  async barras(n) {
    const tem = (seletor) =>
      n.ev(`return !!document.querySelector(${JSON.stringify(seletor)})`);
    const listaAudios = () =>
      n.ev(
        `return document.querySelector('.biblioteca').textContent.includes('Áudios')`,
      );
    afirmar(
      (await listaAudios()) && !(await tem(".barra-lateral textarea")),
      "a barra lateral lista os áudios e não tem campo de texto",
    );
    const nomes = await direito(n, ".barras");
    afirmar(
      nomes[0]?.startsWith("Caneta") && nomes.includes("Personalizar barras"),
      "o botão direito na barra mostra o que há nela",
      nomes,
    );
    await clicarEm(n, ".menu button", "Seta");
    await clicarEm(n, ".menu button", "Elipse");
    afirmar(
      !(await tem('.barra [aria-label="Seta"]')) &&
        !(await tem('.barra [aria-label="Elipse"]')) &&
        (await tem('.barra [aria-label="Caneta"]')) &&
        (await tem(".menu")),
      "oculta dois botões sem fechar o menu",
    );
    await clicarEm(n, ".menu button", "Ocultar barra");
    afirmar(!(await tem(".barras")), "oculta a barra inteira");
    await n.tecla("Alt+c");
    afirmar(
      await n.ev(`return notas.ferramentaAtiva.ler().ferramenta === 'caneta'`),
      "o atalho da caneta continua valendo",
    );
    await n.tecla("Escape");
    await n.ev(
      `notas.som.prepararSom('audio-lento', 0); await new Promise(r => setTimeout(r, 200)); return 1`,
    );
    afirmar(
      (await tem(".tocador")) && !(await tem(".barra .cores")),
      "o áudio em uso ainda mostra os controles dele",
    );
    const botao = await n.caixa(".recolher-ferramentas");
    await n.clicar(botao.cx, botao.cy);
    await dorme(150);
    const depois = await n.caixa(".recolher-ferramentas");
    afirmar(
      (await tem(".barras .cores")) &&
        (await tem(".barras .tocador")) &&
        depois.y === botao.y,
      "o botão embaixo mostra a barra e continua no mesmo lugar",
      [botao, depois],
    );
    await n.clicar(botao.cx, botao.cy);
    await dorme(150);
    afirmar(
      !(await tem(".barras")) && (await tem(".status .principal")),
      "e clicar de novo recolhe, deixando o botão de reproduzir",
    );
    await preferir(n, { ferramentas: true });
    await direito(n, ".atividades .vao");
    await clicarEm(n, ".menu button", "Lixeira");
    await n.tecla("Escape");
    afirmar(
      !(await tem(".atividades [aria-label=Lixeira]")) &&
        (await tem('.atividades [aria-label="Configurações"]')),
      "a barra de atividades oculta a lixeira e mantém as configurações",
    );
    await direito(n, ".faixa .folga");
    await clicarEm(n, ".menu button", "Voltar e avançar");
    await n.tecla("Escape");
    afirmar(
      !(await tem(".faixa [aria-label=Voltar]")) && (await tem(".faixa .aba")),
      "a barra de abas oculta as setas",
    );
    await paineis(n, true);
    await direito(n, ".detalhes h2");
    await clicarEm(n, ".menu button", "Propriedades");
    await n.tecla("Escape");
    const titulos = await n.ev(
      `return [...document.querySelectorAll('.detalhes h2')].map(h => h.textContent)`,
    );
    afirmar(
      titulos.length > 0 && !titulos.includes("Propriedades"),
      "o painel direito oculta as propriedades",
      titulos,
    );
    await n.ev(
      `notas.menus.mudar({ config: 'barras' }); await new Promise(r => setTimeout(r, 200)); return 1`,
    );
    await clicarEm(n, ".partes button", "Áudios");
    await clicarEm(n, ".partes button", "Lixeira");
    afirmar(
      !(await listaAudios()) && (await tem(".atividades [aria-label=Lixeira]")),
      "as configurações mudam as mesmas coisas",
    );
    await n.recarregarPronto();
    afirmar(
      !(await tem('.barra [aria-label="Seta"]')) &&
        !(await listaAudios()) &&
        (await tem('.barra [aria-label="Caneta"]')),
      "continua depois de reabrir",
    );
    await n.ev(
      `localStorage.setItem('notas:preferencias', '{"ocultos":null,"ferramentas":"x","larguraDoTexto":"a"}'); return 1`,
    );
    await n.recarregarPronto();
    afirmar(
      await tem('.barra [aria-label="Seta"]'),
      "preferências estragadas não impedem de abrir",
    );
  },
  async busca(n) {
    const procurar = async (t) => {
      await n.ev(
        `const c = document.querySelector('[aria-label="Buscar configurações"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(c, ${JSON.stringify(t)}); c.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 200)); return 1`,
      );
      return n.ev(
        `const a = e => !!e.offsetParent; return { s: [...document.querySelectorAll('.secao h2')].filter(a).map(e => e.textContent), l: [...document.querySelectorAll('.ajuste strong, .partes button, .secao dt')].filter(a).map(e => e.textContent), n: document.querySelector('.secao .nada')?.textContent ?? '' }`,
      );
    };
    await n.tecla("Control+,");
    await dorme(200);
    await n.digitar("fonte");
    await dorme(200);
    afirmar(
      (await n.ev(
        `return document.querySelector('[aria-label="Buscar configurações"]').value`,
      )) === "fonte",
      "abre com o cursor na busca",
    );
    let r = await procurar("fonte");
    afirmar(
      r.s.join() === "Aparência,Editor,Atalhos de teclado" &&
        r.l.includes("Fonte do código") &&
        r.l.includes("Zoom") &&
        !r.l.includes("Modo"),
      "acha em mais de uma seção",
      r,
    );
    r = await procurar("BORRACHA");
    afirmar(
      r.s.join() === "Interface,Atalhos de teclado" &&
        r.l.join() === "Borracha,Borracha",
      "acha um botão das barras e o atalho dele",
      r,
    );
    r = await procurar("interface");
    afirmar(
      r.l.includes("Lixeira") && r.l.includes("Fonte da interface"),
      "o nome da seção mostra tudo dela",
      r.l,
    );
    r = await procurar("espaco proximo");
    afirmar(!r.l.includes("Lixeira"), "as palavras valem juntas", r.l);
    r = await procurar("xyz");
    afirmar(
      !r.l.length && !r.s.length && r.n.includes("xyz"),
      "diz quando não acha nada",
      r,
    );
    await procurar("marcador");
    await n.ev(
      `document.querySelector('[aria-label="Marcador da última edição"]').click(); await new Promise(r => setTimeout(r, 100)); return 1`,
    );
    afirmar(
      (await n.ev("return notas.preferencias.ler().ondeParou")) === false,
      "dá para mudar direto no resultado",
    );
    await n.tecla("Escape");
    await dorme(100);
    afirmar(
      (await n.ev(
        `return document.querySelector('.secao h2')?.textContent`,
      )) === "Geral",
      "Esc limpa a busca",
    );
    await n.tecla("Escape");
    await dorme(100);
    afirmar(!(await n.caixa(".configuracoes")), "e depois fecha");
  },
  /** Ao rolar, nenhum controle aparece por trás do X. */
  async fechar(n) {
    for (const [config, busca] of [
      ["geral", ""],
      ["aparencia", ""],
      ["barras", ""],
      ["editor", ""],
      ["atalhos", ""],
      ["geral", "a"],
    ]) {
      await n.ev(
        `notas.menus.mudar({ config: '${config}' }); await new Promise(r => setTimeout(r, 300)); return 1`,
      );
      if (busca) {
        await n.ev(
          `document.querySelector('.configuracoes nav input').focus(); return 1`,
        );
        await n.digitar(busca);
        await dorme(300);
      }
      const r = await n.ev(
        `const s=document.querySelector('.secao'),x=document.querySelector('.configuracoes > .fechar-dialogo'),c=x.getBoundingClientRect(),atras=new Set();
        let passos=0; for(let y=0;y<=s.scrollHeight-s.clientHeight;y+=12){ s.scrollTop=y; passos++; for(const px of [c.left-6,c.left+4,c.right-4]) for(const py of [c.top+3,c.top+16,c.bottom-3]){ const e=document.elementsFromPoint(px,py).find(e=>!x.contains(e)); if(!e.matches('h2, .secao')) atras.add(y+': '+e.tagName+' '+e.className) } } return {passos,atras:[...atras].slice(0,5)}`,
      );
      afirmar(
        !r.atras.length,
        `${config}${busca && " com busca"}: nada passa por trás do X`,
        r,
      );
    }
  },
});
