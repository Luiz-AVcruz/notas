// Estado do acervo no navegador: itens, estudos, assinaturas e gravação.
import { regiao, t } from "./idiomas";
import { useSyncExternalStore } from "react";
import { avisarUsuario } from "./acoes";
import { rotuloDoDia } from "./datas";
import { preferencias } from "./preferencias";
import { acertarLembrancas, guardarAqui } from "./lembrancas";
import {
  interpretarBusca,
  palavrasDe,
  atendeABusca,
  lidoParaBusca,
} from "./filtros-da-busca";

export type Tipo = "nota" | "audio" | "imagem" | "video" | "quadro" | "pdf";
export interface Item {
  id: string;
  tipo: Tipo;
  titulo: string;
  criado: string;
  alterado: string;
  conteudo: any;
  /** Os espaços em que aparece e a pasta em cada um, com "/" entre uma pasta e a de dentro. Texto vazio é sem pasta. */
  em?: Record<string, string>;
  /** De que arquivo de fora veio, para não trazer duas vezes. */
  origem?: string;
  /** Aparece na lista de "Nova nota de modelo…". */
  modelo?: boolean;
  /** Um dos ícones de ICONES, no lugar do comum. */
  icone?: string;
  /** Campos que se dão à nota. O tipo de cada um sai do valor: número, sim ou não, lista, dia ou texto. */
  propriedades?: Record<string, Valor>;
  /** Num modelo: a pasta em que a nota nasce e o título dela, que pode ter {{data}} e {{pergunta:…}}. */
  doModelo?: { pasta?: string; titulo?: string };
}
export type Valor = string | number | boolean | string[];
export type Ordem = "nome" | "alterada" | "criada" | "manual";
export interface Parada {
  item: string;
  pos: number;
  trecho: string;
  quando: string;
  som?: { audio: string; t: number };
}
/** "fixa" não se fecha nem troca de nota sozinha. "empilhada" põe as páginas uma embaixo da outra. */
export interface Aba {
  id: string;
  abertas: string[];
  ativa: number;
  fixa?: boolean;
  empilhada?: boolean;
}
/** As abas e os painéis de um momento, para voltar a eles depois. */
export interface Layout {
  nome: string;
  abas: Aba[];
  aba: number;
  painel: Record<string, unknown>;
}
/** Um espaço. Cada um tem as suas pastas, abas e favoritos, e todos dividem as mesmas notas. No código e nos arquivos continua "estudo", o primeiro nome. */
export interface Estudo {
  id: string;
  nome: string;
  proximo: string;
  alterado: string;
  /** As páginas lado a lado da aba atual. As outras abas ficam em "abas", que só é atualizada ao trocar. */
  abertas: string[];
  ativa: number;
  abas?: Aba[];
  aba?: number;
  rolagem: Record<string, number>;
  parada?: Parada;
  /** As partes da biblioteca que quem usa abriu ou recolheu. */
  desdobradas?: Record<string, boolean>;
  /** As cores escolhidas para as pastas. */
  cores?: Record<string, number>;
  /** Os ícones escolhidos para as pastas. */
  icones?: Record<string, string>;
  /** Todas as pastas, inclusive as que ainda não têm nota. */
  pastas?: string[];
  favoritos?: string[];
  /** Com "manual", vale a ordem em que se arrastou. Cada pasta tem a sua lista, com notas pelo id e pastas como "pasta:nome". */
  manual?: boolean;
  ordens?: Record<string, string[]>;
  /** A ordem de uma pasta que não segue a da barra lateral. */
  ordemDe?: Record<string, Ordem>;
  /** Sem ícone, vale a primeira letra do nome. A cor e o tema, se houver, valem no lugar dos gerais enquanto se está nele. */
  icone?: string;
  cor?: number;
  tema?: string;
  /** A posição na barra. Quem não tem fica no fim, do mais antigo para o mais novo. */
  lugar?: number;
  /** O modelo com que nascem as notas de uma pasta. */
  modeloDe?: Record<string, string>;
  layouts?: Layout[];
  /** Os últimos abertos, do mais recente para o mais antigo. */
  recentes?: string[];
  /** A nota que serve de início. A que nasce com o espaço não está em pasta nenhuma e não aparece nas listas. */
  inicio?: string;
}

export const itens = new Map<string, Item>();
export let estudos: Estudo[] = [];
let idDoEstudoAtual = "";

type Ouvinte = () => void;
const ouvintesPorItem = new Map<string, Set<Ouvinte>>();
const ouvintesDaLista = new Set<Ouvinte>(),
  ouvintesDoEstudo = new Set<Ouvinte>(),
  ouvintesDoTexto = new Set<Ouvinte>();
/** O texto de um link é o título da nota, ou o do trecho, a que ele leva. O que se guardou lido vale até um deles mudar. */
export let versaoDosTitulos = 0;
let versaoLista = 0,
  versaoEstudo = 0,
  versaoTexto = 0,
  temporizadorDoTexto = 0;

const avisar = (grupo?: Set<Ouvinte>) => {
  if (grupo) for (const f of [...grupo]) f();
};
export const avisarLista = () => {
  versaoLista++;
  avisar(ouvintesDaLista);
};
const avisarEstudo = () => {
  versaoEstudo++;
  avisar(ouvintesDoEstudo);
};
function avisarTexto() {
  clearTimeout(temporizadorDoTexto);
  temporizadorDoTexto = window.setTimeout(() => {
    versaoTexto++;
    avisar(ouvintesDoTexto);
  }, 350);
}
const assinar = (grupo: Set<Ouvinte>) => (f: Ouvinte) => {
  grupo.add(f);
  return () => {
    grupo.delete(f);
  };
};
export function ouvirItem(id: string, f: Ouvinte) {
  let grupo = ouvintesPorItem.get(id);
  if (!grupo) ouvintesPorItem.set(id, (grupo = new Set()));
  return assinar(grupo)(f);
}

/** Avisa quando se para de escrever, em qualquer nota. */
export const ouvirTexto = (f: Ouvinte) => assinar(ouvintesDoTexto)(f);

export const useItem = (id: string) =>
  useSyncExternalStore(
    (f) => ouvirItem(id, f),
    () => itens.get(id),
  );
export const useLista = () => {
  useSyncExternalStore(assinar(ouvintesDaLista), () => versaoLista);
  return [...itens.values()];
};
/** Muda também com o lugar e as propriedades de uma nota, que não passam pelo texto. */
export const useVersaoLista = () =>
  useSyncExternalStore(assinar(ouvintesDaLista), () => versaoLista);
export const useVersaoTexto = () =>
  useSyncExternalStore(assinar(ouvintesDoTexto), () => versaoTexto);
export const useEstudo = () => {
  useSyncExternalStore(assinar(ouvintesDoEstudo), () => versaoEstudo);
  return estudo();
};
export const estudo = () => estudos.find((e) => e.id === idDoEstudoAtual)!;

// ---------- gravação ----------
export type Situacao = "salvo" | "salvando" | "falha" | "outra-janela";
let situacao: Situacao = "salvo",
  sessao = "0",
  /** O que já saiu daqui e ainda não teve resposta. */
  aCaminho = new Map<string, Envio>();
const ouvintesDaSituacao = new Set<Ouvinte>();
type Envio =
  | { tipo: "midia"; nome: string; dados: Blob }
  | { tipo: "item"; id: string }
  /** Leva o último texto, que pode ainda não ter chegado ao disco. */
  | { tipo: "exclusao"; item: Item }
  | { tipo: "estudos" };
