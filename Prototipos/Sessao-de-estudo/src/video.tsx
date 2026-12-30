// Um vídeo dentro da nota: a imagem, a faixa de tempo, a legenda e a janela pequena que continua à vista quando a página rola.
import { t } from "./idiomas";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { alterar, itens, relogio, usadoEm, useItem, type Item } from "./acervo";
import { acoes } from "./acoes";
import {
  abrirForaDoNotas,
  abrirNoYouTube,
  localizarVideo,
  pastaDoArquivo,
  type Fala,
} from "./arquivos";
import { comTecla } from "./atalhos";
import type { EditorVivo } from "./editor";
import { Icone } from "./icones";
import { useUltimo } from "./ganchos";
import { LinhaDoTempo } from "./linha-do-tempo";
import { criarLoja } from "./preferencias";
import { useLargura } from "./redimensionar";
import { falhas, soltarReprodutor } from "./reprodutor";
import {
  alternar,
  duracaoDe,
  irAoInstante,
  mudarVelocidade,
  ouvintesDoTempo,
  posicao,
  som,
  VELOCIDADES,
} from "./som";
import {
  acomodar,
  definirCanto,
  fecharFlutuante,
  flutuando,
  mostrarEm,
  preferir,
  tirarTelas,
} from "./telas";
import { MarcarTempo, Recuar, Tempo, Trilho, Volume } from "./tocador";

const legendas = criarLoja<{ naTela: boolean; abertas: string[] }>({
  naTela: true,
  abertas: [],
});
/** A última fala que já começou. */
function falaEm(falas: Fala[], agora: number) {
  let a = 0,
    b = falas.length;
  while (a < b) {
    const meio = (a + b) >> 1;
    if (falas[meio][0] <= agora + 0.05) a = meio + 1;
    else b = meio;
  }
  return a - 1;
}
function useFalaAtual(id: string, falas: Fala[]) {
  const [atual, setAtual] = useState(-1);
  useEffect(() => {
    const ver = () => setAtual(falaEm(falas, posicao(id)));
    ver();
    ouvintesDoTempo.add(ver);
    return () => {
      ouvintesDoTempo.delete(ver);
    };
  }, [id, falas]);
  return atual;
}
const SEM_FALAS: Fala[] = [];
const naoFocar = (e: React.MouseEvent) => e.preventDefault();

/** O que se diz agora, por cima da imagem. */
function LegendaNaTela({ id, falas }: { id: string; falas: Fala[] }) {
  const atual = useFalaAtual(id, falas),
    fala = falas[atual];
  useSomDoVideo(id);
  if (!fala || posicao(id) > fala[1] + 0.3) return null;
  return <p className="legenda-na-tela">{fala[2]}</p>;
}
/** Redesenha a cada quarto de segundo enquanto o vídeo toca. */
function useSomDoVideo(id: string) {
  const [, setQuarto] = useState(0);
  useEffect(() => {
    const ver = () => setQuarto(Math.floor(posicao(id) * 4));
    ouvintesDoTempo.add(ver);
    return () => {
      ouvintesDoTempo.delete(ver);
    };
  }, [id]);
}
function Transcricao({
  id,
  falas,
  aoEscolher,
}: {
  id: string;
  falas: Fala[];
  aoEscolher: () => void;
}) {
  const atual = useFalaAtual(id, falas),
    lista = useRef<HTMLDivElement>(null),
    mexeu = useRef(0);
  // Acompanha, menos logo depois de se rolar a lista para ler outro trecho.
  useEffect(() => {
    const l = lista.current!,
      b = l.children[atual] as HTMLElement | undefined;
    if (b && performance.now() - mexeu.current > 4000)
      l.scrollTop = b.offsetTop - l.clientHeight / 2 + b.offsetHeight / 2;
  }, [atual]);
  return (
    <div
      className="transcricao clicavel"
      ref={lista}
      onWheel={() => {
        mexeu.current = performance.now();
      }}
    >
      {falas.map(([inicio, , texto], i) => (
        <button
          key={i}
          type="button"
          tabIndex={-1}
          aria-current={i === atual || undefined}
          onMouseDown={naoFocar}
          onClick={() => {
            aoEscolher();
            irAoInstante(id, inicio);
          }}
        >
          <time>{relogio(inicio)}</time>
          {texto}
        </button>
      ))}
    </div>
  );
}

