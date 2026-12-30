#!/bin/bash
# Roda testes da bancada no motor do Linux (aplicativo em Rust), cada um numa tela virtual própria.
# Sai com erro se algum teste falhar ou não terminar.
#   na-tela.sh t1 t2 ...    JUNTOS=4 quantos ao mesmo tempo · LIMITE=110 segundos por arquivo · ALTURA=1000 da tela · CASO=nome · TUDO=1 mostra também o que passou
cd "$(dirname "$0")"; mkdir -p tmp; export DIST="${DIST:-$(ls -td tmp/dist-* 2>/dev/null | head -1)}"
[ -d "$DIST" ] || DIST=$(node -e 'import("./bancada.mjs").then(b=>{console.log(b.construir());process.exit(0)})'); export DIST=$(realpath "$DIST") LIMITE="${LIMITE:-110}" ALTURA="${ALTURA:-1000}" CASO PWD
printf '%s\n' "$@" | xargs -P "${JUNTOS:-4}" -I{} sh -c 'node ../medir/tela.mjs --largura 1280 --altura ${ALTURA:-1000} --rodar "cd§$PWD§&&§DIST=$DIST§SO=webkit§timeout§$LIMITE§node§{}.mjs§$CASO" > tmp/saida-{}-webkit.txt 2>&1'
falhou=0
for t in "$@"; do
  f="tmp/saida-$t-webkit.txt"; total=$(grep -E '^[0-9]+/[0-9]+$' "$f" | tail -1)
  echo "### $t: ${total:-não terminou ($(grep -c '✓' "$f") passaram)}"
  [ -n "$total" ] && [ "$total" != 0/0 ] && [ "${total%/*}" = "${total#*/}" ] || falhou=1
  if [ -n "$TUDO" ]; then cat "$f"; else grep -A2 '✗' "$f" | cut -c1-${LARGURA:-230}; fi
done
exit $falhou
