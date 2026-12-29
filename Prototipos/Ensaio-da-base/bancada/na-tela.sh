#!/bin/bash
# Roda testes da bancada no motor do Linux (aplicativo em Rust), cada um numa tela virtual própria.
#   na-tela.sh t1 t2 ...    JUNTOS=4 quantos ao mesmo tempo · LIMITE=110 segundos por arquivo · ALTURA=1000 da tela · CASO=nome · TUDO=1 mostra também o que passou
cd "$(dirname "$0")"; mkdir -p tmp; export DIST="${DIST:-$(ls -td tmp/dist-* 2>/dev/null | head -1)}"
[ -d "$DIST" ] || DIST=$(node -e 'import("./bancada.mjs").then(b=>{console.log(b.construir());process.exit(0)})'); export DIST=$(realpath "$DIST") LIMITE="${LIMITE:-110}" ALTURA="${ALTURA:-1000}" CASO PWD
printf '%s\n' "$@" | xargs -P "${JUNTOS:-4}" -I{} sh -c 'node ../medir/tela.mjs --largura 1280 --altura ${ALTURA:-1000} --rodar "cd§$PWD§&&§DIST=$DIST§SO=webkit§timeout§$LIMITE§node§{}.mjs§$CASO" > tmp/saida-{}-webkit.txt 2>&1'
for t in "$@"; do echo "### $t: $(grep -E '^[0-9]+/[0-9]+$' tmp/saida-$t-webkit.txt || echo "não terminou ($(grep -c '✓' tmp/saida-$t-webkit.txt) passaram)")"; [ -n "$TUDO" ] && cat tmp/saida-$t-webkit.txt || grep -A2 '✗' tmp/saida-$t-webkit.txt | cut -c1-${LARGURA:-230}; done
