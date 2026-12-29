# Protótipo: uma página só

Protótipo descartável do Notas, de 23/12/2026. Ele existe para responder uma pergunta: texto, desenho e áudio parecem uma coisa só ou três coladas?

## Abrir

Na pasta do protótipo, com as dependências já instaladas:

```bash
npm run abrir
```

Abre numa janela própria. Fechar a janela encerra também o servidor. Se o Notas já estiver aberto, o comando traz a janela para a frente.

A interface abre em inglês. Para usar em português, vá em Settings > General > Language.

Para abrir pelo menu de aplicativos, crie `~/.local/share/applications/notas-ensaio.desktop` com `Exec=/usr/bin/node "<pasta do protótipo>/abrir.mjs"`. O nome do arquivo precisa ser esse para a barra de tarefas mostrar o ícone certo.

A janela fica em `../Ensaio-da-base/notas-ensaio` e não vem no repositório. Para compilar, dentro de `Ensaio-da-base`:

```bash
cargo build --release -p janela && cp target/release/notas-ensaio .
```

Sem ela, ou com `npm run abrir:navegador`, o Notas abre no navegador, em `http://127.0.0.1:5190`. Só este computador acessa.

## O que experimentar

1. Na barra da esquerda, crie um espaço para cada assunto que tem organização própria. Cada um tem suas pastas, abas, cor, ícone e, se você quiser, tema. `Alt+1` a `Alt+9` trocam de espaço, e uma nota pode ligar para outra em qualquer espaço.
2. Grave com `Alt+G` e escreva enquanto grava. Cada parágrafo fica ligado ao segundo em que foi escrito.
3. Pegue a caneta com `Alt+C`. Circule uma palavra, risque na margem e desenhe no vazio. Para voltar a escrever, só comece a digitar: o texto continua de onde o cursor ficou.
4. Edite o texto em volta do que você riscou e veja se o risco continua no lugar certo.
5. Ouça de novo clicando nas etiquetas azuis. Arraste na onda para repetir um trecho e use `Ctrl+J` para ligar algo àquele ponto.
6. Desfaça tudo com `Ctrl+Z` e confira se a ordem faz sentido.
7. Organize em pastas: arraste notas e pastas na barra lateral. No meio de uma pasta, o item entra nela. Entre duas linhas, fica naquele lugar, e a ordem passa a ser manual. O botão direito cria, renomeia, move e exclui, também no espaço vazio da lista. A cor da pasta acompanha as notas e os áudios dela. No mesmo menu, cada nota e cada pasta pode ganhar um ícone, e "Ordenar por" muda a ordem de uma pasta sem mexer nas outras.
8. Mexa nos blocos. A setinha à esquerda de um título, de um item de lista ou de uma nota incorporada recolhe o que há embaixo dele. A alça ao lado arrasta e, com um clique, mostra as opções: transformar em outro tipo, extrair para uma nota, duplicar. Com vários blocos selecionados, vale para todos. `/destaque` ou `[!]` e um espaço põem um texto num fundo colorido.
9. Crie um bloco recolhível: digite `>>` e um espaço, dê um título e aperte Enter.
10. Digite `/interativo` para pôr na nota uma explicação que se mexe, como um simulador ou um gráfico com controles. Escreva o que quer entender e copie o pedido para uma LLM. Depois, cole a resposta no campo do código. O resultado aparece ao lado. Também dá para escrever o HTML à mão, a partir do exemplo. O bloco funciona sem internet e não alcança as notas.
11. Copie um texto em Markdown e cole numa nota: títulos, listas e links já vêm formatados. `Ctrl+Shift+V` cola sem isso.
12. Troque de nota com um clique na barra lateral e volte: o cursor está onde você o deixou. Se chegou numa nota pela busca ou por um link, "Mostrar na barra lateral", no menu dela, abre a pasta em que ela está. "Copiar" > "Link da nota" cria um link para ela onde você colar.
13. Feche, volte no dia seguinte e continue dali. Uma barrinha amarela mostra o trecho em que você parou.
14. Mude o Início de cada espaço. Ele é uma página como as outras: aceita texto, desenho e áudio, e as listas dele se atualizam sozinhas. Arraste uma nota da lista para mudar a ordem, traga outras da barra lateral ou solte num dos filtros para trocar a nota de pasta. Remover um cartão só o tira dali, e a nota continua na pasta. Depois que você arruma uma lista à mão, nada entra ou sai dela sozinho. Passe o mouse numa lista para achar as opções. Em qualquer nota, digite `/` para pôr listas de notas, tarefas, gravações ou favoritos.
15. No menu de uma nota, marque "Usar como modelo". Ela passa a aparecer em "Nova nota de modelo…", no botão direito das pastas.

A engrenagem, embaixo à esquerda, abre as configurações: tema, tamanho da nota, o que um clique faz e a lista de atalhos. O que for excluído fica na lixeira, logo acima.

## Trazer notas do Obsidian

Com o protótipo aberto, o comando abaixo mostra o que viria de uma pasta, sem trazer nada:

```bash
node trazer/trazer.mjs "<pasta do cofre>" "<nome do espaço>"
```

Com `--valer` no fim, ele traz. Depois, recarregue a página. O cofre só é lido, e o que se escreve aqui não volta para ele. As subpastas viram pastas do espaço, e áudios, imagens e PDFs usados pelas notas vêm junto. O que não tem lugar no protótipo vira texto, e o comando conta o quê.

## Onde ficam os dados

Em `dados/`, dentro desta pasta: notas em `itens/`, áudios, imagens e PDFs em `midia/`, o que foi excluído em `lixeira/` e, em `resgate/`, o que uma janela antiga ainda não tinha gravado quando outra assumiu. Cada nota é um arquivo JSON com título, datas, conteúdo, os espaços e as pastas em que aparece (`em`) e, se veio de fora, o arquivo de origem (`origem`). Os espaços ficam em `estudos.json`, nome que eles tinham antes. Os tipos de bloco estão em `src/esquema.ts`. Para começar do zero, apague `dados/` com o protótipo fechado. O formato é provisório e pode mudar sem aviso, então não guarde aqui nada que faria falta.

## O que ficou de fora

Vários monitores, sincronização e a forma final de guardar os dados. As tecnologias daqui (TypeScript, ProseMirror, Excalidraw, Vite) não decidem as do Notas definitivo.
