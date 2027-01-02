import { useAoMudar } from "./ganchos";
import { chaveDe, t } from "./idiomas";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { acoes, type Como } from "./acoes";
import {
  ehPagina,
  buscar,
  ehInicio,
  estudo,
  iconeDoItem,
  ehInicioSemPasta,
  itens,
  lugares,
  NOME_TIPO,
  normalizar,
  descreverLugar,
  useVersaoLista,
  useVersaoTexto,
  type Item,
  type Trecho,
} from "./acervo";
import { comandos, type Comando } from "./comandos";
import { corDaNota, coresDe } from "./cores";
import { Icone, IconeDaOpcao } from "./icones";
import { dicaDe } from "./atalhos";
import { menus } from "./menus";
import { foco } from "./pagina";
import {
  interpretarBusca,
  palavrasDe,
  prepararBusca,
} from "./filtros-da-busca";

/** Destaca os termos sem perder os acentos do texto original. */
export function realcarTermos(texto: string, termos: string[]): ReactNode {
  const letras = [...texto],
    plano = letras.map((l) => normalizar(l) || l),
    junto = plano.join("");
  const inicio: number[] = [];
  plano.forEach((p, i) => {
    for (let k = 0; k < p.length; k++) inicio.push(i);
  });
  const acesas = new Set<number>();
  for (const t of termos)
    for (
      let i = junto.indexOf(t);
      t && i >= 0;
      i = junto.indexOf(t, i + t.length)
    )
      for (let k = i; k < i + t.length; k++) acesas.add(inicio[k]);
  const saida: ReactNode[] = [];
  for (let i = 0; i < letras.length;) {
    const aceso = acesas.has(i);
    let j = i;
    while (j < letras.length && acesas.has(j) === aceso) j++;
    const p = letras.slice(i, j).join("");
    saida.push(aceso ? <mark key={i}>{p}</mark> : p);
    i = j;
  }
  return saida;
}
/** Recorta o trecho em volta do primeiro termo achado. */
export function recorte(t: Trecho, termos: string[]): string {
  const i = Math.max(
    0,
    Math.min(
      ...termos.map((x) => {
        const k = normalizar(t.texto).indexOf(x);
        return k < 0 ? Infinity : k;
      }),
    ),
  );
  if (!Number.isFinite(i) || i < 60)
    return t.texto.length > 170 ? `${t.texto.slice(0, 168)}…` : t.texto;
  return `…${t.texto.slice(i - 40, i + 125)}${t.texto.length > i + 125 ? "…" : ""}`;
}

/** Neste estudo basta a parte. Uma nota de outro diz também de qual. */
const onde = (i: Item) =>
  lugares(i)[estudo().id] ?? (ehInicio(i.id) ? t("Início") : descreverLugar(i));

export const comoAbrir = (e: {
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
}): Como =>
  e.altKey ? "espiar" : e.shiftKey ? "lado" : e.ctrlKey ? "aba" : "aqui";

