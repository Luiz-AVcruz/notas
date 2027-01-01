// Um bloco interativo é um HTML guardado na nota. Ele roda numa moldura isolada: não alcança as notas, o servidor nem a internet.
// São duas molduras: a de fora só tem a regra frame-src 'none', que prende a de dentro, onde o código roda. Sem ela, um link ou um redirecionamento sairia para a rede.
// A regra do index.html não basta, porque libera o YouTube para os vídeos.
import { t } from "./idiomas";
import { guardarAqui } from "./lembrancas";
import type { Node } from "prosemirror-model";
import { PASSO, prepararScripts } from "./lacos";
import { aparencia, aparenciaDoEspaco, preferencias } from "./preferencias";
import { menus } from "./menus";
import { gravarTudo } from "./acervo";

const REGRAS =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' data:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";
/** O nome que o bloco vê, e de onde sai o valor. */
const CORES = {
  "--papel": "--papel",
  "--tinta": "--tinta",
  "--suave": "--suave",
  "--linha": "--linha",
  "--destaque": "--pasta",
  "--vermelho": "--c0",
  "--laranja": "--c1",
  "--amarelo": "--c2",
  "--verde": "--c3",
  "--turquesa": "--c4",
  "--azul": "--c5",
  "--violeta": "--c6",
  "--rosa": "--c7",
  "--fonte": "--ui",
};
export const ALTURA_MINIMA = 40,
  ALTURA_MAXIMA = 3000;

const ESTILO = `:root{color-scheme:light;background:var(--papel);color:var(--tinta);accent-color:var(--destaque);font:16px/1.5 var(--fonte)}:root[data-tema=escuro]{color-scheme:dark}body{margin:0}:where(button,input,select,textarea){font:inherit}:where(button){padding:4px 12px;border:1px solid var(--linha);border-radius:5px;background:var(--papel);color:inherit;cursor:pointer}`;
/** Roda antes do código do bloco. Avisa a altura, os erros e a tecla Esc, e recebe as cores. Fica numa linha só, para os erros dizerem a linha certa. */
const SCRIPT_DA_MOLDURA = `${PASSO}(()=>{const p=parent.parent,m=(d)=>p.postMessage({interativo:d},'*'),r=document.documentElement;let a=0,j=innerHeight;const medir=()=>{const eco=innerHeight!==j;j=innerHeight;const h=Math.ceil(r.scrollHeight>innerHeight?r.scrollHeight:r.getBoundingClientRect().height);if(h!==a){a=h;m({altura:h,eco})}};addEventListener('resize',medir);addEventListener('message',(e)=>{if(e.source!==p||!e.data?.cores)return;for(const[k,v]of Object.entries(e.data.cores))r.style.setProperty(k,v);r.dataset.tema=e.data.tema;r.style.overflowY=e.data.rolar?'auto':'hidden';dispatchEvent(new Event('tema'));a=0;medir()});addEventListener('error',(e)=>{if(e.message)m({erro:e.message,linha:e.lineno})});addEventListener('unhandledrejection',(e)=>m({erro:String(e.reason?.message??e.reason)}));document.addEventListener('securitypolicyviolation',(e)=>m({barrado:e.blockedURI}));addEventListener('keydown',(e)=>{if(e.key==='Escape'&&!e.defaultPrevented)m({sair:true})});addEventListener('wheel',(e)=>{if(e.ctrlKey)e.preventDefault()},{passive:false});addEventListener('DOMContentLoaded',()=>{new ResizeObserver(medir).observe(document.body);medir()});addEventListener('load',()=>{medir();setTimeout(()=>m({pronto:true}),600)})})()`;

