// Uma nota entra no fim de outra, e os links para ela passam a levar à que ficou.
import { t } from "./idiomas";
import { Node, type Fragment } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { acoes, avisarUsuario } from "./acoes";
import { estudo, excluir, itens, usadoEm } from "./acervo";
import { esquema, type Coluna } from "./esquema";
import {
  gravarAlteradas,
  agruparNumPasso,
  mudarPorFora,
  registrarAcao,
  notaAberta,
} from "./documentos";

const n = esquema.nodes;
const citaNota = (colunas: Coluna[], id: string) =>
  colunas.some((c) => c.cartoes.some((x) => x.nota === id));
/** O fim do texto, sem contar a linha vazia que sobra embaixo. */
export function fimDoTexto(doc: Node): number {
  const u = doc.lastChild!;
  return doc.childCount > 2 && u.type === n.paragraph && !u.content.size
    ? doc.content.size - u.nodeSize
    : doc.content.size;
}
/** O menor trecho em que os dois diferem. */
function diferenca(velho: Fragment, novo: Fragment) {
  const de = velho.findDiffStart(novo),
    ate = velho.findDiffEnd(novo as never);
  if (de === null || !ate) return null;
  const sobra = Math.max(0, de - Math.min(ate.a, ate.b));
  return { de, ateNoVelho: ate.a + sobra, ateNoNovo: ate.b + sobra };
}
/** Muda uma nota de fora e devolve como voltar ao que ela era, se ninguém mexeu nela depois. */
export function alterarComDesfazer(
  id: string,
  fazer: (tr: Transaction) => void,
): (() => void) | null {
  let antes: Fragment | null = null,
    depois: Fragment | null = null;
  const mudou = mudarPorFora(id, (tr) => {
    antes = tr.doc.content;
    fazer(tr);
    depois = tr.doc.content;
  });
  if (!mudou) return null;
  return () => {
    mudarPorFora(id, (tr) => {
      // Só a parte que mudou volta. O que se escreveu antes ou depois dela continua.
      const agora = tr.doc.content,
        mudanca = diferenca(antes!, depois!),
        outra = diferenca(depois!, agora);
      if (!mudanca) return;
      const { de, ateNoVelho, ateNoNovo } = mudanca,
        desvio =
          !outra || outra.de >= ateNoNovo
            ? 0
            : outra.ateNoVelho <= de
              ? agora.size - depois!.size
              : null;
      if (desvio !== null)
        tr.replace(
          de + desvio,
          ateNoNovo + desvio,
          n.doc.create(null, antes!).slice(de, ateNoVelho),
        );
      else
        avisarUsuario(
          t(
            "“{0}” mudou desde então e ficou como está.",
            itens.get(id)?.titulo ?? "",
          ),
        );
    });
  };
}
export function juntarNotas(de: string, para: string) {
  gravarAlteradas();
  const origem = itens.get(de),
    destino = itens.get(para);
  if (!origem || !destino || de === para) return;
  let doc: Node;
  try {
    doc = notaAberta(de).mestre.doc;
  } catch {
    return avisarUsuario(t("Não foi possível mesclar estas notas."));
  }
  const citam = usadoEm(de)
      .filter((i) => i.tipo === "nota" && i.id !== de)
      .map((i) => i.id),
    aberta = estudo().abertas.includes(de);
  const fazer = () => {
    const voltas: (() => void)[] = [];
    for (const id of new Set([...citam, para])) {
      const volta = alterarComDesfazer(id, (tr) => {
        tr.doc.descendants((no, pos) => {
          if (
            (no.type === n.vinculo || no.type === n.material) &&
            no.attrs.id === de &&
            (id !== para || no.type === n.vinculo)
          )
            tr.setNodeAttribute(pos, "id", para);
          if (no.type === n.kanban && citaNota(no.attrs.colunas, de))
            tr.setNodeAttribute(
              pos,
              "colunas",
              no.attrs.colunas.map((c: Coluna) => ({
                ...c,
                cartoes: c.cartoes.map((x) =>
                  x.nota === de ? { ...x, nota: para } : x,
                ),
              })),
            );
          return true;
        });
        if (id !== para) return;
        const corpo = doc.content.cut(
            doc.firstChild!.nodeSize,
            fimDoTexto(doc),
          ),
          onde = fimDoTexto(tr.doc);
        tr.insert(onde, [
          ...(doc.firstChild!.content.size
            ? [
                n.heading.create(
                  { level: 1 },
                  esquema.text(doc.firstChild!.textContent),
                ),
              ]
            : []),
          ...corpo.content,
        ]);
      });
      if (volta) voltas.push(volta);
    }
    const trazer = excluir(de);
    return () => {
      trazer();
      voltas.toReversed().forEach((f) => f());
    };
  };
  agruparNumPasso(() => {
    let volta = fazer();
    const desfazer = registrarAcao(
      () => volta(),
      () => {
        volta = fazer();
      },
    );
    if (aberta) acoes.abrir(para, { como: "aqui" });
    avisarUsuario(
      t("“{0}” foi mesclada com “{1}”.", origem.titulo, destino.titulo),
      desfazer,
    );
  });
}
