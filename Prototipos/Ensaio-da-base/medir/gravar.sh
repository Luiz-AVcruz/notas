#!/bin/sh
# Grava um tom de teste com o gravador em Rust, num PipeWire à parte. Não usa o microfone nem as caixas de verdade.
D=$(mktemp -d); B=$HOME/.cache/notas-ensaio/target/release/gravador
export PIPEWIRE_RUNTIME_DIR=$D PULSE_RUNTIME_PATH=$D PULSE_SERVER=unix:$D/native XDG_CONFIG_HOME=$D/cfg
mkdir -p $D/cfg/pipewire/pipewire.conf.d $D/cfg/wireplumber/wireplumber.conf.d
echo 'context.objects = [ { factory = adapter args = { factory.name = support.null-audio-sink node.name = "microfone-teste" media.class = Audio/Source/Virtual object.linger = true audio.position = [ MONO ] } } ]' > $D/cfg/pipewire/pipewire.conf.d/t.conf
echo 'wireplumber.profiles = { main = { monitor.alsa = disabled monitor.alsa-midi = disabled monitor.bluez = disabled monitor.bluez-midi = disabled monitor.v4l2 = disabled monitor.libcamera = disabled } }' > $D/cfg/wireplumber/wireplumber.conf.d/t.conf
ffmpeg -v error -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=60" -af volume=4 -c:a pcm_f32le $D/tom.wav
cat > $D/s.sh <<FIM
pipewire & sleep .6; wireplumber 2>/dev/null & sleep .8
pw-cat -p --target 0 $D/tom.wav & sleep .8
pw-link "\$(pw-link -o | grep -m1 pw-cat)" "\$(pw-link -i | grep -m1 microfone-teste)" && echo "tom ligado ao microfone de teste"
$B gravar $D/a.wav ${1:-10}; $B conferir $D/a.wav 440
echo "— derrubando no meio"; $B gravar $D/b.wav 30 & P=\$!; sleep 4.3; kill -9 \$P; $B conferir $D/b.wav 440
kill %1 %2 %3 2>/dev/null
FIM
dbus-run-session -- bash $D/s.sh 2>&1 | grep -vE 'Killed|Terminated|WARNING|^$|wireplumber'; rm -rf $D
