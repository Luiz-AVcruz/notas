// Selecionar várias notas na lista e agir sobre todas de uma vez.
import { afirmar, dorme, rodar } from "./comum.mjs";
const p = (n, titulo) =>
  n.ev(
    `const r=[...document.querySelectorAll('.biblioteca li > button:first-child, .biblioteca h2 > button:first-child')].find(x=>x.querySelector('span').textContent===${JSON.stringify(titulo)}).getBoundingClientRect(); return [r.left+40,r.top+13]`,
  );
const clicar = async (n, titulo, tecla) => {
  const [x, y] = await p(n, titulo);
  if (tecla) await n.segurar(tecla);
  try {
    await n.clicar(x, y);
  } finally {
    if (tecla) await n.soltarTecla(tecla);
  }
  await dorme(250);
};
const escolhidas = (n) =>
  n.ev(
    `return [...document.querySelectorAll('.biblioteca li.escolhida')].map(l=>l.firstChild.textContent).join(', ')`,
  );
const lista = (n) =>
  n.ev(
    `return [...document.querySelectorAll('#raiz .biblioteca section[data-parte]')].map(s=>(s.dataset.parte||'-')+': '+[...s.querySelectorAll(':scope > .dentro > ul > li, :scope > ul > li')].map(l=>l.firstChild.textContent).join(', ')).join(' | ')`,
  );
const menu = async (n, titulo) => {
  const [x, y] = await p(n, titulo);
  await n.ev(
    `document.elementFromPoint(${x},${y}).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:${x},clientY:${y}})); await new Promise(r=>setTimeout(r,120))`,
  );
  return n.ev(
    `return document.querySelector('.flutuante.menu')?.innerText.replace(/\\n+/g,' | ')`,
  );
};
const opcao = (n, nome) =>
  n.ev(
    `[...document.querySelectorAll('.flutuante.menu button')].find(b=>b.textContent===${JSON.stringify(nome)}).click(); await new Promise(r=>setTimeout(r,250))`,
  );
const levar = async (n, a, b) => {
  if (n.arrastarHtml) {
    await n.arrastarHtml([a, b]);
    return dorme(200);
  }
  await n.mover(...a);
  await n.apertar();
  for (let i = 1; i <= 6; i++) {
    await n.mover(
      a[0] + ((b[0] - a[0]) * i) / 6,
      a[1] + ((b[1] - a[1]) * i) / 6,
    );
    await dorme(40);
  }
  await n.largar();
  await dorme(300);
};
const doExemplo =
  "Mixagem: Compressor na caixa | Síntese: Ataque da nota, Filtros, LFO, Osciladores, Síntese subtrativa";
