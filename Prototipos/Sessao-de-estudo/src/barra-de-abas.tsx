// A faixa em cima das páginas: voltar, avançar, abas e o botão do painel da direita.
import { t } from "./idiomas";
import {
  abasDe,
  abrirAba,
  andar,
  anotarPasso,
  fecharAba,
  irParaAba,
  moverAba,
  mudarAba,
  podeAndar,
  soInicio,
} from "./abas";
import { useAparece } from "./barras";
import { useRef, useState } from "react";
import { arrastado, arrastar, levados, levar } from "./acoes";
import {
  eInicio,
  estudo,
  iconeDoItem,
  itens,
  useEstudo,
  useLista,
  useVersaoTexto,
} from "./acervo";
import { corDaNota, coresDe } from "./cores";
import { pousarEm } from "./previa-do-arraste";
import { Icone } from "./icones";
import { BotoesDaJanela, janelaPropria } from "./janela";
import { alternarDetalhes, aparencia } from "./preferencias";
import { menus } from "./menus";
import { comTecla } from "./atalhos";
import { Deslizar } from "./animacoes";

export function Faixa() {
  const e = useEstudo(),
    { detalhes } = aparencia.useEstado(),
    { lista, atual } = abasDe(e),
    cores = coresDe();
  const ha = useAparece(),
    levada = useRef<number | null>(null),
    [alvo, setAlvo] = useState<number | null>(null),
    abas = useRef<HTMLDivElement>(null),
    espera = useRef({ aba: -1, relogio: 0 });
  /** Parar com uma nota em cima de uma aba vai para ela, para soltar lá dentro. */
  const esperar = (i: number) => {
    if (i === espera.current.aba) return;
    clearTimeout(espera.current.relogio);
    espera.current = {
      aba: i,
      relogio:
        i < 0
          ? 0
          : window.setTimeout(() => {
              setAlvo(null);
              irParaAba(i);
            }, 600),
    };
  };
  const sair = () => {
    esperar(-1);
    setAlvo(null);
  };
  useLista();
  useVersaoTexto();
  anotarPasso();
  const nome = (abertas: string[]) =>
    abertas
      .flatMap((id) =>
        eInicio(id)
          ? [t("Início")]
          : itens.has(id)
            ? [itens.get(id)!.titulo || t("Sem título")]
            : [],
      )
      .join(" + ") || t("Início");
  return (
    <div
      className="faixa"
      onDoubleClick={(ev) => {
        if (!janelaPropria && ev.target === ev.currentTarget) abrirAba();
      }}
      onContextMenu={(ev) => {
        if (ev.defaultPrevented || ev.shiftKey) return;
        ev.preventDefault();
        menus.mudar({ lista: { vazio: "abas", x: ev.clientX, y: ev.clientY } });
      }}
    >
      {ha("andar") && (
        <>
          <button
            type="button"
            aria-label={t("Voltar")}
            title={comTecla(t("Voltar à nota anterior (Alt+←)"))}
            disabled={!podeAndar(true)}
            onClick={() => andar(true)}
          >
            <Icone nome="voltar" tamanho={18} />
          </button>
          <button
            type="button"
            aria-label={t("Avançar")}
            title={comTecla(t("Avançar (Alt+→)"))}
            disabled={!podeAndar(false)}
            onClick={() => andar(false)}
          >
            <Icone nome="avancar" tamanho={18} />
          </button>
        </>
      )}
      <Deslizar dentro={abas} itens=".aba" lista={e.id}>
        <div
          ref={abas}
          className="abas"
          role="tablist"
          aria-label={t("Abas")}
          onDragLeave={(ev) => {
            if (!ev.currentTarget.contains(ev.relatedTarget as Node | null))
              sair();
          }}
          onDragOver={(ev) => {
            const solto = arrastado(),
              nota =
                solto?.tipo === "item" && itens.get(solto.id)?.tipo === "nota";
            if (levada.current === null && !nota) return;
            ev.preventDefault();
            // Antes ou depois da aba, conforme a metade em que o mouse está.
            const caixas = [...ev.currentTarget.querySelectorAll(".aba")].map(
                (a) => a.getBoundingClientRect(),
              ),
              i = caixas.findIndex((r) => ev.clientX < r.left + r.width / 2);
            setAlvo(i < 0 ? caixas.length : i);
            const sobre = caixas.findIndex(
              (r) => ev.clientX >= r.left && ev.clientX < r.right,
            );
            esperar(levada.current === null && sobre !== atual ? sobre : -1);
          }}
          onDrop={(ev) => {
            const solto = arrastado(),
              de = levada.current;
            if (alvo === null) return;
            ev.preventDefault();
            sair();
            arrastar(null);
            const para = de !== null && alvo > de ? alvo - 1 : alvo;
            pousarEm(() => abas.current?.querySelectorAll(".aba")[para]);
            if (de !== null) moverAba(de, para);
            else
              levados(solto)
                .filter((id) => itens.get(id)?.tipo === "nota")
                .forEach((id, k) => {
                  const nova = abasDe(estudo()).atual + 1;
                  abrirAba([id]);
                  moverAba(nova, alvo + k);
                });
          }}
        >
          {lista.map((a, i) => (
            <div
              key={a.id}
              data-chave={a.id}
              data-pasta={corDaNota(a.abertas[a.ativa], cores)}
              className={`aba${a.fixa ? " fixa" : ""}${i === atual ? " atual" : ""}${alvo === i ? " recebe-antes" : alvo === lista.length && i === lista.length - 1 ? " recebe-depois" : ""}`}
              draggable
              onDragStart={(ev) => {
                levada.current = i;
                levar(ev, { tipo: "aba" }, nome(a.abertas));
              }}
              onDragEnd={() => {
                levada.current = null;
                arrastar(null);
                sair();
              }}
              onContextMenu={(ev) => {
                ev.preventDefault();
                menus.mudar({
                  lista: { aba: i, x: ev.clientX, y: ev.clientY },
                });
              }}
              onMouseDown={(ev) => {
                if (ev.button === 1) ev.preventDefault();
              }}
              onAuxClick={(ev) => {
                if (ev.button === 1) fecharAba(i);
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={i === atual}
                title={nome(a.abertas)}
                onClick={() => irParaAba(i)}
              >
                <Icone
                  nome={
                    soInicio(a.abertas)
                      ? "inicio"
                      : iconeDoItem(itens.get(a.abertas[a.ativa]))
                  }
                  tamanho={16}
                />
                <span>{nome(a.abertas)}</span>
              </button>
              {a.fixa ? (
                <button
                  type="button"
                  className="fechar-aba"
                  aria-label={t("Desafixar “{0}”", nome(a.abertas))}
                  title={t("Desafixar")}
                  onClick={() => mudarAba(i, { fixa: false })}
                >
                  <Icone nome="alfinete" tamanho={14} />
                </button>
              ) : (
                lista.length > 1 && (
                  <button
                    type="button"
                    className="fechar-aba"
                    aria-label={t("Fechar aba “{0}”", nome(a.abertas))}
                    title={comTecla(t("Fechar aba (Ctrl+W)"))}
                    onClick={() => fecharAba(i)}
                  >
                    <Icone nome="fechar" tamanho={13} />
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      </Deslizar>
      {ha("novaAba") && (
        <button
          type="button"
          aria-label={t("Nova aba")}
          title={comTecla(t("Nova aba (Ctrl+T)"))}
          onClick={() => abrirAba()}
        >
          <Icone nome="arquivo" tamanho={17} />
        </button>
      )}
      <span
        className="folga"
        onDoubleClick={() => {
          if (!janelaPropria) abrirAba();
        }}
      />
      {ha("painelDireito") && (
        <button
          type="button"
          className="painel-direito"
          aria-label={t("Painel direito")}
          aria-pressed={detalhes}
          title={comTecla(t("Mostrar ou ocultar o painel direito (Alt+P)"))}
          onClick={alternarDetalhes}
        >
          <Icone nome="painelDireito" tamanho={18} />
        </button>
      )}
      <BotoesDaJanela />
    </div>
  );
}
