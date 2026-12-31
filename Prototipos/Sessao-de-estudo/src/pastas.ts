// O que se faz com as notas e as pastas de um estudo na barra lateral. Cada mudança é um passo só para o Ctrl+Z.
import { t } from "./idiomas";
import { acoes, avisarUsuario } from "./acoes";
import {
  ehPagina,
  ajustarEstudo,
  doEstudo,
  espacoDe,
  estaNaPasta,
  estudos,
  estudo,
  excluir,
  itens,
  lugares,
  mudarEstudo,
  nomeDaPasta,
  paiDaPasta,
  pastasDe,
  definirLugares,
  usadoEm,
  alterar,
  definirDadosDaNota,
  type Estudo,
  type Item,
  type Ordem,
  trocarPastaDoId,
  type Aba,
} from "./acervo";
import { coresDe } from "./cores";
import { preferencias } from "./preferencias";
import { fecharSom, som } from "./som";
import {
  gravarAlteradas,
  descartarInicio,
  mudarPorFora,
  registrarAcao,
  renomearNota,
  notaAberta,
} from "./documentos";

const CAMPOS = [
  "pastas",
  "cores",
  "icones",
  "desdobradas",
  "ordens",
  "ordemDe",
  "modeloDe",
  "manual",
  "favoritos",
] as const satisfies (keyof Estudo)[];
const mesmaLista = (a: string[] | null, b: string[] | null) =>
  JSON.stringify(a) === JSON.stringify(b);
const definirDestinoDoModelo = (id: string, pasta: string | undefined) =>
  definirDadosDaNota(id, {
    doModelo: { ...itens.get(id)?.doModelo, pasta },
  });
/** De onde para onde foi cada pasta na mudança que está sendo feita. */
let caminhosTrocados: [string, string][] = [];
/** Faz a mudança e guarda só o que ela mexeu. */
function registrarMudanca(fazer: () => void) {
  const { id } = estudo();
  const lerEstado = () => ({
    campos: Object.fromEntries(
      CAMPOS.map((c) => [c, estudo()[c]]),
    ) as Partial<Estudo>,
    em: new Map(
      [...itens.values()].filter(ehPagina).map((i) => [i.id, lugares(i)]),
    ),
    destinos: new Map(
      [...itens.values()].flatMap((i) =>
        i.doModelo?.pasta === undefined
          ? []
          : [[i.id, i.doModelo.pasta] as const],
      ),
    ),
  });
  gravarAlteradas();
  const antes = lerEstado(),
    listasAntes = notasComListaDe(id),
    pastasAntes = pastasDe(id);
  caminhosTrocados = [];
  fazer();
  // Uma pasta que já existia com o nome novo continua existindo ao desfazer, e quem está nela fica.
  const idas = new Map(caminhosTrocados),
    voltas = new Map(
      caminhosTrocados
        .filter(([, para]) => para && !pastasAntes.includes(para))
        .map(([de, para]) => [para, de]),
    );
  const mudadas = notasComListaDe(id).flatMap((l) => {
    const antes = listasAntes.find((x) => x.nota === l.nota && x.pos === l.pos);
    return antes && (antes.pasta !== l.pasta || !mesmaLista(antes.fora, l.fora))
      ? [{ nota: l.nota, pos: l.pos, de: antes, para: l }]
      : [];
  });
  const depois = lerEstado(),
    notas = [...antes.em.keys()].filter(
      (n) =>
        depois.em.has(n) &&
        JSON.stringify(antes.em.get(n)) !== JSON.stringify(depois.em.get(n)),
    ),
    modelos = [...antes.destinos.keys()].filter(
      (m) => antes.destinos.get(m) !== depois.destinos.get(m),
    ),
    campos = CAMPOS.filter((c) => antes.campos[c] !== depois.campos[c]);
  /** A página pode ter mudado desde então: vale a lista mais próxima de onde aquela estava. */
  const trocar = (volta: boolean) => {
    for (const m of mudadas) {
      const [de, para] = volta ? [m.para, m.de] : [m.de, m.para],
        [l] = notasComListaDe(id)
          .filter((l) => l.nota === m.nota && l.pasta === de.pasta)
          .sort((a, b) => Math.abs(a.pos - m.pos) - Math.abs(b.pos - m.pos));
      if (l)
        mudarPorFora(l.nota, (tr) => {
          tr.setNodeAttribute(l.pos, "pasta", para.pasta);
          // O que se tirou da lista depois disso continua fora dela.
          if (mesmaLista(l.fora, de.fora))
            tr.setNodeAttribute(l.pos, "fora", para.fora);
        });
    }
  };
  const aplicarEstado = (v: typeof antes) => () => {
    const caminhos = v === antes ? voltas : idas;
    trocar(v === antes);
    for (const n of notas) definirLugares(n, v.em.get(n)!);
    for (const m of modelos) definirDestinoDoModelo(m, v.destinos.get(m));
    // Junto com as pastas, para uma aba nunca apontar para uma que ainda não voltou.
    mudarEstudo(
      {
        ...Object.fromEntries(campos.map((c) => [c, v.campos[c]])),
        ...(caminhos.size &&
          comAbas(
            (x) => trocarPastaDoId(x, (p) => caminhos.get(p) ?? p),
            estudos.find((e) => e.id === id),
          )),
      },
      false,
      id,
    );
  };
  return { desfazer: aplicarEstado(antes), refazer: aplicarEstado(depois) };
}
/** Devolve como desfazer. */
function passo(fazer: () => void): () => void {
  const { desfazer, refazer } = registrarMudanca(fazer);
  return registrarAcao(desfazer, refazer);
}
/** A pasta de onde algo sai continua lá, mesmo vazia. */
function preservarPastas(fazer: () => void) {
  const { id } = estudo(),
    havia = pastasDe(id);
  fazer();
  mudarEstudo({ pastas: [...new Set([...havia, ...pastasDe(id)])] });
}

