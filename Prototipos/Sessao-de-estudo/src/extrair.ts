// Tornar uma parte da nota independente, sem perder o lugar onde ela estava.
import { t } from "./idiomas";
import { nomeDoInterativo } from "./interativo";
import { Fragment, Node, Slice } from "prosemirror-model";
import { NodeSelection, TextSelection } from "prosemirror-state";
import {
  ehPagina,
  criar,
  estudo,
  excluir,
  itens,
  lugares,
  definirDadosDaNota,
  novoId,
} from "./acervo";
import { avisarUsuario } from "./acoes";
import { itemDoYouTube } from "./arquivos";
import { linkEm } from "./formatos";
import { faixaDaSecao, type Grupo } from "./blocos";
import type { EditorVivo } from "./editor";
import { esquema, renovarTracos } from "./esquema";
import { comNovosIds } from "./desenho";
import {
  gravarAlteradas,
  semAlteracoes,
  agruparNumPasso,
  iniciarPasso,
  registrarAcao,
} from "./documentos";

const n = esquema.nodes;

/** Leva um bloco, um grupo deles ou a seção de um título para uma nota própria e deixa essa nota incorporada no lugar. Um item de lista vira uma nota, e o link para ela fica no lugar dele. */
export function extrair(ed: EditorVivo, pos: number, grupo?: Grupo) {
  const { state } = ed.vista,
    { de, ate } = grupo ?? faixaDaSecao(state, pos),
    primeiro = state.doc.nodeAt(de);
  if (!primeiro) return;
  if (primeiro.type === n.list_item) return extrairItens(ed, de, ate);
  const ehTitulo = primeiro.type === n.heading,
    partes = state.doc.slice(
      ehTitulo && cabeNoTitulo(primeiro) ? de + primeiro.nodeSize : de,
      ate,
    ).content;
  const nome =
      (primeiro.isTextblock
        ? primeiro
        : (primeiro.firstChild ?? primeiro)
      ).textContent.trim() ||
      primeiro.textContent.trim() ||
      (primeiro.type === n.interativo
        ? nomeDoInterativo(primeiro.attrs.codigo)
        : primeiro.type === n.espaco
          ? t("Desenho")
          : primeiro.type === n.material
            ? (itens.get(primeiro.attrs.id)?.titulo ?? t("Nota"))
            : t("Nota")),
    titulo = encurtar(nome);
  const corpo = partes.size ? partes : Fragment.from(n.paragraph.create());
  const doc = criarDocumento(titulo, corpo);
  if (!doc) return;
  // Criar a nota e trocá-la na página são um passo só. Ao desfazer, a nota sai do acervo, a não ser que já tenha mudado.
  agruparNumPasso(() => {
    const { id } = criar("nota", titulo, doc.toJSON());
    let trazer: (() => void) | null = null;
    ed.vista.dispatch(
      iniciarPasso(state.tr.replaceWith(de, ate, n.material.create({ id }))),
    );
    registrarAcao(
      () => {
        trazer = semAlteracoes(id) ? excluir(id) : null;
      },
      () => trazer?.(),
      ed.id,
    );
  });
  avisarUsuario(
    t("“{0}” virou uma nova nota e está incorporada aqui.", titulo),
  );
}
const MAXIMO_DO_TITULO = 60;
const encurtar = (nome: string) =>
  nome.length > MAXIMO_DO_TITULO ? `${nome.slice(0, 57).trimEnd()}…` : nome;
/** O título só guarda texto simples. Uma linha comprida, com link, fórmula ou formatação continua também no corpo. */
const cabeNoTitulo = (linha: Node) =>
  linha.textContent.trim().length <= MAXIMO_DO_TITULO &&
  linha.children.every((f) => f.isText && !f.marks.length);
