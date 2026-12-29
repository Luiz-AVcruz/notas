// Os espaços: a troca com um clique na barra de atividades e a janelinha em que se dá nome, ícone, cor e tema a cada um.
import { useAoMudar } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { irParaInicio } from "./abas";
import {
  lerArrastado,
  definirArrastado,
  avisarUsuario,
  idsArrastados,
  iniciarArraste,
} from "./acoes";
import {
  ajustarEstudo,
  criarEstudo,
  estudo,
  estudos,
  estudosEmOrdem,
  itens,
  lugares,
  moverEstudo,
  descreverLugar,
  podeExcluirEstudo,
  excluirEstudo,
  trocarEstudo,
  useEstudo,
  useLista,
  type Estudo,
} from "./acervo";
import { CORES_DE_PASTA } from "./cores";
import { definirDestino } from "./previa-do-arraste";
import { ICONES, Icone } from "./icones";
import { PALETAS } from "./preferencias";
import { menus } from "./menus";
import { Deslizar } from "./animacoes";
import { moverVarias } from "./pastas";
import { mudarPorFora, registrarAcao } from "./documentos";

export function SimboloDoEspaco({
  e,
  tamanho = 30,
}: {
  e: Pick<Estudo, "nome" | "icone" | "cor">;
  tamanho?: number;
}) {
  return (
    <span
      className={`simbolo${e.cor === undefined ? " sem-cor" : ""}`}
      data-pasta={e.cor ?? ""}
      style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.53 }}
      aria-hidden="true"
    >
      {e.icone ? (
        <Icone nome={e.icone} tamanho={Math.round(tamanho * 0.66)} />
      ) : (
        ([...e.nome.trim()][0]?.toUpperCase() ?? "A")
      )}
    </span>
  );
}
export function excluirEspaco(id: string) {
  const nome = estudos.find((e) => e.id === id)?.nome,
    trazer = excluirEstudo(id);
  if (!trazer) return;
  let volta = trazer;
  avisarUsuario(
    t("O espaço “{0}” foi excluído.", nome ?? ""),
    registrarAcao(
      () => volta(),
      () => {
        volta = excluirEstudo(id) ?? volta;
      },
    ),
  );
}