const pendentes = new Map<string, Envio>();
let temporizadorDeGravacao = 0,
  gravando: Promise<boolean> | null = null;
export const cabecalho = () => ({ "x-notas": sessao });
export const useSituacao = () =>
  useSyncExternalStore(assinar(ouvintesDaSituacao), () => situacao);
function mudarSituacao(s: Situacao) {
  if (s !== situacao && situacao !== "outra-janela") {
    situacao = s;
    avisar(ouvintesDaSituacao);
  }
}

const pedir = (
  caminho: string,
  body: Blob | string | Uint8Array<ArrayBuffer>,
  keepalive = false,
) => fetch(caminho, { method: "PUT", headers: cabecalho(), body, keepalive });
/** As notas e os espaços vão juntos, para uma ação que mexe em vários nunca ficar pela metade no disco. */
function montarLote(envios: Iterable<Envio>) {
  const lote: Lote = { itens: [], apagar: [] };
  for (const e of envios)
    if (e.tipo === "estudos") lote.estudos = estudos;
    else if (e.tipo === "exclusao") {
      lote.itens.push(e.item);
      lote.apagar.push(e.item.id);
    } else if (e.tipo === "item" && itens.has(e.id))
      lote.itens.push(itens.get(e.id)!);
  return lote;
}
interface Lote {
  itens: Item[];
  apagar: string[];
  estudos?: Estudo[];
}
/** Outra janela assumiu: o que ficou só nesta é guardado à parte. */
function enviarAoResgate(e: Envio) {
  if (e.tipo === "midia") return pedir(`/api/midia/${e.nome}`, e.dados);
  if (e.tipo === "estudos")
    return pedir("/api/resgate", JSON.stringify(estudos));
  const item = e.tipo === "exclusao" ? e.item : itens.get(e.id)!;
  return pedir(`/api/resgate/${item.id}`, JSON.stringify(item));
}
async function conferir(pedido: Promise<Response>) {
  const r = await pedido;
  if (!r.ok) throw new Error(String(r.status));
  return r;
}
let prazo = Infinity;
/** Grava depois de uma pausa curta, mas nunca mais tarde que o primeiro prazo pedido. Quem digita sem parar também é salvo. */
function agendar(chave: string, envio: Envio, espera = 900) {
  pendentes.set(chave, envio);
  if (situacao === "salvo") mudarSituacao("salvando");
  const quando = Date.now() + espera;
  if (quando >= prazo) return;
  prazo = quando;
  clearTimeout(temporizadorDeGravacao);
  temporizadorDeGravacao = window.setTimeout(gravarTudo, espera);
}
/** O arquivo recém-criado já pode ser usado daqui, sem esperar chegar ao disco. */
const locais = new Map<string, Blob>(),
  enderecos = new Map<string, string>();
export const midiaLocal = (nome: string) => locais.get(nome);
export function enderecoDe(nome: string): string {
  const b = locais.get(nome);
  if (!b) return `/api/midia/${nome}`;
  if (!enderecos.has(nome)) enderecos.set(nome, URL.createObjectURL(b));
  return enderecos.get(nome)!;
}
/** Já no disco, o arquivo passa a ser lido de lá. Quem abriu o endereço antigo ainda tem um minuto para terminar de ler. */
function soltarLocal({ nome, dados }: Extract<Envio, { tipo: "midia" }>) {
  if (locais.get(nome) !== dados) return;
  locais.delete(nome);
  const endereco = enderecos.get(nome);
  enderecos.delete(nome);
  if (endereco) setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}
/** Leva ao disco o que falta de uma gravação em andamento, e devolve quanto dela já está lá. Uma resposta pode se perder depois de o pedaço chegar, então o servidor diz de onde continuar. */
export async function continuarMidia(
  nome: string,
  inteiro: Blob,
  desde: number,
): Promise<number | null> {
  for (let vez = 0; vez < 2; vez++)
    try {
      const r = await fetch(`/api/midia/${nome}?desde=${desde}`, {
        method: "PUT",
        headers: cabecalho(),
        body: inteiro.slice(desde),
      });
      if (r.ok) return inteiro.size;
      // A gravação para nesta janela, e o arquivo inteiro vai no fim.
      if (r.status === 409) mudarSituacao("outra-janela");
      if (r.status !== 412) return null;
      const { tamanho } = await r.json();
      if (!Number.isSafeInteger(tamanho) || tamanho > inteiro.size) return null;
      if (tamanho === inteiro.size) return tamanho;
      desde = tamanho;
    } catch {
      return null;
    }
  return null;
}
export function enviarMidia(nome: string, dados: Blob) {
  locais.set(nome, dados);
  agendar(`m:${nome}`, { tipo: "midia", nome, dados }, 0);
}
export async function gravarTudo() {
  avisarAntesDeGravar();
  while (gravando) await gravando;
  gravando = gravarPendentes().finally(() => {
    gravando = null;
  });
  return gravando;
}
async function gravarPendentes() {
  clearTimeout(temporizadorDeGravacao);
  prazo = Infinity;
  let falhou = false;
  // O que mudou de novo durante o envio já está na fila, com o valor mais recente.
  const devolver = (chave: string, envio: Envio) => {
    if (!pendentes.has(chave)) pendentes.set(chave, envio);
    falhou = true;
  };
  // O áudio e a imagem chegam antes da nota que os usa. Uma falha não segura os outros.
  const semSucesso = new Map<string, Envio>();
  for (;;) {
    const proxima = [...pendentes].find(([, e]) => e.tipo === "midia");
    if (!proxima) break;
    const [chave, envio] = proxima;
    pendentes.delete(chave);
    aCaminho.set(chave, envio);
    try {
      await conferir(enviarAoResgate(envio));
      aCaminho.delete(chave);
      if (envio.tipo === "midia") soltarLocal(envio);
    } catch {
      semSucesso.set(chave, envio);
    }
  }
  // As notas são reunidas só agora, com o que mudou durante o envio dos arquivos. Uma nota de antes ao lado de outra de agora deixaria uma ação pela metade.
  avisarAntesDeGravar();
  const lote = [...pendentes].filter(([, e]) => e.tipo !== "midia");
  for (const [chave, envio] of lote) {
    pendentes.delete(chave);
    aCaminho.set(chave, envio);
  }
  clearTimeout(temporizadorDeGravacao);
  prazo = Infinity;
  for (const [chave, envio] of semSucesso) devolver(chave, envio);
  if (lote.length && situacao !== "outra-janela")
    try {
      const corpo = montarLote(lote.map(([, e]) => e));
      let r = await pedir("/api/lote", JSON.stringify(corpo));
      // O servidor não aceitou um item sem o arquivo dele. O item espera pelo arquivo, e o texto não.
      if (r.status === 412) {
        const presos = lote.filter(
          ([, e]) =>
            e.tipo === "item" &&
            [...semSucesso.values()].some(
              (m) =>
                m.tipo === "midia" &&
                m.nome === itens.get(e.id)?.conteudo?.arquivo,
            ),
        );
        if (presos.length) {
          const livres = lote.filter((x) => !presos.includes(x));
          lote.splice(0, lote.length, ...livres);
          for (const [chave, envio] of presos) devolver(chave, envio);
          // Vai o mesmo de antes, sem eles. Uma nota que mudou durante o pedido iria sem a outra que mudou junto com ela.
          const fora = new Set(presos.map(([chave]) => chave));
          corpo.itens = corpo.itens.filter((i) => !fora.has(`i:${i.id}`));
          r = await pedir("/api/lote", JSON.stringify(corpo));
        }
      }
      if (r.status === 409) {
        mudarSituacao("outra-janela");
        // O servidor já guarda no resgate o que recusa, porque a página pode ter saído da tela quando a resposta chegar.
        if ((await r.json()).resgatado) lote.length = 0;
      } else if (!r.ok) throw new Error(String(r.status));
      else {
        const { deFora = [] } = await r.json();
        avisarMudancasDeFora(deFora);
        lote.length = 0;
      }
    } catch {
      for (const [chave, envio] of lote) devolver(chave, envio);
      lote.length = 0;
    }
  for (const [chave, envio] of lote) {
    // Já mudou de novo: o mais recente vai na próxima vez.
    if (pendentes.has(chave)) continue;
    try {
      await conferir(enviarAoResgate(envio));
    } catch {
      devolver(chave, envio);
    }
  }
  aCaminho.clear();
  if (falhou) mudarSituacao("falha");
  else if (!pendentes.size) mudarSituacao("salvo");
  else if (situacao === "falha") mudarSituacao("salvando");
  if (pendentes.size && prazo === Infinity) {
    prazo = Date.now() + (falhou ? 3000 : 300);
    temporizadorDeGravacao = window.setTimeout(gravarTudo, falhou ? 3000 : 300);
  }
  return !falhou;
}

