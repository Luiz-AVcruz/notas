#!/bin/sh
# Mata o processo no meio da gravação várias vezes e confere o que ficou. queda.sh sqlite|tantivy vezes
B=$HOME/.cache/notas-ensaio; M=$1; D=$(mktemp -d); cp -a $B/acervo-10000/$M $B/acervo-10000/prova.json $D/
i=0; while [ $i -lt ${2:-10} ]; do i=$((i+1))
  $B/target/release/busca-$M bater x 0 $D q$i > $D/saida & P=$!
  sleep 0.$(( (i * 37) % 60 + 35 )); kill -9 $P; wait $P 2>/dev/null
  L=$(grep -E '^[0-9]+ [0-9]+$' $D/saida | tail -1); $B/target/release/busca-$M conferir x 0 $D "batida${L% *}q$i" "${L#* }" | sed "s/$/ · $((${L% *}+1)) gravações antes da queda/"
done | sort | sed 's/ · [0-9]* grav.*//' | uniq -c | sed "s/^/$M/"; rm -rf $D
