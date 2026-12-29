// As notas, os áudios e as imagens selecionados na barra lateral, na ordem em que aparecem.
import { itens, type Item } from "./acervo";
import { criarLoja } from "./preferencias";

const selecaoDaLista = criarLoja<{ ids: string[] }>({ ids: [] });
export const selecionarNaLista = (ids: string[]) => {
  if (ids.length || selecaoDaLista.ler().ids.length)
    selecaoDaLista.mudar({ ids });
};
export const useSelecaoDaLista = () =>
  selecaoDaLista.useEstado().ids.filter((id) => itens.has(id));
export const selecionadosNaLista = (): Item[] =>
  selecaoDaLista.ler().ids.flatMap((id) => itens.get(id) ?? []);