/** O editor acumula digitação por instantes; estas funções a entregam antes de gravar. */
export const antesDeGravar = new Set<() => void>();
export const avisarAntesDeGravar = () => antesDeGravar.forEach((f) => f());
/** Um texto solto ou um nome ainda em edição se conclui ao perder o foco. */
function concluirCampo() {
  const campo = document.activeElement;
  if (!(campo instanceof HTMLElement && campo.matches("textarea, input")))
    return null;
  campo.blur();
  return campo;
}
/** Grava também o que ainda está num campo, e devolve o cursor a ele se o campo continuar na tela. */
export function salvarAgora() {
  const pai = document.activeElement?.parentElement,
    campo = concluirCampo();
  if (campo)
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      // Um campo de propriedade é refeito quando o valor muda.
      const outro = [
        ...(pai?.querySelectorAll<HTMLElement>("textarea, input") ?? []),
      ].find((x) => x.ariaLabel === campo.ariaLabel);
      (campo.isConnected ? campo : outro)?.focus();
    });
  return gravarTudo();
}
/** Envia o que falta de um jeito que sobrevive ao fechamento da página. Devolve o que não coube. */
function enviarAoSair(): number {
  // Se o servidor não está respondendo, sair agora perderia tudo que falta.
  if (situacao === "falha" || situacao === "outra-janela")
    return new Map([...aCaminho, ...pendentes]).size;
  // O que está a caminho seria interrompido pela saída, então vai de novo.
  const todos = new Map([...aCaminho, ...pendentes]),
    lote = [...todos].filter(([, e]) => e.tipo !== "midia");
  // O WebKit não envia um Blob na saída, então o lote vai em bytes.
  // Uma parte do lote sozinha poderia deixar uma ação pela metade: ou vai inteiro, ou não vai.
  const partes: [[string, Envio][], string, Blob | Uint8Array<ArrayBuffer>][] =
    [...todos].flatMap(([chave, e]) =>
      e.tipo === "midia"
        ? [[[[chave, e]], `/api/midia/${e.nome}`, e.dados]]
        : [],
    );
  if (lote.length)
    partes.unshift([
      lote,
      "/api/lote",
      new TextEncoder().encode(
        JSON.stringify(montarLote(lote.map(([, e]) => e))),
      ),
    ]);
  let sobra = 0,
    usado = 0;
  for (const [envios, caminho, corpo] of partes) {
    const tamanho = corpo instanceof Blob ? corpo.size : corpo.length;
    if (usado + tamanho > 60_000) {
      sobra += envios.length;
      continue;
    } // limite dos navegadores para envios na saída
    usado += tamanho;
    for (const [chave] of envios) pendentes.delete(chave);
    conferir(pedir(caminho, corpo, true)).catch(() => {
      for (const [chave, envio] of envios)
        if (!pendentes.has(chave)) agendar(chave, envio);
    });
  }
  if (!pendentes.size && !gravando) mudarSituacao("salvo");
  return sobra;
}
addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") void gravarTudo();
});
addEventListener("beforeunload", (e) => {
  concluirCampo();
  avisarAntesDeGravar();
  if (enviarAoSair()) {
    gravarTudo();
    e.preventDefault();
  }
});
/** O que ainda precisa terminar antes de a janela fechar, como uma gravação de áudio. Quem devolve false tem algo que não conseguiu salvar. */
export const antesDeFechar = new Set<() => unknown>();
/** Volta quando tudo está no disco. Devolve false se alguma coisa não pôde ser salva. */
export async function salvarParaFechar(): Promise<boolean> {
  concluirCampo();
  const prontos = await Promise.all([...antesDeFechar].map((f) => f()));
  do {
    if (!(await gravarTudo())) return false;
    avisarAntesDeGravar();
  } while (gravando || pendentes.size);
  return !prontos.includes(false);
}

const envioDoItem = (id: string): Envio => ({ tipo: "item", id });
const envioDosEstudos: Envio = { tipo: "estudos" };

// ---------- itens ----------
export const novoId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) =>
    (n % 36).toString(36),
  ).join("");

/** Onde uma nota nova nasce, se ninguém disser. */
export const pastaDaNotaAberta = () =>
  lugarDaNotaAberta("nota")[estudo().id] ?? "";
