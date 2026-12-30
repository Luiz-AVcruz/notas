// Uma pasta aberta numa aba: as pastas e as notas que há nela, na ordem da barra lateral. Não é uma nota e nada disto vai para um arquivo.
import { useEffect, useRef } from "react";
import { t } from "./idiomas";
import {
  estudo,
  formatarQuando,
  iconeDaPasta,
  iconeDoItem,
  lugares,
  nomeDaPasta,
  useEstudo,
  useLista,
} from "./acervo";
import { irParaPasta, novaNota } from "./biblioteca";
import { comoAbrir } from "./busca";
import { propsDaNota } from "./consultas";
import { coresDe } from "./cores";
import { Icone } from "./icones";
import { menus } from "./menus";
import { montarArvore, notasDaPasta } from "./pastas";

export default function PastaAberta({
  id,
  pasta,
  focar,
}: {
  id: string;
  pasta: string;
  focar?: boolean;
}) {
  const e = useEstudo(),
    area = useRef<HTMLDivElement>(null);
  useLista();
  // Sem isto, o foco ficaria no botão que saiu da tela e as teclas não rolariam a página.
  useEffect(() => {
    if (focar) area.current?.focus({ preventScroll: true });
    // Só ao abrir. Passar o foco entre as páginas é com quem clica nelas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { pastas, notas } = montarArvore().get(pasta) ?? {
      pastas: [],
      notas: [],
    },
    cores = coresDe();
  return (
    <div className="area" ref={area} tabIndex={-1}>
      <div className="pasta-aberta consulta">
        <header>
          <h1>{nomeDaPasta(pasta)}</h1>
          <span className="vao" />
          <button
            type="button"
            className="nova clicavel"
            onClick={() => novaNota(pasta)}
          >
            <Icone nome="notaNova" tamanho={16} />
            {t("Nova nota")}
          </button>
        </header>
        {pastas.length + notas.length ? (
          <ul className="linhas">
            {pastas.map((p) => (
              <li key={`p:${p}`} data-pasta={cores.get(p) ?? ""}>
                <button
                  type="button"
                  className="clicavel"
                  onMouseDown={(ev) => {
                    if (ev.button === 1) ev.preventDefault();
                  }}
                  onAuxClick={(ev) => {
                    if (ev.button === 1) irParaPasta(p, id, "aba");
                  }}
                  onClick={(ev) => irParaPasta(p, id, comoAbrir(ev))}
                  onContextMenu={(ev) => {
                    if (ev.shiftKey) return;
                    ev.preventDefault();
                    menus.mudar({
                      lista: { parte: p, x: ev.clientX, y: ev.clientY },
                    });
                  }}
                >
                  <Icone nome={iconeDaPasta(p, e)} tamanho={16} />
                  <strong>{nomeDaPasta(p)}</strong>
                  <small>{notasDaPasta(p).length}</small>
                </button>
              </li>
            ))}
            {notas.map((i) => (
              <li
                key={i.id}
                data-item={i.id}
                data-pasta={cores.get(lugares(i)[estudo().id] ?? "") ?? ""}
              >
                <button
                  type="button"
                  className="clicavel"
                  {...propsDaNota(i, id)}
                >
                  <Icone nome={iconeDoItem(i)} tamanho={16} />
                  <strong>{i.titulo || t("Sem título")}</strong>
                  <small>{formatarQuando(i.alterado)}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nada">{t("Nenhuma nota")}</p>
        )}
      </div>
    </div>
  );
}
