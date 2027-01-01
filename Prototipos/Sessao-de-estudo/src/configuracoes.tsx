// A janela de configurações: seções à esquerda, uma opção por linha à direita.
import { lembrar } from "./lembrancas";
import { useAoMudar } from "./ganchos";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { avisarUsuario } from "./acoes";
import {
  ajustarEstudo,
  estudos,
  normalizar,
  salvarParaFechar,
  useEstudo,
} from "./acervo";
import { alternarParte, estaVisivel, BARRAS, type Parte } from "./barras";
import { CORES_DE_PASTA } from "./cores";
import { Icone } from "./icones";
import { chaveDe, idioma, IDIOMAS, t, type Idioma } from "./idiomas";
import {
  aparencia,
  mudarZoom,
  escolherModo,
  PALETAS,
  preferencias,
  mudarPreferencias,
  type Modo,
  type Preferencias,
} from "./preferencias";
import { menus, type Secao } from "./menus";
import { comandos } from "./comandos";
import { alternarRecurso, ligado, RECURSOS } from "./recursos";
import {
  combinacao,
  atalhoEmEdicao,
  idDoComando,
  PADROES,
  teclaDe,
  trocarAtalho,
} from "./atalhos";
import { som } from "./som";
import { foco, LARGURA_DA_PAGINA_LARGA, MENOR_TEXTO, TEXTO } from "./pagina";

const SECOES: [Secao, string, string][] = [
  ["geral", t("Geral"), "ajustes"],
  ["aparencia", t("Aparência"), "paleta"],
  ["barras", t("Interface"), "monitor"],
  ["editor", t("Editor"), "caneta"],
  ["recursos", t("Recursos"), "plugue"],
  ["atalhos", t("Atalhos de teclado"), "teclado"],
];
const ATALHOS: [string, [string, string][]][] = [
  [
    t("Notas"),
    [
      ["Ctrl+N", t("Nova nota")],
      ["Ctrl+Shift+N", t("Nota rápida")],
      ["Ctrl+Shift+F", t("Buscar nas notas")],
      ["Ctrl+K", t("Buscar notas e comandos")],
      ["Ctrl+F", t("Localizar na nota")],
      ["Ctrl+H", t("Localizar e substituir")],
      [t("Alt+Enter ou Alt+clique em link"), t("Pré-visualizar a nota")],
      [t("Ctrl+clique na lista"), t("Abrir ao lado")],
      [t("Shift+clique ou Alt+clique na lista"), t("Selecionar várias")],
      [t("Botão do meio na lista"), t("Abrir em nova aba")],
      [t("F2 na lista"), t("Renomear")],
      [t("Delete na lista"), t("Excluir")],
      ["Ctrl+P", t("Imprimir ou salvar em PDF")],
    ],
  ],
  [
    t("Janela"),
    [
      ["Ctrl+T", t("Nova aba")],
      ["Ctrl+W", t("Fechar aba")],
      ["Ctrl+Shift+T", t("Reabrir aba fechada")],
      [t("Ctrl+Tab e Ctrl+Shift+Tab"), t("Próxima aba e aba anterior")],
      [t("Ctrl+1 a Ctrl+9"), t("Ir para a aba")],
      [t("Alt+← e Alt+→"), t("Voltar e avançar")],
      [t("Alt+PageUp e Alt+PageDown"), t("Nota anterior e próxima da pasta")],
      [t("Alt+1 a Alt+9"), t("Ir para o espaço")],
      ["Ctrl+\\", t("Barra lateral")],
      ["Alt+P", t("Painel direito")],
      ["Alt+F", t("Modo foco")],
      ["F11", t("Tela cheia")],
      [t("Ctrl+= e Ctrl+−"), t("Aumentar e diminuir zoom")],
      ["Ctrl+0", t("Restaurar zoom")],
      ["Ctrl+,", t("Configurações")],
      ["Ctrl+/", t("Atalhos de teclado")],
    ],
  ],
  [
    t("Texto"),
    [
      ["/", t("Inserir")],
      ["[[", t("Link para nota")],
      [t("[[nota#"), t("Título ou trecho de uma nota")],
      ["![[", t("Incorporar nota")],
      ["Ctrl+B, Ctrl+I, Ctrl+E", t("Negrito, itálico, código")],
      ["Ctrl+Shift+H", t("Realce")],
      ["Ctrl+Shift+X", t("Tachado")],
      ["Ctrl+Shift+K", t("Link da web")],
      [t("Ctrl+Alt+1, 2 ou 3"), t("Título 1, 2 e 3")],
      ["Ctrl+Enter", t("Marcar tarefa ou recolher título")],
      [t(">> e espaço"), t("Bloco recolhível")],
      [t("Alt+↑ e Alt+↓"), t("Mover o bloco")],
      [t("Ctrl+Z e Ctrl+Shift+Z"), t("Desfazer e refazer")],
      ["Ctrl+Shift+V", t("Colar sem formatação")],
      [t("Shift+botão direito"), t("Menu do sistema")],
    ],
  ],
  [
    t("Desenho"),
    [
      ["Alt+C", t("Caneta")],
      ["Alt+M", t("Marca-texto")],
      ["Alt+S", t("Seta")],
      ["Alt+X", t("Caixa de texto")],
      ["Alt+B", t("Borracha")],
      [t("Alt+arrastar"), t("Desenhar sem trocar de ferramenta")],
      [t("Esc ou digitar"), t("Voltar para o texto")],
    ],
  ],
  [
    t("Áudio"),
    [
      ["Alt+G", t("Iniciar ou parar a gravação")],
      ["Alt+T", t("Reproduzir ou pausar")],
      ["Alt+R", t("Voltar 3 segundos")],
      ["Alt+A", t("Próxima gravação da nota")],
      ["Ctrl+J", t("Marcar o tempo do áudio na seleção")],
      [t("Arrastar na onda"), t("Repetir o trecho")],
    ],
  ],
];