export function criar(
  tipo: Tipo,
  titulo: string,
  conteudo: any,
  em = lugarDaNotaAberta(tipo),
): Item {
  const agora = new Date().toISOString();
  const item = {
    id: novoId(),
    tipo,
    titulo,
    criado: agora,
    alterado: agora,
    conteudo,
    em,
  };
  itens.set(item.id, item);
  agendar(`i:${item.id}`, envioDoItem(item.id), 50);
  avisarLista();
  avisarTexto();
  return item;
}
/** O espaço em que o item estava pode ter saído desde então. Um início sem pasta continua sem lugar. */
function ajustarLugares(item: Item): Item {
  const antes = lugares(item),
    em = Object.fromEntries(
      Object.entries(antes).filter(([id]) => estudos.some((e) => e.id === id)),
    );
  return {
    ...item,
    em:
      Object.keys(em).length || !Object.keys(antes).length
        ? em
        : { [estudo().id]: "" },
  };
}
/** Traz da lixeira. Se o estudo em que estava não existe mais, volta neste. */
export function restaurar(item: Item) {
  itens.set(
    item.id,
    item.em && !Object.keys(item.em).length
      ? { ...item, em: { [estudo().id]: "" } }
      : ajustarLugares(item),
  );
  versaoDosTitulos++;
  agendar(`i:${item.id}`, envioDoItem(item.id), 50);
  avisarLista();
  avisar(ouvintesPorItem.get(item.id));
  avisarTexto();
}
export interface NaLixeira {
  quando: string;
  item: Item;
}
/** O que foi excluído e não voltou, do mais recente para o mais antigo. */
export async function lerLixeira(): Promise<NaLixeira[]> {
  await gravarTudo();
  // Uma exclusão anterior da mesma nota pode estar no disco com o texto antigo.
  if ([...pendentes.values()].some((e) => e.tipo === "exclusao"))
    throw new Error("Exclusão pendente");
  const r = await fetch("/api/lixeira");
  if (!r.ok) throw new Error(String(r.status));
  return ((await r.json()) as NaLixeira[]).filter((x) => !itens.has(x.item.id));
}
/** "calada" é a mudança que não mexe no que está escrito, como abrir um trecho. A data da nota continua a mesma. */
export function alterar(
  id: string,
  mudanca: Partial<Pick<Item, "titulo" | "conteudo">>,
  calada = false,
) {
  const antes = itens.get(id);
  if (!antes) return;
  itens.set(id, {
    ...antes,
    ...mudanca,
    alterado: calada ? antes.alterado : new Date().toISOString(),
  });
  agendar(`i:${id}`, envioDoItem(id));
  avisar(ouvintesPorItem.get(id));
  if (mudanca.titulo !== undefined && mudanca.titulo !== antes.titulo) {
    versaoDosTitulos++;
    avisarLista();
  } else if (
    mudanca.conteudo &&
    antes.tipo === "nota" &&
    rotulosDaqui(antes.conteudo) !== rotulosDaqui(mudanca.conteudo)
  )
    versaoDosTitulos++;
  avisarTexto();
}
/** Tira do acervo e devolve uma função que traz de volta. No disco, o arquivo vai para a lixeira. */
export function excluir(id: string) {
  avisarAntesDeGravar();
  const item = itens.get(id);
  if (!item) return () => {};
  itens.delete(id);
  versaoDosTitulos++;
  agendar(`i:${id}`, { tipo: "exclusao", item }, 50);
  avisarLista();
  avisar(ouvintesPorItem.get(id));
  avisarTexto();
  return () => {
    // Já pode ter voltado por outro caminho, e ter mudado desde então.
    if (itens.has(id)) return;
    itens.set(id, ajustarLugares(item));
    versaoDosTitulos++;
    agendar(`i:${id}`, envioDoItem(id), 50);
    avisarLista();
    avisar(ouvintesPorItem.get(id));
    avisarTexto();
  };
}
export const EXT_AUDIO = /\.(wav|mp3|flac|ogg|opus|m4a|webm)$/i,
  EXT_IMAGEM = /\.(png|jpe?g|webp|gif|avif)$/i,
  EXT_PDF = /\.(pdf)$/i;
const EXT_DO_TIPO: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mpeg": "mp3",
  "audio/flac": "flac",
  "audio/ogg": "ogg",
  "application/pdf": "pdf",
};
export const tipoDoArquivo = (nome: string): Tipo =>
  EXT_AUDIO.test(nome) ? "audio" : EXT_PDF.test(nome) ? "pdf" : "imagem";
export function importarArquivo(
  arquivo: File,
  em?: Record<string, string>,
): Item | null {
  const ext =
    (EXT_AUDIO.exec(arquivo.name) ??
      EXT_IMAGEM.exec(arquivo.name) ??
      EXT_PDF.exec(arquivo.name))?.[1].toLowerCase() ??
    EXT_DO_TIPO[arquivo.type];
  if (!ext) return null;
  const nome = `${novoId()}.${ext}`;
  enviarMidia(nome, arquivo);
  const titulo = arquivo.name.replace(/\.[^.]+$/, "");
  return criar(
    tipoDoArquivo(nome),
    /^image$/i.test(titulo) ? t("Imagem colada") : titulo,
    { arquivo: nome },
    em,
  );
}

// ---------- onde cada coisa fica ----------
/** O que foi criado antes de existirem partes fica no estudo mais antigo. */
/** O que se abre numa aba e fica nas pastas: uma nota, um quadro ou um PDF. O resto aparece dentro delas. */
export const ehPagina = (
  i: Item | undefined,
): i is Item & { tipo: "nota" | "quadro" | "pdf" } =>
  i?.tipo === "nota" || i?.tipo === "quadro" || i?.tipo === "pdf";
export const lugares = (i: Item): Record<string, string> =>
  i.em ?? { [estudos.at(-1)!.id]: "" };
const PASTA = "pasta:";
/** Numa aba, uma pasta aberta fica na mesma lista das notas, com este endereço no lugar do id. */
export const idDaPasta = (pasta: string) => PASTA + pasta;
/** O endereço depois de a pasta mudar de nome ou de lugar. O de uma nota não muda. */
export const trocarPastaDoId = (id: string, novo: (p: string) => string) =>
  id.startsWith(PASTA) ? idDaPasta(novo(id.slice(PASTA.length))) : id;
/** O caminho da pasta aberta, ou nada se for uma nota ou se a pasta já não existe neste espaço. */
export const pastaAberta = (id: string | undefined): string | undefined => {
  const p = id?.startsWith(PASTA) ? id.slice(PASTA.length) : undefined;
  return p !== undefined && pastasDe(estudo().id).includes(p) ? p : undefined;
};
/** Se há o que mostrar numa aba com este id. */
export const podeAbrir = (id: string) =>
  itens.has(id) || pastaAberta(id) !== undefined;
/** O que nasce agora fica junto da nota em que se está, ou na pasta aberta. */
function lugarDaNotaAberta(tipo: Tipo): Record<string, string> {
  const e = estudo(),
    id = e.abertas.filter(podeAbrir)[e.ativa],
    ativa = itens.get(id);
  return {
    [e.id]:
      ((tipo === "nota" || tipo === "quadro" || tipo === "pdf") &&
        preferencias.ler().localDaNota === "junto" &&
        (pastaAberta(id) ?? (ativa && lugares(ativa)[e.id]))) ||
      "",
  };
}
/** Muda o lugar. Não conta como mudança no que está escrito. */
export function definirLugares(id: string, em: Record<string, string>) {
  const i = itens.get(id);
  if (!i) return;
  itens.set(id, { ...i, em });
  agendar(`i:${id}`, envioDoItem(id));
  avisarLista();
}
const ordem = new Intl.Collator("pt-BR", { numeric: true });
/** O que a biblioteca mostra num estudo. Áudios e imagens acompanham as notas que os usam; o que nenhuma usa fica onde nasceu. */
export function doEstudo(id: string): { notas: Item[]; materiais: Item[] } {
  const notas: Item[] = [],
    outros: Item[] = [],
    aqui = new Set<string>(),
    usados = new Set<string>(),
    inicio = estudos.find((e) => e.id === id)?.inicio;
  for (const i of itens.values()) {
    if (!ehPagina(i)) {
      outros.push(i);
      continue;
    }
    const daqui = id in lugares(i) || i.id === inicio;
    if (id in lugares(i)) notas.push(i);
    for (const x of referencias(i)) {
      usados.add(x);
      if (daqui) aqui.add(x);
    }
  }
  const porTitulo = (a: Item, b: Item) => ordem.compare(a.titulo, b.titulo);
  return {
    notas: notas.sort(porTitulo),
    materiais: outros
      .filter((i) => (usados.has(i.id) ? aqui.has(i.id) : id in lugares(i)))
      .sort(porTitulo),
  };
}
export const nomeDaPasta = (caminho: string) =>
  caminho.slice(caminho.lastIndexOf("/") + 1);
export const paiDaPasta = (caminho: string) =>
  caminho.slice(0, Math.max(0, caminho.lastIndexOf("/")));
/** Verdadeiro também para a própria pasta. */
export const estaNaPasta = (caminho: string, pasta: string) =>
  caminho === pasta || caminho.startsWith(`${pasta}/`);
export const caminhoPorExtenso = (caminho: string) =>
  caminho.replaceAll("/", " / ");