// ---------- ordem ----------
export const ORDENS = [
  ["nome", t("Nome")],
  ["alterada", t("Última alteração")],
  ["criada", t("Data de criação")],
] as const;
export const chaveDaPasta = (caminho: string) =>
  `pasta:${nomeDaPasta(caminho)}`;
/** A lista chega em ordem de nome. */
function ordenarPor(ordem: Exclude<Ordem, "manual">, lista: Item[]) {
  return ordem === "nome"
    ? lista
    : lista.toSorted((a, b) =>
        ordem === "alterada"
          ? b.alterado.localeCompare(a.alterado)
          : b.criado.localeCompare(a.criado),
      );
}
function ordenarManualmente<T>(
  pasta: string,
  lista: T[],
  chave: (x: T) => string,
): T[] {
  const ordem = estudo().ordens?.[pasta];
  if (!ordem) return lista;
  // O que ainda não foi posto em ordem fica no fim.
  const lugar = new Map(ordem.map((c, i) => [c, i])),
    de = (x: T) => lugar.get(chave(x)) ?? ordem.length;
  return lista.toSorted((a, b) => de(a) - de(b));
}
/** A ordem escolhida para esta pasta ou, sem ela, a da barra lateral. */
export const ordemDaPasta = (pasta: string): Ordem => {
  const e = estudo();
  return e.ordemDe?.[pasta] ?? (e.manual ? "manual" : preferencias.ler().ordem);
};
export interface Conteudo {
  pastas: string[];
  notas: Item[];
}
/** O que há em cada pasta do estudo, na ordem em que aparece. O caminho vazio é o que está fora de todas. */
export function montarArvore(): Map<string, Conteudo> {
  const { id } = estudo(),
    saida = new Map<string, Conteudo>([["", { pastas: [], notas: [] }]]);
  for (const p of pastasDe(id)) {
    saida.set(p, { pastas: [], notas: [] });
    saida.get(paiDaPasta(p))!.pastas.push(p);
  }
  for (const n of doEstudo(id).notas) saida.get(lugares(n)[id])?.notas.push(n);
  for (const [p, c] of saida) {
    const ordem = ordemDaPasta(p),
      manual = ordem === "manual";
    c.notas = ordenarPor(manual ? preferencias.ler().ordem : ordem, c.notas);
    if (manual) {
      c.pastas = ordenarManualmente(p, c.pastas, chaveDaPasta);
      c.notas = ordenarManualmente(p, c.notas, (n) => n.id);
    }
  }
  return saida;
}
/** As notas antes e depois desta na pasta dela, na ordem da barra lateral. Nada, se ela está fora de uma pasta ou sozinha. */
export function vizinhasNaPasta(id: string) {
  const i = itens.get(id),
    pasta = i && lugares(i)[estudo().id],
    notas = (pasta && montarArvore().get(pasta)?.notas) || [],
    onde = notas.findIndex((x) => x.id === id);
  return onde < 0 || notas.length < 2
    ? null
    : {
        antes: notas.at(onde ? onde - 1 : notas.length),
        depois: notas.at(onde + 1),
        lugar: onde + 1,
        total: notas.length,
      };
}
/** Abre a vizinha no lugar desta. */
export function irParaVizinha(id: string, passo: 1 | -1) {
  const v = vizinhasNaPasta(id),
    nota = passo > 0 ? v?.depois : v?.antes;
  if (nota) acoes.abrir(nota.id, { como: "aqui", origem: id });
}
export interface PosicaoNaLista {
  de: string;
  depois: boolean;
}
/** Põe antes ou depois de outra e passa a valer a ordem manual, a partir do que está na tela. */
function posicionarNaOrdem(
  pasta: string,
  chave: string,
  { de, depois }: PosicaoNaLista,
) {
  const { pastas, notas } = montarArvore().get(pasta)!,
    lista = [...pastas.map(chaveDaPasta), ...notas.map((n) => n.id)].filter(
      (c) => c !== chave,
    ),
    i = lista.indexOf(de);
  const { ordemDe } = estudo();
  mudarEstudo({
    ...(ordemDe?.[pasta]
      ? { ordemDe: { ...ordemDe, [pasta]: "manual" } }
      : { manual: true }),
    ordens: {
      ...estudo().ordens,
      [pasta]: lista.toSpliced(
        i < 0 ? lista.length : i + (depois ? 1 : 0),
        0,
        chave,
      ),
    },
  });
}

