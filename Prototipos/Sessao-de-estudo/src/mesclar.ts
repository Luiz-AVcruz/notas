// Uma nota entra no fim de outra, e os links para ela passam a levar à que ficou.
import { t } from "./idiomas";
import { Node, type Fragment } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { AttrStep, ReplaceStep, type Step } from "prosemirror-transform";
import { acoes, avisarUsuario } from "./acoes";
import {
  ajustarEstudo,
  alterar,
  avisarAntesDeGravar,
  elementosDe,
  enderecoDoCartao,
  itemDoElemento,
  estudo,
  estudos,
  excluir,
  itens,
  referencias,
  type Aba,
  type Estudo,
} from "./acervo";
import { esquema, type Coluna } from "./esquema";
import { mudarPreferencias, preferencias } from "./preferencias";
import {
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
  return {
    de,
    ateNoVelho: ate.a + sobra,
    ateNoNovo: ate.b + sobra,
    /** Entre partes iguais, a mudança pode ter sido em qualquer uma, a partir daqui. */
    talvezDesde: de - sobra,
  };
}
/** Muda uma nota de fora e devolve como voltar ao que ela era, se ninguém mexeu nela depois. O que é devolvido desfaz a mudança, e diz se deu: refazer o que não foi desfeito a repetiria. */
export function alterarComDesfazer(
  id: string,
  fazer: (tr: Transaction) => void,
): (() => boolean) | null {
  let antes: Fragment | null = null,
    depois: Fragment | null = null,
    inversos: Step[] = [];
  const mudou = mudarPorFora(id, (tr) => {
    antes = tr.doc.content;
    fazer(tr);
    depois = tr.doc.content;
    inversos = tr.steps.map((p, i) => p.invert(tr.docs[i]));
  });
  if (!mudou) return null;
  return () => {
    let coube = true;
    mudarPorFora(id, (tr) => {
      // Só a parte que mudou volta. O que se escreveu antes ou depois dela continua.
      const agora = tr.doc.content,
        mudanca = diferenca(antes!, depois!),
        outra = diferenca(depois!, agora);
      if (!mudanca) return;
      const { de, ateNoVelho, ateNoNovo } = mudanca,
        // Entre links com a mesma aparência, a posição não diz qual deles foi apagado.
        soLinks = inversos.every((p) => p instanceof AttrStep),
        desvio =
          !outra || (soLinks ? outra.talvezDesde : outra.de) >= ateNoNovo
            ? 0
            : outra.ateNoVelho <= de
              ? agora.size - depois!.size
              : null;
      if (desvio !== null) {
        const parte = [
          de + desvio,
          ateNoNovo + desvio,
          n.doc.create(null, antes!).slice(de, ateNoVelho),
        ] as const;
        // A troca exata refaz colunas e listas como eram. "replace" pode dividi-las para encaixar o trecho.
        if (tr.maybeStep(new ReplaceStep(...parte)).failed)
          tr.replace(...parte);
      } else if (!devolverAtributos(tr, inversos, depois!)) {
        coube = false;
        avisarUsuario(
          t(
            "“{0}” mudou desde então e ficou como está.",
            itens.get(id)?.titulo ?? "",
          ),
        );
      }
    });
    return coube;
  };
}
/** Os links que passaram a outra nota podem voltar mesmo com texto novo entre eles ou em outra ordem, se dá para saber quais são. */
function devolverAtributos(
  tr: Transaction,
  inversos: Step[],
  depois: Fragment,
): boolean {
  const trocas = inversos.filter((p) => p instanceof AttrStep);
  if (trocas.length < inversos.length) return false;
  const atributos = new Set(trocas.map((p) => p.attr)),
    /** Onde estão os links, pelo que se vê neles e pelo lugar a que levam. */
    listar = (doc: Node) => {
      const l = new Map<string, number[]>();
      doc.descendants((no, pos) => {
        if (![...atributos].some((a) => a in no.attrs)) return;
        const cara = JSON.stringify([
          no.type.name,
          no.attrs,
          no.marks.map((m) => m.toJSON()),
        ]);
        l.set(cara, [...(l.get(cara) ?? []), pos]);
      });
      return l;
    },
    eram = listar(n.doc.create(null, depois)),
    sao = listar(tr.doc),
    mudancas: [number, string, unknown][] = [];
  let achadas = 0;
  for (const [cara, lugares] of eram) {
    const daqui = lugares.map((l) => trocas.filter((p) => p.pos === l));
    if (!daqui.some((t) => t.length)) continue;
    // Com a mesma cara, um link que não mudou ou que era outro pode estar no lugar deste.
    const volta = new Set(
        daqui.map((t) => JSON.stringify(t.map((p) => [p.attr, p.value]))),
      ),
      agora = sao.get(cara) ?? [];
    if (volta.size > 1 || agora.length !== lugares.length) return false;
    achadas += daqui.flat().length;
    for (const pos of agora)
      for (const { attr, value } of daqui[0]) mudancas.push([pos, attr, value]);
  }
  if (achadas < trocas.length) return false;
  for (const m of mudancas) tr.setNodeAttribute(...m);
  return true;
}
const semRepetir = (ids: string[]) => [...new Set(ids)];
/** As listas arrumadas à mão guardam as notas pelo id. */
const temNaSequencia = (no: any, id: string): boolean =>
  no.type === "consulta"
    ? !!no.attrs?.sequencia?.includes(id)
    : !!no.content?.some((f: any) => temNaSequencia(f, id));
