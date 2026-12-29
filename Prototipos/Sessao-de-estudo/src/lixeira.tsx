// O que foi excluído, com a opção de trazer de volta.
import { useAoMudar } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import { acoes, avisarUsuario } from "./acoes";
import {
  iconeDoItem,
  lerLixeira,
  NOME_TIPO,
  normalizar,
  formatarQuando,
  restaurar,
  trechosDaNota,
  type NaLixeira,
} from "./acervo";
import { Icone } from "./icones";
import { menus } from "./menus";
import { foco } from "./pagina";

const trechoInicial = (x: NaLixeira) =>
  x.item.tipo === "nota"
    ? trechosDaNota(x.item.conteudo)
        .slice(0, 4)
        .map((t) => t.texto)
        .join(" ")
        .slice(0, 160)
    : "";
export function Lixeira() {
  const { lixeira } = menus.useEstado(),
    [lista, setLista] = useState<NaLixeira[] | null>(null),
    [filtro, setFiltro] = useState(""),
    [erro, setErro] = useState(false),
    campo = useRef<HTMLInputElement>(null);
  useAoMudar(lixeira, () => {
    setFiltro("");
    setErro(false);
    setLista(null);
  });
  useEffect(() => {
    if (!lixeira) return;
    campo.current?.focus();
    lerLixeira().then(setLista, () => setErro(true));
  }, [lixeira]);
  if (!lixeira) return null;
  const fechar = () => {
    menus.mudar({ lixeira: false });
    const { editor } = foco.ler();
    if (editor && !editor.vista.isDestroyed) editor.vista.focus();
  };
  const q = normalizar(filtro.trim()),
    visiveis = lista?.filter(
      (x) => !q || normalizar(x.item.titulo).includes(q),
    );
  const restaurarItem = (x: NaLixeira) => {
    restaurar(x.item);
    setLista((l) => l?.filter((y) => y !== x) ?? null);
    if (x.item.tipo === "nota") {
      fechar();
      acoes.abrir(x.item.id, { como: "aqui" });
    } else avisarUsuario(t("“{0}” voltou para o espaço.", x.item.titulo));
  };
  return (
    <div
      className="cortina"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
    >
      <div
        className="busca lixeira"
        role="dialog"
        aria-label={t("Lixeira")}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            fechar();
          }
        }}
      >
        <label>
          <Icone nome="lixeira" tamanho={20} />
          <input
            ref={campo}
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder={t("Lixeira")}
            aria-label={t("Filtrar a lixeira")}
            spellCheck={false}
          />
        </label>
        <ul>
          {visiveis?.map((x) => (
            <li key={x.item.id}>
              <Icone nome={iconeDoItem(x.item)} tamanho={18} />
              <div>
                <strong>{x.item.titulo || t("Sem título")}</strong>
                <small>
                  {x.item.tipo !== "nota" && `${NOME_TIPO[x.item.tipo]} · `}
                  {t("Excluído {0}", formatarQuando(x.quando))}
                </small>
                <p>{trechoInicial(x)}</p>
              </div>
              <button type="button" onClick={() => restaurarItem(x)}>
                {t("Restaurar")}
              </button>
            </li>
          ))}
          {visiveis && !visiveis.length && (
            <li className="nada">
              {q
                ? t("Nenhum resultado para “{0}”.", filtro.trim())
                : t("A lixeira está vazia.")}
            </li>
          )}
          {erro && (
            <li className="nada">{t("Não foi possível ler a lixeira.")}</li>
          )}
        </ul>
      </div>
    </div>
  );
}