/** Sem ordem, a pasta volta a seguir a barra lateral. */
export function ordenarPasta(pasta: string, ordem: Ordem | undefined) {
  const { [pasta]: _, ...resto } = estudo().ordemDe ?? {},
    c = montarArvore().get(pasta)!,
    { ordens } = estudo();
  passo(() =>
    mudarEstudo({
      ordemDe: ordem ? { ...resto, [pasta]: ordem } : resto,
      ...(ordem === "manual" && !ordens?.[pasta]
        ? {
            ordens: {
              ...ordens,
              [pasta]: [
                ...c.pastas.map(chaveDaPasta),
                ...c.notas.map((n) => n.id),
              ],
            },
          }
        : {}),
    }),
  );
}

// ---------- ícones ----------
export function definirIconeDaPasta(pasta: string, icone: string | undefined) {
  const { [pasta]: _, ...resto } = estudo().icones ?? {};
  passo(() =>
    mudarEstudo({ icones: icone ? { ...resto, [pasta]: icone } : resto }),
  );
}
export function definirIconeDaNota(id: string, icone: string | undefined) {
  const antes = itens.get(id)?.icone;
  if (antes === icone) return;
  definirDadosDaNota(id, { icone });
  registrarAcao(
    () => definirDadosDaNota(id, { icone: antes }),
    () => definirDadosDaNota(id, { icone }),
  );
}

// ---------- notas ----------
/** Leva a nota para outro lugar. Se ela sair da vista, um aviso diz para onde foi. */
export function moverVarias(
  ids: string[],
  em: (i: Item) => Record<string, string>,
  aviso?: string,
) {
  const desfazer = passo(() =>
    preservarPastas(() => {
      for (const id of ids) definirLugares(id, em(itens.get(id)!));
    }),
  );
  if (aviso) avisarUsuario(aviso, desfazer);
}
export const mover = (id: string, em: Record<string, string>, aviso?: string) =>
  moverVarias([id], () => em, aviso);
