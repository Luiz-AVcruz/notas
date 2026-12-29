// Prepara o código de um bloco interativo e põe um limite nos laços dele. Na janela própria, ele roda no mesmo processo do Notas, e um laço sem fim travaria tudo.
const PALAVRA = /[\p{ID_Start}$_][\p{ID_Continue}$]*/uy;
/** Depois destas palavras, uma barra começa uma expressão regular, e não uma divisão. */
const ANTES_DE_REGEX = new Set([
  "return",
  "typeof",
  "case",
  "in",
  "of",
  "delete",
  "void",
  "throw",
  "new",
  "else",
  "do",
  "yield",
  "await",
  "instanceof",
]);

function protegerLacos(js: string): string {
  let saida = "",
    i = 0,
    anterior = "",
    laco = "",
    corpo = false;
  const parenteses: string[] = [],
    chaves: boolean[] = [];
  const ate = (fim: number) => {
    saida += js.slice(i, fim);
    i = fim;
  };
  const texto = (aspa: string) => {
    let k = i + 1;
    while (k < js.length && js[k] !== aspa) k += js[k] === "\\" ? 2 : 1;
    ate(k + 1);
    anterior = "x";
  };
  /** Do começo de um texto entre crases, ou da volta de um ${…}, até o próximo ${ ou o fim. */
  const crase = () => {
    let k = i + 1;
    while (
      k < js.length &&
      js[k] !== "`" &&
      !(js[k] === "$" && js[k + 1] === "{")
    )
      k += js[k] === "\\" ? 2 : 1;
    if (js[k] === "$") {
      chaves.push(true);
      ate(k + 2);
      anterior = "{";
    } else {
      ate(k + 1);
      anterior = "x";
    }
  };
  while (i < js.length) {
    const c = js[i];
    if (/\s/.test(c)) {
      ate(i + 1);
      continue;
    }
    if (js.startsWith("//", i)) {
      const f = js.indexOf("\n", i);
      ate(f < 0 ? js.length : f);
      continue;
    }
    if (js.startsWith("/*", i)) {
      const f = js.indexOf("*/", i + 2);
      ate(f < 0 ? js.length : f + 2);
      continue;
    }
    if (corpo) {
      corpo = false;
      if (c === "{") {
        chaves.push(false);
        ate(i + 1);
        saida += "__passo();";
        anterior = "{";
        continue;
      }
    }
    if (c === '"' || c === "'") {
      texto(c);
      continue;
    }
    if (c === "`") {
      crase();
      continue;
    }
    if (
      c === "/" &&
      (!anterior ||
        /[(,=:[!&|?{};+\-*%~^<>]$/.test(anterior) ||
        ANTES_DE_REGEX.has(anterior))
    ) {
      let k = i + 1,
        classe = false;
      while (k < js.length && js[k] !== "\n" && (js[k] !== "/" || classe)) {
        if (js[k] === "\\") k++;
        else if (js[k] === "[") classe = true;
        else if (js[k] === "]") classe = false;
        k++;
      }
      ate(k + 1);
      anterior = "x";
      continue;
    }
    PALAVRA.lastIndex = i;
    const palavra = PALAVRA.exec(js)?.[0];
    if (palavra) {
      if (anterior !== "." && (palavra === "for" || palavra === "while"))
        laco = palavra;
      else if (palavra !== "await") laco = "";
      ate(i + palavra.length);
      anterior = palavra;
      continue;
    }
    if (c === "(") {
      parenteses.push(laco);
      ate(i + 1);
      if (laco === "while") saida += "__passo(),";
      laco = "";
      anterior = c;
      continue;
    }
    if (c === ")") {
      corpo = parenteses.pop() === "for";
      ate(i + 1);
      anterior = c;
      continue;
    }
    if (c === "{") chaves.push(false);
    if (c === "}" && chaves.pop()) {
      crase();
      continue;
    }
    laco = "";
    anterior = c === "." && js[i + 1] === "." ? "," : c;
    ate(i + 1);
  }
  return saida;
}
const compila = (js: string) => {
  try {
    new Function(js);
    return true;
  } catch {
    return false;
  }
};
/** Troca cada script pelo mesmo código com limite nos laços, se ele continuar válido. Entra como endereço "data:", porque o WebKitGTK esconde o motivo do erro de um script escrito na página. As linhas em branco do começo fazem o erro dizer a linha certa. */
export const prepararScripts = (html: string) =>
  html.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
    (tudo, attrs: string, js: string, onde: number) => {
      if (
        /\bsrc\s*=/i.test(attrs) ||
        (/\btype\s*=/i.test(attrs) &&
          !/\btype\s*=\s*["']?(module|text\/javascript|application\/javascript)\b/i.test(
            attrs,
          ))
      )
        return tudo;
      const novo = protegerLacos(js),
        linhas =
          html.slice(0, onde + tudo.indexOf(">") + 1).split("\n").length - 1;
      return `<script${attrs.replace(/\s(defer|async)\b(=("[^"]*"|'[^']*'|\S+))?/gi, "")} src="data:text/javascript;charset=utf-8,${encodeURIComponent("\n".repeat(linhas) + (compila(js) && compila(novo) ? novo : js))}"></script>`;
    },
  );
/** Vai dentro do bloco. Conta só o tempo seguido, sem devolver a vez à tela. */
export const PASSO = `{let t=0,n=0;window.__passo=()=>{if(++n&63)return;const a=performance.now();if(!t){t=a;setTimeout(()=>{t=0})}else if(a-t>2000){t=0;throw Error(__DEMORA)}}}`;
