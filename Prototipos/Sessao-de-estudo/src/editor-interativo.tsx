// O código de um bloco interativo, com o resultado ao lado. O que se escreve aqui volta para a página como um passo só.
import { useUltimo } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Transaction } from "prosemirror-state";
import { avisarUsuario } from "./acoes";
import { antesDeFechar, itens } from "./acervo";
import type { EditorVivo } from "./editor";
import { esquema } from "./esquema";
import {
  codigoDaResposta,
  jaTravou,
  liberarCodigo,
  Moldura,
  montarPedido,
  secaoEm,
  type Aviso,
} from "./interativo";
import { menus } from "./menus";
import { criarPassoConjunto, iniciarPasso } from "./documentos";

/** Põe um bloco novo onde está o cursor e já abre o código dele. */
export function inserirInterativo(
  ed: EditorVivo,
  preparar?: (tr: Transaction) => void,
) {
  const novo = esquema.nodes.interativo.create();
  ed.inserirBloco(novo, { preparar });
  // O bloco pode ter entrado em outra página, se era lá que o cursor esperava.
  let pos = -1;
  ed.vista.state.doc.descendants((no, p) => {
    if (no === novo) pos = p;
    return pos < 0;
  });
  if (pos >= 0) menus.mudar({ sugestao: null, quadro: { editor: ed, pos } });
}

const codigoDeExemplo = () => `<!doctype html>
<title>${t("Onda senoidal")}</title>
<style>
  canvas { width: 100%; height: 160px; display: block }
  .controles { display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: center; padding: 8px 0 }
  label { display: flex; gap: 8px; align-items: center }
</style>
<canvas id="tela"></canvas>
<div class="controles">
  <label>${t("Frequência")} <input id="frequencia" type="range" min="1" max="8" step="0.1" value="2"></label>
  <label>${t("Amplitude")} <input id="amplitude" type="range" min="0" max="1" step="0.01" value="0.8"></label>
  <button id="pausa">${t("Pausar")}</button>
</div>
<script>
  const tela = document.getElementById('tela'), g = tela.getContext('2d')
  const frequencia = document.getElementById('frequencia'), amplitude = document.getElementById('amplitude'), pausa = document.getElementById('pausa')
  let fase = 0, andando = true, antes = 0

  function desenhar(agora = 0) {
    const largura = tela.clientWidth, altura = tela.clientHeight, meio = altura / 2
    tela.width = largura * devicePixelRatio
    tela.height = altura * devicePixelRatio
    g.scale(devicePixelRatio, devicePixelRatio)
    if (andando) fase += Math.min(50, agora - antes) / 400
    antes = agora
    g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--destaque')
    g.lineWidth = 2.5
    g.beginPath()
    for (let x = 0; x <= largura; x++) {
      g.lineTo(x, meio - Math.sin((x / largura) * Math.PI * 2 * frequencia.value + fase) * amplitude.value * (meio - 6))
    }
    g.stroke()
    requestAnimationFrame(desenhar)
  }
  pausa.onclick = () => { andando = !andando; pausa.textContent = andando ? '${t("Pausar")}' : '${t("Continuar")}' }
  requestAnimationFrame(desenhar)
</script>
`;

