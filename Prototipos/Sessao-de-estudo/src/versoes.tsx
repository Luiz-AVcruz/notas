// Como a nota era antes. O servidor guarda uma cópia de tempos em tempos, enquanto ela muda.
import { useAoMudar } from "./ganchos";
import { regiao, t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import { Node } from "prosemirror-model";
import { avisarUsuario } from "./acoes";
import { cabecalho, gravarTudo, itens, formatarQuando } from "./acervo";
import { contar } from "./contar";
import { trechosDaNota } from "./acervo";
import { esquema } from "./esquema";
import { Icone } from "./icones";
import { menus } from "./menus";
import { Miniatura } from "./miniatura";
import { foco } from "./pagina";
import { mudarPorFora, registrarAcao } from "./documentos";

interface Versao {
  id: string;
  quando: string;
  titulo: string;
  conteudo: any;
}
export function Versoes() {
  const { versoes: id } = menus.useEstado(),
    [lista, setLista] = useState<Versao[] | null>(null),
    [atual, setAtual] = useState(0),
    [erro, setErro] = useState(""),
    caixa = useRef<HTMLDivElement>(null);
  useAoMudar(id, () => {
    setLista(null);
    setAtual(0);
    setErro("");
  });
  useEffect(() => {
    if (!id) return;
    caixa.current?.focus();
    let vivo = true;
    // A rota não existe num servidor que está aberto desde antes dela.
    fetch(`/api/versoes/${id}`)
      .then(async (r) => {
        if (!r.ok) throw r.status;
        const l = await r.json();
        if (vivo) setLista(l);
      })
      .catch((e) => {
        if (vivo)
          setErro(
            e === 404
              ? t(
                  "As versões começam a ser guardadas depois de fechar e abrir o Notas.",
                )
              : t("Não foi possível ler as versões."),
          );
      });
    return () => {
      vivo = false;
    };
  }, [id]);
  if (!id || !itens.has(id)) return null;
  const fechar = () => {
      menus.mudar({ versoes: null });
      const { editor } = foco.ler();
      if (editor && !editor.vista.isDestroyed) editor.vista.focus();
    },
    v = lista?.[atual];
  const restaurar = async () => {
    if (!v) return;
    try {
      const nova = Node.fromJSON(esquema, v.conteudo);
      nova.check();
      // O texto de agora também vira uma versão, para a troca não custar nada.
      await gravarTudo();
      await fetch(`/api/versoes/${id}`, {
        method: "POST",
        headers: cabecalho(),
      });
      let antes: Node | null = null;
      const trocar = (doc: Node) =>
        mudarPorFora(id, (tr) => {
          antes = tr.doc;
          tr.replaceWith(0, tr.doc.content.size, doc.content);
          if (tr.doc.attrs.larga !== doc.attrs.larga)
            tr.setDocAttribute("larga", doc.attrs.larga);
        });
      fechar();
      if (trocar(nova)) {
        const velho = antes!;
        const desfazer = registrarAcao(
          () => trocar(velho),
          () => trocar(nova),
        );
        avisarUsuario(
          t("Versão restaurada: {0}.", formatarQuando(v.quando)),
          desfazer,
        );
      }
    } catch (e) {
      console.error(e);
      setErro(t("Não foi possível restaurar esta versão."));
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
        className="versoes"
        role="dialog"
        aria-label={t("Histórico de versões")}
        ref={caixa}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            fechar();
          }
          if (lista?.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setAtual((x) =>
              Math.max(
                0,
                Math.min(
                  lista.length - 1,
                  x + (e.key === "ArrowDown" ? 1 : -1),
                ),
              ),
            );
          }
        }}
      >
        <aside>
          <h2>{t("Histórico de versões")}</h2>
          {lista?.length ? (
            <ul>
              {lista.map((x, k) => (
                <li key={x.id}>
                  <button
                    type="button"
                    aria-pressed={k === atual}
                    onClick={() => setAtual(k)}
                  >
                    <span>
                      {new Date(x.quando).toLocaleDateString(regiao, {
                        day: "numeric",
                        month: "short",
                      })}
                      ,{" "}
                      {new Date(x.quando).toLocaleTimeString(regiao, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <small>
                      {t(
                        "{0} palavras",
                        contar(
                          trechosDaNota(x.conteudo).map((y) => y.texto),
                        )[0],
                      )}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="nada">
              {erro ||
                (lista
                  ? t(
                      "Ainda não há versões desta nota. Uma é guardada a cada dez minutos de mudanças.",
                    )
                  : "")}
            </p>
          )}
        </aside>
        <div className="uma-versao">
          {v && (
            <>
              <header>
                <strong>{v.titulo || t("Sem título")}</strong>
                <button
                  type="button"
                  className="principal"
                  onClick={() => void restaurar()}
                >
                  {t("Restaurar")}
                </button>
              </header>
              <div className="folha-da-versao">
                <Miniatura key={v.id} conteudo={v.conteudo} inteira />
              </div>
            </>
          )}
        </div>
        <button
          type="button"
          className="fechar-dialogo"
          aria-label={t("Fechar")}
          title={t("Fechar (Esc)")}
          onClick={fechar}
        >
          <Icone nome="fechar" tamanho={17} />
        </button>
      </div>
    </div>
  );
}