/** Todas as pastas, cada uma seguida das que tem dentro. */
export function pastasDe(id: string): string[] {
  const nomes = new Set<string>();
  const incluir = (caminho: string) => {
    for (let c = caminho; c && !nomes.has(c); c = paiDaPasta(c)) nomes.add(c);
  };
  estudos.find((e) => e.id === id)?.pastas?.forEach(incluir);
  for (const i of itens.values())
    if (ehPagina(i) && lugares(i)[id]) incluir(lugares(i)[id]);
  return [...nomes]
    .map((c) => [c, c.split("/")] as const)
    .sort(([, a], [, b]) => {
      for (let k = 0; k < a.length && k < b.length; k++) {
        const d = ordem.compare(a[k], b[k]);
        if (d) return d;
      }
      return a.length - b.length;
    })
    .map(([c]) => c);
}
/** O lugar por extenso, para reconhecer uma nota vista de outro estudo. */
export const descreverLugar = (i: Item) =>
  Object.entries(lugares(i))
    .flatMap(([id, parte]) => {
      const e = estudos.find((x) => x.id === id);
      return e
        ? [parte ? `${e.nome} · ${caminhoPorExtenso(parte)}` : e.nome]
        : [];
    })
    .join(", ") ||
  estudos.find((e) => e.inicio === i.id)?.nome ||
  "";

// ---------- estudos ----------
export function mudarEstudo(
  mudanca: Partial<Estudo>,
  calado = false,
  id = idDoEstudoAtual,
) {
  const i = estudos.findIndex((e) => e.id === id);
  if (i < 0) return;
  estudos = estudos.with(i, {
    ...estudos[i],
    ...mudanca,
    alterado: new Date().toISOString(),
  });
  agendar("estudos", envioDosEstudos, 1500);
  if (!calado) avisarEstudo();
}
export function trocarEstudo(id: string) {
  idDoEstudoAtual = id;
  guardarAqui("notas:estudo", id);
  lembrarRetomada();
  avisarEstudo();
}
export const notaVazia = (titulo = "") => ({
  type: "doc",
  content: [
    titulo
      ? { type: "titulo", content: [{ type: "text", text: titulo }] }
      : { type: "titulo" },
    { type: "paragraph" },
  ],
});
export function criarEstudo(
  nome: string,
  jeito: Pick<Estudo, "icone" | "cor" | "tema"> = {},
) {
  const novo: Estudo = {
    id: novoId(),
    nome,
    proximo: "",
    alterado: new Date().toISOString(),
    abertas: [],
    ativa: 0,
    rolagem: {},
    ...jeito,
  };
  estudos = [novo, ...estudos];
  mudarEstudo({ abertas: [garantirInicio(novo.id)] }, true, novo.id);
  trocarEstudo(novo.id);
}
export const podeExcluirEstudo = (id: string) => {
  const { notas, materiais } = doEstudo(id);
  return estudos.length > 1 && !notas.length && !materiais.length;
};
/** Muda o próprio espaço, e não o que se faz nele. A data continua a mesma. */
export function ajustarEstudo(id: string, mudanca: Partial<Estudo>) {
  estudos = estudos.map((e) => (e.id === id ? { ...e, ...mudanca } : e));
  agendar("estudos", envioDosEstudos, 50);
  avisarEstudo();
}
export const estudosEmOrdem = () =>
  estudos
    .toReversed()
    .sort((a, b) => (a.lugar ?? Infinity) - (b.lugar ?? Infinity) || 0);
/** Põe um espaço antes de outro na barra. Sem outro, no fim. */
export function moverEstudo(id: string, antesDe?: string) {
  const ordem = estudosEmOrdem()
      .map((e) => e.id)
      .filter((x) => x !== id),
    i = antesDe === undefined ? -1 : ordem.indexOf(antesDe),
    nova = ordem.toSpliced(i < 0 ? ordem.length : i, 0, id);
  estudos = estudos.map((e) => ({ ...e, lugar: nova.indexOf(e.id) }));
  agendar("estudos", envioDosEstudos, 50);
  avisarEstudo();
}
/** Só sai um espaço vazio, para nada sumir com ele. Devolve como trazê-lo de volta. */
export function excluirEstudo(id: string) {
  const onde = estudos.findIndex((e) => e.id === id),
    tirado = estudos[onde];
  if (!tirado || !podeExcluirEstudo(id)) return null;
  estudos = estudos.toSpliced(onde, 1);
  agendar("estudos", envioDosEstudos, 50);
  // O início que não está em nenhum outro lugar sai junto.
  const inicio = tirado.inicio !== undefined && itens.get(tirado.inicio),
    trazer =
      inicio && !Object.keys(lugares(inicio)).length
        ? excluir(inicio.id)
        : () => {};
  if (id === idDoEstudoAtual) trocarEstudo(estudos[0].id);
  else avisarEstudo();
  return () => {
    trazer();
    estudos = estudos.toSpliced(onde, 0, tirado);
    agendar("estudos", envioDosEstudos, 50);
    avisarEstudo();
  };
}
// ---------- início ----------
/** Uma lista que se atualiza sozinha, numa página. Sem espaço, vale o da página. A pasta "." é aquela em que a página está. */
export interface Consulta {
  mostra: "notas" | "favoritos" | "tarefas" | "gravacoes" | "proximo";
  espaco: string | null;
  pasta: string | null;
  ordem:
    | "alterada"
    | "criada"
    | "nome"
    | "manual"
    | /** Só para tarefas: as de data mais próxima primeiro. */ "dia";
  forma: "cartoes" | "lista" | "tabela";
  /** Filtro escrito como na busca. */
  onde: string | null;
  /** Na tabela, as propriedades que viram coluna e por qual delas se ordena. Sem escolha, entram as mais usadas. */
  campos: string[] | null;
  porCampo: { campo: string; desce: boolean } | null;
  /** As notas na ordem em que foram postas. Vale quando a ordem é manual. */
  sequencia: string[] | null;
  /** Arrumada à mão: aparecem só as notas da sequência, sem limite, e nada entra ou sai sozinho. */
  so: boolean;
  /** O que foi tirado desta lista. Uma pasta vem como "pasta:" e o caminho. O arquivo não muda. */
  fora: string[] | null;
  /** Zero é sem limite. */
  quantas: number;
  filtros: boolean;
  titulo: string | null;
}
const consulta = (attrs: Partial<Consulta>) => ({ type: "consulta", attrs });
const documentoDaNota = (titulo: string, larga: boolean, ...blocos: any[]) => ({
  type: "doc",
  attrs: { larga },
  content: [notaVazia(titulo).content[0], ...blocos, { type: "paragraph" }],
});
export const modeloDeInicio = (titulo = "") =>
  documentoDaNota(
    titulo,
    true,
    consulta({ mostra: "proximo" }),
    consulta({ mostra: "notas", forma: "cartoes", quantas: 9, filtros: true }),
    consulta({ mostra: "gravacoes", quantas: 8 }),
  );
export const modeloDePasta = (titulo = "") =>
  documentoDaNota(
    titulo,
    false,
    consulta({
      mostra: "notas",
      pasta: ".",
      forma: "lista",
      ordem: "nome",
      quantas: 0,
    }),
    consulta({ mostra: "tarefas", pasta: ".", quantas: 10 }),
  );
