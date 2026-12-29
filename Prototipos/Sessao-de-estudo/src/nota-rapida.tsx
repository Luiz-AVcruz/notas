// Anotar algo rápido, sem sair da nota em que se está.
import { useAoMudar } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import { Fragment } from "prosemirror-model";
import { avisarUsuario, acoes } from "./acoes";
import { converter } from "../trazer/markdown.mjs";
import {
  criar,
  estudo,
  itens,
  normalizar,
  notaVazia,
  useLista,
} from "./acervo";
import { lerDia } from "./datas";
import { esquema } from "./esquema";
import { Icone } from "./icones";
import { fimDoTexto, alterarComDesfazer } from "./mesclar";
import { preferencias, mudarPreferencias } from "./preferencias";
import { menus } from "./menus";
import { foco } from "./pagina";
import { agruparNumPasso, registrarAcao } from "./documentos";

const n = esquema.nodes;
const encontrarNota = (nome: string) => {
  const q = normalizar(nome.trim());
  return q
    ? [...itens.values()].find(
        (i) => i.tipo === "nota" && normalizar(i.titulo) === q,
      )
    : undefined;
};
/** Acrescenta no fim de uma nota. Um item entra na lista que já estiver lá, em vez de abrir outra. */
export function inserirNotaRapida(texto: string, nota: string) {
  const comDatas = texto.replace(
    /(^|\s)@([\p{L}\d/+.-]+)/gu,
    (tudo, antes, dia) => {
      const d = lerDia(dia);
      return d ? `${antes}📅 ${d}` : tudo;
    },
  );
  const lido = converter(comDatas, {
    titulo: "",
    avisar: () => {},
    achar: (alvo: string) => {
      const i = encontrarNota(alvo);
      return i ? { nota: i.id, titulo: i.titulo } : null;
    },
  });
  let corpo = Fragment.from(
    lido.content.slice(1).map((b: unknown) => esquema.nodeFromJSON(b)),
  );
  if (
    corpo.childCount > 1 &&
    corpo.lastChild!.type === n.paragraph &&
    !corpo.lastChild!.content.size
  )
    corpo = corpo.cut(0, corpo.size - 2);
  const inserir = () =>
    alterarComDesfazer(nota, (tr) => {
      const fim = fimDoTexto(tr.doc),
        ultimo = tr.doc.resolve(fim).nodeBefore,
        primeiro = corpo.firstChild!;
      const vazio =
        tr.doc.childCount === 2 &&
        ultimo?.type === n.paragraph &&
        !ultimo.content.size;
      if (
        ultimo &&
        corpo.childCount === 1 &&
        primeiro.type === ultimo.type &&
        (primeiro.type === n.bullet_list || primeiro.type === n.ordered_list)
      )
        tr.insert(fim - 1, primeiro.content);
      else tr.replaceWith(vazio ? fim - ultimo.nodeSize : fim, fim, corpo);
      if (tr.doc.lastChild!.type !== n.paragraph)
        tr.insert(tr.doc.content.size, n.paragraph.create());
    });
  return inserir;
}
export function NotaRapida() {
  const { captura } = menus.useEstado(),
    { notaDeCaptura } = preferencias.useEstado(),
    [texto, setTexto] = useState(""),
    padrao = itens.get(notaDeCaptura)?.titulo ?? t("Caixa de entrada"),
    [onde, setOnde] = useState(padrao),
    campo = useRef<HTMLTextAreaElement>(null);
  useLista();
  useEffect(() => {
    if (captura) campo.current?.focus();
  }, [captura]);
  useAoMudar(captura, () => {
    setTexto("");
    setOnde(padrao);
  });
  if (!captura) return null;
  const fechar = () => {
    menus.mudar({ captura: false });
    const { editor } = foco.ler();
    if (editor && !editor.vista.isDestroyed) editor.vista.focus();
  };
  const guardar = () => {
    if (!texto.trim()) return;
    const nome = onde.trim() || padrao,
      nota =
        encontrarNota(nome)?.id ??
        criar("nota", nome, notaVazia(nome), { [estudo().id]: "" }).id;
    fechar();
    agruparNumPasso(() => {
      const por = inserirNotaRapida(texto.trim(), nota);
      let volta = por();
      mudarPreferencias({ notaDeCaptura: nota });
      avisarUsuario(
        t("Adicionado a “{0}”.", itens.get(nota)!.titulo),
        registrarAcao(
          () => volta?.(),
          () => {
            volta = por();
          },
        ),
      );
    });
  };
  return (
    <div
      className="cortina"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
    >
      <form
        className="busca captura"
        role="dialog"
        aria-label={t("Nota rápida")}
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            fechar();
          }
        }}
      >
        <textarea
          ref={campo}
          rows={4}
          value={texto}
          placeholder={t(
            "Escreva uma nota… Use - [ ] para tarefa e @sexta para data",
          )}
          aria-label={t("Nota")}
          spellCheck={false}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              guardar();
            }
          }}
        />
        <footer>
          <label>
            {t("Salvar em")}
            <input
              value={onde}
              list="notas-de-captura"
              aria-label={t("Nota de destino")}
              spellCheck={false}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setOnde(e.target.value)}
            />
          </label>
          <datalist id="notas-de-captura">
            {[...itens.values()]
              .filter((i) => i.tipo === "nota" && i.titulo)
              .map((i) => (
                <option key={i.id} value={i.titulo} />
              ))}
          </datalist>
          {!!encontrarNota(onde) && (
            <button
              type="button"
              onClick={() => {
                fechar();
                acoes.abrir(encontrarNota(onde)!.id, { como: "aqui" });
              }}
            >
              <Icone nome="extrair" tamanho={15} />
              {t("Abrir")}
            </button>
          )}
          <button type="submit" className="principal" disabled={!texto.trim()}>
            {t("Salvar")}
          </button>
        </footer>
      </form>
    </div>
  );
}

/** O que um modelo pergunta antes de virar nota. */
export function PerguntasDoModelo() {
  const { perguntas: p } = menus.useEstado(),
    caixa = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (p) caixa.current?.querySelector<HTMLElement>("input, select")?.focus();
  }, [p]);
  if (!p) return null;
  const fechar = () => {
    menus.mudar({ perguntas: null });
    const { editor } = foco.ler();
    if (editor && !editor.vista.isDestroyed) editor.vista.focus();
  };
  return (
    <div
      className="cortina"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
    >
      <form
        className="busca perguntas"
        ref={caixa}
        role="dialog"
        aria-label={p.nome}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            fechar();
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            respostas = Object.fromEntries(
              p.perguntas.map((x, k) => [
                x.nome,
                String(f.get(`p${k}`) ?? "").trim(),
              ]),
            );
          menus.mudar({ perguntas: null });
          p.pronto(respostas);
        }}
      >
        <h2>{p.nome}</h2>
        {p.perguntas.map((x, k) => (
          <label key={x.nome}>
            <span>{x.nome}</span>
            {x.opcoes.length ? (
              <select name={`p${k}`}>
                {x.opcoes.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input name={`p${k}`} autoComplete="off" spellCheck={false} />
            )}
          </label>
        ))}
        <footer>
          <button type="button" onClick={fechar}>
            {t("Cancelar")}
          </button>
          <button type="submit" className="principal">
            {t("Criar")}
          </button>
        </footer>
      </form>
    </div>
  );
}