/** O que se busca nas configurações, já sem acentos. Vazio, aparece tudo. */
const Procura = createContext("");
const combinaComBusca = (q: string, ...onde: (string | undefined)[]) => {
  // O nome do programa não conta, ou buscar "nota" traria quase tudo.
  const tudo = normalizar(
    onde.join(" ").replace(/\b([Oo]|[DdNn]o) Notas\b/g, "$1"),
  );
  return q.split(/\s+/).every((p) => tudo.includes(p));
};
/** Um grupo com título. Quando a busca acha o título, o grupo aparece inteiro. */
function Grupo({
  titulo,
  outros,
  nivel: H = "h3",
  children,
}: {
  titulo: string;
  outros?: string;
  nivel?: "h2" | "h3";
  children: ReactNode;
}) {
  const q = useContext(Procura);
  return (
    <section>
      <H>{titulo}</H>
      <Procura.Provider
        value={
          q && combinaComBusca(q, titulo, chaveDe(titulo), outros) ? "" : q
        }
      >
        {children}
      </Procura.Provider>
    </section>
  );
}
function Linha({
  nome,
  texto,
  outros,
  emPe,
  children,
}: {
  nome: string;
  texto?: string;
  /** Outras palavras pelas quais se procura. */ outros?: string;
  emPe?: boolean;
  children: ReactNode;
}) {
  const q = useContext(Procura);
  if (q && !combinaComBusca(q, nome, chaveDe(nome), texto, outros)) return null;
  if (emPe)
    return (
      <div className="ajuste em-pe">
        <strong>{nome}</strong>
        {children}
      </div>
    );
  return (
    <div className="ajuste">
      <div>
        <strong>{nome}</strong>
        {texto && <small>{texto}</small>}
      </div>
      <div className="controle">{children}</div>
    </div>
  );
}
type Chave<T> = {
  [K in keyof Preferencias]: Preferencias[K] extends T ? K : never;
}[keyof Preferencias];
function OpcaoLigaDesliga({
  qual,
  nome,
  texto,
}: {
  qual: Chave<boolean>;
  nome: string;
  texto?: string;
}) {
  const valor = preferencias.useEstado()[qual];
  return (
    <Linha nome={nome} texto={texto}>
      <button
        type="button"
        role="switch"
        className="interruptor"
        aria-checked={valor}
        aria-label={nome}
        onClick={() => mudarPreferencias({ [qual]: !valor })}
      />
    </Linha>
  );
}
function OpcaoDeEscolha<
  K extends "ordem" | "aoClicar" | "notaNova" | "aoAbrir" | "localDaNota",
