// Mede a mesma página em motores diferentes, numa tela virtual com a placa de vídeo de verdade. Não aparece na área de trabalho.
//   node tela.mjs --apps rust,chromium,firefox --etapas abriu,digitar,quadro --vezes 3
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const AQUI = import.meta.dirname,
  ENSAIO = path.dirname(AQUI),
  ALVO =
    process.env.CARGO_TARGET_DIR ??
    path.join(os.homedir(), ".cache/notas-ensaio/target");
const op = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split("--")
    .filter(Boolean)
    .map((p) => {
      const [k, ...v] = p.trim().split(" ");
      return [k, v.join(" ")];
    }),
);
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

if (!process.env.NOTAS_DENTRO) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "notas-tela-")),
    env = {
      ...process.env,
      NOTAS_DENTRO: "1",
      NOTAS_TMP: tmp,
      XDG_CONFIG_HOME: path.join(tmp, "cfg"),
      NOTAS_ARGS: JSON.stringify(op),
      KWIN_WAYLAND_NO_PERMISSION_CHECKS: "1",
      XDG_CACHE_HOME: path.join(tmp, "cache"),
    };
  // Na mesma pasta de cache, os dois KDEs disputam o índice de programas (ksycoca6), e o KWin da área de trabalho para uns 150 ms a cada 2 s. O teste em si continua com a de sempre.
  const cache = process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), ".cache");
  fs.mkdirSync(env.XDG_CACHE_HOME);
  fs.mkdirSync(env.XDG_CONFIG_HOME);
  fs.writeFileSync(
    path.join(env.XDG_CONFIG_HOME, "kwinrc"),
    "[Xwayland]\nXwaylandEisNoPrompt=true\n",
  ); // libera teclado e mouse simulados, só dentro desta tela
  for (const c of [
    "gtk-3.0/settings.ini",
    "kdeglobals",
    "fontconfig/fonts.conf",
  ]) {
    const de = path.join(os.homedir(), ".config", c);
    if (op.meu && fs.existsSync(de)) {
      fs.mkdirSync(path.dirname(path.join(env.XDG_CONFIG_HOME, c)), {
        recursive: true,
      });
      fs.copyFileSync(de, path.join(env.XDG_CONFIG_HOME, c));
    }
  }
  fs.writeFileSync(
    path.join(env.XDG_CONFIG_HOME, "kcminputrc"),
    "[Keyboard]\nKeyRepeat=nothing\n",
  );
  fs.writeFileSync(
    path.join(env.XDG_CONFIG_HOME, "kxkbrc"),
    "[Layout]\nLayoutList=br\nModel=abnt2\nUse=true\n",
  ); // teclado com teclas mortas
  delete env.DISPLAY;
  delete env.WAYLAND_DISPLAY;
  const barramento = path.join(tmp, "dbus.conf");
  fs.writeFileSync(
    barramento,
    `<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd"><busconfig><type>session</type><listen>unix:tmpdir=/tmp</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>`,
  );
  const sessao = path.join(tmp, "sessao.sh");
  fs.writeFileSync(
    sessao,
    `#!/bin/sh\nXDG_CACHE_HOME="${cache}" exec "${process.execPath}" "${import.meta.filename}"\n`,
    { mode: 0o755 },
  );
  const p = spawn(
    "dbus-run-session",
    [
      ...(op.servicos ? [] : ["--config-file=" + barramento]),
      "--",
      "kwin_wayland",
      "--virtual",
      "--width",
      op.largura ?? "1600",
      "--height",
      op.altura ?? "1000",
      "--socket",
      `notas-teste-${process.pid}`,
      "--no-lockscreen",
      "--no-global-shortcuts",
      "--xwayland",
      "--exit-with-session",
      sessao,
    ],
    { env, stdio: ["ignore", "pipe", "pipe"], detached: true },
  );
  let ruido = "";
  p.stdout.on("data", (d) => {
    for (const l of String(d).split("\n"))
      if (l.startsWith("· ")) console.log(l.slice(2));
  });
  p.stderr.on("data", (d) => {
    ruido += d;
    for (const l of String(d).split("\n"))
      if (l.startsWith("· ")) console.log(l.slice(2));
  });
  const fim = () => {
    try {
      process.kill(-p.pid);
    } catch {}
  };
  for (const s of ["SIGINT", "SIGTERM"])
    process.on(s, () => {
      fim();
      process.exit(1);
    });
  const codigo = await new Promise((r) => p.on("exit", r));
  if (codigo)
    console.log("a tela virtual saiu com", codigo, ruido.slice(-1500));
  fim();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  process.exit(0);
}

