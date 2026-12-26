# Protótipo: uma página só

Protótipo descartável do Notas, de 23/12/2026. Ele existe para responder uma pergunta: texto, desenho e áudio parecem uma coisa só ou três coladas?

## Abrir

Na pasta do protótipo, com as dependências já instaladas:

```bash
npm run abrir
```

Abre numa janela própria. Fechar a janela encerra também o servidor. No rodapé da biblioteca dá para trocar a aparência.

A janela fica em `../Ensaio-da-base/notas-ensaio` e não vem no repositório. Para compilar, dentro de `Ensaio-da-base`:

```bash
cargo build --release -p janela && cp target/release/notas-ensaio .
```

Sem ela, ou com `npm run abrir:navegador`, o Notas abre no navegador, em `http://127.0.0.1:5190`. Só este computador acessa.

## O que experimentar

1. No nome do estudo, no alto à esquerda, comece um estudo novo.
2. Grave com `Alt+G` e escreva enquanto grava. Cada parágrafo fica ligado ao segundo em que foi escrito.
3. Pegue a caneta com `Alt+C`. Circule uma palavra, risque na margem e desenhe no vazio. Para voltar a escrever, só comece a digitar: o texto continua de onde o cursor ficou.
4. Edite o texto em volta do que você riscou e veja se o risco continua no lugar certo.
5. Ouça de novo clicando nas etiquetas azuis. Arraste na onda para repetir um trecho e use `Ctrl+J` para ligar algo àquele ponto.
6. Desfaça tudo com `Ctrl+Z` e confira se a ordem faz sentido.
7. Organize: cada estudo tem a sua biblioteca. Com o botão direito numa nota, escolha "Mover para…" e escreva o nome de uma parte.
8. Recolha o que ocupa espaço: escreva `>>` e um espaço, dê um nome e aperte Enter. A setinha abre e fecha.
9. Troque de nota com um clique na biblioteca e volte: o cursor está onde você o deixou.
10. Feche, volte no dia seguinte e continue dali. Uma barrinha amarela mostra o trecho em que você parou.

O botão de interrogação, no alto à direita, lista os gestos.

## Trazer notas do Obsidian

Com o protótipo aberto, o comando abaixo mostra o que viria de uma pasta, sem trazer nada:

```bash
node trazer/trazer.mjs "<pasta do cofre>" "<nome do estudo>"
```

Com `--valer` no fim, ele traz. Depois, recarregue a página. O cofre só é lido, e o que se escreve aqui não volta para ele. As pastas de dentro viram partes, e áudios, imagens e PDFs usados pelas notas vêm junto. O que não tem lugar no protótipo vira texto, e o comando conta o quê.

## Onde ficam os dados

Em `dados/`, dentro desta pasta: notas em `itens/`, áudios, imagens e PDFs em `midia/`, o que foi excluído em `lixeira/` e, em `resgate/`, o que uma janela antiga ainda não tinha gravado quando outra assumiu. Cada nota é um arquivo JSON com título, datas, conteúdo, os estudos e as partes em que aparece (`em`) e, se veio de fora, o arquivo de origem (`origem`). Os tipos de bloco estão em `src/esquema.ts`. Para começar do zero, apague `dados/` com o protótipo fechado. O formato é provisório e pode mudar sem aviso, então não guarde aqui nada que faria falta.

## O que ficou de fora

Visual definitivo, importação do Obsidian, vários monitores, sincronização e a forma final de guardar os dados. As tecnologias daqui (TypeScript, ProseMirror, Excalidraw, Vite) não decidem as do Notas definitivo.