/** Várias ficam seguidas, na ordem em que vieram. */
export function moverNotas(
  ids: string[],
  pasta: string,
  junto?: PosicaoNaLista,
) {
  const { id: aqui } = estudo();
  passo(() => {
    preservarPastas(() => {
      for (const id of ids)
        definirLugares(id, { ...lugares(itens.get(id)!), [aqui]: pasta });
    });
    if (junto)
      ids.forEach((id, k) =>
        posicionarNaOrdem(
          pasta,
          id,
          k ? { de: ids[k - 1], depois: true } : junto,
        ),
      );
  });
}
export const ehFavorito = (id: string) => !!estudo().favoritos?.includes(id);
/** Se todas já são favoritas, deixam de ser. */
export function favoritar(...ids: string[]) {
  const f = estudo().favoritos ?? [];
  passo(() =>
    mudarEstudo({
      favoritos: ids.every((id) => f.includes(id))
        ? f.filter((x) => !ids.includes(x))
        : [...new Set([...f, ...ids])],
    }),
  );
}
export function moverParaFavoritos(ids: string[], junto?: PosicaoNaLista) {
  const f = (estudo().favoritos ?? []).filter((x) => !ids.includes(x)),
    i = junto ? f.indexOf(junto.de) : -1;
  passo(() =>
    mudarEstudo({
      favoritos: f.toSpliced(
        i < 0 ? f.length : i + (junto!.depois ? 1 : 0),
        0,
        ...ids,
      ),
    }),
  );
}
export function apagar(...lista: Item[]) {
  const [i] = lista;
  if (som.ler().gravando && lista.some((x) => som.ler().audio === x.id))
    return avisarUsuario(t("Pare a gravação antes de excluí-la."));
  const usos = usadoEm(i.id).length;
  mudarEstudo({ pastas: pastasDe(estudo().id) }, true);
  const tirar = () => {
      const voltas = lista.map((x) => {
        fecharSom(x.id);
        return excluir(x.id);
      });
      return () => voltas.toReversed().forEach((f) => f());
    },
    eraInicio = estudos.flatMap((e) =>
      lista.some((x) => x.id === e.inicio) ? [[e.id, e.inicio!]] : [],
    );
  let trazer = tirar(),
    retomar: (() => void)[] = [];
  /** O espaço já pode ter ganhado outro início no lugar deste. */
  const voltarInicio = () => {
    retomar = [];
    for (const [e, era] of eraInicio) {
      const outro = itens.get(estudos.find((x) => x.id === e)?.inicio ?? "");
      ajustarEstudo(e, { inicio: era });
      if (outro && outro.id !== era && !Object.keys(lugares(outro)).length) {
        const volta = descartarInicio(outro.id, e);
        retomar.push(() => {
          volta();
          ajustarEstudo(e, { inicio: outro.id });
        });
      }
    }
  };
  const desfazer = registrarAcao(
    () => {
      trazer();
      voltarInicio();
    },
    () => {
      trazer = tirar();
      retomar.forEach((f) => f());
    },
  );
  avisarUsuario(
    lista.length > 1
      ? t("{0} itens foram para a lixeira. Ctrl+Z desfaz.", lista.length)
      : t(
          "“{0}” foi para a lixeira{1}. Ctrl+Z desfaz.",
          i.titulo,
          usos
            ? t(
                " e deixou de aparecer em {0} {1}",
                usos,
                usos === 1 ? t("nota") : t("notas"),
              )
            : "",
        ),
    desfazer,
  );
}
export function renomearItem(i: Item, titulo: string) {
  const t = titulo.trim(),
    antes = i.titulo;
  if (!t || t === antes) return;
  if (i.tipo === "nota") return renomearNota(i.id, t);
  alterar(i.id, { titulo: t });
  registrarAcao(
    () => alterar(i.id, { titulo: antes }),
    () => alterar(i.id, { titulo: t }),
  );
}

// ---------- pastas ----------
const juntarCaminho = (pai: string, nome: string) =>
  pai ? `${pai}/${nome}` : nome;
const notasComLista = new WeakMap<object, boolean>();
const temLista = (no: any): boolean =>
  no.type === "consulta" || !!no.content?.some(temLista);