>({
  qual,
  nome,
  texto,
  opcoes,
}: {
  qual: K;
  nome: string;
  texto?: string;
  opcoes: [Preferencias[K], string][];
}) {
  const valor = preferencias.useEstado()[qual];
  return (
    <Linha nome={nome} texto={texto}>
      <span className="selecionar">
        <select
          aria-label={nome}
          value={valor}
          onChange={(e) =>
            mudarPreferencias({
              [qual]: e.target.value,
            } as Partial<Preferencias>)
          }
        >
          {opcoes.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <Icone nome="baixo" tamanho={14} />
      </span>
    </Linha>
  );
}

/** Os nomes ficam prontos ao abrir, então trocar de idioma recarrega a página depois de salvar. */
async function trocarIdioma(novo: Idioma) {
  if (som.ler().gravando)
    return avisarUsuario(t("Pare a gravação antes de trocar o idioma."));
  if (!(await salvarParaFechar().catch(() => false)))
    return avisarUsuario(t("Não foi possível salvar as últimas alterações."));
  lembrar("notas:idioma", novo);
  sessionStorage.setItem("notas:reabrir", "configuracoes");
  const url = new URL(location.href);
  url.searchParams.delete("idioma");
  location.replace(url);
}
function Geral() {
  return (
    <>
      <Linha
        nome={t("Idioma")}
        outros={t("lingua ingles portugues")}
        texto={t("O Notas salva e recarrega para trocar.")}
      >
        <span className="selecionar">
          <select
            aria-label={t("Idioma")}
            value={idioma}
            onChange={(e) => void trocarIdioma(e.target.value as Idioma)}
          >
            {IDIOMAS.map(([v, n]) => (
              <option key={v} value={v} lang={v}>
                {n}
              </option>
            ))}
          </select>
          <Icone nome="baixo" tamanho={14} />
        </span>
      </Linha>
      <OpcaoDeEscolha
        qual="aoAbrir"
        nome={t("Ao abrir o Notas")}
        opcoes={[
          ["ultima", t("Continuar de onde parei")],
          ["inicio", t("Abrir a página inicial")],
        ]}
      />
      <OpcaoLigaDesliga
        qual="ondeParou"
        nome={t("Marcador da última edição")}
        texto={t(
          "Barra amarela no último trecho editado, na lista e na margem da nota.",
        )}
      />
      <OpcaoDeEscolha
        qual="aoClicar"
        nome={t("Ao clicar numa nota da lista")}
        opcoes={[
          ["aqui", t("Abrir na aba atual")],
          ["aba", t("Abrir em nova aba")],
        ]}
      />
      <OpcaoDeEscolha
        qual="notaNova"
        nome={t("Nova nota")}
        opcoes={[
          ["lado", t("Abrir ao lado")],
          ["aqui", t("Abrir na aba atual")],
          ["aba", t("Abrir em nova aba")],
        ]}
      />
      <OpcaoDeEscolha
        qual="localDaNota"
        nome={t("Pasta para novas notas")}
        opcoes={[
          ["junto", t("Mesma pasta da nota aberta")],
          ["raiz", t("Sem pasta")],
        ]}
      />
      <OpcaoDeEscolha
        qual="ordem"
        nome={t("Ordenar notas por")}
        opcoes={[
          ["nome", t("Nome")],
          ["alterada", t("Última alteração")],
          ["criada", t("Data de criação")],
        ]}
      />
    </>
  );
}
/** As fontes instaladas não mudam enquanto o Notas está aberto. */
let fontesInstaladas: Promise<{ todas: string[]; codigo: string[] }> | null =
  null;
const pedirFontes = () =>
  (fontesInstaladas ??= fetch("/api/fontes")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("fontes"))))
    .catch(() => {
      fontesInstaladas = null;
      return { todas: [], codigo: [] };
    }));