export function Busca() {
  const { busca } = menus.useEstado(),
    [q, setQ] = useState(""),
    [atual, setAtual] = useState(0),
    campo = useRef<HTMLInputElement>(null),
    lista = useRef<HTMLDivElement>(null);
  const versao = useVersaoTexto(),
    versaoLista = useVersaoLista();
  useAoMudar(busca, (pedida) => {
    if (!pedida) return;
    if (typeof pedida === "string") setQ(pedida);
    setAtual(0);
  });
  useEffect(() => {
    if (busca) {
      prepararBusca();
      campo.current?.focus();
      campo.current?.select();
    }
  }, [busca]);
  const termos = useMemo(() => palavrasDe(interpretarBusca(q)), [q]);
  const ordens = useMemo(() => {
    if (!busca) return [];
    const so = q.trimStart().startsWith(">"),
      ps = normalizar(q).replace(/^\s*>/, "").split(/\s+/).filter(Boolean);
    if (!ps.length) return so ? comandos().filter((c) => !c.raro) : [];
    return comandos()
      .filter((c) => {
        const nome = normalizar(
          `${c.nome} ${chaveDe(c.nome)} ${c.outros ?? ""}`,
        ).split(/\s+/);
        return ps.every((p) => nome.some((x) => x.startsWith(p)));
      })
      .slice(0, so ? 20 : 4);
  }, [busca, q]);
  const notas = useMemo(() => {
    if (!busca) return [];
    if (q.trimStart().startsWith(">")) return [];
    if (!q.trim())
      return [...itens.values()]
        .filter((i) => ehPagina(i) && !ehInicioSemPasta(i))
        .sort((a, b) => b.alterado.localeCompare(a.alterado))
        .slice(0, 8)
        .map((item) => ({ item, trecho: null as Trecho | null }));
    return buscar(q)
      .slice(0, 20)
      .flatMap(({ item, trechos }) => [
        { item, trecho: trechos[0] ?? null },
        ...trechos.slice(1).map((trecho) => ({ item, trecho })),
      ]);
    // As versões mudam com o texto, o lugar ou as propriedades de alguma nota.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca, q, versao, versaoLista]);
  // Um comando vem antes das notas só quando o que se digitou começa o nome dele e não há nota com esse título.
  const junto = termos.join(" "),
    primeiro =
      !!ordens.length &&
      normalizar(ordens[0].nome).startsWith(junto) &&
      !notas.some((l) => normalizar(l.item.titulo).includes(junto));
  type Linha =
    | { item: Item; trecho: Trecho | null; ordem?: undefined }
    | { ordem: Comando; item?: undefined; trecho?: undefined };
  const comOrdem = ordens.map((ordem) => ({ ordem })),
    linhas: Linha[] = primeiro
      ? [...comOrdem, ...notas]
      : [...notas, ...comOrdem];
  useEffect(() => {
    lista.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [atual, notas, ordens]);
  if (!busca) return null;
  const cores = coresDe();
  const fechar = () => {
    menus.mudar({ busca: false });
    const { editor } = foco.ler();
    if (editor && !editor.vista.isDestroyed) editor.vista.focus();
  };
  const abrir = (i: number, como: Como) => {
    const l = linhas[i];
    if (!l) return;
    if (l.ordem) {
      fechar();
      l.ordem.fazer();
      return;
    }
    menus.mudar({ busca: false });
    acoes.abrir(l.item.id, { como, pos: l.trecho?.pos });
  };
  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      fechar();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (linhas.length)
        setAtual(
          (i) =>
            (i + (e.key === "ArrowDown" ? 1 : linhas.length - 1)) %
            linhas.length,
        );
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const como = comoAbrir(e);
      if (!linhas[atual]?.ordem || como === "aqui") abrir(atual, como);
    }
  };
  return (
    <div
      className="cortina"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
    >
      <div
        className="busca"
        role="dialog"
        aria-label={t("Buscar nas notas")}
        onKeyDown={tecla}
      >
        <label>
          <Icone nome="buscar" tamanho={20} />
          <input
            ref={campo}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setAtual(0);
            }}
            placeholder={t("Buscar notas e comandos")}
            aria-label={t("Buscar")}
            role="combobox"
            aria-expanded="true"
            aria-controls="achados"
            spellCheck={false}
          />
        </label>
        <div className="achados" id="achados" role="listbox" ref={lista}>
          {linhas.map((l, i) => {
            if (l.ordem)
              return (
                <div
                  key={l.ordem.nome}
                  role="option"
                  aria-selected={i === atual}
                  className="comando"
                  onMouseMove={() => setAtual(i)}
                  onClick={() => abrir(i, "aqui")}
                >
                  <span className="com-icone">
                    <IconeDaOpcao nome={l.ordem.nome} />
                    {l.ordem.nome}
                  </span>
                  {dicaDe(l.ordem) && <kbd>{dicaDe(l.ordem)}</kbd>}
                </div>
              );
            const repetida = i > 0 && linhas[i - 1].item?.id === l.item.id;
            return (
              <div
                key={`${l.item.id}:${i}`}
                role="option"
                aria-selected={i === atual}
                className={repetida ? "mesma" : ""}
                data-pasta={corDaNota(l.item.id, cores)}
                onMouseMove={() => setAtual(i)}
                onClick={(e) => abrir(i, comoAbrir(e))}
              >
                {!repetida && <Icone nome={iconeDoItem(l.item)} tamanho={18} />}
                {!repetida && (
                  <strong>
                    {realcarTermos(l.item.titulo, termos)}
                    {(!ehPagina(l.item) || onde(l.item)) && (
                      <small>
                        {!ehPagina(l.item)
                          ? NOME_TIPO[l.item.tipo]
                          : onde(l.item)}
                      </small>
                    )}
                  </strong>
                )}
                {l.trecho && (
                  <p>
                    {l.trecho.secao && <span>{l.trecho.secao}</span>}
                    {realcarTermos(recorte(l.trecho, termos), termos)}
                  </p>
                )}
              </div>
            );
          })}
          {!linhas.length && (
            <p className="nada">{t("Nenhum resultado para “{0}”.", q)}</p>
          )}
        </div>
        <footer>
          {linhas[atual]?.ordem ? (
            <>
              <kbd>Enter</kbd> {t("executar")}
            </>
          ) : (
            <>
              <kbd>Enter</kbd> {t("abrir")} <kbd>Shift+Enter</kbd>{" "}
              {t("ao lado")} <kbd>Ctrl+Enter</kbd> {t("nova aba")}{" "}
              <kbd>Alt+Enter</kbd> {t("pré-visualizar")}
            </>
          )}{" "}
          <kbd>{">"}</kbd> {t("só comandos")}
        </footer>
      </div>
    </div>
  );
}
