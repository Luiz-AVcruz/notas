// Arrasta um arquivo de outro programa para a janela própria, com o mouse. O outro programa é uma janelinha em Qt, como o Dolphin.
//   JUNTOS=1 ./na-tela.sh t55
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afirmar, dorme, rodar, soNaJanelaPropria } from "./comum.mjs";

soNaJanelaPropria();

const PASTA = fs.mkdtempSync(
    path.join(os.homedir(), ".cache/notas-ensaio/tmp/arrasto-"),
  ),
  AULA = path.join(PASTA, "Aula de apoio nº 1.mp4");
process.on("exit", () => fs.rmSync(PASTA, { recursive: true, force: true }));
const gerado = spawnSync(
  "ffmpeg",
  "-v error -f lavfi -i testsrc2=size=640x360:rate=25:duration=8 -c:v libx264 -preset ultrafast -pix_fmt yuv420p"
    .split(" ")
    .concat(AULA),
);
if (gerado.status) throw Error(String(gerado.stderr));

const ORIGEM = `
import sys
from PyQt6.QtCore import Qt, QMimeData, QUrl
from PyQt6.QtGui import QDrag
from PyQt6.QtWidgets import QApplication, QWidget
class Origem(QWidget):
    def mousePressEvent(self, e): print("apertou", flush=True)
    def mouseMoveEvent(self, e):
        d, m = QDrag(self), QMimeData()
        m.setUrls([QUrl.fromLocalFile(sys.argv[1])])
        d.setMimeData(m)
        print("soltou", d.exec(Qt.DropAction.CopyAction | Qt.DropAction.MoveAction | Qt.DropAction.LinkAction, Qt.DropAction.CopyAction).name, flush=True)
a = QApplication(sys.argv)
j = Origem(); j.setFixedSize(220, 120); j.setWindowTitle("origem"); j.show()
a.exec()
`;
async function arrastar(n, x, y) {
  const p = spawn("python3", ["-c", ORIGEM, AULA], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QT_QPA_PLATFORM: "wayland" },
  });
  let fala = "";
  for (const f of [p.stdout, p.stderr]) f.on("data", (d) => (fala += d));
  await dorme(1500);
  // A janelinha abre no meio da tela.
  await n.cru("m", 640, 500);
  await dorme(100);
  await n.cru("b", 1);
  await dorme(150);
  for (let i = 1; i <= 20; i++) {
    await n.cru(
      "m",
      Math.round(640 + ((x - 640) * i) / 20),
      Math.round(500 + ((y - 500) * i) / 20),
    );
    await dorme(30);
  }
  await dorme(300);
  await n.cru("b", 0);
  await dorme(1800);
  p.kill();
  return fala;
}
await rodar({
  async doGerenciadorParaANota(n) {
    await n.tecla("Control+n");
    await dorme(450);
    await n.digitar("Solto com o mouse");
    await n.tecla("Enter");
    await n.ev(
      `for (const p of [...document.querySelectorAll('.painel')].slice(0,-1)) p.querySelector('.fechar')?.click(); window.__soltos=[]; const f=window.__soltarArquivos; window.__soltarArquivos=(...a)=>{window.__soltos.push(a); f(...a)}; return 1`,
    );
    await dorme(300);
    const area = await n.caixa(".area"),
      x = Math.round(area.cx - 120),
      y = Math.round(area.y + 280);
    const fala = await arrastar(n, x, y);
    const r = await n.ev(
      `const v=document.querySelector('.painel video'); return {soltos:window.__soltos, w:v?.videoWidth, onde: v&&v.getBoundingClientRect().toJSON()}`,
    );
    afirmar(
      r.w === 640,
      "um vídeo arrastado de outro programa toca na nota",
      JSON.stringify({ fala, r, x, y }),
    );
    await n.foto(`fotos/arrasto-${n.motor}.png`);
  },
});