await rodar({
  async escolher(n) {
    const aberta = await n.ev(`return notas.acervo.estudo().abertas.join()`);
    await clicar(n, "LFO", "Shift");
    afirmar(
      (await escolhidas(n)) === "Ataque da nota, Filtros, LFO",
      "Shift+clique seleciona da nota aberta até ali",
      await escolhidas(n),
    );
    await n.foto(`fotos/varias-${n.motor}.png`);
    await clicar(n, "Compressor na caixa", "Alt");
    await clicar(n, "Filtros", "Alt");
    afirmar(
      (await escolhidas(n)) === "Compressor na caixa, Ataque da nota, LFO",
      "Alt+clique põe e tira uma",
      await escolhidas(n),
    );
    afirmar(
      (await n.ev(`return notas.acervo.estudo().abertas.join()`)) === aberta,
      "e nada foi aberto",
    );
    await clicar(n, "Osciladores", "Shift");
    afirmar(
      (await escolhidas(n)) === "Filtros, LFO, Osciladores",
      "o Shift seguinte parte da última",
      await escolhidas(n),
    );
    await n.tecla("Escape");
    await dorme(100);
    afirmar(
      (await escolhidas(n)) === "",
      "Esc desfaz a seleção",
      await escolhidas(n),
    );
    await clicar(n, "LFO", "Shift");
    await clicar(n, "Filtros");
    afirmar(
      (await escolhidas(n)) === "" &&
        (await n.ev(`return notas.acervo.estudo().abertas.join()`)) ===
          "filtros",
      "um clique simples abre a nota e desfaz",
    );
    await n.ev(`document.querySelector('.biblioteca li.ativa button').focus()`);
    await n.tecla("Shift+ArrowDown");
    await n.tecla("Shift+ArrowDown");
    await dorme(100);
    afirmar(
      (await escolhidas(n)) === "Filtros, LFO, Osciladores",
      "Shift+↓ estende pelo teclado",
      await escolhidas(n),
    );
    await n.tecla("Shift+ArrowUp");
    await dorme(100);
    afirmar(
      (await escolhidas(n)) === "Filtros, LFO",
      "e Shift+↑ encolhe",
      await escolhidas(n),
    );
    await n.tecla("Control+a");
    await dorme(100);
    afirmar(
      (await escolhidas(n)).split(", ").length === 6,
      "Ctrl+A seleciona todas à vista",
      await escolhidas(n),
    );
    const t = await n.caixa(".paginas .titulo");
    await n.clicar(t.x + 40, t.cy);
    await dorme(150);
    afirmar(
      (await escolhidas(n)) === "",
      "clicar na página desfaz",
      await escolhidas(n),
    );
  },
  async menu(n) {
    await clicar(n, "LFO", "Shift");
    const m = await menu(n, "Filtros");
    afirmar(
      /^3 itens \| Abrir em novas abas \| Adicionar aos favoritos \| Mover para… \| Excluir/.test(
        m,
      ),
      "o botão direito age sobre as três",
      m,
    );
    await n.foto(`fotos/varias-menu-${n.motor}.png`);
    await opcao(n, "Mover para…");
    await n.digitar("Mixagem");
    await n.tecla("Enter");
    await dorme(250);
    const movido =
      "Mixagem: Ataque da nota, Compressor na caixa, Filtros, LFO | Síntese: Osciladores, Síntese subtrativa";
    afirmar((await lista(n)) === movido, "move todas", await lista(n));
    afirmar(
      (await escolhidas(n)).split(", ").length === 3,
      "e elas continuam selecionadas",
    );
    await n.tecla("Control+z");
    await dorme(250);
    afirmar(
      (await lista(n)) === doExemplo,
      "um Ctrl+Z traz todas de volta",
      await lista(n),
    );
    await menu(n, "LFO");
    await opcao(n, "Adicionar aos favoritos");
    afirmar(
      (await n.ev(`return notas.acervo.estudo().favoritos.length`)) === 3,
      "favorita todas",
    );
    await clicar(n, "Osciladores", "Alt");
    await clicar(n, "Síntese subtrativa", "Alt");
    await clicar(n, "LFO", "Shift");
    const q = await escolhidas(n),
      quantas = new Set(q.split(", ")).size;
    await n.tecla("Delete");
    await dorme(400);
    const l = await lista(n);
    afirmar(
      quantas > 1 && !q.split(", ").some((x) => l.includes(x)),
      "Delete exclui as selecionadas",
      [q, l],
    );
    const aviso = await n.ev(
      `return document.querySelector('.aviso, [role=status]')?.textContent`,
    );
    await n.tecla("Control+z");
    await dorme(400);
    afirmar((await lista(n)).endsWith(doExemplo), "e um Ctrl+Z traz todas", [
      await lista(n),
      aviso,
    ]);
    const uma = await menu(n, "Compressor na caixa");
    afirmar(
      /Renomear/.test(uma) && (await escolhidas(n)) === "",
      "o botão direito fora da seleção age só naquela",
      uma,
    );
  },
  async arrastar(n, s) {
    await clicar(n, "Filtros");
    await clicar(n, "Osciladores", "Shift");
    await levar(n, await p(n, "LFO"), await p(n, "Mixagem"));
    afirmar(
      (await lista(n)) ===
        "Mixagem: Compressor na caixa, Filtros, LFO, Osciladores | Síntese: Ataque da nota, Síntese subtrativa",
      "arrastar uma leva todas para a pasta",
      await lista(n),
    );
    await n.tecla("Control+z");
    await dorme(250);
    afirmar((await lista(n)) === doExemplo, "um Ctrl+Z desfaz", await lista(n));
    await n.ev(`notas.acervo.mudarEstudo({manual:true})`);
    await dorme(150);
    await clicar(n, "Ataque da nota");
    await clicar(n, "Filtros", "Shift");
    const [x, y] = await p(n, "Osciladores");
    await levar(n, await p(n, "Filtros"), [x, y + 10]);
    afirmar(
      /Síntese: LFO, Osciladores, Ataque da nota, Filtros, Síntese subtrativa/.test(
        await lista(n),
      ),
      "na ordem manual, ficam juntas onde se soltou",
      await lista(n),
    );
    await clicar(n, "LFO");
    await clicar(n, "Filtros", "Alt");
    await clicar(n, "Osciladores", "Alt");
    const t = await n.caixa(".paginas .ProseMirror > p");
    await levar(n, await p(n, "Osciladores"), [t.cx, t.y + 3]);
    const d = await n.doc("lfo");
    afirmar(
      (d.match(/material/g) ?? []).length === 2,
      "soltar na página põe as duas nela",
      d.slice(0, 400),
    );
    await dorme(900);
    await n.recarregarPronto();
    await dorme(300);
    afirmar(
      /LFO, Osciladores, Ataque da nota, Filtros/.test(await lista(n)),
      "e tudo fica guardado",
      await lista(n),
    );
  },
});