export function EditorInterativo({
  editor,
  pos,
}: {
  editor: EditorVivo;
  pos: number;
}) {
  const [inicial] = useState(() =>
      String(editor.vista.state.doc.nodeAt(pos)?.attrs.codigo ?? ""),
    ),
    [codigo, setCodigo] = useState(inicial),
    [quero, setQuero] = useState(""),
    [comTexto, setComTexto] = useState(true);
  const [aviso, setAviso] = useState<Aviso | null>(null),
    /** O código que travou da última vez e espera uma ordem para rodar. */
    [parado, setParado] = useState(() => jaTravou(inicial)),
    palco = useRef<HTMLDivElement>(null),
    moldura = useRef<Moldura | null>(null),
    campo = useRef<HTMLTextAreaElement>(null),
    pedir = useRef<HTMLTextAreaElement>(null);
  const passo = useRef(criarPassoConjunto()),
    altura = useRef<number | null>(null),
    [secao] = useState(() => secaoEm(editor.vista.state.doc, pos)),
    nota = itens.get(editor.id)?.titulo || t("sem título");

  const guardar = (fim = false) => {
    if (editor.vista.isDestroyed) return;
    const no = editor.vista.state.doc.nodeAt(pos),
      { tr } = editor.vista.state;
    if (no?.type !== esquema.nodes.interativo) {
      if (fim)
        avisarUsuario(t("O lugar deste bloco não existe mais na página."));
      return;
    }
    if (no.attrs.codigo !== codigo) tr.setNodeAttribute(pos, "codigo", codigo);
    if (
      codigo !== inicial &&
      altura.current &&
      !no.attrs.fixa &&
      no.attrs.altura !== altura.current
    )
      tr.setNodeAttribute(pos, "altura", altura.current);
    if (tr.docChanged)
      passo.current(() =>
        editor.vista.dispatch(iniciarPasso(tr.setMeta("lugar", pos))),
      );
  };
  const agora = useUltimo(guardar);
  useLayoutEffect(() => {
    const sair = () => agora.current();
    addEventListener("beforeunload", sair, true);
    addEventListener("visibilitychange", sair, true);
    antesDeFechar.add(sair);
    return () => {
      antesDeFechar.delete(sair);
      removeEventListener("beforeunload", sair, true);
      removeEventListener("visibilitychange", sair, true);
      sair();
      moldura.current?.fechar();
    };
  }, [agora]);
  // O resultado e a cópia na página esperam uma pausa na digitação. Guarda antes de rodar, para um código que trave não levar o que foi escrito.
  useEffect(() => {
    const r = setTimeout(
      () => {
        agora.current();
        moldura.current?.fechar();
        moldura.current = null;
        altura.current = null;
        setAviso(null);
        const travou = jaTravou(codigo);
        setParado(travou);
        if (!codigo.trim() || !palco.current || travou) return;
        const m = (moldura.current = new Moldura({
          altura: (h) => {
            altura.current = h;
            m.el.style.height = `${h}px`;
          },
          aviso: setAviso,
          sair: () => campo.current?.focus(),
        }));
        palco.current.append(m.el);
        m.abrir(codigo);
      },
      codigo === inicial ? 0 : 700,
    );
    return () => clearTimeout(r);
  }, [codigo, inicial, agora, parado]);
  useEffect(() => {
    (inicial ? campo : pedir).current?.focus();
  }, [inicial]);

  const voltar = () => {
    guardar(true);
    menus.mudar({ quadro: null });
    if (!editor.vista.isDestroyed) editor.vista.focus();
  };
  const copiar = async () => {
    const texto = montarPedido({
      quero,
      nota,
      secao: comTexto ? secao.texto : "",
      codigo: codigo.trim(),
    });
    try {
      await navigator.clipboard.writeText(texto);
      avisarUsuario(
        t(
          "Prompt copiado. Cole numa LLM e traga a resposta para o campo do código.",
        ),
      );
    } catch {
      avisarUsuario(t("Não foi possível copiar o prompt."));
    }
  };
  /** Por aqui, Ctrl+Z do campo desfaz também o que foi colado ou posto de uma vez. */
  const escrever = (texto: string, tudo = false) => {
    const c = campo.current!;
    c.focus();
    if (tudo) c.select();
    if (!document.execCommand("insertText", false, texto)) {
      if (tudo) setCodigo(texto);
      else c.setRangeText(texto);
    }
  };
  return (
    <div
      className="quadro oficina"
      role="dialog"
      aria-label={t("Bloco interativo")}
      onKeyDown={(e) => {
        if (
          e.key === "Escape" ||
          (e.key === "Enter" && (e.ctrlKey || e.metaKey))
        ) {
          e.preventDefault();
          e.stopPropagation();
          voltar();
        }
      }}
    >
      <header>
        <h2>{t("Bloco interativo")}</h2>
        <button
          type="button"
          className="voltar"
          onClick={voltar}
          title={t("Esc ou Ctrl+Enter")}
        >
          {t("Voltar à nota")}
        </button>
      </header>
      <div className="oficina-codigo">
        <label htmlFor="oficina-pedido">
          {codigo.trim()
            ? t("O que você quer mudar?")
            : t("O que você quer entender?")}
        </label>
        <textarea
          id="oficina-pedido"
          ref={pedir}
          rows={3}
          value={quero}
          onChange={(e) => setQuero(e.target.value)}
        />
        <div className="oficina-pedido">
          {secao.texto && (
            <label>
              <input
                type="checkbox"
                checked={comTexto}
                onChange={(e) => setComTexto(e.target.checked)}
              />
              {secao.nome
                ? t("Incluir o texto de “{0}”", secao.nome)
                : t("Incluir o texto da nota")}
            </label>
          )}
          <button
            type="button"
            disabled={!quero.trim()}
            onClick={() => void copiar()}
          >
            {t("Copiar prompt")}
          </button>
        </div>
        <div className="oficina-titulo">
          <label htmlFor="oficina-campo">{t("Código")}</label>
          {!codigo.trim() && (
            <button
              type="button"
              onClick={() => escrever(codigoDeExemplo(), true)}
            >
              {t("Usar exemplo")}
            </button>
          )}
        </div>
        <textarea
          id="oficina-campo"
          ref={campo}
          className="codigo"
          value={codigo}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          wrap="off"
          placeholder={t("Cole a resposta da LLM ou escreva HTML")}
          onChange={(e) => setCodigo(e.target.value)}
          onPaste={(e) => {
            const limpo = codigoDaResposta(
              e.clipboardData.getData("text/plain"),
            );
            if (limpo) {
              e.preventDefault();
              escrever(limpo, true);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
              e.preventDefault();
              escrever("  ");
            }
          }}
        />
      </div>
      <div className="oficina-resultado">
        <div className="oficina-palco" ref={palco} />
        {parado && (
          <p className="aviso-do-bloco" role="status">
            {t(
              "O Notas fechou enquanto este bloco abria. Ele pode travar de novo.",
            )}{" "}
            <button
              type="button"
              onClick={() => {
                liberarCodigo(codigo);
                setParado(false);
              }}
            >
              {t("Abrir mesmo assim")}
            </button>
          </p>
        )}
        {aviso && (
          <p className="aviso-do-bloco" role="status">
            {aviso.texto}
          </p>
        )}
      </div>
    </div>
  );
}
