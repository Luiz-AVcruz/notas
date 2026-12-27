#!/bin/bash
# uso: rodar.sh teste.mjs [...]  — constrói uma vez e roda cada teste no Chromium (MOTORES="chromium firefox" roda também no Firefox)
cd "$(dirname "$0")"
export DIST="${DIST:-$(node -e 'import("./bancada.mjs").then(b=>{console.log(b.construir());process.exit(0)})')}" || exit 1
[ -d "$DIST" ] || { echo "build falhou"; node -e 'import("./bancada.mjs").then(b=>b.construir())' 2>&1 | tail -20; exit 1; }
for t in "$@"; do for m in ${MOTORES:-chromium}; do SO=$m timeout ${LIMITE:-70} node "$t" > "tmp/saida-$(basename $t .mjs)-$m.txt" 2>&1 & done; done; wait
for t in "$@"; do for m in ${MOTORES:-chromium}; do f="tmp/saida-$(basename $t .mjs)-$m.txt"; if [ -n "$TUDO" ]; then cat "$f"; else grep -vE '^ +✓' "$f"; fi; done; done
echo "DIST=$DIST"
