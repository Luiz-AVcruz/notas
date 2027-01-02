# Bancada do protótipo Notas

`bancada.mjs` dirige Chromium (Electron 44) e Firefox sem janela, com perfil e dados temporários. `comum.mjs` traz atalhos e `rodar()`.

    ./leve.sh ./rodar.sh t1.mjs      # Chromium, com TUDO=1 mostra também o que passou
    export DIST=$(node -e 'import("./bancada.mjs").then(b=>{console.log(b.construir());process.exit(0)})')
    SO=firefox node t18.mjs mista     # um motor, um caso (ou vários, separados por espaço)
    SO=chromium node fuzz.mjs 3001 160   # 160 ações aleatórias com semente, conferindo documento, tela, disco e desfazer
    MIN=4 SO=firefox node longa.mjs   # gravação longa
    SO=firefox node dev.mjs           # modo de desenvolvimento, um motor por vez
    node mouse-firefox.mjs            # Firefox com janela e mouse de verdade, numa tela virtual: clicar, arrastar e botão direito

Precisa do Electron 44 e do Firefox do sistema. A pasta do protótipo pode ser trocada com a variável PROJETO.

No aplicativo em Rust, com teclado e mouse de verdade numa tela virtual: `./na-tela.sh t1 t2` ou `./um-caso.sh t16:ondaEscolhe`. Ali não rodam os casos que trocam o microfone. Com `NUCLEO=rust`, o servidor dos testes passa a ser o núcleo em Rust.

Modelo de teste: `t1.mjs` (desenho e desfazer), `t2.mjs` (áudio), `t4.mjs` (notas incorporadas), `t6.mjs` (arraste, busca, retomada), `t8.mjs` (traços), `t9.mjs` (Excalidraw, imagem, queda, duas janelas), `t11.mjs` (estudo novo), `t12.mjs`, `t15.mjs` a `t28.mjs` (regressões: t16 unidade, t17 e t18 som, t19 traços, t20 Excalidraw, t21 dados, t22 salvamento, t23 trocar de nota e retomar, t24 biblioteca, t25 notas do Obsidian, t26 trecho que abre e fecha, t27 menus, abas, painel e comandos, t28 configurações, localizar, favoritos, pastas, lixeira, links e Markdown), `t29.mjs` (pastas, listas e menus do botão direito), `t30.mjs` e `t33.mjs` (só na janela própria: a barra dela e o que se salva ao fechar), `t31.mjs` (espaços, início e modelos), `t32.mjs` (texto ligado ao áudio enquanto se escreve), `t34.mjs` (desfazer, excluir e restaurar entre espaços), `t35.mjs` (ações ao acaso: `SEMENTES=1,2 PASSOS=350` muda quais e quantas).

Para conferir a recuperação e o histórico na janela própria, rode um arquivo por vez na mesma compilação.

    JUNTOS=1 ./leve.sh ./na-tela.sh t36 t37 t38

- `t36.mjs` abre o acervo sem a lista de espaços e com a lista danificada. Usa o servidor de arquivos do protótipo.
- `t37.mjs` cobre Ctrl+S, lixeira e fechamento durante um envio, além de falhas no resgate quando outra janela assume.
- `t38.mjs` cobre renomear, duplicar, extrair, desfazer e refazer entre páginas e criar uma nota logo depois de editar o modelo.
- `t39.mjs` cobre as fontes, a largura do texto, o que se mostra ou oculta em cada barra e a busca nas configurações.
- `t40.mjs` cobre os dois idiomas. Os outros testes abrem o protótipo com `?idioma=pt`, porque leem a interface em português.
- `t45.mjs` cobre o bloco interativo: editor, altura, erros, isolamento e código que não termina. No Chromium, o clique do teste não entra na moldura do bloco, então essa parte só roda na janela própria.
- `t46.mjs` cobre copiar o link de uma nota, mostrá-la na barra lateral, os ícones de notas e pastas e a ordem de uma pasta só. O WebKit só libera a área de transferência depois de um clique do mouse, e um clique por código falha.
- `t47.mjs` cobre os painéis das laterais, a busca com operadores, propriedades, backlinks e menções, abas fixas, layouts e o grafo.
- `t73.mjs` cobre percursos inteiros: parar de gravar com o servidor fora, conferindo cada byte do áudio, notas rápidas cuja resposta se perde, outro programa que escreve no arquivo antigo depois de dois reinícios, trechos parecidos com destinos diferentes, um traço que passa por versão e extração, duas edições do mesmo PDF e a cópia do dia sem o histórico.
- `t75.mjs` cobre a página ampliada: o risco enquanto se desenha, a moldura do YouTube, o bloco interativo, as fórmulas e as quebras de linha em cada zoom. O texto borrado só aparece com a placa de vídeo, que o `leve.sh` esconde.
- `t76.mjs` cobre o que fica por cima da página: o zoom pedido no meio de um risco, de um arraste ou de uma edição de fórmula, o teclado com uma janela aberta, os comandos na busca, a restauração de um atalho e o painel direito sem espaço.
- `t48.mjs` cobre datas, fórmulas, código, diagramas, kanban, etiquetas, tabela de notas, modelos, nota rápida, mesclar notas e histórico de versões.
- `t49.mjs` cobre a troca de atalhos, os recursos desligados, o CSS personalizado, o espaçamento entre linhas e a pontuação inteligente.
- `t50.mjs` cobre o que acompanha uma pasta renomeada ou removida e os cartões que levavam a uma nota mesclada.
- `t51.mjs` cobre a integridade do acervo: gravação interrompida, janela antiga, arquivo mudado por outro programa, nota danificada, restauração de versões, extração, kanban em dois painéis e a cópia diária. O fechamento com a página travada está em `t33.mjs` e só roda na janela própria.
- `t52.mjs` cobre notas de mesmo título, a cópia com propriedades, o destino dos modelos quando uma pasta muda, o que apontava para uma nota mesclada e a busca depois de renomear ou mudar uma propriedade.
- `t57.mjs` cobre os níveis do caminho no alto da nota, o volume e a pasta aberta numa aba quando muda de nome ou de lugar.
- `t58.mjs` cobre o desfazer de extrair e de favoritar, o cursor por aba, os campos ainda em edição, as tarefas repetidas e os modelos.
- `t59.mjs` cobre a busca num acervo de 3 mil notas e o áudio longo.
- `t60.mjs` cobre outra página que tenta usar o servidor, as preferências junto das notas, o bloco que trava e o que o Markdown perde.
- `t61.mjs` cobre a importação do Obsidian com subpastas, nomes repetidos, desenho cortado e interrupção no meio.
- `t62.mjs` cobre o parágrafo que começa por acento, crase ou til. Esse defeito só aparecia na janela própria.
- `t63.mjs` cobre a velocidade do áudio e a passagem para a nota anterior e a próxima da pasta.
- `t64.mjs` cobre o link para um título ou trecho: escolher com `[[nota#`, copiar, seguir, renomear, recortar para outra nota e trazer do Obsidian.
- `t65.mjs` cobre o PDF ao lado da nota: páginas, zoom, busca, citação, link com a página, arquivo estragado e a vinda do Obsidian. Precisa do poppler.
- `t66.mjs` cobre operações que se cruzam e perdiam conteúdo: salvar com um arquivo a caminho, restaurar com resposta atrasada, voltar de uma parada, nota rápida ao fechar, cópia diária e arquivos estragados.
- `t67.mjs` cobre juntar notas com desenho no título e com cartões, o trecho que mudou de nota, o caminho de títulos, o arquivo usado por duas pastas do cofre, a página girada, o hífen no fim da linha e o link de PDF que vai e volta em Markdown. Precisa do poppler.

