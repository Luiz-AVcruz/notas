// Usado por "npm run abrir". Põe o servidor no ar, se precisar, e abre o Notas numa janela própria.
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const aqui = import.meta.dirname,
  janela =
    process.env.NOTAS_JANELA ??
    path.join(aqui, "../Ensaio-da-base/notas-ensaio");
const porta = Number(process.env.NOTAS_PORTA) || 5190,
  endereco = `http://127.0.0.1:${porta}/`;
const noAr = () =>
  fetch(endereco, { signal: AbortSignal.timeout(2000) })
    .then((r) => r.text())
    .then((t) => t.includes("<title>Notas · protótipo</title>"))
    .catch(() => false);

// Uma segunda janela tiraria a nota da primeira, e fechar a primeira derrubaria o servidor das duas.
const jaAberta = () =>
  readdirSync("/proc").find((pid) => {
    try {
      return (
        /^\d+$/.test(pid) &&
        readFileSync(`/proc/${pid}/environ`, "utf8")
          .split("\0")
          .includes(`NOTAS_URL=${endereco}`) &&
        readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0")[0] === janela
      );
    } catch {
      return false;
    }
  });
// No Wayland só o KWin pode trazer a janela de outro programa para a frente.
function mostrar(pid) {
  const nome = `notas-mostrar-${process.pid}`,
    arquivo = path.join(tmpdir(), `${nome}.js`);
  const kwin = (objeto, metodo, ...args) =>
    spawnSync(
      "gdbus",
      [
        "call",
        "--session",
        "--dest",
        "org.kde.KWin",
        "--object-path",
        objeto,
        "--method",
        metodo,
        ...args,
      ],
      { encoding: "utf8" },
    ).stdout ?? "";
  writeFileSync(
    arquivo,
    `const j = workspace.windowList().find((w) => w.pid === ${pid} && w.normalWindow); if (j) { j.minimized = false; workspace.activeWindow = j }`,
  );
  const id = /\d+/.exec(
    kwin("/Scripting", "org.kde.kwin.Scripting.loadScript", arquivo, nome),
  )?.[0];
  if (id) kwin(`/Scripting/Script${id}`, "org.kde.kwin.Script.run");
  kwin("/Scripting", "org.kde.kwin.Scripting.unloadScript", nome);
  rmSync(arquivo, { force: true });
}
// Aberto pelo menu não há terminal para ler o erro.
const avisar = (texto) => {
  console.error(texto);
  if (!process.stderr.isTTY)
    spawnSync("notify-send", ["--app-name=Notas", "Notas", texto]);
};

const aberta = jaAberta();
if (aberta) mostrar(aberta);
else if (!existsSync(janela)) {
  console.log(
    "A janela ainda não foi compilada (veja o README). Abrindo no navegador.",
  );
  spawn("npm", ["run", "abrir:navegador"], { cwd: aqui, stdio: "inherit" }).on(
    "exit",
    (c) => process.exit(c ?? 0),
  );
} else {
  let servidor;
  const parar = () => servidor?.kill("SIGTERM");
  process.on("exit", parar);
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.on(s, () => process.exit(0));
  if (!(await noAr())) {
    servidor = spawn(
      process.execPath,
      [path.join(aqui, "node_modules/vite/bin/vite.js")],
      { cwd: aqui, stdio: ["ignore", "ignore", "inherit"] },
    );
    servidor.on("exit", (c) => {
      avisar("O servidor do Notas parou.");
      process.exit(c ?? 1);
    });
    for (let i = 0; i < 100 && !(await noAr()); i++)
      await new Promise((r) => setTimeout(r, 100));
  }
  const j = spawn(janela, [], {
    env: { ...process.env, NOTAS_DE_USO: "1", NOTAS_URL: endereco },
    stdio: ["ignore", "ignore", "inherit"],
  });
  j.on("exit", (c) => {
    servidor?.removeAllListeners("exit");
    process.exit(c ?? 0);
  });
}
