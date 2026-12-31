// A cor de cada pasta, como a cor de uma faixa: acompanha a nota, a aba e os áudios dela.
import { t } from "./idiomas";
import {
  ehPagina,
  elementosDe,
  itemDoElemento,
  doEstudo,
  estudo,
  estudos,
  itens,
  lugares,
  mudarEstudo,
  paiDaPasta,
  pastasDe,
  referencias,
  pastaAberta,
} from "./acervo";

export const CORES_DE_PASTA = [
  t("Vermelho"),
  t("Laranja"),
  t("Amarelo"),
  t("Verde"),
  t("Turquesa"),
  t("Azul"),
  t("Violeta"),
  t("Rosa"),
];
const corPadrao = (nome: string) => {
  let h = 7;
  for (const c of nome) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return h % CORES_DE_PASTA.length;
};

/** Sem cor escolhida, uma pasta de dentro tem a da pasta em que está. As de fora recebem uma pelo nome, sem repetir enquanto houver cor livre. */
export function coresDe(id = estudo().id): Map<string, number> {
  const pastas = pastasDe(id),
    escolhidas = estudos.find((e) => e.id === id)?.cores ?? {},
    saida = new Map<string, number>(),
    usadas = new Set<number>();
  for (const p of pastas)
    if (escolhidas[p] !== undefined) {
      saida.set(p, escolhidas[p]);
      usadas.add(escolhidas[p]);
    }
  for (const p of pastas) {
    if (saida.has(p)) continue;
    if (paiDaPasta(p)) {
      saida.set(p, saida.get(paiDaPasta(p))!);
      continue;
    }
    let c = corPadrao(p);
    for (let i = 0; i < CORES_DE_PASTA.length && usadas.has(c); i++)
      c = (c + 3) % CORES_DE_PASTA.length;
    saida.set(p, c);
    usadas.add(c);
  }
  return saida;
}
export function pintarPasta(pasta: string, cor: number) {
  mudarEstudo({ cores: { ...estudo().cores, [pasta]: cor } });
}

/** Valor do atributo data-pasta. Vazio é a cor geral do Notas. */
export function corDaNota(id: string | undefined, cores = coresDe()): string {
  const i = id === undefined ? undefined : itens.get(id);
  if (!i) return String(cores.get(pastaAberta(id) ?? "") ?? "");
  if (ehPagina(i))
    return String(cores.get(lugares(i)[estudo().id] ?? "") ?? "");
  // Um áudio ou uma imagem tem a cor da nota em que está.
  const dona = doEstudo(estudo().id).notas.find(
    (n) => referencias(n).includes(id!) && contemMaterial(n.conteudo, id!),
  );
  return dona ? corDaNota(dona.id, cores) : "";
}
const contemMaterial = (no: any, id: string): boolean =>
  (no?.type === "material" && no.attrs.id === id) ||
  !!no?.content?.some((x: any) => contemMaterial(x, id)) ||
  elementosDe(no).some((e) => itemDoElemento(e) === id);
