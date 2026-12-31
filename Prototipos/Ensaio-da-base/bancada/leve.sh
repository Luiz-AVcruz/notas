#!/bin/sh
# Roda um comando nos últimos núcleos, com até 3 GB e sem a placa de vídeo. NUCLEOS e MEMORIA mudam o teto.
# Para rodar mais de um ao mesmo tempo, cada um leva um número de FILA (0, 1, 2…) e fica com núcleos só seus.
# O bwrap esconde a placa, porque o kwin de teste a abre mesmo com LIBGL_ALWAYS_SOFTWARE e a divide com a área de trabalho e os jogos.
# O kwin de teste também pediria prioridade de tempo real, e o WebKit, prioridade alta: prlimit, --no-new-privs e a falta do barramento do sistema impedem isso.
# A cota segura as linhas do Mesa, que ignoram o taskset.
q=$((${NUCLEOS:-2})) n=$(($(nproc --all) - ${FILA:-0} * ${NUCLEOS:-2}))
# LIVRE=1 usa todos os núcleos, com prioridade normal. Os filhos herdam, então vale para a janela própria também.
if [ -n "$LIVRE" ]; then peso=100 disco=100 cota=$(nproc --all) nucleos=0-$(($(nproc --all) - 1)) baixa="nice -n $((0 - $(nice)))"; else peso=idle disco=10 cota=$q nucleos=$((n - q))-$((n - 1)) baixa="nice -n19 ionice -c3"; fi
exec systemd-run --user --scope --quiet --collect -p CPUQuota="${cota}00%" -p CPUWeight="$peso" -p IOWeight="$disco" -p MemoryMax="${MEMORIA:-3}G" \
  bwrap --dev-bind / / --tmpfs /dev/dri --perms 1777 --tmpfs /tmp/.X11-unix --die-with-parent \
  env LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS="$q" DBUS_SYSTEM_BUS_ADDRESS=unix:path=/nao-existe prlimit --rtprio=0 --nice=0 setpriv --no-new-privs taskset -c "$nucleos" $baixa "$@"
