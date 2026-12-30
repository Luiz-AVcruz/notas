// Uma imagem tirada do vídeo, com a marca do instante em que ele estava.
import { t } from "./idiomas";
import { importarArquivo, itens } from "./acervo";
import { avisarUsuario } from "./acoes";
import { iniciarPasso } from "./documentos";
import type { EditorVivo } from "./editor";
import { esquema } from "./esquema";
import { formatarInstante, posicao, videoDe } from "./som";

export async function inserirQuadroDoVideo(ed: EditorVivo, pos: number) {
  const id = ed.vista.state.doc.nodeAt(pos)!.attrs.id as string,
    video = videoDe(id).el as HTMLVideoElement,
    quando = Math.floor(posicao(id) * 10 + 1e-6) / 10,
    tela = document.createElement("canvas");
  tela.width = video.videoWidth;
  tela.height = video.videoHeight;
  tela.getContext("2d")!.drawImage(video, 0, 0);
  const foto = await new Promise<Blob | null>((r) =>
    tela.width ? tela.toBlob(r, "image/png") : r(null),
  ).catch(() => null);
  if (!foto) return avisarUsuario(t("Não foi possível tirar a imagem."));
  const no = ed.vista.isDestroyed ? null : ed.vista.state.doc.nodeAt(pos);
  if (no?.attrs.id !== id) return;
  const imagem = importarArquivo(
    new File(
      [foto],
      `${itens.get(id)!.titulo} ${formatarInstante(quando)}.png`,
      { type: "image/png" },
    ),
  )!;
  ed.vista.dispatch(
    iniciarPasso(
      ed.vista.state.tr.insert(
        pos + no.nodeSize,
        esquema.nodes.material.create({
          id: imagem.id,
          largura: Math.min(320, tela.width),
          momentos: [{ audio: id, t: quando, fim: null, exato: true }],
        }),
      ),
    ),
  );
}
