import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { servidorDeDados } from "./servidor.ts";

const porta = Number(process.env.NOTAS_PORTA) || 5190;
export default defineConfig({
  plugins: [react(), servidorDeDados()],
  server: {
    host: "127.0.0.1",
    port: porta,
    strictPort: true,
    cors: false,
    watch: { ignored: ["**/dados/**"] },
  },
  preview: {
    host: "127.0.0.1",
    port: porta,
    strictPort: true,
    cors: false,
  },
  build: { chunkSizeWarningLimit: 6000 },
  // O que só se lê quando uma nota precisa também é preparado antes. Senão, o primeiro uso recarregaria a página.
  optimizeDeps: {
    include: [
      "@excalidraw/excalidraw",
      "react-dom/client",
      "katex",
      "mermaid",
      "d3-force",
    ],
  },
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
});
