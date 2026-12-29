// Usado por "npm run abrir". Se o protótipo já estiver no ar, mostra a página e termina bem.
// Se não estiver, termina com erro, e o comando segue para iniciar o Vite.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const porta = Number(process.env.NOTAS_PORTA) || 5190;
const endereco = `http://127.0.0.1:${porta}/`;

// Uma página aberta mantém uma conexão com o Vite. Abrir outra tiraria o estudo dela e pararia a gravação.
// Isto vem antes do pedido abaixo porque ele também abre uma conexão.
const local = `0100007F:${porta.toString(16).toUpperCase().padStart(4, "0")}`;
const temPagina = readFileSync("/proc/net/tcp", "utf8")
  .split("\n")
  .some((linha) => {
    const [, daqui, , estado] = linha.trim().split(/\s+/);
    return daqui === local && estado === "01";
  });

const noAr = await fetch(endereco, { signal: AbortSignal.timeout(2000) })
  .then((resposta) => resposta.text())
  .then((pagina) => pagina.includes("<title>Notas · protótipo</title>"))
  .catch(() => false);
if (!noAr) process.exit(1);

if (temPagina) {
  console.log(
    `\nO protótipo já está aberto no navegador. Se você fechou a aba, entre em ${endereco}\n`,
  );
} else {
  console.log(`\nO protótipo já estava no ar. Abrindo ${endereco}\n`);
  spawn("xdg-open", [endereco], { stdio: "ignore", detached: true })
    .on("error", () => {})
    .unref();
}
