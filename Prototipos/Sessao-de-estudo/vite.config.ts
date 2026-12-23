import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { servidorDeDados } from './servidor.ts'

const porta = Number(process.env.NOTAS_PORTA) || 5190
export default defineConfig({
  plugins: [react(), servidorDeDados()],
  server: { host: '127.0.0.1', port: porta, strictPort: true, watch: { ignored: ['**/dados/**'] } },
  preview: { host: '127.0.0.1', port: porta, strictPort: true },
  build: { chunkSizeWarningLimit: 6000 },
  optimizeDeps: { include: ['@excalidraw/excalidraw', 'react-dom/client'] },
  define: { 'process.env.IS_PREACT': JSON.stringify('false') },
})