function Fontes() {
  const q = useContext(Procura),
    p = preferencias.useEstado(),
    [lista, setLista] = useState<{ todas: string[]; codigo: string[] }>({
      todas: [],
      codigo: [],
    });
  useEffect(() => {
    let vale = true;
    void pedirFontes().then((l) => {
      if (vale) setLista(l);
    });
    return () => {
      vale = false;
    };
  }, []);
  const fonte = (
    qual: "fonteDaNota" | "fonteDaInterface" | "fonteDoCodigo",
    nome: string,
    opcoes: string[],
    texto?: string,
  ) => (
    <Linha nome={nome} texto={texto}>
      <span className="selecionar de-fonte">
        <select
          aria-label={nome}
          value={p[qual]}
          onChange={(e) => mudarPreferencias({ [qual]: e.target.value })}
        >
          <option value="">{t("Padrão")}</option>
          {p[qual] && !opcoes.includes(p[qual]) && (
            <option value={p[qual]}>{p[qual]}</option>
          )}
          {opcoes.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <Icone nome="baixo" tamanho={14} />
      </span>
    </Linha>
  );
  return (
    <Grupo titulo={t("Fonte")} outros={t("letra tipografia")}>
      {fonte(
        "fonteDaNota",
        t("Fonte das notas"),
        lista.todas,
        t("Desenhos feitos sobre o texto podem sair do lugar."),
      )}
      {(!q || combinaComBusca(q, t("Fonte das notas"))) && (
        <div className="amostra-da-fonte" aria-hidden="true">
          <b>{t("Ação e reação")}</b>
          <p>
            {t("À noite, o maestro pôs o violão no chão: 440 Hz,")}{" "}
            <strong>{t("negrito")}</strong>, <em>{t("itálico")}</em> {t("e")}{" "}
            <code>{t("const lá = 440")}</code>.
          </p>
        </div>
      )}
      {fonte("fonteDaInterface", t("Fonte da interface"), lista.todas)}
      {fonte("fonteDoCodigo", t("Fonte do código"), lista.codigo)}
    </Grupo>
  );
}
function Partes({
  titulo,
  partes,
  parada,
}: {
  titulo: string;
  partes: Parte[];
  parada: boolean;
}) {
  const p = preferencias.useEstado(),
    q = useContext(Procura),
    visiveis = partes.filter(
      ([, nome]) => !q || combinaComBusca(q, nome, chaveDe(nome)),
    );
  if (!visiveis.length) return null;
  return (
    <div className="partes" role="group" aria-label={titulo}>
      {visiveis.map(([id, nome, icone]) => (
        <button
          key={id}
          type="button"
          role="checkbox"
          aria-checked={estaVisivel(id, p)}
          disabled={parada}
          onClick={() => alternarParte(id)}
        >
          <Icone nome={icone} tamanho={17} />
          {nome}
          <Icone
            nome={estaVisivel(id, p) ? "olho" : "olhoFechado"}
            tamanho={16}
          />
        </button>
      ))}
    </div>
  );
}
function Barras() {
  const p = preferencias.useEstado();
  return (
    <>
      {BARRAS.map(([lugar, titulo, partes]) => (
        <Grupo key={lugar} titulo={titulo} outros={t("barras")}>
          {lugar === "ferramentas" && (
            <OpcaoLigaDesliga qual="ferramentas" nome={t("Mostrar a barra")} />
          )}
          <Partes
            titulo={titulo}
            partes={partes}
            parada={lugar === "ferramentas" && !p.ferramentas}
          />
        </Grupo>
      ))}
    </>
  );
}
function Editor() {
  const { zoom, larguraDoTexto, alturaDaLinha } = preferencias.useEstado();
  return (
    <>
      <Linha
        nome={t("Zoom")}
        outros={t("zoom fonte letra")}
        texto={t(
          "Aumenta texto, desenhos e áudios juntos. Ctrl+= e Ctrl+−, ou Ctrl e a roda do mouse.",
        )}
      >
        <div className="passos">
          <button
            type="button"
            aria-label={t("Diminuir")}
            onClick={() => mudarZoom(-1)}
          >
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label={t("Aumentar")}
            onClick={() => mudarZoom(1)}
          >
            +
          </button>
        </div>
      </Linha>
      <Linha
        nome={t("Largura do texto")}
        outros={t("coluna margem linha")}
        texto={t(
          "Vale para todas as notas. Desenhos feitos sobre o texto podem sair do lugar.",
        )}
      >
        <div className="deslizante">
          {larguraDoTexto !== TEXTO && (
            <button
              type="button"
              onClick={() => mudarPreferencias({ larguraDoTexto: TEXTO })}
            >
              {t("Restaurar")}
            </button>
          )}
          <input
            type="range"
            aria-label={t("Largura do texto")}
            min={MENOR_TEXTO}
            max={LARGURA_DA_PAGINA_LARGA}
            step={4}
            value={larguraDoTexto}
            onChange={(e) =>
              mudarPreferencias({ larguraDoTexto: Number(e.target.value) })
            }
          />
          <span>{Math.round((larguraDoTexto / TEXTO) * 100)}%</span>
        </div>
      </Linha>
      <Linha
        nome={t("Espaçamento entre linhas")}
        outros={t("espaco entre linhas")}
      >
        <div className="deslizante">
          {alturaDaLinha !== 1 && (
            <button
              type="button"
              onClick={() => mudarPreferencias({ alturaDaLinha: 1 })}
            >
              {t("Restaurar")}
            </button>
          )}
          <input
            type="range"
            aria-label={t("Espaçamento entre linhas")}
            min={0.8}
            max={1.4}
            step={0.05}
            value={alturaDaLinha}
            onChange={(e) =>
              mudarPreferencias({ alturaDaLinha: Number(e.target.value) })
            }
          />
          <span>{Math.round(alturaDaLinha * 100)}%</span>
        </div>
      </Linha>
      <OpcaoLigaDesliga
        qual="tipografia"
        nome={t("Pontuação inteligente")}
        texto={t(
          "Troca ... por …, -- por —, -> por → e deixa as aspas curvas.",
        )}
      />
      <OpcaoLigaDesliga
        qual="barrinha"
        nome={t("Barra de formatação")}
        texto={t(
          "Aparece ao selecionar um texto. O botão direito mostra as mesmas opções.",
        )}
      />
      <OpcaoLigaDesliga
        qual="marcarTempo"
        nome={t("Marcar o tempo do áudio ao digitar")}
        texto={t(
          "O que se escreve enquanto um áudio toca ou grava fica ligado àquele segundo.",
        )}
      />
    </>
  );
}
const MODOS: [Modo, string][] = [
  ["claro", t("Claro")],
  ["escuro", t("Escuro")],
  ["sistema", t("Sistema")],
];
function Aparencia() {
  const { modo, tema } = aparencia.useEstado(),
    geral = preferencias.useEstado(),
    e = useEstudo(),
    so = e.tema !== undefined || e.cor !== undefined;
  const paleta = e.tema ?? geral.paleta,
    destaque = e.cor ?? geral.destaque;
  // O que se escolhe vale para onde já vale o que está na tela.
  const porTema = (id: string) =>
      so
        ? ajustarEstudo(e.id, { tema: id })
        : mudarPreferencias({ paleta: id }),
    porCor = (c: number) =>
      so
        ? ajustarEstudo(e.id, { cor: c < 0 ? undefined : c })
        : mudarPreferencias({ destaque: c });
  return (
    <>
      <Linha nome={t("Modo")} outros={t("tema claro escuro sistema")}>
        <div className="segmentos" role="radiogroup" aria-label={t("Modo")}>
          {MODOS.map(([m, nome]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={modo === m}
              onClick={() => escolherModo(m)}
            >
              {nome}
            </button>
          ))}
        </div>
      </Linha>
      {estudos.length > 1 && (
        <Linha
          nome={t("Tema e cor de")}
          texto={t("Um espaço pode ter tema e cor diferentes dos outros.")}
        >
          <div
            className="segmentos"
            role="radiogroup"
            aria-label={t("Tema e cor de")}
          >
            <button
              type="button"
              role="radio"
              aria-checked={!so}
              onClick={() =>
                ajustarEstudo(e.id, { tema: undefined, cor: undefined })
              }
            >
              {t("Todos os espaços")}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={so}
              onClick={() => {
                if (!so) ajustarEstudo(e.id, { tema: geral.paleta });
              }}
            >
              {t("Só {0}", e.nome)}
            </button>
          </div>
        </Linha>
      )}
      <Linha
        nome={t("Tema")}
        outros={t("paleta cores {0}", PALETAS.map(([, n]) => n).join(" "))}
        emPe
      >
        <div className="temas" role="radiogroup" aria-label={t("Tema")}>
          {PALETAS.map(([id, nome]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={paleta === id}
              onClick={() => porTema(id)}
            >
              <span
                className="previa"
                data-paleta={id}
                data-tema={tema}
                data-pasta=""
                aria-hidden="true"
              >
                <span className="previa-lateral">
                  {[0, 3, 5, 6].map((c) => (
                    <i key={c} data-pasta={c} className="amostra" />
                  ))}
                </span>
                <span className="previa-nota">
                  <b />
                  <i />
                  <i />
                  <em />
                  <i />
                </span>
              </span>
              <span>{nome}</span>
            </button>
          ))}
        </div>
      </Linha>
      <Linha
        nome={t("Cor de destaque")}
        texto={t("Usada onde a nota não tem pasta.")}
      >
        <div
          className="amostras"
          role="radiogroup"
          aria-label={t("Cor de destaque")}
        >
          <button
            type="button"
            role="radio"
            className="do-tema"
            aria-checked={destaque < 0}
            onClick={() => porCor(-1)}
          >
            {t("Cor do tema")}
          </button>
          {CORES_DE_PASTA.map((nome, c) => (
            <button
              key={nome}
              type="button"
              role="radio"
              className="amostra"
              data-pasta={c}
              aria-label={nome}
              title={nome}
              aria-checked={destaque === c}
              onClick={() => porCor(c)}
            />
          ))}
        </div>
      </Linha>
      <OpcaoLigaDesliga
        qual="coresDasPastas"
        nome={t("Cores das pastas")}
        texto={t(
          "A janela usa a cor da pasta da nota aberta. Desligado, tudo usa a cor de destaque.",
        )}
      />
      <Fontes />
      <CssProprio />
    </>
  );
}
function CssProprio() {
  const { css } = preferencias.useEstado();
  return (
    <Linha
      nome={t("CSS personalizado")}
      outros={t("estilo snippet personalizar")}
      emPe
    >
      <textarea
        className="css-proprio"
        rows={6}
        value={css}
        placeholder=".ProseMirror h2 { color: var(--pasta) }"
        aria-label={t("CSS personalizado")}
        spellCheck={false}
        onChange={(e) => mudarPreferencias({ css: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === "Tab" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.setRangeText(
              "  ",
              e.currentTarget.selectionStart,
              e.currentTarget.selectionEnd,
              "end",
            );
            mudarPreferencias({ css: e.currentTarget.value });
          }
        }}
      />
    </Linha>
  );
}
function Recursos() {
  const p = preferencias.useEstado();
  return (
    <>
      {RECURSOS.map(([id, nome, texto, , outros]) => (
        <Linha key={id} nome={nome} texto={texto} outros={outros}>
          <button
            type="button"
            role="switch"
            className="interruptor"
            aria-checked={ligado(id, p)}
            aria-label={nome}
            onClick={() => alternarRecurso(id)}
          />
        </Linha>
      ))}
    </>
  );
}
/** Clicar espera a próxima combinação. Apagar deixa o comando sem atalho. */
function CampoDeAtalho({ id, nome }: { id: string; nome: string }) {
  const { atalhos } = preferencias.useEstado(),
    agora = atalhoEmEdicao.useEstado().id === id,
    tecla = teclaDe(id, atalhos),
    mudada = atalhos[id] !== undefined;
  const definirAtalho = (combo: string) => {
    atalhoEmEdicao.mudar({ id: null });
    const { erro, perdeu } = trocarAtalho(id, combo);
    if (erro) avisarUsuario(erro);
    else if (perdeu)
      avisarUsuario(t("{0} foi removido do comando que o usava.", combo));
  };
  return (
    <>
      {mudada && !agora && (
        <button
          type="button"
          className="restaurar"
          aria-label={t("Restaurar o atalho de “{0}”", nome)}
          title={t("Restaurar")}
          onClick={() => {
            const { [id]: _, ...resto } = preferencias.ler().atalhos;
            mudarPreferencias({ atalhos: resto });
          }}
        >
          <Icone nome="desfazer" tamanho={14} />
        </button>
      )}
      <button
        type="button"
        className={`combinacao${tecla ? "" : " sem"}`}
        aria-pressed={agora}
        aria-label={t("Atalho de “{0}”: {1}", nome, tecla || t("nenhum"))}
        onClick={() => atalhoEmEdicao.mudar({ id: agora ? null : id })}
        onBlur={() => {
          if (agora) atalhoEmEdicao.mudar({ id: null });
        }}
        onKeyDown={(e) => {
          if (!agora) return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") return atalhoEmEdicao.mudar({ id: null });
          if (
            (e.key === "Backspace" || e.key === "Delete") &&
            !e.ctrlKey &&
            !e.altKey
          )
            return definirAtalho("");
          const c = combinacao(e.nativeEvent);
          if (c) definirAtalho(c);
        }}
      >
        {agora
          ? t("Aperte as teclas…")
          : tecla || <Icone nome="arquivo" tamanho={14} />}
      </button>
    </>
  );
}
function Atalhos() {
  const geral = useContext(Procura),
    [filtro, setFiltro] = useState(""),
    q = geral || normalizar(filtro.trim()),
    { atalhos } = preferencias.useEstado();
  const recursoLigado = ([x]: [string, string]) =>
    x !== "Ctrl+Shift+N" || ligado("captura");
  const grupos = ATALHOS.map(
    ([nome, l]) =>
      [
        nome,
        l.filter(
          (x) =>
            recursoLigado(x) &&
            (!q ||
              combinaComBusca(
                q,
                x[0],
                teclaDe(x[0], atalhos),
                x[1],
                chaveDe(x[1]),
              )),
        ),
      ] as const,
  ).filter(([, l]) => l.length);
  // O que só o Ctrl+K alcança também pode ganhar uma combinação.
  const outros = comandos().filter(
    (c) =>
      !c.dica &&
      !c.raro &&
      (!q ||
        combinaComBusca(
          q,
          c.nome,
          chaveDe(c.nome),
          c.outros,
          teclaDe(idDoComando(c), atalhos),
        )),
  );
  return (
    <>
      {!geral && (
        <label className="filtrar-atalhos">
          <Icone nome="buscar" tamanho={16} />
          <input
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder={t("Filtrar")}
            aria-label={t("Filtrar atalhos")}
            spellCheck={false}
          />
        </label>
      )}
      {grupos.map(([nome, l]) => (
        <section key={nome}>
          <h3>{nome}</h3>
          <dl>
            {l.map(([x, o]) => (
              <div key={x}>
                <dt>{o}</dt>
                <dd>
                  {PADROES.has(x) ? <CampoDeAtalho id={x} nome={o} /> : x}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      {!!outros.length && (
        <section>
          <h3>{t("Outros comandos")}</h3>
          <dl>
            {outros.map((c) => (
              <div key={idDoComando(c)}>
                <dt>{c.nome}</dt>
                <dd>
                  <CampoDeAtalho id={idDoComando(c)} nome={c.nome} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {!grupos.length && !outros.length && !geral && (
        <p className="nada">{t("Nenhum atalho com “{0}”.", filtro.trim())}</p>
      )}
    </>
  );
}

const TELAS: Record<Secao, () => ReactNode> = {
  geral: Geral,
  aparencia: Aparencia,
  barras: Barras,
  editor: Editor,
  recursos: Recursos,
  atalhos: Atalhos,
};
export function Configuracoes() {
  const { config } = menus.useEstado(),
    campo = useRef<HTMLInputElement>(null),
    corpo = useRef<HTMLDivElement>(null),
    aberta = !!config;
  const [busca, setBusca] = useState(""),
    [nada, setNada] = useState(false),
    q = normalizar(busca.trim());
  useEffect(() => {
    if (aberta) campo.current?.focus();
  }, [aberta]);
  useAoMudar(config, () => setBusca(""));
  useEffect(() => {
    corpo.current?.scrollTo(0, 0);
  }, [config, q]);
  useLayoutEffect(() => {
    setNada(!!q && !corpo.current?.querySelector(".ajuste, .partes, dl"));
  }, [q, config]);
  if (!config) return null;
  const fechar = () => {
    menus.mudar({ config: null });
    const { editor } = foco.ler();
    if (editor && !editor.vista.isDestroyed) editor.vista.focus();
  };
  const Tela = TELAS[config];
  return (
    <div
      className="cortina"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
    >
      <div
        className="configuracoes"
        data-pasta=""
        role="dialog"
        aria-label={t("Configurações")}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            if (busca) {
              setBusca("");
              campo.current?.focus();
            } else fechar();
          }
        }}
      >
        <nav aria-label={t("Seções")}>
          <label className="filtrar-atalhos">
            <Icone nome="buscar" tamanho={16} />
            <input
              ref={campo}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={t("Buscar configurações")}
              aria-label={t("Buscar configurações")}
              spellCheck={false}
            />
          </label>
          <h2>{t("Opções")}</h2>
          {SECOES.map(([id, nome, icone]) => (
            <button
              key={id}
              type="button"
              aria-current={!q && config === id}
              onClick={() => {
                setBusca("");
                menus.mudar({ config: id });
              }}
            >
              <Icone nome={icone} tamanho={18} />
              {nome}
            </button>
          ))}
        </nav>
        <div className={`secao${q ? " encontradas" : ""}`} ref={corpo}>
          {q ? (
            <Procura.Provider value={q}>
              {SECOES.map(([id, nome]) => {
                const T = TELAS[id];
                return (
                  <Grupo key={id} titulo={nome} nivel="h2">
                    <T />
                  </Grupo>
                );
              })}
              {nada && (
                <p className="nada">
                  {t("Nenhuma configuração com “{0}”.", busca.trim())}
                </p>
              )}
            </Procura.Provider>
          ) : (
            <>
              <h2>{SECOES.find(([id]) => id === config)![1]}</h2>
              <Tela />
            </>
          )}
        </div>
        <button
          type="button"
          className="fechar-dialogo"
          aria-label={t("Fechar")}
          title={t("Fechar (Esc)")}
          onClick={fechar}
        >
          <Icone nome="fechar" tamanho={17} />
        </button>
      </div>
    </div>
  );
}
