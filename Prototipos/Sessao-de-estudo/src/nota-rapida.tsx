// Anotar algo rápido, sem sair da nota em que se está.
import { useAoMudar } from "./ganchos";
import { t } from "./idiomas";
import { guardarAqui } from "./lembrancas";
import { useEffect, useRef, useState } from "react";
import { Fragment, type Node } from "prosemirror-model";
import { avisarUsuario, acoes } from "./acoes";
import { converter } from "../trazer/markdown.mjs";
import {
  antesDeFechar,
  criar,
  descreverLugar,
  estudo,
  excluir,
  gravarTudo,
  itens,
  normalizar,
  notaVazia,
  novoId,
  referencias,
  useLista,
  type Item,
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
  notaAberta,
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
/** Só tem o título, e nenhuma outra nota leva a ela. */
const semNada = (id: string) => {
  const nota = itens.get(id);
  return (
    !!nota &&
    !nota.propriedades &&
    !nota.icone &&
    notaAberta(id).mestre.doc.eq(
      esquema.nodeFromJSON(notaVazia(nota.titulo)),
    ) &&
    ![...itens.values()].some((i) => i.id !== id && referencias(i).includes(id))
  );
};
const comoTexto = (texto: string) =>
  Fragment.from(
    texto
      .split("\n")
      .map((l) => n.paragraph.create(null, l ? esquema.text(l) : null)),
  );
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
    tudo: true,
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
  // Sinais sozinhos, como "#", não formam nada em Markdown. Ficam como foram escritos.
  if (corpo.childCount === 1 && corpo.eq(Fragment.from(n.paragraph.create())))
    corpo = comoTexto(texto);
  // Um texto que o editor não aceita entra como foi escrito.
  try {
    corpo.forEach((b) => b.check());
  } catch (e) {
    console.warn("não deu para ler como Markdown", e);
    corpo = comoTexto(texto);
  }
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
  return { inserir, trecho: emSequencia(corpo) };
}
/** Os textos de cada parágrafo, em ordem e separados, para achar um trecho dentro de uma nota. */
function emSequencia(onde: Fragment): string {
  let saida = "";
  onde.descendants((no) => {
    if (no.isTextblock) saida += `\u0001${no.textContent}\u0002`;
  });
  return saida;
}
const vezesNaNota = (doc: Node, trecho: string) =>
  emSequencia(doc.content).split(trecho).length - 1;
/** O que se escreve fica guardado até ser salvo ou descartado, para não se perder se o Notas parar. */
const RASCUNHO = "notas:rascunho",
  DESTINO = "notas:rascunho-destino";
/** Outros textos que esperam: os que já estão numa nota e ainda não chegaram ao disco, e os que voltaram depois de o Notas parar. */
const FILA = "notas:rascunhos";
interface Rascunho {
  id: string;
  texto: string;
  destino: string | null;
  /** Quantas vezes o trecho já estava na nota antes de entrar. Se depois há mais, ele chegou ao disco. */
  posto?: { nota: string; trecho: string; antes: number };
}
/** Os que esta janela já pôs numa nota. */
const aCaminho = new Set<string>();
/** O que não coube no navegador fica só nesta janela. */
let caixaSemEspaco = "";
const semEspaco: Rascunho[] = [];
function lerFila(): Rascunho[] {
  try {
    const lida = JSON.parse(localStorage.getItem(FILA) ?? "[]");
    return lida.filter((r: Rascunho) => r && typeof r.texto === "string");
  } catch {
    return [];
  }
}
function guardarFila(fila: Rascunho[]) {
  if (fila.length) return guardarAqui(FILA, JSON.stringify(fila));
  localStorage.removeItem(FILA);
  return true;
}
/** Passa o que está na caixa para a fila. Sai da caixa antes, porque os dois juntos podem não caber. Se nem assim couber, tudo fica onde estava. */
function porNaFila(mudar: (fila: Rascunho[]) => Rascunho[]) {
  const texto = rascunhoDaNotaRapida(),
    destino = localStorage.getItem(DESTINO),
    fila = lerFila();
  guardarRascunho("", null);
  if (guardarFila(mudar(fila))) return true;
  guardarRascunho(texto, destino);
  return false;
}
const rascunhoDaNotaRapida = () =>
  caixaSemEspaco || (localStorage.getItem(RASCUNHO) ?? "");
