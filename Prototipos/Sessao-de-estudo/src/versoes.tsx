// Como a nota era antes. O servidor guarda uma cópia de tempos em tempos, enquanto ela muda.
import { useAoMudar } from "./ganchos";
import { regiao, t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import type { Node } from "prosemirror-model";
import { avisarUsuario } from "./acoes";
import {
  alterar,
  avisarAntesDeGravar,
  cabecalho,
  gravarTudo,
  elementosDe,
  itens,
  formatarQuando,
  trechosDaNota,
} from "./acervo";
import { contar } from "./contar";
import { lerNota } from "./esquema";
import { Icone } from "./icones";
import { menus } from "./menus";
import { alterarComDesfazer } from "./mesclar";
import { Miniatura } from "./miniatura";
import { foco } from "./pagina";
import { voltarElementos } from "./quadros";
import { mudarPorFora, notaAberta, registrarAcao } from "./documentos";

interface Versao {
  id: string;
  quando: string;
  titulo: string;
  conteudo: any;
}
const abre = (id: string) => {
  try {
    return !!notaAberta(id);
  } catch {
    return false;
  }
};
export function Versoes() {
  const { versoes: id } = menus.useEstado(),
    [lista, setLista] = useState<Versao[] | null>(null),
    [atual, setAtual] = useState(0),
    [erro, setErro] = useState(""),
    caixa = useRef<HTMLDivElement>(null),
    /** Aumenta a cada pedido e ao fechar. Uma resposta que chega depois disso não vale mais. */
    pedido = useRef(0);
  useAoMudar(id, () => {
    setLista(null);
    setAtual(0);
    setErro("");
  });
  useEffect(() => {
    if (!id) return;
    caixa.current?.focus();
    const pedidos = pedido;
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
      pedidos.current++;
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
    setErro("");
    const meu = ++pedido.current;
    try {
      const quadro = itens.get(id)?.tipo === "quadro";
      let nova: Node | undefined;
      if (!quadro) {
        nova = lerNota(v.conteudo);
      }
      // O texto de agora também vira uma versão, para a troca não custar nada.
      avisarAntesDeGravar();
      const guardado = itens.get(id)?.conteudo;
      if (!(await gravarTudo()))
        throw new Error("o texto de agora não foi salvo");
      const r = await fetch(`/api/versoes/${id}`, {
        method: "POST",
        headers: cabecalho(),
      });
      if (!r.ok) throw new Error(`versão não guardada: ${r.status}`);
      if (pedido.current !== meu) return;
      avisarAntesDeGravar();
      if (itens.get(id)?.conteudo !== guardado)
        throw new Error("a nota mudou enquanto a versão era guardada");
      // Desfazer e refazer mexem só no que a troca mudou. O que se desenhou depois continua.
      const trocarQuadro = () => {
        const levar = (de: any[], para: any[]) => {
          avisarAntesDeGravar();
          const agora = itens.get(id)?.conteudo,
            antes = elementosDe(agora);
          if (!agora) return null;
          const elementos = voltarElementos(antes, de, para);
          alterar(id, { conteudo: { ...agora, elementos } });
          return () => {
            levar(elementos, antes);
            return true;
          };
        };
        return levar(elementosDe(guardado), elementosDe(v.conteudo));
      };
      const trocarNota = (nova: Node) => {
        let larga: unknown;
        const volta = alterarComDesfazer(id, (tr) => {
          larga = tr.doc.attrs.larga;
          tr.replaceWith(0, tr.doc.content.size, nova.content);
          if (larga !== nova.attrs.larga)
            tr.setDocAttribute("larga", nova.attrs.larga);
        });
        return (
          volta &&
          (() => {
            const coube = volta();
            if (coube && larga !== nova.attrs.larga)
              mudarPorFora(id, (tr) => tr.setDocAttribute("larga", larga));
            return coube;
          })
        );
      };
      // Uma nota que não abre recebe a versão inteira. Não há como desfazer, e a de agora fica no histórico. Numa igual, não há o que trocar.
      const igual = nova && abre(id) && notaAberta(id).mestre.doc.eq(nova);
      if (nova && (igual || !abre(id))) {
        if (!igual) alterar(id, { conteudo: nova.toJSON(), titulo: v.titulo });
        fechar();
        return avisarUsuario(
          t("Versão restaurada: {0}.", formatarQuando(v.quando)),
        );
      }
      const trocar = () => (nova ? trocarNota(nova) : trocarQuadro());
      let volta = trocar(),
        desfez = true;
      if (!volta) throw new Error("a nota não aceitou a troca");
      fechar();
      avisarUsuario(
        t("Versão restaurada: {0}.", formatarQuando(v.quando)),
        registrarAcao(
          () => {
            desfez = volta?.() ?? true;
          },
          () => {
            if (desfez) volta = trocar();
          },
          // Refazer troca a nota inteira, e o que se escreveu nela depois tem de ser desfeito antes.
          id,
        ),
      );
    } catch (e) {
      if (pedido.current !== meu) return;
      console.error(e);
      setErro(
        t("Não foi possível restaurar esta versão. A nota ficou como estava."),
      );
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
        className={`versoes${lista?.length ? "" : lista || erro ? " so-aviso" : " carregando"}`}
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
                      {x.conteudo.elementos
                        ? t("{0} elementos", x.conteudo.elementos.length)
                        : t(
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
                {erro && <small role="alert">{erro}</small>}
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