/** As listas, em qualquer página, que procuram neste espaço e não na pasta da própria página. */
function notasComListaDe(espaco: string): {
  nota: string;
  pos: number;
  pasta: string | null;
  fora: string[] | null;
}[] {
  const saida: {
    nota: string;
    pos: number;
    pasta: string | null;
    fora: string[] | null;
  }[] = [];
  for (const i of itens.values()) {
    if (i.tipo !== "nota") continue;
    if (!notasComLista.has(i.conteudo))
      notasComLista.set(i.conteudo, temLista(i.conteudo));
    if (!notasComLista.get(i.conteudo)) continue;
    try {
      notaAberta(i.id).mestre.doc.descendants((no, pos) => {
        if (
          no.type.name === "consulta" &&
          no.attrs.pasta !== "." &&
          (no.attrs.espaco ?? espacoDe(i.id).id) === espaco
        )
          saida.push({
            nota: i.id,
            pos,
            pasta: no.attrs.pasta,
            fora: no.attrs.fora,
          });
      });
    } catch {
      /* A nota não pôde ser lida. Quem a abre avisa. */
    }
  }
  return saida;
}
/** As abas e os layouts com cada endereço trocado, se algum muda. */
function comAbas(
  trocar: (id: string) => string,
  de = estudo(),
): Partial<Estudo> {
  const { abertas, abas, layouts } = de,
    lista = (ids: string[]) => ids.map(trocar),
    nasAbas = (as: Aba[]) =>
      as.map((a) => ({ ...a, abertas: lista(a.abertas) }));
  return {
    abertas: lista(abertas),
    ...(abas && { abas: nasAbas(abas) }),
    ...(layouts && {
      layouts: layouts.map((l) => ({ ...l, abas: nasAbas(l.abas) })),
    }),
  };
}
/** Troca o começo do caminho desta pasta e de tudo que há nela. Com "para" vazio, o que há nela vai para fora. */
function trocarCaminho(de: string, para: string) {
  const { id, cores, icones, desdobradas, ordens, ordemDe, modeloDe } =
      estudo(),
    pastas = pastasDe(id);
  const novo = (c: string) =>
    c === de
      ? para
      : c.startsWith(`${de}/`)
        ? para
          ? para + c.slice(de.length)
          : c.slice(de.length + 1)
        : c;
  caminhosTrocados.push(
    ...pastas.flatMap((c): [string, string][] =>
      novo(c) === c ? [] : [[c, novo(c)]],
    ),
  );
  // Se já havia uma pasta com o nome novo, vale o que era dela. O que era de uma pasta removida não passa para a de cima.
  const removida = estaNaPasta(de, para);
  const chaves = <T>(o?: Record<string, T>) =>
    o &&
    Object.fromEntries(
      Object.entries(o)
        .filter(([c]) => c === "" || (novo(c) && !(removida && c === de)))
        .sort(([a], [b]) => Number(novo(b) !== b) - Number(novo(a) !== a))
        .map(([c, v]) => [novo(c), v]),
    );
  for (const n of doEstudo(id).notas) {
    const onde = lugares(n)[id];
    if (estaNaPasta(onde, de))
      definirLugares(n.id, { ...lugares(n), [id]: novo(onde) });
  }
  // O destino de um modelo não diz o espaço. O de um modelo que está só em outros, com uma pasta de mesmo nome, é a pasta de lá.
  for (const m of itens.values()) {
    const destino = m.doModelo?.pasta,
      espacos = Object.keys(lugares(m));
    if (
      destino &&
      novo(destino) !== destino &&
      (espacos.includes(id) ||
        !espacos.some((e) => pastasDe(e).includes(destino)))
    )
      definirDestinoDoModelo(m.id, novo(destino));
  }
  for (const l of notasComListaDe(id)) {
    if (l.pasta && novo(l.pasta) !== l.pasta)
      mudarPorFora(l.nota, (tr) => {
        tr.setNodeAttribute(l.pos, "pasta", novo(l.pasta!) || null);
      });
    const fora = l.fora
      ?.filter((x) => !(removida && x === `pasta:${de}`))
      .map((x) => (x.startsWith("pasta:") ? `pasta:${novo(x.slice(6))}` : x));
    if (fora && !mesmaLista(fora, l.fora))
      mudarPorFora(l.nota, (tr) => {
        tr.setNodeAttribute(l.pos, "fora", fora);
      });
  }
  mudarEstudo({
    pastas: [...new Set(pastas.map(novo).filter(Boolean))],
    cores: chaves(cores),
    icones: chaves(icones),
    ordemDe: chaves(ordemDe),
    modeloDe: chaves(modeloDe),
    desdobradas: chaves(desdobradas),
    ordens: chaves(ordens),
    ...comAbas((id) => trocarPastaDoId(id, novo)),
  });
}
export function renomearPasta(de: string, nome: string) {
  if (nome.includes("/"))
    return avisarUsuario(t("O nome de uma pasta não pode ter “/”."));
  const pai = paiDaPasta(de),
    para = juntarCaminho(pai, nome);
  if (!nome || para === de) return;
  const cor =
    pai || pastasDe(estudo().id).includes(para) ? undefined : coresDe().get(de);
  passo(() => {
    trocarCaminho(de, para);
    const { cores, ordens } = estudo(),
      minha = ordens?.[pai];
    // A cor que a pasta já tinha vem do nome, então é guardada para não mudar com ele.
    if (cor !== undefined && cores?.[para] === undefined)
      mudarEstudo({ cores: { ...cores, [para]: cor } });
    if (minha)
      mudarEstudo({
        ordens: {
          ...ordens,
          [pai]: minha.map((c) =>
            c === chaveDaPasta(de) ? chaveDaPasta(para) : c,
          ),
        },
      });
  });
}
/** Leva a pasta, com o que há nela, para dentro de outra ou para outro ponto da ordem. Devolve o caminho em que ficou. */
export function moverPasta(
  pasta: string,
  pai: string,
  junto?: PosicaoNaLista,
): string | undefined {
  const para = juntarCaminho(pai, nomeDaPasta(pasta));
  if (estaNaPasta(pai, pasta)) return;
  if (para !== pasta && pastasDe(estudo().id).includes(para)) {
    avisarUsuario(
      t("Já existe uma pasta “{0}” nesse lugar.", nomeDaPasta(pasta)),
    );
    return;
  }
  passo(() => {
    if (para !== pasta) trocarCaminho(pasta, para);
    if (junto) posicionarNaOrdem(pai, chaveDaPasta(para), junto);
  });
  return para;
}
/** Cria uma pasta vazia e devolve o caminho dela. */
export function novaPasta(pai = ""): string {
  const { id } = estudo(),
    ja = new Set(pastasDe(id));
  let nova = juntarCaminho(pai, t("Nova pasta"));
  for (let i = 2; ja.has(nova); i++)
    nova = juntarCaminho(pai, t("Nova pasta {0}", i));
  passo(() => {
    const e = estudo();
    mudarEstudo({
      pastas: [...(e.pastas ?? []), nova],
      ...(pai ? { desdobradas: { ...e.desdobradas, [pai]: true } } : {}),
    });
  });
  return nova;
}
export const notasDaPasta = (pasta: string) => {
  const { id } = estudo();
  return doEstudo(id).notas.filter((n) => estaNaPasta(lugares(n)[id], pasta));
};
export const pastaVazia = (pasta: string) =>
  !notasDaPasta(pasta).length &&
  !pastasDe(estudo().id).some((p) => p !== pasta && estaNaPasta(p, pasta));