// ————— daqui para baixo, já dentro da tela virtual —————
const a = JSON.parse(process.env.NOTAS_ARGS),
  TMP = process.env.NOTAS_TMP,
  tela = process.env.DISPLAY,
  dizer = (...x) => console.log("· " + x.join(" "));
if (!tela || tela === ":0") {
  dizer("sem tela de teste");
  process.exit(1);
}
const etapas = (a.etapas || "abriu").split(","),
  vezes = Number(a.vezes || 1),
  saida = a.saida || path.join(ENSAIO, "resultados", "tela.jsonl"),
  limite = Number(a.limite || 90) * 1000;
fs.mkdirSync(path.dirname(saida), { recursive: true });
const filhosDe = (pid) => {
  const l = [pid];
  for (let i = 0; i < l.length; i++) {
    try {
      for (const t of fs.readdirSync(`/proc/${l[i]}/task`))
        l.push(
          ...fs
            .readFileSync(`/proc/${l[i]}/task/${t}/children`, "utf8")
            .split(" ")
            .filter(Boolean)
            .map(Number),
        );
    } catch {}
  }
  return [...new Set(l)];
};
const memoria = (pid) => {
  let kb = 0;
  for (const p of filhosDe(pid)) {
    try {
      kb += Number(
        /^Pss:\s+(\d+)/m.exec(
          fs.readFileSync(`/proc/${p}/smaps_rollup`, "utf8"),
        )?.[1] ?? 0,
      );
    } catch {}
  }
  return Math.round(kb / 1024);
};
const cpu = (pid) => {
  let t = 0;
  for (const p of filhosDe(pid)) {
    try {
      const c = fs
        .readFileSync(`/proc/${p}/stat`, "utf8")
        .split(") ")[1]
        .split(" ");
      t += Number(c[11]) + Number(c[12]);
    } catch {}
  }
  return t / 100;
};
const matar = (p) => {
  try {
    process.kill(-p.pid, "SIGTERM");
  } catch {}
};

