import { t } from "./idiomas";
import { createRoot } from "react-dom/client";
import "prosemirror-view/style/prosemirror.css";
import "prosemirror-gapcursor/style/gapcursor.css";
import "./estilo.css";
import "./visual.css";
import "./temas.css";
import { abrirInicio } from "./abas";
import * as exportar from "./exportar";
import { App } from "./App";
import { BotoesDaJanela, ligarJanela } from "./janela";
import { arrasteProprio } from "./arraste-proprio";
import { mostrarNaMao } from "./previa-do-arraste";
import { carregar } from "./acervo";
import { excalidraw } from "./desenho";
import * as acervo from "./acervo";
import * as vivas from "./documentos";
import * as som from "./som";
import * as pastas from "./pastas";
import * as juntar from "./mesclar";
import * as modelos from "./modelos";
import * as espacos from "./espacos";
import * as tabelas from "./tabelas";
import { TextSelection } from "prosemirror-state";
import { CellSelection, TableMap } from "prosemirror-tables";
import { foco, paginas } from "./pagina";
import { mao, preferencias } from "./preferencias";
import { menus } from "./menus";

// Para examinar o protótipo pelo console do navegador.
Object.assign(window, {
  notas: {
    acervo,
    vivas,
    som,
    foco,
    paginas,
    mao,
    menus,
    preferencias,
    juntar,
    exportar,
    pastas,
    modelos,
    espacos,
    tabelas,
    TextSelection,
    CellSelection,
    TableMap,
  },
});

arrasteProprio();
mostrarNaMao();
ligarJanela();
const raiz = createRoot(document.getElementById("raiz")!);
carregar().then(
  () => {
    if (preferencias.ler().aoAbrir === "inicio") abrirInicio();
    if (sessionStorage.getItem("notas:reabrir")) {
      sessionStorage.removeItem("notas:reabrir");
      menus.mudar({ config: "geral" });
    }
    raiz.render(<App />);
    void excalidraw();
  },
  (e) => {
    console.error(e);
    raiz.render(
      <>
        <div className="barra-solta">
          <BotoesDaJanela />
        </div>
        <p className="sem-servidor">
          {t(
            "Não foi possível ler as notas. Confira se o servidor do protótipo está aberto e recarregue a página.",
          )}
        </p>
      </>,
    );
  },
);