/** Com a caixa vazia, o próximo que voltou toma o lugar. */
function trazerDaFila() {
  if (rascunhoDaNotaRapida()) return;
  const daqui = semEspaco.shift();
  if (daqui) return void guardarRascunho(daqui.texto, daqui.destino);
  const fila = lerFila(),
    proximo = fila.find((r) => !aCaminho.has(r.id));
  if (!proximo) return;
  // Os dois juntos podem não caber, então ele sai da fila antes de entrar na caixa.
  guardarFila(fila.filter((r) => r !== proximo));
  guardarRascunho(proximo.texto, proximo.destino);
}
/** O servidor pode ter gravado sem que a resposta chegasse aqui. */
function chegouAoDisco({ posto }: Rascunho) {
  const nota = posto && itens.get(posto.nota);
  if (nota?.tipo !== "nota") return false;
  try {
    return (
      vezesNaNota(notaAberta(nota.id).mestre.doc, posto!.trecho) > posto!.antes
    );
  } catch {
    return false;
  }
}
/** Na partida, com as notas já lidas. Diz se há algo para mostrar na caixa. */
export function retomarRascunhos(): boolean {
  guardarFila(lerFila().filter((r) => !chegouAoDisco(r)));
  // Um que ficou na caixa foi escrito depois dos que estavam a caminho.
  const texto = rascunhoDaNotaRapida(),
    destino = localStorage.getItem(DESTINO);
  if (texto && lerFila().length)
    porNaFila((fila) => [...fila, { id: novoId(), texto, destino }]);
  trazerDaFila();
  return !!rascunhoDaNotaRapida();
}
function guardarRascunho(texto: string, destino: string | null) {
  const cheio = caixaSemEspaco;
  caixaSemEspaco = "";
  if (!texto.trim()) {
    localStorage.removeItem(RASCUNHO);
    return localStorage.removeItem(DESTINO);
  }
  if (!guardarAqui(RASCUNHO, texto)) {
    caixaSemEspaco = texto;
    if (!cheio)
      avisarUsuario(
        t(
          "O texto da nota rápida é grande demais para ficar guardado enquanto você escreve. Salve-o antes de fechar o Notas.",
        ),
      );
  }
  if (destino === null || !guardarAqui(DESTINO, destino))
    localStorage.removeItem(DESTINO);
}
/** A nota escolhida para o rascunho, pelo nome que ela tem agora. Se ela não existe mais, vale o nome escrito. */
function destinoDoRascunho(): string | null {
  const guardado = rascunhoDaNotaRapida() && localStorage.getItem(DESTINO);
  if (!guardado) return null;
  try {
    const [id, nome] = JSON.parse(guardado) as [string | null, string];
    return notasDeDestino().find((d) => d.id === id)?.nome ?? String(nome);
  } catch {
    return null;
  }
}
/** A nota com este nome, ou as que ele pode ser. */
function acharDestino(nome: string, destinos = notasDeDestino()) {
  const q = normalizar(nome.trim()),
    iguais = destinos.filter((d) => normalizar(d.titulo) === q);
  return {
    iguais,
    destino:
      destinos.find((d) => normalizar(d.nome) === q) ??
      (iguais.length === 1 ? iguais[0] : undefined),
  };
}
/** O que foi para uma nota sai da caixa, mas só é esquecido depois de chegar ao disco. */
async function esquecerRascunho(
  texto: string,
  nota: Item,
  posto: Rascunho["posto"],
) {
  const id = novoId();
  aCaminho.add(id);
  const destino = JSON.stringify([nota.id, nota.titulo]),
    naFila = porNaFila((fila) => [...fila, { id, texto, destino, posto }]);
  if (naFila) trazerDaFila();
  while (!(await gravarTudo().catch(() => false)))
    await new Promise((r) => setTimeout(r, 3000));
  guardarFila(lerFila().filter((r) => r.id !== id));
  if (naFila || rascunhoDaNotaRapida() !== texto) return;
  guardarRascunho("", null);
  trazerDaFila();
}
export function NotaRapida() {
  const { captura } = menus.useEstado(),
    { notaDeCaptura } = preferencias.useEstado(),
    [texto, setTexto] = useState(rascunhoDaNotaRapida),
    /** Nulo enquanto não se mexe no campo: vale a nota de sempre. */
    [escrito, setEscrito] = useState(destinoDoRascunho),
    [falhou, setFalhou] = useState(false),
    campo = useRef<HTMLTextAreaElement>(null);
  useLista();
  useEffect(() => {
    if (captura) campo.current?.focus();
  }, [captura]);
  useAoMudar(captura, () => {
    setTexto(captura ? rascunhoDaNotaRapida() : "");
    setEscrito(captura ? destinoDoRascunho() : null);
    setFalhou(false);
  });
  const salvou = useRef(true);
  useEffect(() => {
    if (!captura) return;
    const salvar = () => {
      salvou.current = true;
      campo.current?.form?.requestSubmit();
      return salvou.current;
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
    { destino, iguais } = acharDestino(onde.trim() || padrao, destinos),
    emDuvida = !destino && iguais.length > 1;
  const lembrarRascunho = (texto: string, escrito: string | null) =>
    guardarRascunho(
      texto,
      escrito === null
        ? null
        : JSON.stringify([acharDestino(escrito).destino?.id ?? null, escrito]),
    );
  const fechar = () => {
    menus.mudar({ captura: false });
    const { editor } = foco.ler();
    if (editor && !editor.vista.isDestroyed) editor.vista.focus();
  };
  const descartar = () => {
    const destino = localStorage.getItem(DESTINO);
    guardarRascunho("", null);
    trazerDaFila();
    fechar();
    if (texto.trim())
      avisarUsuario(t("Nota rápida descartada."), () => {
        // O que se começou a escrever depois não é trocado. O descartado aparece em seguida.
        const volta = { id: novoId(), texto, destino };
        if (!rascunhoDaNotaRapida()) guardarRascunho(texto, destino);
        else if (!guardarFila([volta, ...lerFila()])) semEspaco.push(volta);
        menus.mudar({ captura: true });
      });
  };
  const guardar = () => {
    if (!texto.trim()) return;
    salvou.current = false;
    if (emDuvida) return;
    agruparNumPasso(() => {
      const nome = onde.trim() || padrao;
      let nota = destino?.id ?? "",
        por: () => (() => boolean) | null,
        volta: (() => boolean) | null = null,
        posto: Rascunho["posto"],
        desfez = true,
        trazer: (() => void) | null = null;
      try {
        nota ||= criar("nota", nome, notaVazia(nome), {
          [estudo().id]: "",
        }).id;
        const { inserir, trecho } = inserirNotaRapida(texto.trim(), nota);
        por = inserir;
        if (/[^\u0001\u0002]/.test(trecho))
          posto = {
            nota,
            // O começo basta para reconhecer, e o espaço no navegador é curto.
            trecho: trecho.slice(0, 1000),
            antes: vezesNaNota(
              notaAberta(nota).mestre.doc,
              trecho.slice(0, 1000),
            ),
          };
        volta = por();
      } catch (e) {
        console.error(e);
      }
      if (!volta) {
        // O texto continua na janela, para se escolher outra nota.
        if (nota && !destino) excluir(nota);
        return setFalhou(true);
      }
      salvou.current = true;
      void esquecerRascunho(texto, itens.get(nota)!, posto);
      // Outro que voltou depois de o Notas parar aparece em seguida, para não ficar esquecido.
      const outro = rascunhoDaNotaRapida();
      if (outro && outro !== texto) {
        setTexto(outro);
        setEscrito(destinoDoRascunho());
        setFalhou(false);
      } else fechar();
      mudarPreferencias({ notaDeCaptura: nota });
      avisarUsuario(
        t("Adicionado a “{0}”.", itens.get(nota)!.titulo),
        registrarAcao(
          () => {
            desfez = volta?.() ?? true;
            // A nota que nasceu só para receber o texto sai com ele, se nada mais entrou nela.
            if (!destino && desfez && semNada(nota)) trazer = excluir(nota);
          },
          () => {
            trazer?.();
            trazer = null;
            if (desfez) volta = por();
          },
        ),
      );
    });
  };
  return (
    <div
      className="cortina"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) descartar();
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
            descartar();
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
            lembrarRascunho(e.target.value, escrito);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              guardar();
            }
          }}
        />
        {(emDuvida || falhou) && (
          <p className="em-duvida" role="alert">
            {emDuvida
              ? t(
                  "Há mais de uma nota “{0}”. Escolha na lista em qual salvar.",
                  onde.trim(),
                )
              : t(
                  "Não foi possível salvar em “{0}”. Escolha outra nota.",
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
              onChange={(e) => {
                setEscrito(e.target.value);
                setFalhou(false);
                lembrarRascunho(texto, e.target.value);
              }}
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
                if (texto.trim())
                  avisarUsuario(
                    t("O que você escreveu continua na nota rápida."),
                  );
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