/** O início do espaço, criado na primeira vez que se vai a ele, ou de novo se tiver sido excluído. */
export function garantirInicio(id = idDoEstudoAtual): string {
  const e = estudos.find((x) => x.id === id)!;
  if (e.inicio !== undefined && itens.has(e.inicio)) return e.inicio;
  const nota = criar("nota", e.nome, modeloDeInicio(e.nome), {});
  ajustarEstudo(id, { inicio: nota.id });
  return nota.id;
}
const ICONE_DO_TIPO: Record<Tipo, string> = {
  nota: "nota",
  audio: "onda",
  imagem: "imagem",
  video: "video",
  quadro: "quadro",
  pdf: "pdf",
};
export const iconeDoItem = (i: Item | undefined) =>
  i?.icone ?? (i ? ICONE_DO_TIPO[i.tipo] : "nota");
export const iconeDaPasta = (pasta: string, e = estudo()) =>
  e.icones?.[pasta] ?? "pastaCheia";
export const ehInicio = (id: string | undefined, e = estudo()) =>
  id !== undefined && e.inicio === id;
/** Um início sem pasta, que só existe enquanto é o início. */
export const ehInicioSemPasta = (i: Item) =>
  !Object.keys(lugares(i)).length && estudos.some((e) => e.inicio === i.id);
/** O espaço a que uma nota pertence, com preferência pelo que está na tela. */
export function espacoDe(id: string): Estudo {
  const i = itens.get(id),
    onde = i ? lugares(i) : {};
  return (
    estudos.find((e) => e.inicio === id && !(idDoEstudoAtual in onde)) ??
    (idDoEstudoAtual in onde ? estudo() : estudos.find((e) => e.id in onde)) ??
    estudo()
  );
}
export const marcarModelo = (id: string, modelo: boolean) =>
  definirDadosDaNota(id, { modelo: modelo || undefined });
/** O que se diz sobre uma nota sem mexer no que está escrito. Não conta como alteração dela. */
export function definirDadosDaNota(
  id: string,
  m: Partial<Pick<Item, "modelo" | "icone" | "propriedades" | "doModelo">>,
) {
  const i = itens.get(id);
  if (!i) return;
  itens.set(id, { ...i, ...m });
  agendar(`i:${id}`, envioDoItem(id));
  avisarLista();
  avisar(ouvintesPorItem.get(id));
}

/** Onde se parou da última vez, se já faz algum tempo. Vale até a nota aparecer na tela, quando a marca passa a ficar no trecho. */
export let retomada: Parada | undefined;
function lembrarRetomada() {
  const p = estudo().parada;
  retomada = p && Date.now() - Date.parse(p.quando) > 5 * 60000 ? p : undefined;
}
export function encerrarRetomada() {
  if (retomada) {
    retomada = undefined;
    avisarEstudo();
  }
}

export let itensIlegiveis: string[] = [];
let mudadasPorFora: string[] = [];
/** O texto de fora fica no histórico, e vale o que se escreveu aqui. */
function avisarMudancasDeFora(ids: string[]) {
  for (const id of ids) {
    const i = itens.get(id);
    if (ehPagina(i))
      avisarUsuario(
        t(
          "Outro programa mudou “{0}”. O texto dele está no histórico de versões.",
          i.titulo,
        ),
      );
  }
}
export const avisarMudancasDaAbertura = () =>
  avisarMudancasDeFora(mudadasPorFora.splice(0));
export async function carregar() {
  const r = await fetch("/api/acervo");
  if (!r.ok) throw new Error("o servidor local não respondeu");
  const dados = await r.json();
  sessao = String(dados.sessao);
  for (const i of dados.itens) itens.set(i.id, i);
  itensIlegiveis = dados.ilegiveis;
  mudadasPorFora = dados.deFora ?? [];
  const trouxe = acertarLembrancas(
    dados.preferencias,
    (tudo) => void pedir("/api/preferencias", tudo).catch(() => {}),
    () =>
      avisarUsuario(
        t(
          "Não há espaço no navegador para guardar esta escolha. Ela vale até você fechar o Notas.",
        ),
      ),
  );
  // O idioma e o tema são lidos antes de tudo, então só uma página nova os aplica.
  if (trouxe) {
    location.reload();
    await new Promise(() => {});
  }
  estudos = dados.estudos;
  // Uma nota só de espaços que não existem mais não apareceria em nenhuma biblioteca.
  for (const i of itens.values()) {
    const em = Object.keys(i.em ?? {});
    if (em.length && !em.some((id) => estudos.some((e) => e.id === id)))
      itens.set(i.id, { ...i, em: { ...i.em, [estudos.at(-1)!.id]: "" } });
  }
  const ultimo = localStorage.getItem("notas:estudo");
  idDoEstudoAtual = estudos.some((e) => e.id === ultimo)
    ? ultimo!
    : estudos.toSorted((a, b) => b.alterado.localeCompare(a.alterado))[0].id;
  lembrarRetomada();
}

