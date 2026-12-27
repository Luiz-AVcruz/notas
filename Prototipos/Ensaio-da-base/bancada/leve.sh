#!/bin/sh
# Roda um comando com até 2 núcleos e 3 GB, sem usar a placa de vídeo. NUCLEOS e MEMORIA mudam o teto.
exec systemd-run --user --scope --quiet --collect -p CPUQuota="${NUCLEOS:-2}00%" -p CPUWeight=idle -p IOWeight=10 -p MemoryMax="${MEMORIA:-3}G" \
  env LIBGL_ALWAYS_SOFTWARE=1 nice -n19 ionice -c3 "$@"