/** Numa página, tudo o que apontava para "de" passa a apontar para "para". */
function trocarNota(tr: Transaction, de: string, para: string) {
  const { doc } = tr;
  doc.descendants((no, pos) => {
    if ((no.type === n.vinculo || no.type === n.material) && no.attrs.id === de)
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
    if (no.type === n.consulta && no.attrs.sequencia?.includes(de))
      tr.setNodeAttribute(
        pos,
        "sequencia",
        semRepetir(
          // Se as duas estavam na lista, a que ficou continua no lugar dela.
          no.attrs.sequencia.includes(para)
            ? no.attrs.sequencia.filter((x: string) => x !== de)
            : no.attrs.sequencia.map((x: string) => (x === de ? para : x)),
        ),
      );
  });
}
/** O mesmo num quadro, onde cada nota é um cartão. Devolve como voltar. */
function trocarNoQuadro(quadro: string, de: string, para: string) {
  const trocados = new Set<string>(),
    trocar = (a: string, b: string, so?: Set<string>) => {
      const item = itens.get(quadro);
      if (!item) return;
      const elementos = elementosDe(item.conteudo).map((e) => {
        if (itemDoElemento(e) !== a || (so && !so.has(e.id))) return e;
        trocados.add(e.id);
        return {
          ...e,
          link: enderecoDoCartao(b),
          // É por aqui que o quadro aberto percebe a mudança.
          version: (e.version ?? 0) + 1,
          versionNonce: Math.floor(Math.random() * 2 ** 31),
        };
      });
      alterar(quadro, { conteudo: { ...item.conteudo, elementos } });
    };
  trocar(de, para);
  return () => {
    avisarAntesDeGravar();
    trocar(para, de, trocados);
  };
}
/** Uma nota não aparece dentro dela mesma: o que estava incorporado vira um link com o nome que tinha. O desenho feito por cima fica logo abaixo. */
function soltarIncorporadas(tr: Transaction, ids: string[], para: string) {
  const achadas: { no: Node; pos: number }[] = [];
  tr.doc.descendants((no, pos) => {
    if (no.type === n.material && ids.includes(no.attrs.id))
      achadas.push({ no, pos });
  });
  for (const { no, pos } of achadas.toReversed()) {
    const { id, tracos, momentos } = no.attrs;
    tr.replaceWith(pos, pos + no.nodeSize, [
      n.paragraph.create(
        null,
        n.vinculo.create({ id: para, texto: itens.get(id)?.titulo || null }),
      ),
      ...(tracos?.length ? [n.espaco.create({ tracos, momentos })] : []),
    ]);
  }
}
/** Favoritos, modelos de pasta, página inicial, abas e layouts de todos os espaços. Devolve como voltar. */
function trocarNosEspacos(de: string, para: string) {
  const trocar = (ids: string[]) =>
      semRepetir(ids.map((x) => (x === de ? para : x))),
    trocarAbas = (abas: Aba[]) =>
      abas.map((a) => {
        if (!a.abertas.includes(de)) return a;
        const abertas = trocar(a.abertas),
          ativa = a.abertas[a.ativa];
        return {
          ...a,
          abertas,
          ativa: Math.max(0, abertas.indexOf(ativa === de ? para : ativa)),
        };
      }),
    voltas: (() => void)[] = [];
  for (const e of estudos) {
    const m: Partial<Estudo> = {};
    if (e.favoritos?.includes(de)) m.favoritos = trocar(e.favoritos);
    if (e.inicio === de) m.inicio = para;
    if (itens.get(para)?.modelo && Object.values(e.modeloDe ?? {}).includes(de))
      m.modeloDe = Object.fromEntries(
        Object.entries(e.modeloDe!).map(([p, x]) => [p, x === de ? para : x]),
      );
    if (e.abas?.some((a) => a.abertas.includes(de)))
      m.abas = trocarAbas(e.abas);
    if (e.layouts?.some((l) => l.abas.some((a) => a.abertas.includes(de))))
      m.layouts = e.layouts.map((l) => ({ ...l, abas: trocarAbas(l.abas) }));
    const campos = Object.keys(m) as (keyof Estudo)[];
    if (!campos.length) continue;
    ajustarEstudo(e.id, m);
    voltas.push(() => {
      // O que mudou desde então fica como está.
      const agora = estudos.find((x) => x.id === e.id);
      ajustarEstudo(
        e.id,
        Object.fromEntries(
          campos.filter((c) => agora?.[c] === m[c]).map((c) => [c, e[c]]),
        ),
      );
    });
  }
  if (preferencias.ler().notaDeCaptura === de) {
    mudarPreferencias({ notaDeCaptura: para });
    voltas.push(() => {
      if (preferencias.ler().notaDeCaptura === para)
        mudarPreferencias({ notaDeCaptura: de });
    });
  }
  return () => voltas.forEach((f) => f());
}
export function juntarNotas(de: string, para: string) {
  avisarAntesDeGravar();
  const origem = itens.get(de),
    destino = itens.get(para);
  if (!origem || !destino || de === para) return;
  const citam = [...itens.values()]
      .filter(
        (i) =>
          i.tipo === "nota" &&
          i.id !== de &&
          i.id !== para &&
          (referencias(i).includes(de) || temNaSequencia(i.conteudo, de)),
      )
      .map((i) => i.id),
    aberta = estudo().abertas.includes(de);
  let doc: Node;
  try {
    doc = notaAberta(de).mestre.doc;
    // Uma nota que o editor não abre também não pode ser mudada. Melhor saber antes de mexer nas outras.
    for (const id of [para, ...citam]) notaAberta(id);
  } catch (e) {
    console.error(e);
    return avisarUsuario(t("Não foi possível mesclar estas notas."));
  }
  const trocarTudo = (voltas: (() => unknown)[]) => {
    for (const id of [para, ...citam]) {
      const volta = alterarComDesfazer(id, (tr) => {
        if (id === para) {
          const corpo = doc.content.cut(
            doc.firstChild!.nodeSize,
            fimDoTexto(doc),
          );
          tr.insert(fimDoTexto(tr.doc), [
            ...(doc.firstChild!.content.size
              ? [
                  // Com o que foi desenhado ou ligado a um áudio em cima do título.
                  n.heading.create({ level: 1 }, doc.firstChild!.content),
                ]
              : []),
            ...corpo.content,
          ]);
          soltarIncorporadas(tr, [de, para], para);
        }
        trocarNota(tr, de, para);
      });
      if (volta) voltas.push(volta);
    }
    for (const i of itens.values())
      if (i.tipo === "quadro" && referencias(i).includes(de))
        voltas.push(trocarNoQuadro(i.id, de, para));
    voltas.push(trocarNosEspacos(de, para));
    voltas.push(excluir(de));
  };
  /** Muda tudo ou nada. */
  const fazer = () => {
    avisarAntesDeGravar();
    const voltas: (() => unknown)[] = [],
      // A nota que recebeu o texto é a primeira. Se ela mudou e não volta, a outra também não: o texto ficaria nas duas.
      voltar = () => {
        const [primeira, ...outras] = voltas;
        if (primeira?.() === false) return false;
        outras.toReversed().forEach((f) => f());
        return true;
      };
    try {
      trocarTudo(voltas);
      return voltar;
    } catch (e) {
      console.error(e);
      voltar();
      avisarUsuario(t("Não foi possível mesclar estas notas."));
      return null;
    }
  };
  agruparNumPasso(() => {
    let volta = fazer(),
      desfez = true;
    if (!volta) return;
    const desfazer = registrarAcao(
      () => {
        desfez = volta?.() ?? true;
      },
      () => {
        if (desfez) volta = fazer();
      },
    );
    if (aberta) acoes.abrir(para, { como: "aqui" });
    avisarUsuario(
      t("“{0}” foi mesclada com “{1}”.", origem.titulo, destino.titulo),
      desfazer,
    );
  });
}