/** Tira só a pasta. O que havia nela fica na pasta de cima. */
export const removerPasta = (pasta: string) =>
  passo(() => trocarCaminho(pasta, paiDaPasta(pasta)));
/** As notas vão para a lixeira, menos as que também estão em outro estudo: essas só saem deste. */
export function excluirPasta(pasta: string) {
  const { id } = estudo(),
    notas = notasDaPasta(pasta),
    so = notas
      .filter((n) => Object.keys(lugares(n)).length < 2)
      .map((n) => n.id),
    ficam = pastasDe(id).filter((p) => !estaNaPasta(p, pasta));
  let trazer: (() => void)[] = [];
  const tirar = () => {
    trazer = so.map((n) => excluir(n));
  };
  const outras = registrarMudanca(() => {
    for (const n of notas)
      if (!so.includes(n.id)) {
        const { [id]: _, ...resto } = lugares(n);
        definirLugares(n.id, resto);
      }
    // Uma pasta com o mesmo nome, criada depois, começa do zero.
    const { cores, icones, desdobradas, ordens, ordemDe, modeloDe } = estudo(),
      semEla = <T>(o?: Record<string, T>) =>
        o &&
        Object.fromEntries(
          Object.entries(o).filter(([p]) => !p || !estaNaPasta(p, pasta)),
        ),
      pai = paiDaPasta(pasta),
      novas = semEla(ordens);
    if (novas?.[pai])
      novas[pai] = novas[pai].filter((c) => c !== chaveDaPasta(pasta));
    mudarEstudo({
      pastas: ficam,
      cores: semEla(cores),
      icones: semEla(icones),
      desdobradas: semEla(desdobradas),
      ordens: novas,
      ordemDe: semEla(ordemDe),
      modeloDe: semEla(modeloDe),
    });
  });
  tirar();
  const desfazer = registrarAcao(
    () => {
      trazer.forEach((f) => f());
      outras.desfazer();
    },
    () => {
      outras.refazer();
      tirar();
    },
  );
  avisarUsuario(
    t(
      "A pasta “{0}” foi excluída{1}. Ctrl+Z desfaz.",
      nomeDaPasta(pasta),
      so.length
        ? t(
            ", e {0} para a lixeira",
            so.length === 1 ? t("1 nota foi") : t("{0} notas foram", so.length),
          )
        : "",
    ),
    desfazer,
  );
}
