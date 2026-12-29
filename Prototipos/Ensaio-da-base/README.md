# Ensaio da base em Rust

Descartável, de 23/12/2026. Responde se o Notas definitivo pode ter o núcleo em Rust e continuar ágil na tela. As medições e a recomendação estão em [Base-em-Rust.md](../../Docs/Base-em-Rust.md).

## Abrir

A mesma página do protótipo, num aplicativo próprio, sem Node e sem navegador:

```bash
~/Projects/Pessoal/Funcional/Notas/Prototipos/Ensaio-da-base/notas-ensaio
```

Uns cinco segundos depois de abrir, o título da janela e o terminal mostram quantos quadros por segundo o motor desenha naquele monitor. Arrastar a janela para outro monitor atualiza o número. Com `NOTAS_COM_LIMITE=1`, o motor fica como vem de fábrica, para comparar. Os dados ficam em `dados/`, nesta pasta, separados do protótipo que abre no navegador.

## O que há aqui

| Pasta           | Conteúdo                                                                                                                                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nucleo/`       | guarda notas e áudios em arquivos, com as mesmas regras do protótipo. Desde 24/12/2026, com `NOTAS_GUARDAR=sqlite`, guarda as notas num banco SQLite, publica a pasta de páginas e faz cópias                    |
| `janela/`       | o aplicativo, feito com Tauri                                                                                                                                                                                    |
| `busca/`        | três jeitos de procurar: sem índice, SQLite e Tantivy                                                                                                                                                            |
| `gravador/`     | grava o microfone direto no disco                                                                                                                                                                                |
| `medir/`        | medições da tela, da busca, da gravação e, em `arquivos-ou-sqlite.py` e `edicao-da-pasta.py`, de como guardar as notas                                                                                           |
| `gestos/`       | teclado ABNT2 e mouse de teste, que só funcionam na tela virtual                                                                                                                                                 |
| `bancada/`      | os testes do protótipo, que agora também rodam no aplicativo e com o núcleo em Rust                                                                                                                              |
| `pagina-solta/` | de 24/12/2026: as notas de exemplo como páginas que abrem no navegador sem o Notas, em `exemplo/`. `node gerar.mjs` refaz e confere. `node manter.mjs` testa a pasta quando uma nota muda e com títulos difíceis |
| `recuperar/`    | de 24/12/2026: quedas, falta de luz, disco cheio e banco perdido, e o acervo refeito sem o Notas                                                                                                                 |

## Repetir as medições

As compilações ficam em `~/.cache/notas-ensaio`, que pode ser apagada. Nada aparece na área de trabalho: a tela dos testes é virtual, e o som é isolado. Para medir desempenho, ela usa a placa de vídeo de verdade. Os outros testes devem rodar pelo `bancada/leve.sh`, que esconde a placa e limita processador e memória. A tela virtual tem uma pasta de cache só dela, porque dois KDEs na mesma pasta travam a área de trabalho por instantes.

```bash
export CARGO_TARGET_DIR=~/.cache/notas-ensaio/target
```

```bash
cargo build --release --features busca/sqlite,busca/tantivy
```

```bash
node medir/tela.mjs --apps rust,chromium,firefox --wayland 1 --etapas abriu,digitar,quadro --vezes 2 --limite 70
```

```bash
node medir/resumo.mjs resultados/tela.jsonl
```

Os testes do protótipo dentro do aplicativo, um por vez:

```bash
JUNTOS=1 LIMITE=170 ./bancada/leve.sh ./bancada/na-tela.sh t1 t2 t4 t6 t8 t9 t10 t11 t12 t15 t16 t17 t18 t19 t20 t21
```

Os mesmos testes no Chromium e no Firefox, com o núcleo em Rust guardando os dados:

```bash
NUCLEO=rust ./bancada/rodar.sh t1.mjs t2.mjs t21.mjs
```

A bancada também roda com as notas no SQLite. Ela usa uma cópia da página do protótipo que manda num pedido só tudo o que uma ação mudou:

```bash
node recuperar/montar-pagina.mjs
```

```bash
NUCLEO=rust NOTAS_GUARDAR=sqlite DIST=~/.cache/notas-ensaio/pagina-junta ./bancada/rodar.sh t1.mjs t2.mjs t21.mjs
```

Os testes de recuperação trabalham em pastas temporárias. Cada um leva até um minuto, e o que ele prova está em [Como guardar as notas](../../Docs/Como-guardar-as-notas.md#a-recuperação-foi-testada).

| Teste, em `recuperar/`        | O que faz                                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `node completo.mjs`           | usa o aplicativo, apaga o acervo e refaz tudo, pela cópia e pela pasta de páginas                                             |
| `python3 queda.py`            | encerra o programa à força em momentos sorteados                                                                              |
| `python3 energia.py`          | simula falta de luz depois de cada gravação no disco. Com `normal`, `off` ou `arquivos`, mostra o que acontece sem a proteção |
| `node extrair.mjs`            | derruba o núcleo enquanto um trecho vira nota. Com `24 separada`, manda uma nota por vez                                      |
| `python3 cheio.py`            | enche um disco pequeno, na memória                                                                                            |
| `python3 estragado.py`        | some com o banco ou o estraga                                                                                                 |
| `python3 por-fora.py`         | altera, troca e apaga arquivos na pasta de páginas                                                                            |
| `python3 escala.py 10000 100` | mede com 10 mil notas e 100 áudios                                                                                            |

A busca pede um texto de apoio, montado com frases dos manuais e das traduções do sistema por `medir/corpus.py`. Depois, em `~/.cache/notas-ensaio`: `busca-direta preparar corpus.txt 10000 acervo-10000`, e `criar` e `usar` com cada um dos três programas.
