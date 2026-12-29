// O que o protocolo próprio aceita como corpo de um pedido.
const plano = await (await fetch("/medir/plano")).json();
const relatar = (nome, d = {}) =>
  fetch("/medir/relato", {
    method: "POST",
    headers: { "x-notas": "0" },
    body: JSON.stringify({ app: plano.app, nome, quando: Date.now(), ...d }),
  });
const dorme = (ms) => new Promise((r) => setTimeout(r, ms)),
  prazo = (p, ms) =>
    Promise.race([
      p,
      dorme(ms).then(() => {
        throw Error("sem resposta em " + ms + " ms");
      }),
    ]);
await dorme(1200);
const dados = new Uint8Array(3000).map((_, i) => i % 251),
  igual = async (nome) => {
    const b = new Uint8Array(
      await (await fetch("/api/midia/" + nome)).arrayBuffer(),
    );
    return (
      b.length +
      (b.length === dados.length && b.every((v, i) => v === dados[i])
        ? " iguais"
        : " DIFERENTES")
    );
  };
for (const [nome, corpo] of [
  ["bytes", dados],
  ["buffer", dados.buffer],
  ["blob", new Blob([dados])],
  ["blob de áudio", new Blob([dados], { type: "audio/webm" })],
  ["texto", "olá"],
]) {
  const arq = `t-${Math.random().toString(36).slice(2)}.webm`;
  try {
    const t = performance.now(),
      r = await prazo(
        fetch("/api/midia/" + arq, {
          method: "PUT",
          headers: { "x-notas": "1" },
          body: corpo,
        }),
        4000,
      );
    await relatar(nome, {
      codigo: r.status,
      ms: Math.round(performance.now() - t),
      voltou: await prazo(igual(arq), 3000),
    });
  } catch (e) {
    await relatar(nome, { erro: String(e).slice(0, 120) });
  }
}
const grande = new Uint8Array(30e6);
{
  const t = performance.now();
  try {
    const r = await prazo(
        fetch("/api/midia/grande.wav", {
          method: "PUT",
          headers: { "x-notas": "1" },
          body: grande,
        }),
        15000,
      ),
      a = performance.now() - t,
      u = performance.now(),
      v = (await (await fetch("/api/midia/grande.wav")).arrayBuffer())
        .byteLength;
    await relatar("30 MB", {
      codigo: r.status,
      enviar: Math.round(a),
      ler: Math.round(performance.now() - u),
      voltou: v,
    });
  } catch (e) {
    await relatar("30 MB", { erro: String(e) });
  }
}
{
  const c = new AbortController(),
    t = performance.now();
  await fetch("/api/acervo", { signal: c.signal }).then((r) => r.json());
  await relatar("acervo", { ms: Math.round(performance.now() - t) });
}
await relatar("fim");
