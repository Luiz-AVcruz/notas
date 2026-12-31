// Anotar algo rápido, sem sair da nota em que se está.
import { useAoMudar } from "./ganchos";
import { t } from "./idiomas";
import { useEffect, useRef, useState } from "react";
import { Fragment } from "prosemirror-model";
import { avisarUsuario, acoes } from "./acoes";
import { converter } from "../trazer/markdown.mjs";
import {
  antesDeFechar,
  criar,
  descreverLugar,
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
import {
  acharParaMarkdown,
  agruparNumPasso,
  registrarAcao,
} from "./documentos";

const n = esquema.nodes;
/** As notas em que se pode salvar. Com título repetido, o nome diz também onde cada uma fica. */
function notasDeDestino() {
  const notas = [...itens.values()].filter(
      (i) => i.tipo === "nota" && i.titulo,
    ),
    vezes = new Map<string, number>(),
    usados = new Set<string>();
  for (const { titulo } of notas)
    vezes.set(normalizar(titulo), (vezes.get(normalizar(titulo)) ?? 0) + 1);
  return notas.map((i) => {
    const onde = vezes.get(normalizar(i.titulo))! > 1 && descreverLugar(i),
      base = onde ? `${i.titulo} (${onde})` : i.titulo;
    let nome = base;
    for (let k = 2; usados.has(normalizar(nome)); k++) nome = `${base} ${k}`;
    usados.add(normalizar(nome));
    return { id: i.id, nome, titulo: i.titulo };
  });
}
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
    semPropriedades: true,
    avisar: () => {},
    achar: (alvo: string, ponto?: string) => {
      const x = acharParaMarkdown(alvo, ponto, nota);
      return x && "nota" in x ? { ...x, soLink: true } : null;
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
/** O que se escreve fica guardado até ser salvo ou descartado, para não se perder se o Notas parar. */
const RASCUNHO = "notas:rascunho";
export const rascunhoDaNotaRapida = () => localStorage.getItem(RASCUNHO) ?? "";
const guardarRascunho = (texto: string) =>
  texto.trim()
    ? localStorage.setItem(RASCUNHO, texto)
    : localStorage.removeItem(RASCUNHO);
export function NotaRapida() {
  const { captura } = menus.useEstado(),
    { notaDeCaptura } = preferencias.useEstado(),
    [texto, setTexto] = useState(rascunhoDaNotaRapida),
    /** Nulo enquanto não se mexe no campo: vale a nota de sempre. */
    [escrito, setEscrito] = useState<string | null>(null),
    campo = useRef<HTMLTextAreaElement>(null);
  useLista();
  useEffect(() => {
    if (captura) campo.current?.focus();
  }, [captura]);
  useAoMudar(captura, () => {
    setTexto(captura ? rascunhoDaNotaRapida() : "");
    setEscrito(null);
  });
  const saindo = useRef(false);
  useEffect(() => {
    if (!captura) return;
    const salvar = () => {
      saindo.current = true;
      campo.current?.form?.requestSubmit();
      saindo.current = false;
    };
    antesDeFechar.add(salvar);
    return () => void antesDeFechar.delete(salvar);
  }, [captura]);
  if (!captura) return null;
  const destinos = notasDeDestino(),
    padrao =
      destinos.find((d) => d.id === notaDeCaptura)?.nome ??
      t("Caixa de entrada"),
    onde = escrito ?? padrao,
    procurado = normalizar(onde.trim() || padrao),
    iguais = destinos.filter((d) => normalizar(d.titulo) === procurado),
    destino =
      destinos.find((d) => normalizar(d.nome) === procurado) ??
      (iguais.length === 1 ? iguais[0] : undefined),
    emDuvida = !destino && iguais.length > 1;
  const fechar = () => {
    guardarRascunho("");
    menus.mudar({ captura: false });
    const { editor } = foco.ler();
    if (editor && !editor.vista.isDestroyed) editor.vista.focus();
  };
  const guardar = () => {
    if (!texto.trim() || (emDuvida && !saindo.current)) return;
    const nome = onde.trim() || padrao,
      nota =
        destino?.id ??
        // Ao fechar o Notas não há a quem perguntar: vai para a primeira com esse nome.
        iguais[0]?.id ??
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
          onChange={(e) => {
            setTexto(e.target.value);
            guardarRascunho(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              guardar();
            }
          }}
        />
        {emDuvida && (
          <p className="em-duvida" role="alert">
            {t(
              "Há mais de uma nota “{0}”. Escolha na lista em qual salvar.",
              onde.trim(),
            )}
          </p>
        )}
        <footer>
          <label>
            {t("Salvar em")}
            <input
              value={onde}
              list="notas-de-captura"
              aria-label={t("Nota de destino")}
              spellCheck={false}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setEscrito(e.target.value)}
            />
          </label>
          <datalist id="notas-de-captura">
            {destinos.map((d) => (
              <option key={d.id} value={d.nome} />
            ))}
          </datalist>
          {destino && (
            <button
              type="button"
              onClick={() => {
                fechar();
                acoes.abrir(destino.id, { como: "aqui" });
              }}
            >
              <Icone nome="extrair" tamanho={15} />
              {t("Abrir")}
            </button>
          )}
          <button
            type="submit"
            className="principal"
            disabled={!texto.trim() || emDuvida}
          >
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
