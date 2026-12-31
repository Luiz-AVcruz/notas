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
8. Mexa nos blocos. A setinha à esquerda de um título, de um item de lista ou de uma nota incorporada recolhe o que há embaixo dele. A alça ao lado arrasta e, com um clique, mostra as opções: transformar em outro tipo, extrair para uma nota, duplicar. Com vários blocos selecionados, vale para todos. `/callout` ou `[!]` e um espaço põem um texto num fundo colorido.
9. Crie um bloco recolhível: digite `>>` e um espaço, dê um título e aperte Enter.
10. Digite `/interativo` para pôr na nota uma explicação que se mexe, como um simulador ou um gráfico com controles. Escreva o que quer entender e copie o pedido para uma LLM. Depois, cole a resposta no campo do código. O resultado aparece ao lado. Também dá para escrever o HTML à mão, a partir do exemplo. O bloco funciona sem internet e não alcança as notas.
11. Copie um texto em Markdown e cole numa nota: títulos, listas e links já vêm formatados. `Ctrl+Shift+V` cola sem isso.
12. Troque de nota com um clique na barra lateral e volte: o cursor está onde você o deixou. Se chegou numa nota pela busca ou por um link, "Mostrar na barra lateral", no menu dela, abre a pasta em que ela está. "Copiar" > "Link da nota" cria um link para ela onde você colar.
13. Feche, volte no dia seguinte e continue dali. Uma barrinha amarela mostra o trecho em que você parou.
14. Mude o Início de cada espaço. Ele é uma página como as outras: aceita texto, desenho e áudio, e as listas dele se atualizam sozinhas. Arraste uma nota da lista para mudar a ordem, traga outras da barra lateral ou solte num dos filtros para trocar a nota de pasta. Remover um cartão só o tira dali, e a nota continua na pasta. Depois que você arruma uma lista à mão, nada entra ou sai dela sozinho. Passe o mouse numa lista para achar as opções. Em qualquer nota, digite `/` para pôr listas de notas, tarefas, gravações ou favoritos.
15. Faça um modelo: no menu de uma nota, escolha "Usar como" > "Modelo". Dentro dela, `{{data}}`, `{{hora}}`, `{{titulo}}` e `{{pasta}}` são preenchidos na nota nova, e `{{pergunta:Artista}}` ou `{{pergunta:Tipo|estudo, show}}` abrem uma pergunta antes de criar. O painel direito do modelo define a pasta e o título das notas feitas com ele. Para usar, procure o nome dele no `Ctrl+K`, digite `/` numa nota aberta ou escolha "Modelo para novas notas" no menu de uma pasta.
16. Dê propriedades às notas no painel direito e etiquetas no texto, com `#`. Depois, digite `/tabela de notas`: as propriedades viram colunas que se editam e ordenam ali mesmo. O filtro da lista aceita o mesmo que a busca, como `#música [situação:feito] -demo`.
17. Escreva `@amanhã`, `@sexta` ou `@30/12` numa tarefa. `/tarefas por data` junta as de todas as notas, com as atrasadas primeiro.
18. Digite `/kanban` para um quadro de colunas e cartões. Arraste notas da barra lateral para dentro dele ou transforme um cartão em nota.
19. Escreva `$x^2$` para uma fórmula na frase, `$$` para uma na própria linha e, para código com cores, três crases e o nome da linguagem. Em Mermaid, o código vira diagrama.
20. Arrume a janela. Os painéis das laterais mudam de lado ao arrastar os ícones deles, e o botão direito escolhe quais aparecem. No menu de uma aba dá para fixá-la, pôr as páginas uma embaixo da outra e salvar tudo como um layout.
21. Aperte `Ctrl+Shift+N` para anotar algo sem sair de onde está. Vai para a nota Caixa de entrada ou para outra que você escolher.
22. Solte um PDF numa nota ou use "Adicionar PDF…" no menu da barra lateral. Ele abre ao lado, com busca e zoom. Selecione um trecho e escolha "Copiar como citação" para levá-lo à nota com o link da página. Precisa do `poppler`.
23. Digite `[[nome da nota#` para ligar a um título ou trecho dela. "Copiar link do trecho", no menu do texto, faz o mesmo a partir do que está selecionado.
24. Use as setas no alto da nota, ou `Alt+PageUp` e `Alt+PageDown`, para passar à anterior e à próxima da pasta.

A engrenagem, embaixo à esquerda, abre as configurações: tema, zoom, o que um clique faz, CSS personalizado, os recursos que se podem desligar e os atalhos, que mudam com um clique na combinação. O que for excluído fica na lixeira, logo acima.

## Trazer notas do Obsidian

Com o protótipo aberto, o comando abaixo mostra o que viria de uma pasta, sem trazer nada:

```bash
node trazer/trazer.mjs "<pasta do cofre>" "<nome do espaço>"
```

Com `--valer` no fim, ele traz. A janela que estava aberta para de salvar, e o que ainda não tinha sido salvo nela vai para `dados/resgate/`. Por isso, espere aparecer que está salvo antes de importar e recarregue a página depois. Se um arquivo do cofre mudar no meio, a importação para sem trazer nenhuma nota, e basta rodar de novo. O cofre só é lido, e o que se escreve aqui não volta para ele. As subpastas viram pastas do espaço, e áudios, imagens e PDFs usados pelas notas vêm junto. As propriedades, as datas do plugin Tasks, as fórmulas e a linguagem dos códigos são mantidas. O que não tem lugar no protótipo vira texto, e o comando conta o quê.

## Onde ficam os dados

Em `dados/`, dentro desta pasta: notas em `itens/`, áudios, imagens e PDFs em `midia/`, o que foi excluído em `lixeira/`, cópias anteriores de cada nota em `versoes/`. Em `resgate/` fica o que não pôde ser gravado no lugar, como o que uma janela antiga ainda não tinha salvo quando outra assumiu. Em `trocados/` fica, por alguns segundos, o arquivo que acabou de ser substituído, para o caso de outro programa ainda estar escrevendo nele. Cada nota é um arquivo JSON com título, datas, conteúdo, os espaços e as pastas em que aparece (`em`) e, se veio de fora, o arquivo de origem (`origem`). Os espaços ficam em `estudos.json`, nome que eles tinham antes. Os tipos de bloco estão em `src/esquema.ts`. Para começar do zero, apague `dados/` com o protótipo fechado. O formato é provisório e pode mudar sem aviso, então não guarde aqui nada que faria falta.

Uma vez por dia de uso, o Notas guarda uma cópia compactada de `dados/` em `~/.local/share/notas/copias`. Ficam as 14 mais recentes e a primeira de cada mês. Para guardar em outra pasta, de preferência em outro disco, defina `NOTAS_COPIAS`. Para recuperar, feche o Notas, renomeie a pasta `dados` atual e extraia a cópia no lugar dela:

```bash
tar --zstd -xf ~/.local/share/notas/copias/Notas-AAAA-MM-DD.tar.zst -C <pasta do protótipo>
```

## O que ficou de fora

Vários monitores, sincronização e a forma final de guardar os dados. KaTeX, Mermaid e d3-force, usados nas fórmulas, nos diagramas e no grafo, vêm com o Excalidraw e não estão no `package.json`. As tecnologias daqui (TypeScript, ProseMirror, Excalidraw, Vite) não decidem as do Notas definitivo.
