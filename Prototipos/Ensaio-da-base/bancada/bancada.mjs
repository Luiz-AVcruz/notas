// Bancada de teste do protótipo Notas. Dirige Chromium (Electron 44) e Firefox, sem janela, com perfil e dados temporários.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import net from "node:net";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
export const PROJETO =
  process.env.PROJETO ??
  path.join(import.meta.dirname, "../../Sessao-de-estudo");
const AQUI = import.meta.dirname,
  TMP = path.join(os.homedir(), ".cache/notas-ensaio/tmp"); // numa pasta oculta, que o indexador do KDE não lê
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(path.join(AQUI, "tmp"), { recursive: true });
fs.mkdirSync(path.join(AQUI, "fotos"), { recursive: true });
export const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const ouvir = (onde) =>
  new Promise((ok) => {
    const s = net.createServer();
    s.on("error", () => ok(null));
    s.listen(onde, () => ok(s));
  });
/** Uma porta só deste teste, até ele acabar. Dois testes na mesma porta usariam o mesmo servidor, e o texto de um iria para a pasta do outro. */
async function porta() {
  for (let i = 0; i < 500; i++) {
    // Abaixo de 32768, o sistema não a entrega sozinho a outro programa.
    const p = 20000 + Math.floor(Math.random() * 12000),
      // O nome começa com zero: não é um arquivo, e o sistema o solta quando o teste acaba.
      reserva = await ouvir(`\0notas-bancada-${p}`);
    if (!reserva) continue;
    reserva.unref();
    const s = await ouvir({ port: p, host: "127.0.0.1" });
    if (!s) continue;
    await new Promise((ok) => s.close(ok));
    return p;
  }
  throw Error("nenhuma porta livre");
}
const filhos = new Set();
process.on("exit", () => {
  for (const f of filhos)
    try {
      process.kill(-f.pid);
    } catch {}
});
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => process.exit(1)); // interromper o teste também fecha os navegadores
function abrirProcesso(cmd, args, op) {
  const p = spawn(cmd, args, { detached: true, ...op });
  filhos.add(p);
  p.on("exit", () => filhos.delete(p));
  return p;
}
function matar(p) {
  try {
    process.kill(-p.pid);
  } catch {}
  filhos.delete(p);
}

/** Constrói o protótipo numa pasta temporária. Devolve o caminho, para usar em servir(). */
export function construir() {
  const saida = fs.mkdtempSync(path.join(TMP, "dist-"));
  const r = spawnSync(
    path.join(PROJETO, "node_modules/.bin/vite"),
    ["build", "--outDir", saida, "--emptyOutDir", "--logLevel", "error"],
    {
      cwd: PROJETO,
      env: { ...process.env, NOTAS_DADOS: saida },
      encoding: "utf8",
    },
  );
  if (r.status) throw Error(r.stdout + r.stderr);
  return saida;
}
/** Sobe o servidor com um acervo novo (ou o da pasta dada). */
/** As notas de exemplo do protótipo, que o núcleo em Rust copia para um acervo novo. */
let pastaDoExemplo;
const exemplo = () =>
  (pastaDoExemplo ??= (async () => {
    const { criarExemplo } = await import(
      path.join(PROJETO, "exemplo/criar.mjs")
    );
    const raiz = fs.mkdtempSync(path.join(TMP, "exemplo-")),
      [itens, midia] = ["itens", "midia"].map((p) => path.join(raiz, p));
    for (const p of [itens, midia]) fs.mkdirSync(p);
    await criarExemplo({
      itens,
      midia,
      estudos: path.join(raiz, "estudos.json"),
    });
    return raiz;
  })());