// ---------- texto, relações e busca ----------
export function formatarQuando(iso: string): string {
  const d = new Date(iso),
    minutos = Math.round((Date.now() - d.getTime()) / 60000),
    hora = d.toLocaleTimeString(regiao, { hour: "2-digit", minute: "2-digit" });
  if (minutos < 1) return t("agora há pouco");
  if (minutos < 60) return t("há {0} min", minutos);
  const dias = Math.round(
    (new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) /
      86400000,
  );
  if (dias === 0) return t("hoje, às {0}", hora);
  if (dias === 1) return t("ontem, às {0}", hora);
  return dias < 7
    ? t("{0}, às {1}", d.toLocaleDateString(regiao, { weekday: "long" }), hora)
    : d.toLocaleDateString(regiao, { day: "numeric", month: "long" });
}
export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Se o que foi escrito num [[link]] diz mesmo este item: o título dele, ou a pasta e o tipo em que ele está antes e depois do título. */
export function dizEsteItem(escrito: string, i: Item): boolean {
  const titulo = normalizar(i.titulo.trim()),
    q = normalizar(escrito.trim());
  if (q === titulo) return true;
  const corte = q.lastIndexOf("/"),
    pasta = q.slice(0, Math.max(0, corte)).trim(),
    nome = q.slice(corte + 1).trim(),
    { arquivo } = (i.conteudo ?? {}) as { arquivo?: string },
    tipo =
      i.tipo === "nota" ? ".md" : (/\.\w+$/.exec(arquivo ?? "")?.[0] ?? "");
  return (
    (nome === titulo || (!!tipo && nome === titulo + tipo.toLowerCase())) &&
    (corte < 0 ||
      Object.values(lugares(i)).some((onde) =>
        `/${normalizar(onde)}`.endsWith(`/${pasta}`),
      ))
  );
}
/** O que tem o título escrito num [[link]]. Entre iguais, vale o da pasta que vier antes do nome, depois o escrito com os mesmos acentos e, por fim, o mais perto da nota "de". */
export function acharPeloTitulo(
  escrito: string,
  de: string,
  so?: Tipo,
): Item | undefined {
  const comTitulo = (titulo: string) => {
    const q = normalizar(titulo.trim());
    return q
      ? [...itens.values()].filter(
          (i) => (!so || i.tipo === so) && normalizar(i.titulo) === q,
        )
      : [];
  };
  let pasta = "",
    nome = escrito,
    achados = comTitulo(nome);
  if (!achados.length) {
    const corte = escrito.lastIndexOf("/");
    pasta = normalizar(escrito.slice(0, Math.max(0, corte)).trim());
    nome = escrito.slice(corte + 1).replace(/\.\w{2,4}$/, "");
    achados = comTitulo(nome);
  }
  if (achados.length < 2) return achados[0];
  const nota = itens.get(de),
    daqui = nota ? lugares(nota) : {};
  const igual = (a: string, b: string) =>
      a.normalize().trim().toLowerCase() === b.normalize().trim().toLowerCase(),
    perto = (i: Item) =>
      (igual(nome, i.titulo) ? 4 : 0) +
      Math.max(
        0,
        ...Object.entries(lugares(i)).map(
          ([espaco, onde]) =>
            (pasta && `/${normalizar(onde)}`.endsWith(`/${pasta}`) ? 8 : 0) +
            (daqui[espaco] === onde ? 2 : 0) +
            (espaco in daqui ? 1 : 0),
        ),
      );
  return achados.reduce((a, b) => (perto(b) > perto(a) ? b : a));
}
/** Minutos e segundos. */
export const relogio = (t: number) =>
  `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** Se toca, e portanto tem instantes a marcar. */
export const temTempo = (id: string) =>
  ["audio", "video"].includes(itens.get(id)?.tipo ?? "");
/** "pos" é a posição do bloco no documento. Num vídeo, é o segundo em que se diz aquilo. */
export interface Trecho {
  texto: string;
  secao: string;
  pos: number;
}

const NOS_SEM_CONTEUDO = new Set([
  "material",
  "consulta",
  "interativo",
  "espaco",
  "vinculo",
  "regua",
  "quebra",
  "data",
  "formula",
  "equacao",
  "kanban",
]);
export interface LugarDoTrecho {
  nota: string;
  pos: number;
  /** Em qual dos blocos da página ele está, contando do começo. */ bloco: number;
  texto: string;
  titulo: boolean;
}
type Ancoras = Map<string, Omit<LugarDoTrecho, "nota">>;
const ancorasLidas = new WeakMap<object, Ancoras>();
/** Os trechos desta nota a que algum link leva, e onde estão. */
function ancorasDe(conteudo: any): Ancoras {
  const lidas = ancorasLidas.get(conteudo);
  if (lidas) return lidas;
  let bloco = 0;
  const saida: Ancoras = new Map(),
    // Sem o rótulo de outro link para trecho, que poderia levar de volta a este.
    letras = (f: any): string =>
      f.text ??
      f.attrs?.texto ??
      (f.type === "vinculo" ? itens.get(f.attrs.id)?.titulo : f.attrs?.tex) ??
      "";
  const percorrer = (no: any, pos: number): number => {
    if (no.type === "text") return no.text.length;
    if (NOS_SEM_CONTEUDO.has(no.type)) return 1;
    const deste = new Map<string, string>();
    let dentro = pos + 1;
    for (const f of no.content ?? []) {
      for (const m of f.marks ?? [])
        if (m.type === "ancora")
          deste.set(m.attrs.id, (deste.get(m.attrs.id) ?? "") + letras(f));
      dentro += percorrer(f, dentro);
    }
    for (const [id, texto] of deste)
      if (!saida.has(id))
        saida.set(id, {
          pos,
          bloco,
          titulo: no.type === "heading",
          texto: (no.type === "heading"
            ? no.content.map(letras).join("")
            : texto
          ).trim(),
        });
    return dentro + 1 - pos;
  };
  let pos = 0;
  for (const f of conteudo?.content ?? []) {
    pos += percorrer(f, pos);
    bloco++;
  }
  ancorasLidas.set(conteudo, saida);
  return saida;
}
/** Procura primeiro na nota do link. O trecho pode ter ido depois para outra. Num PDF, o trecho é o número da página. */
export function acharTrecho(nota: string, ancora: string) {
  if (itens.get(nota)?.tipo === "pdf")
    return {
      nota,
      pos: Number(ancora),
      bloco: 0,
      texto: t("p. {0}", ancora),
      titulo: false,
    };
  const em = (i: Item | undefined): LugarDoTrecho | undefined => {
    const x = i?.tipo === "nota" && ancorasDe(i.conteudo).get(ancora);
    return x ? { nota: i!.id, ...x } : undefined;
  };
  let achado = em(itens.get(nota));
  if (!achado)
    for (const i of itens.values()) if ((achado = em(i))) return achado;
  return achado;
}
/** O item a que um link leva agora. O trecho pode ter ido para outra nota, e a primeira pode nem existir mais. */
export const destinoDoLink = ({
  id,
  trecho,
}: {
  id: string;
  trecho?: string | null;
}): string => (trecho && acharTrecho(id, trecho)?.nota) || id;
/** O que outro link mostra desta nota. */
const rotulosDaqui = (conteudo: any) =>
  JSON.stringify(
    [...ancorasDe(conteudo)].map(([id, { texto, titulo }]) => [
      id,
      texto,
      titulo,
    ]),
  );
const MAIOR_ROTULO = 60;
/** O que o link mostra: o texto escrito para ele ou o título de agora. "de" é a nota em que ele está. */
export function rotuloDoLink(
  { id, texto, trecho }: { id: string; texto?: string; trecho?: string },
  de?: string,
): string {
  if (texto) return texto;
  const lugar = trecho ? acharTrecho(id, trecho) : undefined;
  if (!lugar?.texto) return itens.get(id)?.titulo ?? "";
  const curto =
    lugar.texto.length > MAIOR_ROTULO
      ? `${lugar.texto.slice(0, MAIOR_ROTULO).trimEnd()}…`
      : lugar.texto;
  const { titulo, tipo } = itens.get(lugar.nota)!;
  return lugar.nota === de
    ? curto
    : `${titulo}${tipo === "pdf" ? ", " : " › "}${curto}`;
}
/** O que se lê de uma parte de uma linha. */
export const textoDaParte = (f: any): string =>
  f.text ??
  (f.type === "vinculo"
    ? rotuloDoLink(f.attrs)
    : f.type === "data"
      ? rotuloDoDia(f.attrs.dia)
      : f.type === "formula"
        ? f.attrs.tex
        : " ");
export function trechosDaNota(conteudo: any): Trecho[] {
  const saida: Trecho[] = [];
  let secao = "";
  const incluirTracos = (tracos: any[] | null | undefined, pos: number) => {
    for (const e of tracos ?? [])
      if (e.type === "text" && e.text?.trim())
        saida.push({
          texto: e.originalText ?? e.text,
          secao: t("escrito no desenho"),
          pos,
        });
  };
  const percorrer = (no: any, pos: number): number => {
    if (no.type === "text") return no.text.length;
    if (NOS_SEM_CONTEUDO.has(no.type)) {
      incluirTracos(no.attrs?.tracos, pos);
      if (no.type === "equacao" && no.attrs.tex.trim())
        saida.push({ texto: no.attrs.tex, secao, pos });
      if (no.type === "kanban")
        for (const c of no.attrs.colunas ?? [])
          for (const x of c.cartoes ?? [])
            if (x.texto?.trim())
              saida.push({ texto: x.texto, secao: c.nome, pos });
      return 1;
    }
    if (
      ["titulo", "paragraph", "heading", "resumo", "code_block"].includes(
        no.type,
      )
    ) {
      const texto = (no.content ?? []).map(textoDaParte).join("");
      if (no.type === "heading") secao = texto;
      if (texto.trim() && no.type !== "titulo")
        saida.push({ texto, secao: no.type === "heading" ? "" : secao, pos });
      const vistos = new Set<string>();
      for (const f of no.content ?? [])
        for (const m of f.marks ?? [])
          if (m.type === "risco" && !vistos.has(m.attrs.id)) {
            vistos.add(m.attrs.id);
            incluirTracos(m.attrs.tracos, pos);
          }
    }
    let dentro = pos + 1;
    for (const f of no.content ?? []) dentro += percorrer(f, dentro);
    return dentro + 1 - pos;
  };
  let pos = 0;
  for (const f of conteudo?.content ?? []) pos += percorrer(f, pos);
  return saida;
}
/** "texto" é o que aparece. "letras" é só o que foi digitado, para achar a tarefa de novo se ela mudou de lugar. "vez" conta as que têm as mesmas letras na nota. */
export interface Tarefa {
  pos: number;
  texto: string;
  letras: string;
  vez: number;
  feita: boolean;
  dia?: string;
}
let tarefasLidas = new WeakMap<object, Tarefa[]>(),
  titulosDasTarefas = 0;
export function tarefasDe(item: Item): Tarefa[] {
  if (item.tipo !== "nota") return [];
  if (titulosDasTarefas !== versaoDosTitulos) {
    tarefasLidas = new WeakMap();
    titulosDasTarefas = versaoDosTitulos;
  }
  const lidas = tarefasLidas.get(item.conteudo);
  if (lidas) return lidas;
  const saida: Tarefa[] = [];
  const percorrer = (no: any, pos: number): number => {
    if (no.type === "text") return no.text.length;
    if (NOS_SEM_CONTEUDO.has(no.type)) return 1;
    if (no.type === "list_item" && typeof no.attrs?.feito === "boolean") {
      const partes: any[] = no.content?.[0]?.content ?? [],
        letras = partes.map((f) => f.text ?? "").join("");
      const texto = partes
          .filter((f) => f.type !== "data")
          .map(textoDaParte)
          .join("")
          .trim(),
        dia = partes.find((f) => f.type === "data")?.attrs.dia;
      if (texto)
        saida.push({
          pos,
          texto,
          letras,
          vez: saida.filter((x) => x.letras === letras).length,
          feita: no.attrs.feito,
          ...(dia ? { dia } : {}),
        });
    }
    let dentro = pos + 1;
    for (const f of no.content ?? []) dentro += percorrer(f, dentro);
    return dentro + 1 - pos;
  };
  let pos = 0;
  for (const f of item.conteudo?.content ?? []) pos += percorrer(f, pos);
  tarefasLidas.set(item.conteudo, saida);
  return saida;
}
export const trechos = (item: Item): Trecho[] =>
  item.tipo === "nota"
    ? trechosDaNota(item.conteudo)
    : item.tipo === "video"
      ? (item.conteudo.falas ?? []).map(
          ([inicio, , texto]: [number, number, string]) => ({
            texto,
            secao: relogio(inicio),
            pos: inicio,
          }),
        )
      : item.tipo === "quadro"
        ? elementosDe(item.conteudo).flatMap((e, pos) =>
            e.type === "text" && e.text.trim()
              ? [{ texto: e.text, secao: "", pos }]
              : [],
          )
        : [];

/** O que há num quadro, no formato do Excalidraw. */
export const elementosDe = (conteudo: any): any[] => conteudo?.elementos ?? [];
/** Um cartão do quadro guarda o item no endereço do elemento. */
const CARTAO = "notas:";
export const enderecoDoCartao = (id: string) => CARTAO + id;
export const itemDoElemento = (e: any): string | undefined =>
  e.type === "image"
    ? (e.fileId ?? undefined)
    : e.type === "embeddable" && String(e.link ?? "").startsWith(CARTAO)
      ? e.link.slice(CARTAO.length)
      : undefined;
/** Itens que aparecem dentro deste, por incorporação ou vínculo. */
export function referencias(item: Item): string[] {
  if (!ehPagina(item)) return [];
  // Para onde um link de trecho leva depende das outras notas, então só o resto fica guardado.
  const juntar = ({ ids, trechos }: Referencias) =>
    trechos.length
      ? [...new Set([...ids, ...trechos.map(destinoDoLink)])]
      : ids;
  const lidas = referenciasLidas.get(item.conteudo);
  if (lidas) return juntar(lidas);
  const ids = new Set<string>(),
    comTrecho: Referencias["trechos"] = [];
  const percorrer = (no: any) => {
    if (no.type === "vinculo" && no.attrs.trecho) comTrecho.push(no.attrs);
    else if (no.type === "material" || no.type === "vinculo")
      ids.add(no.attrs.id);
    if (no.type === "kanban")
      for (const c of no.attrs.colunas ?? [])
        for (const x of c.cartoes ?? []) if (x.nota) ids.add(x.nota);
    // Uma ligação com um áudio também é uso, mesmo que ele não apareça nesta nota.
    for (const m of no.attrs?.momentos ?? []) ids.add(m.audio);
    const riscos = [
      no.attrs?.tracos,
      ...(no.marks ?? [])
        .filter((m: any) => m.type === "risco")
        .map((m: any) => m.attrs.tracos),
    ];
    for (const e of riscos.flatMap((r) => r ?? []))
      if (e.customData?.momento) ids.add(e.customData.momento.audio);
    for (const m of no.marks ?? [])
      if (m.type === "momento") ids.add(m.attrs.audio);
    no.content?.forEach(percorrer);
  };
  if (item.tipo === "nota") percorrer(item.conteudo);
  for (const e of elementosDe(item.conteudo)) {
    const id = itemDoElemento(e);
    if (id) ids.add(id);
  }
  const novas = { ids: [...ids], trechos: comTrecho };
  referenciasLidas.set(item.conteudo, novas);
  return juntar(novas);
}
interface Referencias {
  ids: string[];
  trechos: { id: string; trecho: string }[];
}
/** Cada mudança cria um conteúdo novo, então o que já foi lido continua valendo. */
const referenciasLidas = new WeakMap<object, Referencias>();
export const usadoEm = (id: string) =>
  [...itens.values()].filter((i) => i.id !== id && referencias(i).includes(id));

export interface Achado {
  item: Item;
  trechos: Trecho[];
  pontos: number;
}
/** "espaco" limita a um só. */
export function buscar(consulta: string, espaco?: string): Achado[] {
  const grupos = interpretarBusca(consulta),
    termos = palavrasDe(grupos);
  if (!grupos.length) return [];
  const achados: Achado[] = [];
  for (const item of itens.values()) {
    if ((espaco && !(espaco in lugares(item))) || !atendeABusca(item, grupos))
      continue;
    const { titulo, trechos: todos, textos } = lidoParaBusca(item);
    const bons = todos
      .map((x, k) => ({
        x,
        n: termos.filter((termo) => textos[k].includes(termo)).length,
      }))
      .filter((x) => x.n)
      .sort((a, b) => b.n - a.n);
    const pontos =
      termos.filter((x) => titulo.includes(x)).length * 10 +
      (termos[0] && titulo.startsWith(termos[0]) ? 5 : 0) +
      Math.min(bons.length, 6) +
      (ehPagina(item) ? 1 : 0);
    achados.push({ item, trechos: bons.slice(0, 3).map((b) => b.x), pontos });
  }
  return achados.sort(
    (a, b) =>
      b.pontos - a.pontos ||
      a.item.titulo.localeCompare(b.item.titulo, "pt-BR"),
  );
}
export const NOME_TIPO: Record<Tipo, string> = {
  nota: t("Nota"),
  audio: t("Áudio"),
  imagem: t("Imagem"),
  video: t("Vídeo"),
  quadro: t("Quadro"),
  pdf: t("PDF"),
};