/** Clicar no espaço em que já se está leva ao início dele. */
export function Espacos() {
  const atual = useEstudo(),
    { espaco } = menus.useEstado(),
    [alvo, setAlvo] = useState<string | null>(null),
    levado = useRef<string | null>(null),
    caixa = useRef<HTMLDivElement>(null);
  useLista();
  const lista = estudosEmOrdem();
  const notas = () =>
    idsArrastados(lerArrastado()).filter(
      (id) => itens.get(id)?.tipo === "nota",
    );
  /** Um espaço cai entre dois outros. Uma nota cai dentro de um. */
  const onde = (ev: React.DragEvent): string | null => {
    const caixas = [
      ...ev.currentTarget.querySelectorAll<HTMLElement>("[data-espaco]"),
    ];
    if (levado.current) {
      const i = caixas.findIndex((c) => {
        const r = c.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      });
      return i < 0 ? "fim" : `antes:${caixas[i].dataset.espaco}`;
    }
    const id = (ev.target as HTMLElement).closest<HTMLElement>("[data-espaco]")
      ?.dataset.espaco;
    return id && notas().some((n) => !(id in lugares(itens.get(n)!)))
      ? `dentro:${id}`
      : null;
  };
  const soltar = (ev: React.DragEvent) => {
    const a = onde(ev),
      ids = notas();
    setAlvo(null);
    if (!a) return;
    ev.preventDefault();
    const cai = levado.current ?? a.slice(7);
    definirDestino(() =>
      caixa.current?.querySelector(`[data-espaco="${CSS.escape(cai)}"]`),
    );
    if (levado.current)
      moverEstudo(levado.current, a === "fim" ? undefined : a.slice(6));
    else if (ids.length) {
      const para = a.slice(7),
        primeira = itens.get(ids[0])!,
        la = descreverLugar({ ...primeira, em: { [para]: "" } });
      definirArrastado(null);
      moverVarias(
        ids,
        (i) => {
          const { [atual.id]: _, ...resto } = lugares(i);
          return { ...resto, [para]: resto[para] ?? "" };
        },
        ids.length > 1
          ? t("{0} notas agora ficam em {1}.", ids.length, la)
          : t("“{0}” agora fica em {1}.", primeira.titulo, la),
      );
    }
  };
  const editar = (id: string | undefined, b: HTMLElement) => {
    const r = b.getBoundingClientRect();
    menus.mudar({ espaco: { id, x: r.right + 8, y: r.top } });
  };
  return (
    <Deslizar dentro={caixa} itens="[data-espaco]">
      <div
        ref={caixa}
        className={`espacos${alvo === "fim" ? " no-fim" : ""}`}
        role="group"
        aria-label={t("Espaços")}
        onDragOver={(ev) => {
          const a = onde(ev);
          if (a) ev.preventDefault();
          setAlvo(a);
        }}
        onDragLeave={(ev) => {
          if (!ev.currentTarget.contains(ev.relatedTarget as Node | null))
            setAlvo(null);
        }}
        onDrop={soltar}
      >
        {lista.map((e, i) => (
          <button
            key={e.id}
            type="button"
            draggable
            data-espaco={e.id}
            data-chave={e.id}
            data-pasta={e.cor ?? ""}
            aria-label={t("Espaço {0}", e.nome)}
            aria-pressed={e.id === atual.id}
            title={`${e.nome}${i < 9 ? ` (Alt+${i + 1})` : ""}`}
            className={
              alvo === `antes:${e.id}`
                ? "recebe-antes"
                : alvo === `dentro:${e.id}`
                  ? "recebe"
                  : ""
            }
            onDragStart={(ev) => {
              levado.current = e.id;
              iniciarArraste(ev, { tipo: "espaco" }, e.nome);
            }}
            onDragEnd={() => {
              levado.current = null;
              definirArrastado(null);
              setAlvo(null);
            }}
            onClick={() => {
              if (e.id === atual.id) irParaInicio();
              else trocarEstudo(e.id);
            }}
            onContextMenu={(ev) => {
              ev.preventDefault();
              editar(e.id, ev.currentTarget);
            }}
          >
            <SimboloDoEspaco e={e} />
          </button>
        ))}
        <button
          type="button"
          className="novo"
          aria-label={t("Novo espaço")}
          title={t("Novo espaço")}
          aria-expanded={!!espaco && !espaco.id}
          onClick={(ev) => editar(undefined, ev.currentTarget)}
        >
          <Icone nome="arquivo" tamanho={18} />
        </button>
      </div>
    </Deslizar>
  );
}

