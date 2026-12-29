// Os campos que se dão a uma nota. O tipo de cada um sai do próprio valor.
import { t } from "./idiomas";
import { useRef, useState } from "react";
import {
  itens,
  definirDadosDaNota,
  normalizar,
  type Item,
  type Valor,
} from "./acervo";
import { ehDia, hoje } from "./datas";
import { todasAsEtiquetas } from "./etiquetas";
import { Icone } from "./icones";
import { camposUsados, valorEscrito } from "./filtros-da-busca";
import { registrarAcao } from "./documentos";

export type TipoDeCampo = "texto" | "lista" | "numero" | "dia" | "marcado";
const TIPOS: [TipoDeCampo, string, string][] = [
  ["texto", t("Texto"), "aEsquerda"],
  ["lista", t("Lista"), "marcadores"],
  ["numero", t("Número"), "numeros"],
  ["dia", t("Data"), "calendario"],
  ["marcado", t("Caixa de seleção"), "tarefa"],
];
export const tipoDe = (v: Valor): TipoDeCampo =>
  Array.isArray(v)
    ? "lista"
    : typeof v === "number"
      ? "numero"
      : typeof v === "boolean"
        ? "marcado"
        : ehDia(v)
          ? "dia"
          : "texto";
const separarValores = (x: string) =>
  x
    .split(",")
    .map((y) => y.trim())
    .filter(Boolean);
