// Os controles do que toca: na barra de ferramentas, na barra de status quando a de ferramentas está recolhida e embaixo do vídeo no canto.
import { t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import { itens } from "./acervo";
import { comTecla } from "./atalhos";
import type { EditorVivo } from "./editor";
import { ligadosNaSelecao } from "./extensoes";
import { Icone } from "./icones";
import { mascaraDaOnda } from "./miniatura";
import { foco } from "./pagina";
import { acompanharArraste } from "./redimensionar";
import {
  alternar,
  alternarMudo,
  duracaoDe,
  formatarInstante,
  formatarTempo,
  instante,
  irAoInstante,
  mudarVelocidade,
  mudarVolume,
  ouvintesDoTempo,
  pararGravacao,
  posicao,
  recuar,
  som,
  tocarProximaGravacao,
  VELOCIDADES,
  volume,
} from "./som";

function useEditorVivo(): EditorVivo | null {
  const { editor } = foco.useEstado();
  return editor && !editor.vista.isDestroyed ? editor : null;
}

export function Recuar() {
  return (
    <button
      type="button"
      className="recuar"
      aria-label={t("Voltar 3 segundos")}
      title={comTecla(t("Voltar 3 segundos (Alt+R)"))}
      onClick={() => recuar(3)}
    >
      −3s
    </button>
  );
}
function Tocar({ audio, tamanho }: { audio: string; tamanho?: number }) {
  const { tocando } = som.useEstado(),
    nome = tocando ? t("Pausar") : t("Reproduzir");
  return (
    <button
      type="button"
      className="principal"
      aria-label={nome}
      title={`${nome} (Alt+T)`}
      onClick={() => alternar(audio)}
    >
      <Icone nome={tocando ? "pausar" : "tocar"} tamanho={tamanho} />
    </button>
  );
}
function Parar() {
  return (
    <button
      type="button"
      data-nome={t("Parar")}
      className="gravar ligado"
      aria-label={t("Parar gravação")}
      title={comTecla(t("Parar gravação (Alt+G)"))}
      onClick={pararGravacao}
    >
      <Icone nome="parar" />
    </button>
  );
}
export function Tempo({ audio }: { audio: string }) {
  const tempo = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const mover = () => {
      if (tempo.current)
        tempo.current.textContent = formatarTempo(posicao(audio));
    };
    mover();
    ouvintesDoTempo.add(mover);
    return () => {
      ouvintesDoTempo.delete(mover);
    };
  }, [audio]);
  return <span className="tempo" ref={tempo} />;
}
export function Trilho({ audio }: { audio: string }) {
  const { gravando } = som.useEstado(),
    trilho = useRef<HTMLDivElement>(null),
    ponto = useRef<HTMLDivElement>(null),
    item = itens.get(audio),
    video = item?.tipo === "video";
  useEffect(() => {
    const mover = () => {
      const d = duracaoDe(audio);
      if (ponto.current)
        ponto.current.style.width = som.ler().gravando
          ? "100%"
          : `${d ? Math.min(100, (posicao(audio) / d) * 100) : 0}%`;
    };
    mover();
    ouvintesDoTempo.add(mover);
    return () => {
      ouvintesDoTempo.delete(mover);
    };
  }, [audio, gravando]);
  const ir = (x: number) => {
    const r = trilho.current!.getBoundingClientRect();
    irAoInstante(
      audio,
      Math.max(0, Math.min(1, (x - r.left) / r.width)) * duracaoDe(audio),
    );
  };
  const baixar = (e: React.PointerEvent) => {
    if (gravando) return;
    e.preventDefault();
    ir(e.clientX);
    const mover = (m: PointerEvent) => ir(m.clientX),
      soltar = () => {
        removeEventListener("pointermove", mover);
        removeEventListener("pointerup", soltar);
      };
    addEventListener("pointermove", mover);
    addEventListener("pointerup", soltar);
  };
  const mascara =
    gravando || video ? undefined : mascaraDaOnda(item?.conteudo.picos, 96);
  return (
    <div
      className={`trilho${video ? " liso" : ""}`}
      ref={trilho}
      onPointerDown={baixar}
      title={item?.titulo}
    >
      <div style={{ maskImage: mascara, WebkitMaskImage: mascara }}>
        <div ref={ponto} />
      </div>
    </div>
  );
}
/** O botão silencia. A régua fica à vista na barra e, onde o espaço é pouco, aparece com o mouse em cima. */
export function Volume({ aberto = false }: { aberto?: boolean }) {
  const { valor } = volume.useEstado(),
    regua = useRef<HTMLDivElement>(null),
    nome = valor ? t("Silenciar") : t("Ativar o som");
  const ir = (x: number) => {
    const r = regua.current!.firstElementChild!.getBoundingClientRect();
    mudarVolume((x - r.left) / r.width);
  };
  const baixar = (e: React.PointerEvent) => {
    if (e.button) return;
    const { clientX } = e,
      caixa = regua.current!.parentElement!;
    ir(clientX);
    caixa.classList.add("puxando");
    acompanharArraste(
      e.nativeEvent,
      (dx) => ir(clientX + dx),
      () => caixa.classList.remove("puxando"),
    );
  };
  const tecla = (e: React.KeyboardEvent) => {
    const passo = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[
      e.key
    ];
    if (!passo || e.altKey || e.ctrlKey) return;
    e.preventDefault();
    e.stopPropagation();
    mudarVolume(valor + passo * 0.05);
  };
  return (
    <div
      className={`volume clicavel${aberto ? " aberto" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        tabIndex={aberto ? undefined : -1}
        aria-label={nome}
        title={nome}
        onClick={alternarMudo}
      >
        <Icone nome={valor ? "volume" : "mudo"} tamanho={18} />
      </button>
      <div
        className="regua"
        ref={regua}
        role="slider"
        tabIndex={aberto ? 0 : -1}
        aria-label={t("Volume")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(valor * 100)}
        title={t("Volume: {0}%", Math.round(valor * 100))}
        onPointerDown={baixar}
        onKeyDown={tecla}
      >
        <div>
          <div style={{ width: `${valor * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
/** Vale para o que tocar daqui em diante, seja áudio ou vídeo. */
export function Velocidade() {
  const { velocidade } = som.useEstado();
  return (
    <select
      className="velocidade clicavel"
      tabIndex={-1}
      value={velocidade}
      aria-label={t("Velocidade")}
      title={t("Velocidade")}
      // A barra segura o foco no texto, e isso impediria a lista de abrir.
      onMouseDown={(e) => e.stopPropagation()}
      onChange={(e) => mudarVelocidade(Number(e.target.value))}
    >
      {VELOCIDADES.map((v) => (
        <option key={v} value={v}>
          {v.toLocaleString()}×
        </option>
      ))}
    </select>
  );
}
/** Liga o que está escolhido na nota ao tempo do que toca. "curto" mostra só o ícone. */
export function MarcarTempo({ curto = false }: { curto?: boolean }) {
  const vivo = useEditorVivo(),
    [alvo, setAlvo] = useState<string | null>(null);
  som.useEstado();
  useEffect(() => {
    const ver = () => {
      const m = instante();
      setAlvo(
        m
          ? m.fim
            ? `${formatarInstante(m.t)}–${formatarInstante(m.fim)}`
            : formatarInstante(m.t)
          : null,
      );
    };
    ver();
    ouvintesDoTempo.add(ver);
    const parar = som.ouvir(ver);
    return () => {
      ouvintesDoTempo.delete(ver);
      parar();
    };
  }, []);
  const m = instante(),
    alvoAtual = m && vivo?.alvoDaLigacao(),
    ligado =
      !!m &&
      !!alvoAtual &&
      ligadosNaSelecao(alvoAtual.estado).some(
        (x) =>
          x.audio === m.audio && Math.abs(x.t - m.t) < 0.06 && x.fim === m.fim,
      ),
    nome = ligado
      ? t("Remover marcação de tempo")
      : alvo
        ? t("Marcar {0}", alvo)
        : t("Marcar tempo"),
    dica = comTecla(t("Marcar este tempo na seleção (Ctrl+J)"));
  return (
    <button
      type="button"
      className="ligar"
      disabled={!alvo || !vivo}
      aria-pressed={ligado}
      aria-label={nome}
      title={curto && ligado ? nome : dica}
      onClick={() => vivo?.ligarAgora()}
    >
      <Icone nome="ligar" tamanho={18} />
      {!curto && <span>{nome}</span>}
    </button>
  );
}

/** "semLigar" é para onde não há texto para marcar. "parar" é para quando o botão de gravar, que também para, não está na tela. */
export function Tocador({
  audio,
  semLigar = false,
  parar,
}: {
  audio: string;
  semLigar?: boolean;
  parar: boolean;
}) {
  const { gravando } = som.useEstado(),
    vivo = useEditorVivo(),
    outros = vivo?.pagina.audios() ?? [],
    titulo = itens.get(audio)?.titulo,
    duracao = duracaoDe(audio);
  return (
    <div className="barra tocador" role="toolbar" aria-label={t("Áudio")}>
      {gravando && parar && <Parar />}
      {!gravando && (
        <>
          <Recuar />
          <Tocar audio={audio} tamanho={18} />
        </>
      )}
      {outros.length > 1 && !gravando && (
        <button
          type="button"
          aria-label={t("Próxima gravação da nota")}
          title={comTecla(t("Próxima gravação da nota (Alt+A)"))}
          onClick={() => tocarProximaGravacao(outros)}
        >
          <Icone nome="trocar" tamanho={18} />
        </button>
      )}
      <Tempo audio={audio} />
      <Trilho audio={audio} />
      {!gravando && duracao > 0 && (
        <span className="total">{formatarTempo(duracao)}</span>
      )}
      {!gravando && <Velocidade />}
      {!gravando && <Volume aberto />}
      {!gravando && !semLigar && !vivo?.pagina.mostraMidia(audio) && (
        <span className="de-fora" title={titulo}>
          {titulo}
        </span>
      )}
      {!semLigar && <MarcarTempo />}
    </div>
  );
}

/** Com a barra de ferramentas recolhida, fica só o que não pode faltar: pausar, ou parar de gravar. */
export function TocadorPequeno({ audio }: { audio: string }) {
  const { gravando } = som.useEstado(),
    titulo = itens.get(audio)?.titulo;
  return (
    <div
      className="tocador pequeno"
      role="toolbar"
      aria-label={t("Áudio")}
      onMouseDown={(e) => e.preventDefault()}
    >
      {gravando ? <Parar /> : <Tocar audio={audio} tamanho={14} />}
      <Tempo audio={audio} />
      {!gravando && <Velocidade />}
      {!gravando && <Volume />}
      {!gravando && (
        <span className="de-fora" title={titulo}>
          {titulo}
        </span>
      )}
    </div>
  );
}