function criarDocumento(titulo: string, corpo: Fragment): Node | null {
  const doc = n.doc.create(
    null,
    Fragment.from(n.titulo.create(null, esquema.text(titulo))).append(
      corpo.lastChild?.type === n.paragraph
        ? corpo
        : corpo.addToEnd(n.paragraph.create()),
    ),
  );
  try {
    doc.check();
    return doc;
  } catch {
    avisarUsuario(t("Não foi possível extrair este bloco."));
    return null;
  }
}
/** De um item, a primeira linha vira o título se couber nele, e o que há embaixo vira o texto da nota. */
function extrairItens(ed: EditorVivo, de: number, ate: number) {
  const { state } = ed.vista,
    itensDaqui = state.doc.slice(de, ate).content,
    primeiro = itensDaqui.firstChild!,
    lista = state.doc.resolve(de).parent.type,
    titulo = encurtar(primeiro.firstChild!.textContent.trim() || t("Nota"));
  const doc = criarDocumento(
    titulo,
    itensDaqui.childCount > 1
      ? Fragment.from(lista.create(null, itensDaqui))
      : cabeNoTitulo(primeiro.firstChild!)
        ? primeiro.content.cut(primeiro.firstChild!.nodeSize)
        : primeiro.content,
  );
  if (!doc) return;
  agruparNumPasso(() => {
    const { id } = criar("nota", titulo, doc.toJSON());
    let trazer: (() => void) | null = null;
    ed.vista.dispatch(
      iniciarPasso(
        state.tr.replaceWith(
          de,
          ate,
          n.list_item.create(
            { feito: primeiro.attrs.feito },
            n.paragraph.create(null, n.vinculo.create({ id })),
          ),
        ),
      ),
    );
    registrarAcao(
      () => {
        trazer = semAlteracoes(id) ? excluir(id) : null;
      },
      () => trazer?.(),
      ed.id,
    );
  });
  avisarUsuario(t("“{0}” virou uma nova nota.", titulo));
}
/** Abre a nota do link ali mesmo. Sozinho na linha, o link dá lugar a ela. No meio de um texto, ela entra embaixo. */
export function incorporarNotaDoLink(ed: EditorVivo, pos: number) {
  const { state } = ed.vista,
    no = state.doc.nodeAt(pos),
    $pos = state.doc.resolve(pos);
  if (no?.type !== n.vinculo) return;
  const nota = n.material.create({ id: no.attrs.id }),
    i = $pos.index(-1),
    pai = $pos.node(-1),
    sozinho =
      $pos.parent.type === n.paragraph &&
      !$pos.parent.textContent.trim() &&
      $pos.parent.childCount -
        [...Array($pos.parent.childCount).keys()].filter(
          (k) => $pos.parent.child(k).isText,
        ).length ===
        1;
  if (sozinho && pai.canReplaceWith(i, i + 1, n.material))
    return ed.vista.dispatch(
      iniciarPasso(
        state.tr.replaceWith($pos.before(), $pos.after(), nota),
      ).setMeta("deslizar", true),
    );
  for (let d = $pos.depth; d > 0; d--)
    if (
      $pos
        .node(d - 1)
        .canReplaceWith(
          $pos.indexAfter(d - 1),
          $pos.indexAfter(d - 1),
          n.material,
        )
    )
      return ed.vista.dispatch(
        iniciarPasso(state.tr.insert($pos.after(d), nota)).setMeta(
          "deslizar",
          true,
        ),
      );
}
/** Se o vídeo já está na nota, vai até ele. Sozinho na linha, o link dá lugar ao vídeo. No meio de um texto, continua nele, e o vídeo entra embaixo. */
export function incorporarVideoDoLink(ed: EditorVivo, codigo: string) {
  const link = linkEm(ed);
  if (!link) return;
  const { id } = itemDoYouTube(codigo),
    { state } = ed.vista;
  let ja: number | null = null;
  state.doc.descendants((no, pos) => {
    if (ja === null && no.type === n.material && no.attrs.id === id) ja = pos;
  });
  if (ja !== null)
    return ed.vista.dispatch(
      state.tr
        .setSelection(NodeSelection.create(state.doc, ja))
        .scrollIntoView(),
    );
  const $de = state.doc.resolve(link.de),
    sozinho =
      $de.parent.type === n.paragraph &&
      link.de === $de.start() &&
      link.ate === $de.end();
  ed.inserirBloco(n.material.create({ id }), {
    preparar: sozinho ? (tr) => tr.delete(link.de, link.ate) : undefined,
  });
}
export function trocarPorLink(ed: EditorVivo, pos: number) {
  const { state } = ed.vista,
    no = state.doc.nodeAt(pos);
  if (no?.type !== n.material) return;
  const tr = state.tr.replaceWith(
    pos,
    pos + 1,
    n.paragraph.create(null, n.vinculo.create({ id: no.attrs.id })),
  );
  ed.vista.dispatch(
    iniciarPasso(tr.setSelection(TextSelection.create(tr.doc, pos + 2))),
  );
}
/** Uma cópia da nota, na mesma pasta. Áudios e imagens são os mesmos arquivos. */
export function duplicar(id: string): string | null {
  gravarAlteradas();
  const nota = itens.get(id);
  if (!ehPagina(nota)) return null;
  const nome = nota.titulo.replace(/ \(cópia(?: \d+)?\)$/, ""),
    nomes = new Set([...itens.values()].map((i) => i.titulo));
  let titulo = t("{0} (cópia)", nome);
  for (let k = 2; nomes.has(titulo); k++)
    titulo = t("{0} (cópia {1})", nome, k);
  const onde = lugares(nota);
  const em = Object.keys(onde).length ? { ...onde } : { [estudo().id]: "" };
  const nova =
    nota.tipo === "quadro"
      ? criar("quadro", titulo, structuredClone(nota.conteudo), em).id
      : copiaDe(nota.conteudo, titulo, em);
  const { icone, propriedades } = nota;
  if (nova && (icone || propriedades))
    definirDadosDaNota(nova, { icone, propriedades });
  return nova;
}
/** Uma nota nova com o mesmo conteúdo e outro título, que pode ficar vazio. */
export function copiaDe(
  conteudo: any,
  titulo: string,
  em: Record<string, string>,
): string | null {
  let doc: Node;
  try {
    doc = Node.fromJSON(esquema, conteudo);
    doc = doc.copy(
      renovarTracos(new Slice(doc.content, 0, 0), comNovosIds, novoId).content,
    );
  } catch {
    avisarUsuario(t("Não foi possível copiar esta nota."));
    return null;
  }
  const nova = criar(
    "nota",
    titulo || t("Sem título"),
    doc
      .copy(
        doc.content.replaceChild(
          0,
          n.titulo.create(null, titulo ? esquema.text(titulo) : null),
        ),
      )
      .toJSON(),
    em,
  );
  let trazer: (() => void) | null = null;
  registrarAcao(
    () => {
      trazer = excluir(nova.id);
    },
    () => trazer?.(),
    nova.id,
  );
  return nova.id;
}