/** O mesmo valor noutro tipo, com o que der para aproveitar. */
export function converterValor(v: Valor, tipo: TipoDeCampo): Valor {
  const texto = Array.isArray(v) ? v.join(", ") : String(v),
    n = Number(texto.replace(",", "."));
  return tipo === "lista"
    ? typeof v === "boolean"
      ? []
      : separarValores(texto)
    : tipo === "numero"
      ? texto.trim() && Number.isFinite(n)
        ? n
        : 0
      : tipo === "dia"
        ? ehDia(texto)
          ? texto
          : hoje()
        : tipo === "marcado"
          ? v === true || /^(sim|true|yes)$/i.test(texto)
          : typeof v === "boolean"
            ? ""
            : texto;
}
export function definirPropriedades(
  id: string,
  propriedades: Item["propriedades"],
) {
  const antes = itens.get(id)?.propriedades,
    depois =
      propriedades && Object.keys(propriedades).length
        ? propriedades
        : undefined;
  if (JSON.stringify(antes) === JSON.stringify(depois)) return;
  definirDadosDaNota(id, { propriedades: depois });
  registrarAcao(
    () => definirDadosDaNota(id, { propriedades: antes }),
    () => definirDadosDaNota(id, { propriedades: depois }),
  );
}
/** Os valores que outras notas já têm neste campo, para completar enquanto se escreve. */
function valoresUsados(campo: string): string[] {
  if (campo === "etiquetas" || campo === "tags")
    return todasAsEtiquetas().map((x) => x.nome);
  return [
    ...new Set(
      [...itens.values()].flatMap((i) => {
        const v = i.propriedades?.[campo];
        return Array.isArray(v)
          ? v
          : typeof v === "string" && !ehDia(v) && v
            ? [v]
            : [];
      }),
    ),
  ].slice(0, 100);
}
export function Campo({
  nome,
  valor,
  aoMudar,
}: {
  nome: string;
  valor: Valor;
  aoMudar: (v: Valor) => void;
}) {
  const tipo = tipoDe(valor),
    lista = `valores-${normalizar(nome).replace(/\W/g, "-")}`,
    enter = (ev: React.KeyboardEvent<HTMLInputElement>) => {
      if (ev.key === "Enter") ev.currentTarget.blur();
    };
  if (tipo === "marcado")
    return (
      <button
        type="button"
        role="checkbox"
        className="caixinha"
        aria-checked={valor as boolean}
        aria-label={nome}
        onClick={() => aoMudar(!valor)}
      >
        {valor && <Icone nome="feito" tamanho={13} />}
      </button>
    );
  if (tipo === "dia")
    return (
      <input
        type="date"
        aria-label={nome}
        value={valor as string}
        onChange={(ev) => {
          if (ehDia(ev.target.value)) aoMudar(ev.target.value);
        }}
      />
    );
  if (tipo === "numero")
    return (
      <input
        key={String(valor)}
        type="text"
        inputMode="decimal"
        aria-label={nome}
        defaultValue={String(valor).replace(".", ",")}
        onKeyDown={enter}
        onBlur={(ev) => {
          const n = Number(ev.target.value.replace(",", "."));
          if (ev.target.value.trim() && Number.isFinite(n)) aoMudar(n);
          else ev.target.value = String(valor).replace(".", ",");
        }}
      />
    );
  if (tipo === "lista") {
    const itensDaLista = valor as string[],
      juntarA = (c: HTMLInputElement) => {
        const novos = separarValores(c.value).filter(
          (x) => !itensDaLista.includes(x),
        );
        c.value = "";
        if (novos.length) aoMudar([...itensDaLista, ...novos]);
      };
    return (
      <div
        className="varios-valores"
        onClick={(ev) => {
          if (!(ev.target as Element).closest("button"))
            ev.currentTarget.querySelector("input")!.focus();
        }}
      >
        {itensDaLista.map((x, k) => (
          <span key={`${x}${k}`}>
            {x}
            <button
              type="button"
              aria-label={t("Remover “{0}”", x)}
              onClick={() => aoMudar(itensDaLista.toSpliced(k, 1))}
            >
              <Icone nome="fechar" tamanho={11} />
            </button>
          </span>
        ))}
        <input
          aria-label={t("Adicionar a {0}", nome)}
          placeholder={itensDaLista.length ? "" : t("Vazio")}
          list={lista}
          spellCheck={false}
          onKeyDown={(ev) => {
            if (ev.key === "Enter" || ev.key === ",") {
              ev.preventDefault();
              juntarA(ev.currentTarget);
            }
            if (
              ev.key === "Backspace" &&
              !ev.currentTarget.value &&
              itensDaLista.length
            )
              aoMudar(itensDaLista.slice(0, -1));
          }}
          onBlur={(ev) => juntarA(ev.target)}
        />
        <datalist id={lista}>
          {valoresUsados(nome).map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      </div>
    );
  }
  return (
    <>
      <input
        key={valor as string}
        aria-label={nome}
        defaultValue={valor as string}
        placeholder={t("Vazio")}
        list={lista}
        spellCheck={false}
        onKeyDown={enter}
        onBlur={(ev) => {
          if (ev.target.value !== valor) aoMudar(ev.target.value.trim());
        }}
      />
      <datalist id={lista}>
        {valoresUsados(nome).map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
    </>
  );
}
export function Propriedades({ id }: { id: string }) {
  const item = itens.get(id)!,
    props = item.propriedades ?? {},
    [novo, setNovo] = useState(false),
    caixa = useRef<HTMLDivElement>(null);
  const mudar = (nome: string, v: Valor) =>
    definirPropriedades(id, { ...itens.get(id)?.propriedades, [nome]: v });
  /** Trocar o nome mantém o lugar na lista. */
  const renomear = (de: string, para: string) => {
    const p = para.trim().replace(/[[\]:]/g, "");
    if (!p || p === de || p in props) return false;
    definirPropriedades(
      id,
      Object.fromEntries(
        Object.entries(props).map(([k, v]) => [k === de ? p : k, v]),
      ),
    );
    return true;
  };
  const tirar = (nome: string) => {
    const { [nome]: _, ...resto } = props;
    definirPropriedades(id, resto);
  };
  const criar = (nome: string) => {
    const n = nome.trim().replace(/[[\]:]/g, "");
    setNovo(false);
    if (!n || n in props) return;
    // O tipo já usado neste campo em outra nota é o mais provável.
    const outro = [...itens.values()].find(
        (i) => i.propriedades?.[n] !== undefined,
      )?.propriedades![n],
      tipo =
        outro !== undefined
          ? tipoDe(outro)
          : /^(etiquetas|tags)$/i.test(n)
            ? "lista"
            : "texto";
    mudar(
      n,
      tipo === "marcado"
        ? false
        : tipo === "lista"
          ? []
          : tipo === "numero"
            ? 0
            : tipo === "dia"
              ? hoje()
              : "",
    );
    requestAnimationFrame(() =>
      [...(caixa.current?.querySelectorAll<HTMLElement>(".propriedade") ?? [])]
        .at(-1)
        ?.querySelector<HTMLElement>(".valor input, .valor button")
        ?.focus(),
    );
  };
  return (
    <div className="propriedades" ref={caixa}>
      {Object.entries(props).map(([nome, valor]) => {
        const tipo = tipoDe(valor),
          [, nomeDoTipo, icone] = TIPOS.find(([x]) => x === tipo)!;
        return (
          <div key={nome} className="propriedade">
            <span className="tipo" title={nomeDoTipo}>
              <Icone nome={icone} tamanho={15} />
              <select
                aria-label={t("Tipo de “{0}”", nome)}
                value={tipo}
                onChange={(ev) => {
                  if (ev.target.value === "remover") tirar(nome);
                  else
                    mudar(
                      nome,
                      converterValor(valor, ev.target.value as TipoDeCampo),
                    );
                }}
              >
                {TIPOS.map(([x, n]) => (
                  <option key={x} value={x}>
                    {n}
                  </option>
                ))}
                <option value="remover">{t("Remover")}</option>
              </select>
            </span>
            <input
              className="nome-do-campo"
              key={nome}
              defaultValue={nome}
              aria-label={t("Nome da propriedade")}
              spellCheck={false}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") ev.currentTarget.blur();
              }}
              onBlur={(ev) => {
                if (!ev.target.value.trim()) tirar(nome);
                else if (
                  ev.target.value !== nome &&
                  !renomear(nome, ev.target.value)
                )
                  ev.target.value = nome;
              }}
            />
            <div className="valor" title={valorEscrito(valor)}>
              <Campo
                nome={nome}
                valor={valor}
                aoMudar={(v) => mudar(nome, v)}
              />
            </div>
          </div>
        );
      })}
      {novo ? (
        <>
          <input
            className="novo-campo"
            autoFocus
            list="campos-usados"
            placeholder={t("Nome da propriedade")}
            aria-label={t("Nome da propriedade")}
            spellCheck={false}
            onBlur={(ev) => criar(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") ev.currentTarget.blur();
              if (ev.key === "Escape") {
                ev.stopPropagation();
                ev.currentTarget.value = "";
                ev.currentTarget.blur();
              }
            }}
          />
          <datalist id="campos-usados">
            {camposUsados()
              .filter((x) => !(x in props))
              .map((x) => (
                <option key={x} value={x} />
              ))}
          </datalist>
        </>
      ) : (
        <button
          type="button"
          className="adicionar"
          onClick={() => setNovo(true)}
        >
          <Icone nome="arquivo" tamanho={15} />
          {t("Adicionar propriedade")}
        </button>
      )}
    </div>
  );
}
