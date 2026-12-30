// O painel da direita: as partes da nota em que se está, os áudios dela e quem a cita.
import { useUltimo } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useState } from "react";
import { acoes } from "./acoes";
import {
  ehPagina,
  estudo,
  itens,
  lugares,
  definirDadosDaNota,
  pastasDe,
  caminhoPorExtenso,
  formatarQuando,
  referencias,
  trechos,
  useItem,
  useLista,
  usadoEm,
  useVersaoTexto,
  type Item,
  temTempo,
} from "./acervo";
import { esquema } from "./esquema";
import { Icone } from "./icones";
import { useVisivel } from "./barras";
import { ligarMencao, mencoesDe } from "./mencoes";
import { contar } from "./contar";
import { menuDaBarra, menus } from "./menus";
import { Propriedades } from "./propriedades";
import { useLigado } from "./recursos";
import { OndaEmMiniatura } from "./miniatura";
import { foco } from "./pagina";
import { alternar, duracaoDe, formatarTempo, som } from "./som";
import { ondeAparece, registrarAcao, vistasDe, notaAberta } from "./documentos";

const n = esquema.nodes;
function secoesDe(id: string): { pos: number; nivel: number; nome: string }[] {
  const saida: { pos: number; nivel: number; nome: string }[] = [];
  try {
    if (itens.get(id)?.tipo === "nota")
      notaAberta(id).mestre.doc.descendants((no, pos) => {
        if (no.type === n.heading && no.textContent.trim())
          saida.push({ pos, nivel: no.attrs.level, nome: no.textContent });
        return !no.isTextblock;
      });
  } catch {
    /* nota ilegível: a página já avisa */
  }
  return saida;
}
export function Detalhes({ id }: { id?: string }) {
  const item = useItem(id ?? "");
  return (
    <aside
      className="detalhes"
      onContextMenu={menuDaBarra("direito")}
      aria-label={t("Sobre esta nota")}
    >
      {id && item ? (
        <DetalhesDaNota key={id} id={id} />
      ) : (
        <p className="nada">{t("Nenhuma nota aberta.")}</p>
      )}
    </aside>
  );
}
function DetalhesDaNota({ id }: { id: string }) {
  useVersaoTexto();
  useLista();
  foco.useEstado();
  const visivel = useVisivel(),
    recursoLigado = useLigado(),
    [mencoes, verMencoes] = useState(false),
    s = som.useEstado(),
    secoes = secoesDe(id),
    [aqui, setAqui] = useState(-1),
    lista = useUltimo(secoes);
  const raiz = () => vistasDe(id).find((x) => !x.caminho.length);
  // Marca a seção que está na tela.
  useEffect(() => {
    let quadro = 0;
    const ver = () => {
      quadro = 0;
      const ed = vistasDe(id).find((x) => !x.caminho.length);
      if (!ed) return;
      const teto = ed.pagina.area.getBoundingClientRect().top + 90;
      let ultima = -1;
      for (const x of lista.current) {
        const d = ed.vista.nodeDOM(x.pos);
        if (
          d instanceof HTMLElement &&
          d.offsetParent &&
          d.getBoundingClientRect().top <= teto
        )
          ultima = x.pos;
      }
      setAqui(ultima);
    };
    const rolar = () => {
      quadro ||= requestAnimationFrame(ver);
    };
    addEventListener("scroll", rolar, true);
    const r = setTimeout(ver, 300);
    return () => {
      removeEventListener("scroll", rolar, true);
      cancelAnimationFrame(quadro);
      clearTimeout(r);
    };
  }, [id, lista]);
  const item = itens.get(id)!,
    [palavras] = contar(trechos(item).map((x) => x.texto));
  const audios: string[] = [];
  try {
    if (item.tipo === "quadro")
      audios.push(
        ...referencias(item).filter((x) => itens.has(x) && temTempo(x)),
      );
    else
      notaAberta(id).mestre.doc.descendants((no) => {
        if (
          no.type === n.material &&
          temTempo(no.attrs.id) &&
          !audios.includes(no.attrs.id)
        )
          audios.push(no.attrs.id);
        return !no.isTextblock;
      });
  } catch {
    /* idem */
  }
  const citam = usadoEm(id).filter(ehPagina),
    saem = referencias(item).flatMap((x) => {
      const i = itens.get(x);
      return ehPagina(i) && x !== id ? [i] : [];
    }),
    semLink =
      mencoes && recursoLigado("mencoes") && visivel("mencoes")
        ? mencoesDe(id)
        : [],
    menor = Math.min(...secoes.map((x) => x.nivel));
  const menuDe = (qual: string) => (ev: React.MouseEvent) => {
    if (ev.shiftKey) return;
    ev.preventDefault();
    menus.mudar({ lista: { id: qual, x: ev.clientX, y: ev.clientY } });
  };
  /** Põe o título no alto da página, para o que vem depois dele ficar à vista. */
  const ir = (pos: number) => {
    const ed = raiz();
    if (!ed) return;
    ed.vista.focus();
    ed.posicionarCursor(pos + 1);
    ed.mostrar(pos + 1, false);
    const d = ed.vista.nodeDOM(pos),
      { area } = ed.pagina;
    if (d instanceof HTMLElement)
      area.scrollTop +=
        d.getBoundingClientRect().top - area.getBoundingClientRect().top - 40;
  };
  const linha = (i: Item, pos?: number) => (
    <button
      type="button"
      className="nome"
      data-previa={i.id}
      onClick={(e) =>
        acoes.abrir(i.id, {
          como: e.ctrlKey ? "lado" : e.altKey ? "espiar" : "aqui",
          pos,
        })
      }
    >
      {i.titulo || t("Sem título")}
    </button>
  );
  return (
    <>
      {visivel("sumario") && secoes.length > 0 && (
        <section>
          <h2>{t("Sumário")}</h2>
          <ul>
            {secoes.map((x) => (
              <li key={x.pos} className={x.pos === aqui ? "aqui" : ""}>
                <button
                  type="button"
                  className={`nome n${x.nivel - menor + 1}`}
                  onClick={() => ir(x.pos)}
                >
                  {x.nome}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {visivel("audios") && audios.length > 0 && (
        <section>
          <h2>{t("Áudios e vídeos")}</h2>
          <ul>
            {audios.map((a) => {
              const toca = s.tocando && s.audio === a,
                titulo = itens.get(a)!.titulo;
              return (
                <li
                  key={a}
                  className={toca ? "tocando" : ""}
                  onContextMenu={menuDe(a)}
                >
                  <button
                    type="button"
                    className="ouvir"
                    aria-label={`${toca ? t("Pausar") : t("Reproduzir")} “${titulo}”`}
                    title={toca ? t("Pausar") : t("Reproduzir")}
                    onClick={() => void alternar(a)}
                  >
                    <Icone nome={toca ? "pausar" : "tocar"} tamanho={16} />
                  </button>
                  <button
                    type="button"
                    className="nome"
                    title={t("Ir para o ponto da nota")}
                    onClick={() => {
                      const pos = ondeAparece(id, a);
                      if (pos !== undefined)
                        acoes.abrir(id, { como: "aqui", pos });
                    }}
                  >
                    {titulo}
                  </button>
                  {itens.get(a)!.tipo === "audio" && (
                    <OndaEmMiniatura id={a} barras={40} />
                  )}
                  <small>
                    {duracaoDe(a) ? formatarTempo(duracaoDe(a)) : ""}
                  </small>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {visivel("saida") && saem.length > 0 && (
        <section>
          <h2>{t("Links")}</h2>
          <ul>
            {saem.map((i) => (
              <li key={i.id} onContextMenu={menuDe(i.id)}>
                {linha(i)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {visivel("backlinks") && citam.length > 0 && (
        <section>
          <h2>{t("Backlinks")}</h2>
          <ul>
            {citam.map((i) => (
              <li key={i.id} onContextMenu={menuDe(i.id)}>
                {linha(i, ondeAparece(i.id, id))}
              </li>
            ))}
          </ul>
        </section>
      )}
      {visivel("mencoes") &&
        recursoLigado("mencoes") &&
        item.titulo.trim().length > 2 && (
          <section>
            <h2>
              <button
                type="button"
                className="abre"
                aria-expanded={mencoes}
                onClick={() => verMencoes(!mencoes)}
              >
                <Icone nome="direita" tamanho={13} />
                {t("Menções sem link")}
              </button>
            </h2>
            {mencoes &&
              (semLink.length ? (
                <ul>
                  {semLink.map(({ item: i, trecho }) => (
                    <li
                      key={i.id}
                      className="mencao"
                      onContextMenu={menuDe(i.id)}
                    >
                      {linha(i, trecho.pos)}
                      <button
                        type="button"
                        className="ligar-mencao"
                        aria-label={t("Criar link em “{0}”", i.titulo)}
                        title={t("Criar link")}
                        onClick={() => ligarMencao(i.id, id)}
                      >
                        <Icone nome="ligar" tamanho={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="nada">{t("Nenhuma menção")}</p>
              ))}
          </section>
        )}
      {item.modelo && <OpcoesDoModelo item={item} />}
      {visivel("propriedades") && (
        <section>
          <h2>{t("Propriedades")}</h2>
          {item.tipo === "nota" && recursoLigado("propriedades") && (
            <Propriedades id={id} />
          )}
          <dl>
            <dt>{t("Pasta")}</dt>
            <dd>
              {caminhoPorExtenso(lugares(item)[estudo().id] ?? "") ||
                t("Sem pasta")}
            </dd>
            <dt>{t("Alterada")}</dt>
            <dd>{formatarQuando(item.alterado)}</dd>
            <dt>{t("Criada")}</dt>
            <dd>{formatarQuando(item.criado)}</dd>
            <dt>{t("Palavras")}</dt>
            <dd>{palavras}</dd>
          </dl>
        </section>
      )}
    </>
  );
}

/** Onde nasce e como se chama a nota feita deste modelo. */
function OpcoesDoModelo({ item }: { item: Item }) {
  const d = item.doModelo ?? {},
    definirOpcoes = (m: Item["doModelo"]) => {
      const antes = itens.get(item.id)?.doModelo,
        novo = { ...antes, ...m },
        limpo = novo.pasta === undefined && !novo.titulo ? undefined : novo;
      definirDadosDaNota(item.id, { doModelo: limpo });
      registrarAcao(
        () => definirDadosDaNota(item.id, { doModelo: antes }),
        () => definirDadosDaNota(item.id, { doModelo: limpo }),
      );
    };
  return (
    <section className="do-modelo">
      <h2>{t("Modelo")}</h2>
      <label>
        <span>{t("Título da nota")}</span>
        <input
          key={d.titulo ?? ""}
          defaultValue={d.titulo ?? ""}
          placeholder="{{pergunta:Artista}} - {{data:DD/MM}}"
          spellCheck={false}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v !== (d.titulo ?? ""))
              definirOpcoes({ titulo: v || undefined });
          }}
        />
      </label>
      <label>
        <span>{t("Pasta")}</span>
        <select
          value={d.pasta ?? "\0"}
          onChange={(e) =>
            definirOpcoes({
              pasta: e.target.value === "\0" ? undefined : e.target.value,
            })
          }
        >
          <option value={"\0"}>{t("Pasta atual")}</option>
          <option value="">{t("Sem pasta")}</option>
          {pastasDe(estudo().id).map((p) => (
            <option key={p} value={p}>
              {caminhoPorExtenso(p)}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