const principal = path.join(TMP, "janela.cjs");
fs.writeFileSync(
  principal,
  `const {app,BrowserWindow}=require('electron');app.setPath('userData',process.env.PERFIL);app.whenReady().then(()=>{const w=new BrowserWindow({fullscreen:true,frame:false,show:true,autoHideMenuBar:true});w.webContents.session.setPermissionRequestHandler((a,b,c)=>c(true));w.loadURL(process.env.ENDERECO)});app.on('window-all-closed',()=>app.quit())`,
);
const FF = {
  "media.navigator.streams.fake": true,
  "media.navigator.permission.disabled": true,
  "media.autoplay.default": 0,
  "media.volume_scale": "0.0",
  "browser.shell.checkDefaultBrowser": false,
  "browser.aboutwelcome.enabled": false,
  "datareporting.policy.dataSubmissionEnabled": false,
  "toolkit.telemetry.enabled": false,
  "app.update.enabled": false,
  "browser.startup.homepage_override.mstone": "ignore",
  "network.captive-portal-service.enabled": false,
  "network.connectivity-service.enabled": false,
  "dom.disable_beforeunload": true,
  "browser.fullscreen.autohide": true,
};
const apps = {
  rust: (amb, url, perfil) => ({
    cmd: path.join(ALVO, "release/notas-ensaio"),
    args: [],
    env: {
      ...amb,
      NOTAS_PERFIL: perfil,
      GDK_BACKEND: a.wayland ? "wayland" : "x11",
      ...(a.mic === "virtual" ? {} : { NOTAS_MIC_FALSO: "1" }),
    },
  }),
  "rust-http": (amb, url) => ({
    cmd: path.join(ALVO, "release/notas-ensaio"),
    args: [],
    env: { ...amb, GDK_BACKEND: "x11", NOTAS_MIC_FALSO: "1", NOTAS_URL: url },
    servidor: true,
  }),
  chromium: (amb, url, perfil) => ({
    cmd: "/usr/lib/electron44/electron",
    args: [
      `--ozone-platform=${a.wayland ? "wayland" : "x11"}`,
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--mute-audio",
      "--autoplay-policy=no-user-gesture-required",
      principal,
    ],
    env: { ...amb, PERFIL: perfil, ENDERECO: url },
    servidor: true,
  }),
  firefox: (amb, url, perfil) => {
    fs.writeFileSync(
      perfil + "/user.js",
      Object.entries(FF)
        .map(
          ([k, v]) => `user_pref(${JSON.stringify(k)},${JSON.stringify(v)});`,
        )
        .join("\n"),
    );
    return {
      cmd: "/usr/bin/firefox",
      args: ["--kiosk", "--no-remote", "--profile", perfil, url],
      env: { ...amb, MOZ_ENABLE_WAYLAND: a.wayland ? "1" : "0" },
      servidor: true,
    };
  },
};
// Som isolado: nada do teste chega às caixas nem ao microfone de verdade.
const PW = path.join(TMP, "pw");
fs.mkdirSync(PW, { mode: 0o700 });
Object.assign(process.env, {
  PIPEWIRE_RUNTIME_DIR: PW,
  PULSE_RUNTIME_PATH: PW,
  PULSE_SERVER: `unix:${PW}/native`,
});
if (a.som || a.rodar) {
  const cfg = process.env.XDG_CONFIG_HOME,
    no = (nome, classe, canais) =>
      `{ factory = adapter args = { factory.name = support.null-audio-sink node.name = "${nome}" node.description = "${nome}" media.class = ${classe} object.linger = true audio.position = [ ${canais} ] } }`;
  fs.mkdirSync(cfg + "/pipewire/pipewire.conf.d", { recursive: true });
  fs.writeFileSync(
    cfg + "/pipewire/pipewire.conf.d/teste.conf",
    `context.objects = [ ${no("saida-teste", "Audio/Sink", "FL FR")} ${no("microfone-teste", "Audio/Source/Virtual", "MONO")} ]\n`,
  );
  fs.mkdirSync(cfg + "/wireplumber/wireplumber.conf.d", { recursive: true });
  fs.writeFileSync(
    cfg + "/wireplumber/wireplumber.conf.d/teste.conf",
    "wireplumber.profiles = { main = { monitor.alsa = disabled monitor.alsa-midi = disabled monitor.bluez = disabled monitor.bluez-midi = disabled monitor.v4l2 = disabled monitor.libcamera = disabled } }\n",
  );
  for (const c of ["pipewire", "wireplumber", "pipewire-pulse"]) {
    spawn(c, [], { stdio: "ignore", detached: false });
    await dorme(500);
  }
  if (a.mic === "virtual") {
    const tom = path.join(TMP, "tom.wav");
    spawnSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=90",
      "-af",
      "volume=4",
      tom,
    ]);
    spawn("pw-cat", ["-p", "--target", "0", tom], { stdio: "ignore" });
    await dorme(700);
    const l = (x) =>
      spawnSync("pw-link", [x], { encoding: "utf8" }).stdout.split("\n");
    dizer(
      "tom no microfone de teste:",
      spawnSync("pw-link", [
        l("-o").find((x) => x.startsWith("pw-cat")),
        l("-i").find((x) => x.startsWith("microfone-teste")),
      ]).status === 0,
    );
  }
  dizer(
    "som de teste:",
    spawnSync("pw-cli", ["ls", "Node"], { encoding: "utf8" })
      .stdout.match(/node\.name = "[^"]+-teste"/g)
      ?.join(" ") ?? "nenhum",
  );
}
if (a.rodar) {
  spawn("xprop", ["-root", "-spy"], { stdio: "ignore" }).on("error", () => {});
  await dorme(700);
  const p = spawn("bash", ["-c", a.rodar.replaceAll("§", " ")], {
    env: { ...process.env, NOTAS_NA_TELA_VIRTUAL: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const f of [p.stdout, p.stderr])
    f.on("data", (d) =>
      String(d)
        .split("\n")
        .forEach((l) => l && dizer(l)),
    );
  await new Promise((r) => p.on("exit", r));
  process.exit(0);
}
// um programa X11 parado mantém o Xwayland de pé; sem ele, cada gesto o reiniciaria
spawn("xprop", ["-root", "-spy"], { stdio: "ignore" }).on("error", () => {});
await dorme(800);
if (a.hz) {
  // a mesma cadência do monitor principal
  const k = (...x) =>
      spawnSync("kscreen-doctor", x, { encoding: "utf8", timeout: 8000 }),
    [l, t] = [a.largura ?? "1600", a.altura ?? "1000"];
  for (const tipo of ["full", "reduced"]) {
    k(`output.Virtual-0.addCustomMode.${l}.${t}.${a.hz}000.${tipo}`);
    await dorme(300);
  }
  k(`output.Virtual-0.mode.${l}x${t}@${a.hz}`);
  await dorme(500);
  dizer(
    "cadência:",
    k("-o")
      .stdout.replace(/\x1b\[[0-9;]*m/g, "")
      .match(/\S+@[0-9.]+\*/)?.[0] ?? "não mudou",
  );
}
const perfis = {}; // o perfil de cada navegador é mantido entre as vezes, como no uso real
for (let vez = 1; vez <= vezes; vez++)
  for (const app of (a.apps || "rust,chromium,firefox").split(",")) {
    const dados = fs.mkdtempSync(path.join(TMP, "dados-")),
      relato = path.join(TMP, `relato-${app}-${vez}.jsonl`),
      perfil = (perfis[app] ??= fs.mkdtempSync(path.join(TMP, "perfil-")));
    const amb = {
      ...process.env,
      NOTAS_DADOS: dados,
      NOTAS_PAGINA: path.join(ENSAIO, "pagina"),
      NOTAS_FONTES: path.join(ENSAIO, "pagina/fonts"),
      NOTAS_EXEMPLO: path.join(ENSAIO, "exemplo"),
      NOTAS_ROTEIRO: path.join(AQUI, a.roteiro || "roteiro.js"),
      NOTAS_RELATO: relato,
      NOTAS_TELA_DE_TESTE: tela,
    };
    delete amb.ELECTRON_RUN_AS_NODE;
    delete amb.NOTAS_DENTRO;
    delete amb.NOTAS_ARGS;
    const plano = () =>
      JSON.stringify({
        app,
        vez,
        etapas,
        t0: Date.now(),
        sons: fs.existsSync(path.join(AQUI, "sons"))
          ? fs.readdirSync(path.join(AQUI, "sons"))
          : [],
      });
    let servidor,
      url = "",
      m = apps[app](amb, url, perfil);
    if (m.servidor) {
      servidor = spawn(path.join(ALVO, "release/servir"), [], {
        env: { ...amb, NOTAS_PLANO: plano() },
        stdio: ["ignore", "pipe", "ignore"],
        detached: true,
      });
      url = await new Promise((r) =>
        servidor.stdout.once("data", (d) => r(String(d).trim())),
      );
      m = apps[app](amb, url, perfil);
    }
    const janela = spawn(m.cmd, m.args, {
      env: { ...m.env, NOTAS_PLANO: plano() },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });
    let fala = "";
    for (const s of [janela.stdout, janela.stderr])
      s.on("data", (d) => (fala += d));
    const linhas = [],
      inicio = Date.now();
    let lidas = 0,
      acabou = false;
    while (
      !acabou &&
      Date.now() - inicio < limite &&
      janela.exitCode === null
    ) {
      await dorme(60);
      let t = "";
      try {
        t = fs.readFileSync(relato, "utf8");
      } catch {}
      const novas = t.split("\n").slice(0, -1);
      for (const l of novas.slice(lidas)) {
        const d = JSON.parse(l);
        if (d.nome === "fim") acabou = true;
        else {
          d.memoria = memoria(janela.pid);
          d.cpu = n1(cpu(janela.pid));
          linhas.push(d);
          fs.appendFileSync(saida, JSON.stringify(d) + "\n");
          if (d.nome === "erro") dizer(app, "ERRO", d.erro);
        }
      }
      lidas = novas.length;
    }
    if (a.foto) {
      const xd = (...x) =>
          spawnSync("xdotool", x, {
            env: { ...process.env, DISPLAY: tela },
            encoding: "utf8",
          }).stdout.trim(),
        id = xd("getactivewindow");
      const r = spawnSync(
        "import",
        [
          "-window",
          id,
          path.join(ENSAIO, "resultados", `${a.foto}-${app}.png`),
        ],
        { env: { ...process.env, DISPLAY: tela }, encoding: "utf8" },
      );
      if (r.status) dizer("foto:", r.stderr.slice(0, 200));
    }
    if (!acabou) {
      dizer(
        app,
        "não terminou",
        janela.exitCode === null ? "no tempo" : `(saiu com ${janela.exitCode})`,
      );
      dizer(fala.replace(/\n/g, " | ").slice(-900));
    } else if (a.fala) dizer(fala.replace(/\n/g, " | ").slice(-900));
    dizer(
      `${app} ${vez}/${vezes}: ${linhas.length} medições em ${((Date.now() - inicio) / 1000).toFixed(0)} s`,
    );
    matar(janela);
    if (servidor) matar(servidor);
    await dorme(700);
  }
function n1(x) {
  return Math.round(x * 10) / 10;
}
process.exit(0);
