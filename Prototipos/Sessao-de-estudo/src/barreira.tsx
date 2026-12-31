// Um erro ao desenhar uma parte da tela fica só nela. Sem isto, o React tira a janela inteira do ar.
import { Component, useState, type ReactNode } from "react";
import { gravarTudo, salvarParaFechar } from "./acervo";
import { t } from "./idiomas";

interface Props {
  children: ReactNode;
  /** O que aparece no lugar da parte que falhou. Sem ele, não aparece nada. */
  aviso?: (tentar: () => void) => ReactNode;
  /** Quando muda, a parte é desenhada de novo. */
  chave?: unknown;
  aoFalhar?: () => void;
}
interface Estado {
  falhou: boolean;
  chave: unknown;
}
export class Barreira extends Component<Props, Estado> {
  state: Estado = { falhou: false, chave: this.props.chave };
  static getDerivedStateFromError() {
    return { falhou: true };
  }
  static getDerivedStateFromProps({ chave }: Props, antes: Estado) {
    return chave === antes.chave ? null : { falhou: false, chave };
  }
  componentDidCatch(erro: unknown) {
    console.error(erro);
    this.props.aoFalhar?.();
  }
  tentar = () => this.setState({ falhou: false });
  render() {
    return this.state.falhou
      ? (this.props.aviso?.(this.tentar) ?? null)
      : this.props.children;
  }
}

export const avisoDaParte = (tentar: () => void) => (
  <div className="ausente parte-que-falhou" role="alert">
    <p>
      {t("Não foi possível mostrar esta parte. O que foi salvo não mudou.")}
    </p>
    <button type="button" onClick={tentar}>
      {t("Tentar de novo")}
    </button>
  </div>
);
/** Quando nem a janela pôde ser desenhada, ainda dá para salvar o que falta e abrir de novo. */
export const avisoDaJanela = () => <JanelaQueFalhou />;
function JanelaQueFalhou() {
  const [falhou, setFalhou] = useState(false);
  const salvar = async () => {
    // Um erro ao concluir outra coisa não impede de gravar o que já está pronto.
    const salvou = await salvarParaFechar()
      .catch(() => gravarTudo())
      .catch(() => false);
    if (salvou) location.reload();
    else setFalhou(true);
  };
  return (
    <div className="sem-servidor" role="alert">
      <p>{t("O Notas encontrou um erro e não pôde mostrar a tela.")}</p>
      {falhou && (
        <p>
          {t(
            "Ainda há alterações que não foram salvas. Deixe esta janela aberta e tente de novo.",
          )}
        </p>
      )}
      <button type="button" onClick={() => void salvar()}>
        {falhou ? t("Tentar de novo") : t("Salvar e abrir de novo")}
      </button>
    </div>
  );
}