const coresDe = (el: HTMLElement) => {
  const e = getComputedStyle(el);
  return Object.fromEntries(
    Object.entries(CORES).map(([nome, de]) => [
      nome,
      e.getPropertyValue(de).trim(),
    ]),
  );
};
const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
/** A regra passa também para a página de dentro, então só pode ter o que vale para as duas. */
const prender = (pagina: string) =>
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="frame-src 'none'"><style>html,body{height:100%;margin:0;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}</style><iframe sandbox="allow-scripts" srcdoc="${escapar(pagina)}"></iframe>`;
const semFechar = (js: string) => js.replace(/<\//g, "<\\/");
function montarPagina(codigo: string, el: HTMLElement): string {
  const cores = Object.entries(coresDe(el))
      .map(([k, v]) => `${k}:${v}`)
      .join(";")
      .replace(/</g, ""),
    { tema } = aparencia.ler();
  return `<!doctype html><html data-tema="${tema}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${REGRAS}"><style>:root{${cores}}${ESTILO}</style><script>${semFechar(`const __DEMORA=${JSON.stringify(t("Um laço do código não terminava e foi interrompido."))};${SCRIPT_DA_MOLDURA}`)}</script>${prepararScripts(codigo).replace(/^\s*<!doctype[^>]*>/i, "")}`;
}

// ---------- o que travou da última vez ----------
// O limite dos laços não pega tudo. Se o Notas travar enquanto um bloco abre, ele não roda mais sozinho até alguém mandar.
const CHAVE = "notas:interativos-abrindo",
  CHAVE_DOS_TRAVADOS = "notas:interativos-travados";
const resumirCodigo = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
  return `${s.length}:${h >>> 0}`;
};
const lerLista = (chave: string): string[] => {
  try {
    const l = JSON.parse(localStorage.getItem(chave) ?? "[]");
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
};
const codigosTravados = new Set([
  ...lerLista(CHAVE_DOS_TRAVADOS),
  ...lerLista(CHAVE),
]);
const guardarTravados = () =>
  guardarAqui(
    CHAVE_DOS_TRAVADOS,
    JSON.stringify([...codigosTravados].slice(-200)),
  );
if (localStorage.getItem(CHAVE)) guardarTravados();
localStorage.removeItem(CHAVE);
const moldurasAbrindo = new Map<Moldura, string>();
const guardarAbertos = () => {
  if (moldurasAbrindo.size)
    guardarAqui(CHAVE, JSON.stringify([...new Set(moldurasAbrindo.values())]));
  else localStorage.removeItem(CHAVE);
};
addEventListener("pagehide", () => localStorage.removeItem(CHAVE));
export const jaTravou = (codigo: string) =>
  codigosTravados.has(resumirCodigo(codigo));
export function liberarCodigo(codigo: string) {
  if (codigosTravados.delete(resumirCodigo(codigo))) guardarTravados();
}

// ---------- a moldura ----------
export interface Aviso {
  tipo: "erro" | "rede";
  texto: string;
}
interface Ouvintes {
  altura?: (h: number) => void;
  aviso?: (a: Aviso | null) => void;
  sair?: () => void;
}
const molduras = new Set<Moldura>();
export class Moldura {
  el = document.createElement("iframe");
  private crescendo = 0;
  private medida = 0;
  private pedido = 0;
  /** Com a altura escolhida à mão, o que não couber rola dentro do bloco. */
  rolar = false;
  constructor(private ouvintes: Ouvintes) {
    this.el.setAttribute("sandbox", "allow-scripts");
    this.el.title = t("Bloco interativo");
    molduras.add(this);
  }
  /** Precisa estar na página, para saber as cores de onde está. */
  abrir(codigo: string) {
    this.crescendo = this.medida = 0;
    this.ouvintes.aviso?.(null);
    void this.rodarDepoisDeGravar(codigo, ++this.pedido);
  }
  /** Um código que trave não pode levar junto o que acabou de ser escrito. Se a gravação demorar, roda assim mesmo. */
  private async rodarDepoisDeGravar(codigo: string, pedido: number) {
    // Quem chama pode estar no meio de uma mudança do documento, e gravar mexe nele.
    await Promise.resolve();
    await Promise.race([
      gravarTudo().catch(() => false),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
    if (pedido !== this.pedido || !molduras.has(this) || !this.el.isConnected)
      return;
    moldurasAbrindo.set(this, resumirCodigo(codigo));
    guardarAbertos();
    this.el.srcdoc = prender(montarPagina(codigo, this.el));
  }
  /** A página em que o código roda. */
  get dentro(): Window | undefined {
    return this.el.contentWindow?.[0];
  }
  aplicarTema() {
    this.dentro?.postMessage(
      {
        cores: coresDe(this.el),
        tema: aparencia.ler().tema,
        rolar: this.rolar,
      },
      "*",
    );
  }
  receber(d: Record<string, unknown>) {
    if (d.pronto === true && moldurasAbrindo.delete(this)) {
      guardarAbertos();
      this.aplicarTema();
    }
    if (d.sair === true && document.activeElement === this.el) {
      this.el.blur();
      this.ouvintes.sair?.();
    }
    if (typeof d.erro === "string")
      this.ouvintes.aviso?.({
        tipo: "erro",
        texto:
          d.erro.replace(/^Uncaught /, "").slice(0, 300) +
          (Number.isInteger(d.linha) && (d.linha as number) > 0
            ? ` (${t("linha {0}", d.linha as number)})`
            : ""),
      });
    if (typeof d.barrado === "string")
      this.ouvintes.aviso?.({
        tipo: "rede",
        texto: t(
          "O bloco tentou usar “{0}”. Ele funciona sem internet e só com o que está no próprio código.",
          d.barrado.slice(0, 120),
        ),
      });
    if (typeof d.altura === "number" && Number.isFinite(d.altura))
      this.crescer(d.altura, d.eco === true);
  }
  /** Um conteúdo do tamanho da janela cresceria para sempre, porque a janela dele é a moldura. "eco" é o bloco mudando de altura por causa da que acabou de receber. */
  private crescer(altura: number, eco: boolean) {
    this.crescendo = altura > this.medida && eco ? this.crescendo + 1 : 0;
    this.medida = altura;
    if (this.crescendo < 8)
      this.ouvintes.altura?.(
        Math.max(ALTURA_MINIMA, Math.min(ALTURA_MAXIMA, altura)),
      );
  }
  fechar() {
    molduras.delete(this);
    if (moldurasAbrindo.delete(this)) guardarAbertos();
    this.el.remove();
  }
}
addEventListener("message", (e) => {
  const d = e.data?.interativo;
  if (!d || typeof d !== "object") return;
  for (const m of molduras) if (e.source && m.dentro === e.source) m.receber(d);
});
const aplicarTemaEmTodas = () =>
  requestAnimationFrame(() => {
    for (const m of molduras) m.aplicarTema();
  });
for (const loja of [aparencia, aparenciaDoEspaco, preferencias])
  loja.ouvir(aplicarTemaEmTodas);
// Dentro da moldura, a página não vê o mouse. Com o botão apertado fora dela, o gesto continua sendo da página.
const marcarMousePressionado = (sim: boolean) => () => {
  document.body.classList.toggle("apertado", sim);
};
addEventListener("pointerdown", marcarMousePressionado(true), true);
for (const fim of ["pointerup", "pointercancel", "dragend"])
  addEventListener(fim, marcarMousePressionado(false), true);
// E clicar no bloco fecha o menu que estava aberto.
addEventListener("blur", () => {
  document.body.classList.remove("apertado");
  if ([...molduras].some((m) => m.el === document.activeElement))
    menus.mudar({ bloco: null, texto: null, lista: null, sugestao: null });
});

// ---------- código e pedido ----------
/** O nome é o <title> do código. */
export const nomeDoInterativo = (codigo: string) => {
  const nome = /<title[^>]*>([^<]*)<\/title>/i.exec(codigo)?.[1];
  return (
    (nome &&
      new DOMParser()
        .parseFromString(nome, "text/html")
        .body.textContent?.trim()) ||
    t("Bloco interativo")
  );
};
/** Uma resposta inteira traz explicações em volta. Fica o maior trecho de código. */
export function codigoDaResposta(texto: string): string | null {
  const trechos = [
    ...texto.matchAll(/^[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*\1/gm),
  ]
    .map((m) => m[2])
    .sort((a, b) => b.length - a.length);
  if (trechos[0]?.includes("<")) return trechos[0].trim();
  return /^\s*(<!doctype html|<html)\b/i.test(texto) ? texto.trim() : null;
}
/** O texto da seção em que o bloco está, do título até o próximo. Numa nota sem títulos, é ela inteira. */
export function secaoEm(
  doc: Node,
  pos: number,
): { nome: string; texto: string } {
  const aqui = doc.resolve(pos).index(0);
  let de = aqui,
    ate = aqui + 1;
  while (de > 1 && doc.child(de).type.name !== "heading") de--;
  while (ate < doc.childCount && doc.child(ate).type.name !== "heading") ate++;
  const partes = doc.children
    .slice(de, ate)
    .map((no) =>
      no.isTextblock
        ? no.textContent
        : no.textBetween(0, no.content.size, "\n"),
    )
    .filter((x) => x.trim());
  return {
    nome:
      doc.child(de).type.name === "heading" ? doc.child(de).textContent : "",
    texto: partes.join("\n").slice(0, 12000),
  };
}
/** O que se cola numa LLM. As regras dizem o que a moldura permite, para a resposta funcionar de primeira. */
export function montarPedido({
  quero,
  nota,
  secao,
  codigo,
}: {
  quero: string;
  nota: string;
  secao: string;
  codigo: string;
}): string {
  return (
    [
      codigo
        ? t("Altere este bloco interativo da minha nota de estudo “{0}”.", nota)
        : t(
            "Crie um bloco interativo para a minha nota de estudo “{0}”. Ele deve explicar o assunto com algo que eu possa mexer e ver mudar.",
            nota,
          ),
      `${codigo ? t("O que mudar:") : t("O que quero entender:")} ${quero.trim()}`,
      secao && `${t("Texto da nota:")}\n"""\n${secao}\n"""`,
      codigo && `${t("Código atual:")}\n\`\`\`html\n${codigo}\n\`\`\``,
      t("Regras:"),
      [
        t(
          "- Responda com um único arquivo HTML completo, num só bloco de código, com o CSS e o JavaScript dentro dele.",
        ),
        t(
          "- Ele roda sem internet e isolado: não use CDN, biblioteca, fonte ou imagem de fora, nem localStorage, cookies, alert ou formulário que envia.",
        ),
        t(
          "- Desenhe com SVG, canvas ou HTML. Som, só com Web Audio e depois de um clique.",
        ),
        t(
          "- A largura é de uns 630 px e pode ser menor. A altura acompanha o conteúdo: não use 100vh nem altura de 100%.",
        ),
        t(
          "- O fundo já vem pronto. Use estas variáveis de CSS, que seguem o tema claro ou escuro: --papel (fundo), --tinta (texto), --suave (texto secundário), --linha (bordas), --destaque, --vermelho, --laranja, --amarelo, --verde, --turquesa, --azul, --violeta, --rosa e --fonte.",
        ),
        t(
          '- Num canvas, leia as cores com getComputedStyle e desenhe de novo quando a janela receber o evento "tema".',
        ),
        t(
          "- Se houver animação, use requestAnimationFrame e um botão para pausar.",
        ),
        t(
          "- Ponha um título curto em <title>, sem repeti-lo na página, e escreva em português.",
        ),
      ].join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n") + "\n"
  );
}