/** Por que o vídeo não abriu, e o que dá para fazer. */
function SemVideo({ id }: { id: string }) {
  const falha = falhas.useEstado()[id],
    caminho = itens.get(id)?.conteudo.caminho;
  const [motivo, acao, fazer]: [string, string, () => unknown] =
    falha === "ausente"
      ? [
          t("O vídeo não está mais em {0}", pastaDoArquivo(caminho)),
          t("Localizar…"),
          () => localizarVideo(id),
        ]
      : falha === "formato"
        ? [
            t("Este formato de vídeo não abre aqui."),
            t("Abrir no programa padrão"),
            () => abrirForaDoNotas(id),
          ]
        : falha === "proibido"
          ? [
              t("O dono deste vídeo só permite ver no YouTube."),
              t("Abrir no YouTube"),
              () => abrirNoYouTube(id),
            ]
          : falha === "removido"
            ? [
                t("Este vídeo foi removido do YouTube ou é privado."),
                t("Abrir no YouTube"),
                () => abrirNoYouTube(id),
              ]
            : [
                t("Não foi possível carregar o vídeo do YouTube."),
                t("Tentar de novo"),
                () => {
                  soltarReprodutor(id);
                  acomodar(id);
                },
              ];
  return (
    <div className="sem-video" onClick={(e) => e.stopPropagation()}>
      <p>{motivo}</p>
      <button type="button" onClick={() => void fazer()}>
        {acao}
      </button>
    </div>
  );
}

export function Video({
  item,
  largura,
  editor,
  aoEscolher,
  aoLargura,
}: {
  item: Item;
  largura: number | null;
  editor: EditorVivo;
  aoEscolher: () => void;
  aoLargura: (l: number | null) => void;
}) {
  const { id } = item,
    { caminho, youtube } = item.conteudo,
    falas: Fala[] = item.conteudo.falas ?? SEM_FALAS,
    s = som.useEstado(),
    meu = s.audio === id,
    tocando = meu && s.tocando,
    falha = falhas.useEstado()[id],
    { naTela, abertas } = legendas.useEstado(),
    transcrita = abertas.includes(id);
  const moldura = useRef<HTMLDivElement>(null),
    caixa = useRef<HTMLDivElement>(null),
    tempo = useRef<HTMLSpanElement>(null),
    andado = useRef<HTMLDivElement>(null),
    { viva, comecar } = useLargura(caixa, editor, aoLargura, 240),
    duracao = duracaoDe(id);

  useLayoutEffect(() => {
    const m = moldura.current!;
    mostrarEm(m);
    return () => tirarTelas(m);
  }, [id]);
  // Um vídeo localizado em outra pasta abre de novo.
  useEffect(() => acomodar(id), [id, caminho]);
  // A legenda pode ter sido feita depois de o vídeo entrar na nota.
  useEffect(() => {
    if (!caminho || itens.get(id)?.conteudo.falas) return;
    let vivo = true;
    fetch(`/api/video/${id}/falas`)
      .then((r) => (r.ok ? r.json() : []))
      .then(
        (lidas: Fala[]) => {
          const i = itens.get(id);
          if (vivo && lidas.length && i)
            alterar(id, { conteudo: { ...i.conteudo, falas: lidas } }, true);
        },
        () => {},
      );
    return () => {
      vivo = false;
    };
  }, [id, caminho]);
  useEffect(() => {
    const ver = () => {
      const d = duracaoDe(id),
        agora = posicao(id);
      if (andado.current)
        andado.current.style.width = `${d ? Math.min(100, (agora / d) * 100) : 0}%`;
      if (tempo.current)
        tempo.current.textContent = d
          ? `${relogio(agora)} / ${relogio(d)}`
          : relogio(agora);
    };
    ver();
    ouvintesDoTempo.add(ver);
    return () => {
      ouvintesDoTempo.delete(ver);
    };
  }, [id, duracao]);

  const virar = () => {
    preferir(moldura.current!);
    aoEscolher();
    void alternar(id);
  };
  // Um clique dentro da moldura do YouTube só aparece aqui como perda do foco. Ele escolhe o bloco, e o teclado volta para a nota.
  const escolher = useUltimo(aoEscolher);
  useEffect(() => {
    if (!youtube) return;
    // A moldura só consta como focada depois do aviso.
    const saiu = () =>
      setTimeout(() => {
        const f = document.activeElement;
        if (f?.tagName === "IFRAME" && moldura.current?.contains(f))
          escolher.current();
      });
    addEventListener("blur", saiu);
    return () => removeEventListener("blur", saiu);
  }, [youtube, escolher]);
  const telaCheia = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void caixa.current!.requestFullscreen().catch(() => {});
  };
  const proporcao =
    item.conteudo.largura && item.conteudo.altura
      ? `${item.conteudo.largura} / ${item.conteudo.altura}`
      : "16 / 9";
  return (
    <div
      className="video"
      ref={caixa}
      style={{ width: viva ?? largura ?? undefined }}
    >
      <div
        className="tela clicavel"
        ref={moldura}
        data-video={id}
        style={{ aspectRatio: proporcao }}
        onMouseDown={naoFocar}
        onClick={(e) => {
          if (!falha && !(e.target as HTMLElement).closest("button")) virar();
        }}
        onDoubleClick={telaCheia}
      >
        {falha ? (
          <SemVideo id={id} />
        ) : (
          (youtube || !tocando) && (
            <span className="grande" aria-hidden="true">
              <Icone nome="tocar" tamanho={30} />
            </span>
          )
        )}
        {naTela && falas.length > 0 && <LegendaNaTela id={id} falas={falas} />}
      </div>
      {!falha && (
        <div className="controles-do-video" data-audio={id}>
          <button
            type="button"
            className="tocar clicavel"
            tabIndex={-1}
            onMouseDown={naoFocar}
            aria-label={tocando ? t("Pausar") : t("Reproduzir")}
            title={
              tocando
                ? comTecla(t("Pausar (Alt+T)"))
                : comTecla(t("Reproduzir {0} (Alt+T)", item.titulo))
            }
            onClick={virar}
          >
            <Icone nome={tocando ? "pausar" : "tocar"} tamanho={18} />
          </button>
          <LinhaDoTempo id={id} editor={editor} aoEscolher={aoEscolher}>
            <div className="andado">
              <div ref={andado} />
            </div>
          </LinhaDoTempo>
          <span className="tempo" ref={tempo} />
          {meu && <MarcarTempo curto />}
          <Volume />
          <select
            className="velocidade clicavel"
            tabIndex={-1}
            value={s.velocidade}
            aria-label={t("Velocidade")}
            title={t("Velocidade")}
            onChange={(e) => mudarVelocidade(Number(e.target.value))}
          >
            {VELOCIDADES.map((v) => (
              <option key={v} value={v}>
                {v.toLocaleString()}×
              </option>
            ))}
          </select>
          {falas.length > 0 && (
            <>
              <button
                type="button"
                className="clicavel"
                tabIndex={-1}
                aria-pressed={naTela}
                aria-label={t("Legenda")}
                title={t("Legenda")}
                onMouseDown={naoFocar}
                onClick={() => legendas.mudar({ naTela: !naTela })}
              >
                <Icone nome="legenda" tamanho={18} />
              </button>
              <button
                type="button"
                className="clicavel"
                tabIndex={-1}
                aria-pressed={transcrita}
                aria-label={t("Transcrição")}
                title={t("Transcrição")}
                onMouseDown={naoFocar}
                onClick={() =>
                  legendas.mudar({
                    abertas: transcrita
                      ? abertas.filter((x) => x !== id)
                      : [...abertas, id],
                  })
                }
              >
                <Icone nome="lista" tamanho={18} />
              </button>
            </>
          )}
          <button
            type="button"
            className="clicavel"
            tabIndex={-1}
            aria-label={t("Tela cheia")}
            title={t("Tela cheia")}
            onMouseDown={naoFocar}
            onClick={telaCheia}
          >
            <Icone nome="telaCheia" tamanho={18} />
          </button>
        </div>
      )}
      {!falha && transcrita && falas.length > 0 && (
        <Transcricao id={id} falas={falas} aoEscolher={aoEscolher} />
      )}
      <div className="alca-largura clicavel" onPointerDown={comecar} />
    </div>
  );
}