Num teste: `n.clicar(x,y)`, `n.riscar([[x,y],...])` (arrastar com o botão apertado), `n.digitar('texto')`, `n.tecla('Control+z')`, `n.ondeTexto('trecho')`, `n.caixa('seletor')`, `n.doc()` (resumo legível do documento em foco), `n.ev('código JS; return valor')`, `n.foto('arquivo.png')`, `n.erros`. Só no Chromium: `n.arrastarHtml([[x,y],...])` (arrastar e soltar), `n.compor(['´'],'é')` (tecla morta), ponteiro de caneta em `mover/apertar/largar({ pointerType:'pen', force })`.
Na página, `window.notas` expõe `{ acervo, documentos, som, foco, paginas, ferramentaAtiva }`.

`rodar.sh`, `na-tela.sh`, `um-caso.sh` e cada teste saem com código 1 se algo falha, passa do tempo ou não roda. Um nome de caso errado também conta como falha.

Se o navegador não responde a um comando em 120 segundos (`LIMITE_COMANDO`), o teste falha e diz qual foi. Uma página congelada aparece assim.

Limites conhecidos da bancada: duplo clique não é reconhecido no Firefox; a rolagem é restaurada nos primeiros 900 ms (espere antes de rolar); o microfone é um sinal falso constante.

## Em que motor testar

O Notas é usado na janela própria, com o WebKitGTK, e é ali que uma mudança precisa funcionar. O Chromium serve para rodar a bancada inteira, porque é mais rápido e não depende da tela virtual. Rode na janela própria os testes do que mudou, e sempre quando a mudança envolver teclado, acentos, mouse, arraste, som ou fechamento. A bancada inteira só precisa rodar antes de entregar uma mudança grande. O Firefox não faz parte da rotina: use `SO=firefox` se o Notas voltar a ser aberto no navegador.

## Sem pesar no computador

`./leve.sh <comando>` limita o comando a 2 núcleos e 3 GB e desenha por software, sem usar a placa de vídeo. Vale para os testes, a montagem e a tela virtual:

```bash
SO=chromium ./leve.sh node t29.mjs
```

Com `LIVRE=1`, o limite sai: o comando usa todos os núcleos, com prioridade normal. Com muitos testes ao mesmo tempo, `t21`, `t27`, `t32` e `t45` podem falhar só pela espera. Repita-os sozinhos antes de procurar um defeito.

Para rodar mais de um ao mesmo tempo, dê um número de fila a cada um, e cada fila fica com núcleos só dela: `FILA=1 ./leve.sh …`, `FILA=2 ./leve.sh …`. Meça as travadas enquanto as filas rodam e volte a um teste por vez se elas aparecerem ou se o computador ficar lento.

Uma tela virtual nova precisa de `XDG_CACHE_HOME` próprio, como em `medir/tela.mjs`. Quando divide a pasta de cache com a área de trabalho, o KWin do computador trava por instantes.

Para medir as travadas, leia `/proc/<pid>/task/<pid>/schedstat` do KWin da área de trabalho a cada 20 ms. O primeiro número é o tempo de processador da linha principal, em nanossegundos. Conte os trechos seguidos de mais de 60 ms em que ela passou de 75% de uso. O log não serve para isso, porque o KWin travava sem registrar "main thread was hanging".

Na janela própria, o teclado do teste vai sempre para a janela que está na frente. Um caso com duas precisa fechar a segunda antes de digitar na primeira.

Os arquivos temporários ficam em `~/.cache/notas-ensaio/tmp`. Dentro da pasta do projeto, o indexador do KDE lia cada um deles. Os testes que medem desempenho precisam rodar sem o `leve.sh`.
