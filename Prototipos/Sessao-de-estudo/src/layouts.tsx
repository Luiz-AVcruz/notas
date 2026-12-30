// Abas e painéis guardados com um nome, para montar a mesma tela de novo.
import { useAoMudar } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import { abasDe } from "./abas";
import { avisarUsuario } from "./acoes";
import {
  estudo,
  garantirInicio,
  itens,
  mudarEstudo,
  novoId,
  useEstudo,
  type Layout,
  nomeDaPasta,
  pastaAberta,
  podeAbrir,
} from "./acervo";
import { Icone } from "./icones";
import {
  alternarBiblioteca,
  alternarDetalhes,
  aparencia,
  preferencias,
  mudarPreferencias,
} from "./preferencias";
import { menus } from "./menus";
import { foco } from "./pagina";

const CAMPOS_DO_LAYOUT = [
  "esquerda",
  "direita",
  "naEsquerda",
  "naDireita",
  "larguraBiblioteca",
  "larguraDetalhes",
] as const;
export function guardarLayout(nome: string) {
  const { lista, atual } = abasDe(estudo()),
    p = preferencias.ler(),
    { biblioteca, detalhes } = aparencia.ler();
  const novo: Layout = {
      nome,
      abas: lista,
      aba: atual,
      painel: {
        ...Object.fromEntries(CAMPOS_DO_LAYOUT.map((k) => [k, p[k]])),
        biblioteca,
        detalhes,
      },
    },
    antes = estudo().layouts ?? [],
    i = antes.findIndex((x) => x.nome === nome);
  mudarEstudo({ layouts: i < 0 ? [...antes, novo] : antes.with(i, novo) });
  avisarUsuario(
    i < 0
      ? t("Layout “{0}” salvo.", nome)
      : t("Layout “{0}” atualizado.", nome),
  );
}
/** Notas excluídas desde então ficam de fora. */
export function abrirLayout(l: Layout) {
  const p = preferencias.ler(),
    { biblioteca, detalhes, ...resto } = l.painel,
    { biblioteca: b, detalhes: d } = aparencia.ler();
  mudarPreferencias(
    Object.fromEntries(
      Object.entries(resto).filter(
        ([k, v]) =>
          (CAMPOS_DO_LAYOUT as readonly string[]).includes(k) &&
          typeof v === typeof p[k as keyof typeof p] &&
          Array.isArray(v) === Array.isArray(p[k as keyof typeof p]),
      ),
    ),
  );
  if (typeof biblioteca === "boolean" && biblioteca !== b) alternarBiblioteca();
  if (typeof detalhes === "boolean" && detalhes !== d) alternarDetalhes();
  const abas = l.abas
    .map((a) => ({
      ...a,
      id: novoId(),
      abertas: a.abertas.filter(podeAbrir),
    }))
    .filter((a) => a.abertas.length);
  if (!abas.length)
    abas.push({ id: novoId(), abertas: [garantirInicio()], ativa: 0 });
  const alvo = l.abas[l.aba]?.abertas.filter(podeAbrir).join(),
    aba = Math.max(
      0,
      abas.findIndex((a) => a.abertas.join() === alvo),
    ),
    { abertas } = abas[aba],
    ativa = Math.min(abas[aba].ativa, abertas.length - 1);
  mudarEstudo({ abas, aba, abertas, ativa });
}
export function Layouts() {
  const { layouts: aberto } = menus.useEstado(),
    e = useEstudo(),
    campo = useRef<HTMLInputElement>(null),
    [nome, setNome] = useState("");
  useEffect(() => {
    if (aberto) campo.current?.focus();
  }, [aberto]);
  useAoMudar(aberto, () => setNome(""));
  if (!aberto) return null;
  const fechar = () => {
      menus.mudar({ layouts: false });
      const { editor } = foco.ler();
      if (editor && !editor.vista.isDestroyed) editor.vista.focus();
    },
    lista = e.layouts ?? [];
  const tirar = (l: Layout) => {
    const antes = estudo().layouts ?? [];
    mudarEstudo({ layouts: antes.filter((x) => x.nome !== l.nome) });
    avisarUsuario(t("Layout “{0}” excluído.", l.nome), () =>
      mudarEstudo({ layouts: antes }),
    );
  };
  return (
    <div
      className="cortina"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) fechar();
      }}
    >
      <div
        className="busca lixeira layouts"
        role="dialog"
        aria-label={t("Layouts")}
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
            const n = nome.trim();
            if (!n) return;
            guardarLayout(n);
            fechar();
          }}
        >
          <label>
            <Icone nome="cartoes" tamanho={20} />
            <input
              ref={campo}
              value={nome}
              onChange={(ev) => setNome(ev.target.value)}
              placeholder={t("Salvar as abas e os painéis de agora como…")}
              aria-label={t("Nome do layout")}
              spellCheck={false}
            />
            <button type="submit" disabled={!nome.trim()}>
              {lista.some((l) => l.nome === nome.trim())
                ? t("Atualizar")
                : t("Salvar")}
            </button>
          </label>
        </form>
        <ul>
          {lista.map((l) => (
            <li key={l.nome}>
              <div>
                <strong>{l.nome}</strong>
                <small>
                  {l.abas
                    .flatMap((a) => a.abertas)
                    .flatMap((id) => {
                      const p = pastaAberta(id);
                      return p !== undefined
                        ? nomeDaPasta(p)
                        : (itens.get(id)?.titulo ?? []);
                    })
                    .slice(0, 5)
                    .join(", ")}
                </small>
              </div>
              <button
                type="button"
                className="lateral"
                aria-label={t("Excluir o layout “{0}”", l.nome)}
                title={t("Excluir")}
                onClick={() => tirar(l)}
              >
                <Icone nome="lixeira" tamanho={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  fechar();
                  abrirLayout(l);
                }}
              >
                {t("Abrir")}
              </button>
            </li>
          ))}
          {!lista.length && (
            <li className="nada">{t("Nenhum layout salvo.")}</li>
          )}
        </ul>
      </div>
    </div>
  );
}