/** No canto da janela, para continuar vendo enquanto se escreve mais abaixo ou em outra nota. */
export function VideoFlutuante() {
  const { id } = flutuando.useEstado(),
    item = useItem(id ?? ""),
    s = som.useEstado(),
    falha = falhas.useEstado()[id ?? ""],
    tela = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    definirCanto(tela.current);
    return () => definirCanto(null);
  }, []);
  const voltar = () => {
    if (!id) return;
    if (usadoEm(id).length) acoes.abrir(id, { como: "aqui" });
  };
  return (
    <div
      className="video-flutuante"
      hidden={!id}
      aria-label={item?.titulo}
      onMouseDown={naoFocar}
    >
      <div className="tela" ref={tela} onClick={() => id && void alternar(id)}>
        {id && falha && <SemVideo id={id} />}
        {id && !falha && item?.conteudo.falas && legendas.ler().naTela && (
          <LegendaNaTela id={id} falas={item.conteudo.falas} />
        )}
      </div>
      {id && !falha && <Trilho audio={id} />}
      <div className="acoes">
        {id && !falha && (
          <>
            <button
              type="button"
              aria-label={s.tocando ? t("Pausar") : t("Reproduzir")}
              title={
                s.tocando
                  ? comTecla(t("Pausar (Alt+T)"))
                  : `${t("Reproduzir")} (Alt+T)`
              }
              onClick={() => void alternar(id)}
            >
              <Icone nome={s.tocando ? "pausar" : "tocar"} tamanho={16} />
            </button>
            <Recuar />
            <Tempo audio={id} />
          </>
        )}
        <button
          type="button"
          className="nome"
          title={item?.titulo}
          onClick={voltar}
        >
          {item?.titulo}
        </button>
        {id && !falha && <Volume />}
        {id && !falha && <MarcarTempo curto />}
        <button
          type="button"
          aria-label={t("Fechar vídeo")}
          title={t("Fechar vídeo")}
          onClick={fecharFlutuante}
        >
          <Icone nome="fechar" tamanho={15} />
        </button>
      </div>
    </div>
  );
}