export async function servir({
  dist,
  dados = fs.mkdtempSync(path.join(TMP, "dados-")),
}) {
  const p = await porta();
  // NUCLEO=rust troca o servidor do protótipo pelo núcleo em Rust
  const E = path.join(AQUI, ".."),
    rust = process.env.NUCLEO === "rust",
    alvo =
      process.env.CARGO_TARGET_DIR ??
      path.join(os.homedir(), ".cache/notas-ensaio/target");
  const raizDoExemplo = rust ? await exemplo() : "";
  const subir = () =>
    rust
      ? abrirProcesso(path.join(alvo, "release/servir"), [], {
          env: {
            ...process.env,
            NOTAS_DADOS: dados,
            NOTAS_PORTA: String(p),
            NOTAS_PAGINA: dist,
            NOTAS_FONTES: path.join(E, "pagina/fonts"),
            NOTAS_EXEMPLO: raizDoExemplo,
          },
          stdio: ["ignore", "pipe", "pipe"],
        })
      : abrirProcesso(
          path.join(PROJETO, "node_modules/.bin/vite"),
          ["preview", "--bypass-lock", "--outDir", dist, "--port", String(p)],
          {
            cwd: PROJETO,
            env: { ...process.env, NOTAS_DADOS: dados, NOTAS_PORTA: String(p) },
            stdio: ["ignore", "pipe", "pipe"],
          },
        );
  let proc = subir();
  let log = "";
  proc.stdout.on("data", (d) => (log += d));
  proc.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${p}/`)).ok)
        return {
          url: `http://127.0.0.1:${p}/`,
          dados,
          porta: p,
          log: () => log,
          parar: () => matar(proc),
          voltar: () => (proc = subir()),
          ...noDisco(dados, rust && process.env.NOTAS_GUARDAR === "sqlite"),
        };
    } catch {}
    await dorme(80);
  }
  throw Error("servidor não subiu: " + log);
}
/** Lê e muda o acervo direto no disco, em arquivos ou no SQLite, sem passar pelo programa. */
function noDisco(dados, banco) {
  const sql = (f) => {
      const c = new DatabaseSync(path.join(dados, "notas.db"));
      try {
        return f(c);
      } finally {
        c.close();
      }
    },
    arquivo = path.join(dados, "estudos.json");
  return {
    banco,
    item: (id) => {
      if (!banco)
        return JSON.parse(
          fs.readFileSync(path.join(dados, "itens", id + ".json"), "utf8"),
        );
      const l = sql((c) =>
        c
          .prepare(
            "select id, tipo, titulo, criado, alterado, conteudo, resto from itens where id = ? and apagado is null",
          )
          .get(id),
      );
      if (!l) return;
      const { resto, ...campos } = l;
      return {
        ...campos,
        conteudo: JSON.parse(l.conteudo),
        ...JSON.parse(resto),
      };
    },
    preferencias: () =>
      banco
        ? Object.fromEntries(
            sql((c) =>
              c.prepare("select nome, valor from preferencias").all(),
            ).map((l) => [l.nome, l.valor]),
          )
        : JSON.parse(
            fs.readFileSync(path.join(dados, "preferencias.json"), "utf8"),
          ),
    notas: () =>
      banco
        ? sql((c) =>
            c
              .prepare(
                "select id from itens where tipo = 'nota' and apagado is null",
              )
              .all(),
          ).map((l) => l.id)
        : fs
            .readdirSync(path.join(dados, "itens"))
            .filter(
              (f) =>
                JSON.parse(
                  fs.readFileSync(path.join(dados, "itens", f), "utf8"),
                ).tipo === "nota",
            )
            .map((f) => f.slice(0, -5)),
    estudos: () =>
      banco
        ? sql((c) =>
            c
              .prepare(
                "select dados from estudos where apagado is null order by ordem",
              )
              .all(),
          ).map((l) => JSON.parse(l.dados))
        : JSON.parse(fs.readFileSync(arquivo, "utf8")),
    guardarEstudos: (e) =>
      banco
        ? sql((c) =>
            e.forEach((x) =>
              c
                .prepare("update estudos set dados = ? where id = ?")
                .run(JSON.stringify(x), x.id),
            ),
          )
        : fs.writeFileSync(arquivo, JSON.stringify(e)),
  };
}
async function soquete(url) {
  for (let i = 0; i < 100; i++) {
    try {
      const w = new WebSocket(url);
      await new Promise((a, b) => {
        w.onopen = a;
        w.onerror = b;
      });
      return w;
    } catch {
      await dorme(120);
    }
  }
  throw Error("sem conexão " + url);
}
function rpc(w) {
  let n = 0;
  const p = new Map(),
    ouvintes = new Set();
  w.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && p.has(d.id)) {
      const [a, b, nome] = p.get(d.id);
      p.delete(d.id);
      d.error
        ? b(Error(nome + ": " + JSON.stringify(d.message ?? d.error)))
        : a(d.result);
    } else for (const f of ouvintes) f(d);
  };
  // Sem resposta do navegador, o teste falha e diz em que comando, em vez de esperar para sempre.
  const limite = Number(process.env.LIMITE_COMANDO ?? 120) * 1000;
  const f = (method, params = {}) =>
    new Promise((a, b) => {
      const id = ++n,
        t = setTimeout(() => {
          p.delete(id);
          b(
            Error(
              `${method}: sem resposta em ${limite / 1000} s ${JSON.stringify(params.actions ?? params.expression ?? "").slice(0, 400)}`,
            ),
          );
        }, limite);
      p.set(id, [
        (x) => {
          clearTimeout(t);
          a(x);
        },
        (x) => {
          clearTimeout(t);
          b(x);
        },
        method,
      ]);
      w.send(JSON.stringify({ id, method, params }));
    });
  f.ouvir = (g) => ouvintes.add(g);
  return f;
}
const ESPECIAIS = {
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  Backspace: 8,
  Delete: 46,
  Enter: 13,
  Home: 36,
  End: 35,
  Escape: 27,
  Tab: 9,
  PageDown: 34,
  PageUp: 33,
};
const CODIGO_W3C = {
  ArrowLeft: "\uE012",
  ArrowRight: "\uE014",
  ArrowUp: "\uE013",
  ArrowDown: "\uE015",
  Backspace: "\uE003",
  Delete: "\uE017",
  Enter: "\uE007",
  Home: "\uE011",
  End: "\uE010",
  Escape: "\uE00C",
  Tab: "\uE004",
  PageDown: "\uE00F",
  PageUp: "\uE00E",
  Control: "\uE009",
  Shift: "\uE008",
  Alt: "\uE00A",
};

