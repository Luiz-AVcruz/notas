// Que microfone o motor escolhe sozinho, e quais ele enxerga. Atenção: abre os microfones de verdade deste computador para medir o volume.
const plano = await (await fetch("/medir/plano")).json();
const relatar = (nome, d = {}) =>
  fetch("/medir/relato", {
    method: "POST",
    headers: { "x-notas": "0" },
    body: JSON.stringify({ app: plano.app, nome, quando: Date.now(), ...d }),
  });
const dorme = (ms) => new Promise((r) => setTimeout(r, ms)),
  limpo = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  };
await dorme(1200);
const nivel = async (audio) => {
  const f = await navigator.mediaDevices.getUserMedia({ audio }),
    c = new AudioContext(),
    a = c.createAnalyser();
  c.createMediaStreamSource(f).connect(a);
  await c.resume();
  let m = 0;
  for (let i = 0; i < 12; i++) {
    await dorme(120);
    const b = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(b);
    m = Math.max(m, ...b);
  }
  const t = f.getAudioTracks()[0],
    r = { nome: t.label, nivel: +m.toFixed(3) };
  f.getTracks().forEach((x) => x.stop());
  await c.close();
  return r;
};
try {
  await relatar("escolhido sozinho", { escolhido: await nivel(limpo) });
  const todos = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === "audioinput",
  );
  await relatar("enxerga", { lista: todos.map((d) => d.label) });
  for (const d of todos)
    await relatar("cada um", {
      medido: await nivel({ ...limpo, deviceId: { exact: d.deviceId } }),
    });
} catch (e) {
  await relatar("erro", { erro: String(e) });
}
await relatar("fim");
