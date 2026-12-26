import { createRoot } from 'react-dom/client'
import 'prosemirror-view/style/prosemirror.css'
import 'prosemirror-gapcursor/style/gapcursor.css'
import './estilo.css'
import './visual.css'
import { App } from './App'
import { carregar } from './acervo'
import { excalidraw } from './tinta'
import * as acervo from './acervo'
import * as vivas from './vivas'
import * as som from './som'
import { foco, paginas } from './pagina'
import { mao } from './loja'
import { menus } from './menus'

// Para examinar o protótipo pelo console do navegador.
Object.assign(window, { notas: { acervo, vivas, som, foco, paginas, mao, menus } })

const raiz = createRoot(document.getElementById('raiz')!)
carregar().then(() => { raiz.render(<App />); void excalidraw() }, (e) => {
  console.error(e)
  raiz.render(<p className="sem-servidor">Não foi possível ler as notas. Confira se o servidor do protótipo está aberto e recarregue a página.</p>)
})
