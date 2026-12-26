// Usado por "npm run abrir". Põe o servidor no ar, se precisar, e abre o Notas numa janela própria.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const aqui = import.meta.dirname, janela = process.env.NOTAS_JANELA ?? path.join(aqui, '../Ensaio-da-base/notas-ensaio')
const porta = Number(process.env.NOTAS_PORTA) || 5190, endereco = `http://127.0.0.1:${porta}/`
const noAr = () => fetch(endereco, { signal: AbortSignal.timeout(2000) }).then((r) => r.text()).then((t) => t.includes('<title>Notas · protótipo</title>')).catch(() => false)

if (!existsSync(janela)) {
  console.log('A janela ainda não foi compilada (veja o README). Abrindo no navegador.')
  spawn('npm', ['run', 'abrir:navegador'], { cwd: aqui, stdio: 'inherit' }).on('exit', (c) => process.exit(c ?? 0))
} else {
  let servidor
  const parar = () => servidor?.kill('SIGTERM')
  process.on('exit', parar)
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0))
  if (!(await noAr())) {
    servidor = spawn(process.execPath, [path.join(aqui, 'node_modules/vite/bin/vite.js')], { cwd: aqui, stdio: ['ignore', 'ignore', 'inherit'] })
    servidor.on('exit', (c) => { console.error('O servidor do Notas parou.'); process.exit(c ?? 1) })
    for (let i = 0; i < 100 && !(await noAr()); i++) await new Promise((r) => setTimeout(r, 100))
  }
  const j = spawn(janela, [], { env: { ...process.env, NOTAS_DE_USO: '1', NOTAS_URL: endereco }, stdio: ['ignore', 'ignore', 'inherit'] })
  j.on('exit', (c) => { servidor?.removeAllListeners('exit'); process.exit(c ?? 0) })
}