/** O título do início acompanha o nome do espaço, enquanto ninguém o tiver mudado. */
function renomear(e: Estudo, nome: string) {
  const inicio = e.inicio === undefined ? undefined : itens.get(e.inicio);
  ajustarEstudo(e.id, { nome });
  if (inicio?.titulo === e.nome)
    mudarPorFora(inicio.id, (tr) => {
      tr.insertText(nome, 1, tr.doc.firstChild!.nodeSize - 1);
    });
}
export function EditarEspaco() {
  const { espaco: m } = menus.useEstado(),
    caixa = useRef<HTMLDivElement>(null),
    [novo, setNovo] = useState<Pick<Estudo, "nome" | "icone" | "cor" | "tema">>(
      { nome: "" },
    );
  useEstudo();
  useLista();
  const fechar = () => menus.mudar({ espaco: null });
  useAoMudar(m, () => setNovo({ nome: "" }));
  useEffect(() => {
    if (!m) return;
    const fora = (ev: PointerEvent) => {
      if (!caixa.current?.contains(ev.target as Node)) fechar();
    };
    addEventListener("pointerdown", fora, true);
    const campo = caixa.current?.querySelector("input");
    campo?.focus();
    campo?.select();
    return () => removeEventListener("pointerdown", fora, true);
  }, [m]);
  useLayoutEffect(() => {
    if (!m || !caixa.current) return;
    const { offsetWidth: l, offsetHeight: a } = caixa.current;
    Object.assign(caixa.current.style, {
      left: `${Math.max(8, Math.min(m.x, innerWidth - l - 8))}px`,
      top: `${Math.max(8, Math.min(m.y, innerHeight - a - 8))}px`,
    });
  }, [m]);
  const deles =
    m?.id === undefined ? undefined : estudos.find((e) => e.id === m.id);
  if (!m || (m.id !== undefined && !deles)) return null;
  const e = deles ?? novo,
    mudar = (x: Partial<typeof novo>) => {
      if (deles) {
        if (x.nome === undefined) ajustarEstudo(deles.id, x);
        else if (x.nome.trim()) renomear(deles, x.nome.trim());
      } else setNovo((n) => ({ ...n, ...x }));
    };
  const criar = () => {
    const nome = novo.nome.trim();
    if (!nome) return;
    fechar();
    criarEstudo(nome, { icone: novo.icone, cor: novo.cor, tema: novo.tema });
  };
  return (
    <div
      className="flutuante menu editar-espaco"
      role="dialog"
      aria-label={deles ? t("Editar espaço") : t("Novo espaço")}
      ref={caixa}
      style={{ left: m.x, top: m.y }}
      onContextMenu={(ev) => {
        if (!(ev.target as HTMLElement).matches("input")) ev.preventDefault();
      }}
      onKeyDown={(ev) => {
        if (ev.key === "Escape") {
          ev.stopPropagation();
          fechar();
        }
      }}
    >
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          if (deles) fechar();
          else criar();
        }}
      >
        <SimboloDoEspaco e={e} tamanho={34} />
        <input
          key={m.id ?? "novo"}
          defaultValue={e.nome}
          onChange={(ev) => mudar({ nome: ev.target.value })}
          placeholder={t("Nome do espaço")}
          aria-label={t("Nome do espaço")}
          spellCheck={false}
        />
        {!deles && (
          <button type="submit" disabled={!novo.nome.trim()}>
            {t("Criar")}
          </button>
        )}
      </form>
      <div
        className="cores-da-pasta"
        role="radiogroup"
        aria-label={t("Cor do espaço")}
      >
        <button
          type="button"
          role="radio"
          className="amostra sem"
          aria-label={t("Sem cor")}
          title={t("Sem cor")}
          aria-checked={e.cor === undefined}
          onClick={() => mudar({ cor: undefined })}
        />
        {CORES_DE_PASTA.map((nome, c) => (
          <button
            key={nome}
            type="button"
            role="radio"
            className="amostra"
            data-pasta={c}
            aria-label={nome}
            title={nome}
            aria-checked={e.cor === c}
            onClick={() => mudar({ cor: c })}
          />
        ))}
      </div>
      <div
        className="icones-do-espaco"
        role="radiogroup"
        aria-label={t("Ícone do espaço")}
      >
        <button
          type="button"
          role="radio"
          aria-label={t("Primeira letra")}
          title={t("Primeira letra")}
          aria-checked={!e.icone}
          onClick={() => mudar({ icone: undefined })}
        >
          <b>{[...e.nome.trim()][0]?.toUpperCase() ?? "A"}</b>
        </button>
        {ICONES.map(([icone, nome]) => (
          <button
            key={icone}
            type="button"
            role="radio"
            aria-label={nome}
            title={nome}
            aria-checked={e.icone === icone}
            onClick={() => mudar({ icone })}
          >
            <Icone nome={icone} tamanho={19} />
          </button>
        ))}
      </div>
      <label className="tema-do-espaco">
        <span>{t("Tema")}</span>
        <span className="selecionar">
          <select
            value={e.tema ?? ""}
            onChange={(ev) => mudar({ tema: ev.target.value || undefined })}
          >
            <option value="">{t("Mesmo de todos os espaços")}</option>
            {PALETAS.map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
          <Icone nome="baixo" tamanho={14} />
        </span>
      </label>
      {deles && estudos.length > 1 && (
        <>
          <hr />
          <button
            type="button"
            disabled={!podeExcluirEstudo(deles.id)}
            title={
              podeExcluirEstudo(deles.id)
                ? undefined
                : t("Mova ou exclua antes as notas deste espaço")
            }
            onClick={() => {
              fechar();
              excluirEspaco(deles.id);
            }}
          >
            <Icone nome="lixeira" tamanho={17} />
            {t("Excluir espaço")}
          </button>
        </>
      )}
    </div>
  );
}
/** Para abrir a janelinha de fora da barra, junto do nome do espaço. */
export function abrirMenuDoEspaco(id?: string) {
  const r = document
    .querySelector(id ? `[data-espaco="${CSS.escape(id)}"]` : ".espacos .novo")
    ?.getBoundingClientRect();
  menus.mudar({ espaco: { id, x: (r?.right ?? 48) + 8, y: r?.top ?? 60 } });
}
export const irParaEspaco = (i: number) => {
  const e = estudosEmOrdem()[i];
  if (e && e.id !== estudo().id) trocarEstudo(e.id);
};
