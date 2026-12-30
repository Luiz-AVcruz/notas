#!/bin/bash
# um-caso.sh arquivo:caso ... — cada caso numa tela virtual, em paralelo, mostrando tudo
cd "$(dirname "$0")"; mkdir -p tmp; D=$(ls -td tmp/dist-* 2>/dev/null | head -1); [ -d "$D" ] || D=$(node -e 'import("./bancada.mjs").then(b=>{console.log(b.construir());process.exit(0)})'); export DIST=$(realpath "$D")
for x in "$@"; do t=${x%%:*} c=${x#*:}; node ../medir/tela.mjs --largura 1280 --altura ${ALTURA:-1000} --rodar "cd§$PWD§&&§DIST=$DIST§SO=${SO:-webkit}§timeout§${LIMITE:-45}§node§$t.mjs§$c" > tmp/caso-$t-$c.txt 2>&1 & done; wait
falhou=0
for x in "$@"; do
  f="tmp/caso-${x%%:*}-${x#*:}.txt"; total=$(grep -E '^[0-9]+/[0-9]+$' "$f" | tail -1)
  echo "### $x"; grep -vE 'som de teste|^$|== ' "$f" | cut -c1-${LARGURA:-420}
  [ -n "$total" ] && [ "$total" != 0/0 ] && [ "${total%/*}" = "${total#*/}" ] || { falhou=1; echo "✗ $x falhou ou não terminou"; }
done
exit $falhou
