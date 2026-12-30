#!/bin/bash
# uso: rodar.sh teste.mjs [...]  — constrói uma vez e roda cada teste no Chromium (MOTORES="chromium firefox" roda também no Firefox)
# Sai com erro se algum teste falhar, passar do tempo ou não rodar.
cd "$(dirname "$0")"; mkdir -p tmp
[ $# -gt 0 ] || { echo "diga quais testes rodar"; exit 1; }
export DIST="${DIST:-$(node -e 'import("./bancada.mjs").then(b=>{console.log(b.construir());process.exit(0)})')}"
[ -d "$DIST" ] || { echo "build falhou"; node -e 'import("./bancada.mjs").then(b=>b.construir())' 2>&1 | tail -20; exit 1; }
declare -A processo; falhou=0
for t in "$@"; do for m in ${MOTORES:-chromium}; do SO=$m timeout "${LIMITE:-70}" node "$t" > "tmp/saida-$(basename "$t" .mjs)-$m.txt" 2>&1 & processo["$t $m"]=$!; done; done
for t in "$@"; do for m in ${MOTORES:-chromium}; do
  wait "${processo["$t $m"]}"; codigo=$?
  f="tmp/saida-$(basename "$t" .mjs)-$m.txt"; if [ -n "$TUDO" ]; then cat "$f"; else grep -vE '^ +✓' "$f"; fi
  [ $codigo = 0 ] || { falhou=1; [ $codigo = 124 ] && echo "✗ $t ($m) passou de ${LIMITE:-70} s" || echo "✗ $t ($m) saiu com $codigo"; }
done; done
echo "DIST=$DIST"
exit $falhou
