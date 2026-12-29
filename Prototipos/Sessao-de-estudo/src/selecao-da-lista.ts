// As notas, os áudios e as imagens selecionados na barra lateral, na ordem em que aparecem.
import { itens, type Item } from "./acervo";
import { criarLoja } from "./preferencias";

const loja = criarLoja<{ ids: string[] }>({ ids: [] });
export const escolher = (ids: string[]) => {
  if (ids.length || loja.ler().ids.length) loja.mudar({ ids });
};
export const useEscolha = () =>
  loja.useEstado().ids.filter((id) => itens.has(id));
export const escolhidos = (): Item[] =>
  loja.ler().ids.flatMap((id) => itens.get(id) ?? []);
