import { t } from "./idiomas";
import { createRoot } from "react-dom/client";
import "prosemirror-view/style/prosemirror.css";
import "prosemirror-gapcursor/style/gapcursor.css";
import "./estilo.css";
import "./visual.css";
import "./temas.css";
import { abrirInicio } from "./abas";
import * as exportar from "./exportar";
import * as pdf from "./pdf";
import { App } from "./App";
import { avisoDaJanela, Barreira } from "./barreira";
import { BotoesDaJanela, ligarJanela } from "./janela";
import { ativarArrasteProprio } from "./arraste-proprio";
import { ativarPreviaDoArraste } from "./previa-do-arraste";
import { carregar } from "./acervo";
import { excalidraw } from "./desenho";
import * as acervo from "./acervo";
import * as documentos from "./documentos";
import * as som from "./som";
import { soltarNaJanela } from "./arquivos";
import * as pastas from "./pastas";
import * as extracao from "./extrair";
import * as mesclar from "./mesclar";
import * as modelos from "./modelos";
import * as espacos from "./espacos";
import * as tabelas from "./tabelas";
import { TextSelection } from "prosemirror-state";
import { CellSelection, TableMap } from "prosemirror-tables";
import { foco, paginas } from "./pagina";
import { ferramentaAtiva, preferencias } from "./preferencias";
import { menus } from "./menus";
import { rascunhoDaNotaRapida } from "./nota-rapida";

// Chamada pela janela própria, que recebe do sistema os arquivos soltos nela.
Object.assign(window, { __soltarArquivos: soltarNaJanela });

// Para examinar o protótipo pelo console do navegador.
Object.assign(window, {
  notas: {
    acervo,
    documentos,
    som,
    foco,
    paginas,
    ferramentaAtiva,
    menus,
    preferencias,
    mesclar,
    exportar,
    pdf,
    pastas,
    extracao,
    modelos,
    espacos,
    tabelas,
    TextSelection,
    CellSelection,
    TableMap,
  },
});

ativarArrasteProprio();
ativarPreviaDoArraste();
ligarJanela();
const raiz = createRoot(document.getElementById("raiz")!);
carregar().then(
  () => {
    if (preferencias.ler().aoAbrir === "inicio") abrirInicio();
    if (sessionStorage.getItem("notas:reabrir")) {
      sessionStorage.removeItem("notas:reabrir");
      menus.mudar({ config: "geral" });
    }
    raiz.render(
      <Barreira aviso={avisoDaJanela}>
        <App />
      </Barreira>,
    );
    // O que se escrevia na nota rápida quando o Notas parou.
    if (rascunhoDaNotaRapida()) menus.mudar({ captura: true });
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
          {t("Não foi possível ler as notas. Feche o Notas e abra de novo.")}
        </p>
      </>,
    );
  },
);