async function chromium({ largura, altura }) {
  const p = await porta(),
    perfil = fs.mkdtempSync(path.join(TMP, "el-")),
    env = { ...process.env, DADOS_EL: perfil };
  delete env.ELECTRON_RUN_AS_NODE;
  const proc = abrirProcesso(
    process.env.ELECTRON ?? "/usr/lib/electron44/electron",
    [
      `--remote-debugging-port=${p}`,
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--disable-accelerated-2d-canvas",
      "--mute-audio",
      "--autoplay-policy=no-user-gesture-required",
      "--ozone-platform=headless",
      path.join(AQUI, "el"),
    ],
    { env, stdio: ["ignore", "ignore", "pipe"] },
  );
  let err = "";
  proc.stderr.on("data", (d) => (err += d));
  let alvo;
  for (let i = 0; i < 100 && !alvo; i++) {
    try {
      alvo = (await (await fetch(`http://127.0.0.1:${p}/json`)).json()).find(
        (t) => t.type === "page",
      );
    } catch {}
    if (!alvo) await dorme(120);
  }
  if (!alvo) throw Error("electron: " + err.slice(0, 1500));
  const c = rpc(await soquete(alvo.webSocketDebuggerUrl)),
    erros = [];
  await c("Page.enable");
  await c("Runtime.enable");
  await c("Emulation.setFocusEmulationEnabled", { enabled: true });
  // LENTO=20 deixa a página vinte vezes mais lenta, para achar o que só falha com a máquina cheia.
  if (process.env.LENTO)
    await c("Emulation.setCPUThrottlingRate", {
      rate: Number(process.env.LENTO),
    });
  await c("Emulation.setDeviceMetricsOverride", {
    width: largura,
    height: altura,
    deviceScaleFactor: 1,
    mobile: false,
  });
  let arraste = null;
  c.ouvir((d) => {
    if (d.method === "Runtime.exceptionThrown")
      erros.push(
        d.params.exceptionDetails.exception?.description ??
          d.params.exceptionDetails.text,
      );
    if (
      d.method === "Runtime.consoleAPICalled" &&
      ["error", "warning"].includes(d.params.type)
    )
      erros.push(
        d.params.type +
          ": " +
          d.params.args.map((a) => a.description ?? a.value).join(" "),
      );
    if (d.method === "Input.dragIntercepted") arraste = d.params.data;
    if (d.method === "Page.javascriptDialogOpening")
      c("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  });
  const ev = async (js) => {
    const r = await c("Runtime.evaluate", {
      expression: `(async()=>{${js}})()`,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (r.exceptionDetails)
      throw Error(
        r.exceptionDetails.exception?.description ?? r.exceptionDetails.text,
      );
    return r.result.value;
  };
  const mod = (ps) =>
    (ps.includes("Alt") ? 1 : 0) |
    (ps.includes("Control") ? 2 : 0) |
    (ps.includes("Shift") ? 8 : 0);
  let x = 0,
    y = 0,
    b = 0,
    seguradas = [];
  const mouse = (type, extra = {}) =>
    c("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: b ? "left" : "none",
      buttons: b,
      modifiers: mod(seguradas),
      ...extra,
    });
  return {
    motor: "chromium",
    c,
    ev,
    erros,
    ir: async (u) => {
      await c("Page.navigate", { url: u });
    },
    recarregar: () => c("Page.reload"),
    mover: async (a, q, e = {}) => {
      x = a;
      y = q;
      await mouse("mouseMoved", e);
    },
    apertar: async (e = {}) => {
      b = 1;
      await mouse("mousePressed", {
        button: "left",
        buttons: 1,
        clickCount: e.cliques ?? 1,
        ...e,
        cliques: undefined,
      });
    },
    largar: async (e = {}) => {
      b = 0;
      await mouse("mouseReleased", {
        button: "left",
        buttons: 0,
        clickCount: e.cliques ?? 1,
        ...e,
        cliques: undefined,
      });
    },
    segurar: (t) => {
      seguradas.push(t);
      return c("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: t,
        modifiers: mod(seguradas),
      });
    },
    soltarTecla: (t) => {
      seguradas = seguradas.filter((s) => s !== t);
      return c("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: t,
        modifiers: mod(seguradas),
      });
    },
    tecla: async (k) => {
      const ps = k === "+" ? ["+"] : k.split("+"),
        t = ps.pop(),
        modifiers = mod([...ps, ...seguradas]),
        um = [...t].length === 1;
      const base = {
        modifiers,
        key: ps.includes("Shift") && um ? t.toUpperCase() : t,
        code: um
          ? /[a-z]/i.test(t)
            ? "Key" + t.toUpperCase()
            : /\d/.test(t)
              ? "Digit" + t
              : t === " "
                ? "Space"
                : ""
          : t,
        windowsVirtualKeyCode:
          ESPECIAIS[t] ??
          (t === " "
            ? 32
            : /^[a-z0-9]$/i.test(t)
              ? t.toUpperCase().charCodeAt(0)
              : 0),
      };
      const livre = !(modifiers & 3),
        commands =
          ps.includes("Control") && "cvxa".includes(t) && um
            ? [{ c: "copy", v: "paste", x: "cut", a: "selectAll" }[t]]
            : undefined;
      await c("Input.dispatchKeyEvent", {
        type: um && livre ? "keyDown" : "rawKeyDown",
        ...base,
        ...(commands ? { commands } : {}),
        ...(um && livre
          ? { text: base.key }
          : t === "Enter" && livre
            ? { type: "keyDown", text: "\r" }
            : {}),
      });
      await c("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    },
    /** Acento por tecla morta: composição de verdade. */
    compor: async (partes, final) => {
      for (const p of partes)
        await c("Input.imeSetComposition", {
          text: p,
          selectionStart: p.length,
          selectionEnd: p.length,
        });
      await c("Input.insertText", { text: final });
    },
    /** O terceiro número de um ponto é quanto ficar parado ali. "antes" roda antes de soltar. */
    arrastarHtml: async (pontos, { modificador, antes } = {}) => {
      await c("Input.setInterceptDrags", { enabled: true });
      arraste = null;
      const m = modificador === "Control" ? 2 : 0;
      [x, y] = pontos[0];
      await mouse("mouseMoved");
      b = 1;
      await mouse("mousePressed", {
        button: "left",
        buttons: 1,
        clickCount: 1,
      });
      for (let i = 1; i <= 6 && !arraste; i++) {
        x = pontos[0][0] + i * 3;
        y = pontos[0][1] + i * 2;
        await mouse("mouseMoved");
        await dorme(30);
      }
      if (!arraste) {
        b = 0;
        await mouse("mouseReleased", { button: "left" });
        await c("Input.setInterceptDrags", { enabled: false });
        return false;
      }
      const d = (type, [a, q]) =>
        c("Input.dispatchDragEvent", {
          type,
          x: a,
          y: q,
          data: arraste,
          modifiers: m,
        });
      await d("dragEnter", pontos[1]);
      for (const p of pontos.slice(1)) {
        await d("dragOver", p);
        await dorme(p[2] ?? 30);
      }
      await antes?.();
      await d("drop", pontos.at(-1));
      b = 0;
      x = pontos.at(-1)[0];
      y = pontos.at(-1)[1];
      await mouse("mouseReleased", { button: "left", buttons: 0 });
      await c("Input.setInterceptDrags", { enabled: false });
      await dorme(80);
      return true;
    },
    foto: async (f, clip) => {
      const r = await c(
        "Page.captureScreenshot",
        clip ? { clip: { ...clip, scale: clip.scale ?? 1 } } : {},
      );
      fs.writeFileSync(f, Buffer.from(r.data, "base64"));
      return f;
    },
    tema: (t) =>
      c("Emulation.setEmulatedMedia", {
        features: [
          {
            name: "prefers-color-scheme",
            value: t === "escuro" ? "dark" : "light",
          },
        ],
      }),
    tamanho: (w, h) =>
      c("Emulation.setDeviceMetricsOverride", {
        width: w,
        height: h,
        deviceScaleFactor: 1,
        mobile: false,
      }),
    fechar: async () => {
      c("Browser.close").catch(() => {});
      await dorme(250);
      matar(proc);
      await dorme(150);
      fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 3 });
    },
  };
}
async function firefox({ largura, altura, tema }) {
  const p = await porta(),
    perfil = fs.mkdtempSync(path.join(TMP, "ff-"));
  const prefs = {
    "media.navigator.streams.fake": true,
    "media.navigator.permission.disabled": true,
    "media.autoplay.default": 0,
    "media.volume_scale": "0.0",
    "ui.caretBlinkTime": 0,
    "browser.shell.checkDefaultBrowser": false,
    "datareporting.policy.dataSubmissionEnabled": false,
    "toolkit.telemetry.enabled": false,
    "app.update.enabled": false,
    "network.captive-portal-service.enabled": false,
    "network.connectivity-service.enabled": false,
    "layout.css.prefers-color-scheme.content-override":
      tema === "escuro" ? 0 : 1,
    "dom.disable_beforeunload": true,
  };
  fs.writeFileSync(
    perfil + "/user.js",
    Object.entries(prefs)
      .map(([k, v]) => `user_pref(${JSON.stringify(k)},${JSON.stringify(v)});`)
      .join("\n"),
  );
  const proc = abrirProcesso(
    "/usr/bin/firefox",
    [
      ...(process.env.COM_JANELA ? [] : ["--headless"]),
      "--no-remote",
      "--profile",
      perfil,
      "--remote-debugging-port",
      String(p),
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const c = rpc(await soquete(`ws://127.0.0.1:${p}/session`)),
    erros = [];
  await c("session.new", { capabilities: {} });
  await c("session.subscribe", { events: ["log.entryAdded"] });
  c.ouvir((d) => {
    if (
      d.method === "log.entryAdded" &&
      ["error", "warn"].includes(d.params.level)
    )
      erros.push(d.params.level + ": " + d.params.text);
  });
  const { context } = await c("browsingContext.create", { type: "tab" });
  await c("browsingContext.setViewport", {
    context,
    viewport: { width: largura, height: altura },
  });
  await c("browsingContext.activate", { context });
  const ev = async (js) => {
    const r = await c("script.evaluate", {
      expression: `(async()=>JSON.stringify(await (async()=>{${js}})()))()`,
      target: { context },
      awaitPromise: true,
      userActivation: true,
    });
    if (r.type === "exception") throw Error(r.exceptionDetails.text);
    return r.result?.type === "string" ? JSON.parse(r.result.value) : undefined;
  };
  const agir = (actions) => c("input.performActions", { context, actions }),
    rato = (acoes) =>
      agir([
        {
          type: "pointer",
          id: "rato",
          parameters: { pointerType: "mouse" },
          actions: acoes,
        },
      ]),
    teclado = (acoes) => agir([{ type: "key", id: "teclado", actions: acoes }]);
  const w = (t) => CODIGO_W3C[t] ?? t;
  return {
    motor: "firefox",
    c,
    ev,
    erros,
    ir: (u) =>
      c("browsingContext.navigate", { context, url: u, wait: "complete" }),
    recarregar: () =>
      c("browsingContext.reload", { context, wait: "complete" }),
    mover: (x, y) =>
      rato([
        {
          type: "pointerMove",
          x: Math.round(x),
          y: Math.round(y),
          duration: 0,
        },
      ]),
    apertar: () => rato([{ type: "pointerDown", button: 0 }]),
    largar: () => rato([{ type: "pointerUp", button: 0 }]),
    segurar: (t) => teclado([{ type: "keyDown", value: w(t) }]),
    soltarTecla: (t) => teclado([{ type: "keyUp", value: w(t) }]),
    tecla: (k) => {
      const ps = k === "+" ? ["+"] : k.split("+"),
        t = ps.pop();
      return teclado([
        ...ps.map((m) => ({ type: "keyDown", value: w(m) })),
        { type: "keyDown", value: w(t) },
        { type: "keyUp", value: w(t) },
        ...ps.reverse().map((m) => ({ type: "keyUp", value: w(m) })),
      ]);
    },
    compor: null,
    arrastarHtml: null,
    foto: async (f, clip) => {
      const r = await c("browsingContext.captureScreenshot", {
        context,
        ...(clip
          ? {
              clip: {
                type: "box",
                x: clip.x,
                y: clip.y,
                width: clip.width,
                height: clip.height,
              },
            }
          : {}),
      });
      fs.writeFileSync(f, Buffer.from(r.data, "base64"));
      return f;
    },
    tema: async () => {},
    tamanho: (a, b) =>
      c("browsingContext.setViewport", {
        context,
        viewport: { width: a, height: b },
      }),
    fechar: async () => {
      c("browser.close").catch(() => {});
      await dorme(400);
      matar(proc);
      await dorme(150);
      fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 3 });
    },
  };
}
const X11 = {
  "\\": "backslash",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  ArrowUp: "Up",
  ArrowDown: "Down",
  Backspace: "BackSpace",
  Enter: "Return",
  PageDown: "Next",
  PageUp: "Prior",
  Control: "ctrl",
  Shift: "shift",
  Alt: "alt",
  " ": "space",
  "/": "slash",
  "[": "bracketleft",
  "]": "bracketright",
  "!": "exclam",
  ".": "period",
  ",": "comma",
  "-": "minus",
  "+": "plus",
  "?": "question",
  ":": "colon",
  ";": "semicolon",
  "#": "numbersign",
  "*": "asterisk",
  "(": "parenleft",
  ")": "parenright",
  '"': "quotedbl",
  "'": "apostrophe",
  ">": "greater",
  "<": "less",
  "=": "equal",
  _: "underscore",
  "%": "percent",
  "@": "at",
  $: "dollar",
  "{": "braceleft",
  "}": "braceright",
  "|": "bar",
  "&": "ampersand",
  ç: "ccedilla",
  Ç: "Ccedilla",
};
const MORTAS = {
  "\u0301": "dead_acute",
  "\u0300": "dead_grave",
  "\u0303": "dead_tilde",
  "\u0302": "dead_circumflex",
  "\u0308": "dead_diaeresis",
};
/** O motor do Linux, dentro do aplicativo em Rust. Teclado e mouse são de verdade, então só roda na tela virtual (medir/tela.mjs --rodar). */
async function webkit({ tema } = {}) {
  const tela = process.env.DISPLAY;
  if (!tela || tela === ":0" || !process.env.NOTAS_NA_TELA_VIRTUAL)
    throw Error("o motor webkit só roda na tela virtual");
  const erros = [],
    esperas = new Map();
  let fluxo = null,
    n = 0,
    chegou = [],
    ultimo = { t: 0, p: [0, 0] },
    onde = [0, 0];
  const ponte = http.createServer(async (req, res) => {
    const h = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
    };
    if (req.url === "/ordens") {
      res.writeHead(200, {
        ...h,
        "content-type": "text/event-stream",
        "cache-control": "no-store",
      });
      res.write(": oi\n\n");
      fluxo = res;
      req.on("close", () => {
        if (fluxo === res) fluxo = null;
        for (const [, falha] of esperas.values()) falha(Error("a página saiu"));
        esperas.clear();
      });
      for (const f of chegou.splice(0)) f();
      return;
    }
    let t = "";
    for await (const p of req) t += p;
    res.writeHead(204, h);
    res.end();
    if (!t) return;
    const d = JSON.parse(t);
    if (d.console) return void erros.push(d.console);
    const e = esperas.get(d.id);
    esperas.delete(d.id);
    if (e) d.falha ? e[1](Error(d.falha)) : e[0](d.valor);
  });
  await new Promise((r) => ponte.listen(0, "127.0.0.1", r));
  const endereco = `http://127.0.0.1:${ponte.address().port}`;
  let proc,
    fala = "";
  const ligada = () =>
    fluxo
      ? Promise.resolve()
      : new Promise((r, x) => {
          chegou.push(r);
          setTimeout(
            () =>
              x(
                Error(
                  `a janela não respondeu (processo ${proc?.exitCode ?? "vivo"}) ${fala.slice(-500)}`,
                ),
              ),
            12000,
          );
        });
  const lancar = (url) => {
    const alvo =
      process.env.CARGO_TARGET_DIR ??
      path.join(os.homedir(), ".cache/notas-ensaio/target");
    proc = abrirProcesso(path.join(alvo, "release/notas-ensaio"), [], {
      env: {
        ...process.env,
        NOTAS_URL: url,
        NOTAS_PONTE: endereco,
        NOTAS_TELA_DE_TESTE: process.env.NOTAS_DE_USO ? undefined : tela, // com NOTAS_DE_USO, a janela é a de uso, e não a tela cheia dos testes
        NOTAS_MIC_FALSO: "1",
        NOTAS_PERFIL: fs.mkdtempSync(path.join(TMP, "wp-")),
        GDK_BACKEND: process.env.GDK_BACKEND ?? "wayland",
        ...(tema === "escuro" ? { GTK_THEME: "Adwaita:dark" } : {}),
        // A janela só mostra o que vem do servidor: não pode precisar de nenhuma pasta do ensaio.
        NOTAS_DADOS: "/nao-existe",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    for (const s of [proc.stdout, proc.stderr])
      s.on("data", (d) => (fala += d));
  };
  const ev = async (js) => {
    await ligada();
    return new Promise((a, b) => {
      esperas.set(++n, [a, b]);
      fluxo.write(`data: ${JSON.stringify({ id: n, js })}\n\n`);
    });
  };
  const maos = abrirProcesso(
      path.join(
        process.env.CARGO_TARGET_DIR ??
          path.join(os.homedir(), ".cache/notas-ensaio/target"),
        "release/gestos",
      ),
      [],
      { env: process.env, stdio: ["pipe", "pipe", "inherit"] },
    ),
    feitos = [];
  maos.stdout.on("data", (d) => {
    for (const _ of String(d).matchAll(/ok/g)) feitos.shift()?.();
  });
  const xd = (...a) =>
    new Promise((r) => {
      feitos.push(r);
      maos.stdin.write(a.join(" ") + "\n");
    });
  const nome = (t) => X11[t] ?? t;
  /** Faz o gesto e espera a página recebê-lo. Sem resposta em 2,5 segundos, avisa e segue: o gesto pode ter ido para outro lugar. */
  const gesto = async (tipo, vezes, ...a) => {
    const antes = await ev(`return window.__gestos.${tipo}`);
    await xd(...a);
    await ev(
      `const t=performance.now(); while(window.__gestos.${tipo}<${antes + vezes}&&performance.now()-t<2500) await new Promise(r=>setTimeout(r,4)); await new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0)}); return performance.now()-t>=2500`,
    ).then((perdeu) => {
      if (perdeu) console.log("    (gesto sem resposta: " + a.join(" ") + ")");
    });
  };
  return {
    motor: "webkit",
    c: null,
    ev,
    erros,
    /** O gesto sem esperar resposta da página, que não vê o mouse enquanto algo é arrastado. */
    cru: xd,
    ir: async (u) => {
      if (!proc) lancar(u);
      else await ev(`setTimeout(()=>{location.href=${JSON.stringify(u)}},0)`);
      await ligada();
    },
    recarregar: async () => {
      await ev("window.__velha=1; setTimeout(()=>location.reload(),50)");
      const t = Date.now();
      for (;;) {
        await dorme(100);
        await ligada();
        if (!(await ev("return window.__velha").catch(() => 1))) break;
        if (Date.now() - t > 12000) throw Error("a página não recarregou");
      }
    },
    mover: async (x, y) => {
      x = Math.round(x);
      y = Math.round(y);
      onde = [x, y];
      await xd("m", x, y);
      if (
        await ev(
          `const t=performance.now(); while((Math.abs(window.__gestos.x-${x})>1||Math.abs(window.__gestos.y-${y})>1)&&performance.now()-t<2500) await new Promise(r=>setTimeout(r,3)); return performance.now()-t>=2500`,
        )
      )
        console.log(`    (mouse não chegou em ${x},${y})`);
    },
    // cliques de verdade: dois seguidos no mesmo ponto viram duplo clique, então os avulsos esperam
    apertar: async ({ cliques = 1 } = {}) => {
      const falta = 470 - (Date.now() - ultimo.t),
        perto = Math.hypot(onde[0] - ultimo.p[0], onde[1] - ultimo.p[1]) < 8;
      if (cliques === 1 && perto && falta > 0) await dorme(falta);
      ultimo = { t: Date.now(), p: onde };
      await gesto("pointerdown", 1, "b", 1);
    },
    largar: () => gesto("pointerup", 1, "b", 0),
    segurar: async (t) => {
      await xd("k", nome(t), 1);
      await dorme(40);
    },
    soltarTecla: (t) => gesto("keyup", 1, "k", nome(t), 0),
    tecla: async (k) => {
      const ps = k === "+" ? ["+"] : k.split("+"),
        t = ps.pop(),
        d = t.normalize("NFD");
      // No teclado ABNT2, estes sinais saem de uma tecla morta e um espaço.
      const morta = {
        "^": "dead_circumflex",
        "`": "dead_grave",
        "~": "dead_tilde",
      }[t];
      if (morta) return gesto("keyup", 2, "t", morta, "space");
      if (d.length === 2 && MORTAS[d[1]])
        return gesto("keyup", 2, "t", MORTAS[d[1]], d[0]);
      await gesto(
        "keyup",
        ps.length + 1,
        "t",
        [...ps.map(nome), nome(t)].join("+"),
      );
    },
    compor: null,
    arrastarHtml: null,
    tema: async () => {},
    tamanho: async () => {},
    foto: async (f) => {
      const id = spawnSync("xdotool", ["getactivewindow"], {
        encoding: "utf8",
      }).stdout.trim();
      spawnSync("import", ["-window", id || "root", f]);
      return f;
    },
    fechar: async () => {
      matar(proc);
      matar(maos);
      ponte.closeAllConnections?.();
      ponte.close();
      await dorme(200);
    },
    fala: () => fala,
    viva: () => proc.exitCode === null && proc.signalCode === null,
    derrubar: () => proc.kill("SIGKILL"),
  };
}
/** Abre o protótipo num navegador. Acrescenta gestos prontos por cima dos comandos básicos. */
export async function abrir({
  motor = "chromium",
  url,
  largura = 1280,
  altura = 930,
  tema = "claro",
  idioma = "pt",
}) {
  const n = await ({ firefox, webkit }[motor] ?? chromium)({
    largura,
    altura,
    tema,
  });
  if (motor === "chromium") await n.tema(tema);
  const pronto = async () => {
    for (let i = 0; i < 200; i++) {
      try {
        if (
          await n.ev(
            'return !!document.querySelector(".ProseMirror") && !!window.notas',
          )
        ) {
          await dorme(250);
          return;
        }
      } catch {}
      await dorme(60);
    }
    throw Error("a página não ficou pronta: " + n.erros.join("\n"));
  };
  // Os testes leem a interface em português. Sem idioma, vale o que um acervo novo mostra.
  await n.ir(idioma ? `${url}?idioma=${idioma}` : url);
  await pronto();
  Object.assign(n, {
    url,
    pronto,
    recarregarPronto: async () => {
      await n.recarregar().catch(() => {});
      await dorme(200);
      await pronto();
    },
    clicar: async (x, y, { vezes = 1 } = {}) => {
      await n.mover(x, y);
      for (let i = 1; i <= vezes; i++) {
        await n.apertar({ cliques: i });
        await n.largar({ cliques: i });
      }
      await dorme(40);
    },
    /** Arraste com o botão apertado, passando por vários pontos. */
    riscar: async (pontos, { passos = 6 } = {}) => {
      await n.mover(...pontos[0]);
      await n.apertar();
      for (let i = 1; i < pontos.length; i++)
        for (let k = 1; k <= passos; k++)
          await n.mover(
            pontos[i - 1][0] + ((pontos[i][0] - pontos[i - 1][0]) * k) / passos,
            pontos[i - 1][1] + ((pontos[i][1] - pontos[i - 1][1]) * k) / passos,
          );
      await n.largar();
      await dorme(90);
    },
    digitar: async (s) => {
      for (const ch of s) await n.tecla(ch === "\n" ? "Enter" : ch);
      await dorme(40);
    },
    caixa: (seletor, i = 0) =>
      n.ev(
        `const e=document.querySelectorAll(${JSON.stringify(seletor)})[${i}]; if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}`,
      ),
    /** Posição na tela de um texto da página, com deslocamento opcional dentro dele. */
    ondeTexto: (texto, dentro = 0) =>
      n.ev(
        `const alvo=${JSON.stringify(texto)}; const w=document.createTreeWalker(document.querySelector('.paginas'),NodeFilter.SHOW_TEXT); let no; while(no=w.nextNode()){const i=no.data.indexOf(alvo); if(i<0||no.parentElement.closest('.cabecalho, option')) continue; const g=document.createRange(); g.setStart(no,i+${dentro}); g.setEnd(no,i+alvo.length); const r=g.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}} return null`,
      ),
    /** Resumo legível do documento da nota em foco, ou da nota dada. */
    doc: (id) =>
      n.ev(
        `const d=notas.documentos.notaAberta(${JSON.stringify(id ?? null)} ?? notas.foco.ler().editor.id).mestre.doc; const f=(x)=>x.isText? JSON.stringify(x.text)+(x.marks.length?'{'+x.marks.map(m=>m.type.name+(m.type.name==='momento'?':'+m.attrs.t+(m.attrs.fim?'-'+m.attrs.fim:'')+(m.attrs.exato?'':'~'):m.type.name==='risco'?'×'+m.attrs.tracos.length:'')).join(',')+'}':'') : x.type.name+(x.attrs.level??'')+(x.attrs.tracos?'<'+x.attrs.tracos.map(t=>t.type).join(',')+'>':'')+(x.attrs.momentos?'{'+x.attrs.momentos.map(m=>m.t).join()+'}':'')+(x.attrs.id?'#'+x.attrs.id:'')+(x.childCount?'('+[...Array(x.childCount)].map((_,i)=>f(x.child(i))).join(' ')+')':''); return f(d)`,
      ),
  });
  return n;
}
export function afirmar(ok, texto, extra) {
  afirmar.total++;
  if (!ok) {
    afirmar.falhas.push(texto);
    console.log(
      "  ✗ " +
        texto +
        (extra !== undefined
          ? "\n      " +
            (typeof extra === "string" ? extra : JSON.stringify(extra))
          : ""),
    );
  } else console.log("  ✓ " + texto);
}
afirmar.total = 0;
afirmar.falhas = [];
/** Mostra o total e sai com erro se algo falhou ou se nenhum teste rodou, como quando o nome do caso está errado. */
export function encerrar(rodados = afirmar.total) {
  if (!rodados) afirmar(false, "nenhum teste rodou");
  const { total, falhas } = afirmar;
  console.log(`\n${total - falhas.length}/${total}`);
  process.exit(falhas.length ? 1 : 0);
}
