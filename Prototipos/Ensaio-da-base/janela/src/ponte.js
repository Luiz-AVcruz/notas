(() => {
  if (window.top !== window || window.__ponte) return;
  window.__ponte = true;
  const enviar = (d) =>
    fetch("PONTE/volta", { method: "POST", body: JSON.stringify(d) }).catch(
      () => {},
    );
  const texto = (v) =>
    v instanceof Error
      ? (v.stack ?? String(v))
      : typeof v === "object"
        ? JSON.stringify(v)
        : String(v);
  // sem a pergunta "sair mesmo assim?" nos testes, como nos outros motores; o que a página faz ao sair continua acontecendo
  BeforeUnloadEvent.prototype.preventDefault = () => {};
  Object.defineProperty(BeforeUnloadEvent.prototype, "returnValue", {
    get: () => "",
    set() {},
  });
  // conta os gestos que chegaram, para o teste só seguir depois deles
  const g = (window.__gestos = {
    keyup: 0,
    pointerdown: 0,
    pointerup: 0,
    pointermove: 0,
    x: -1,
    y: -1,
  });
  for (const t of [
    "keyup",
    "pointerdown",
    "pointerup",
    "pointermove",
    "dragover",
    "drop",
  ])
    addEventListener(
      t,
      (e) => {
        g[t] = (g[t] ?? 0) + 1;
        if (e.clientX !== undefined) {
          g.x = e.clientX;
          g.y = e.clientY;
        }
      },
      true,
    );
  const ordens = new EventSource("PONTE/ordens");
  ordens.onmessage = async (m) => {
    const { id, js } = JSON.parse(m.data);
    try {
      enviar({ id, valor: await (0, eval)(`(async()=>{${js}})()`) });
    } catch (e) {
      enviar({ id, falha: texto(e) });
    }
  };
  for (const nivel of ["error", "warn"]) {
    const antes = console[nivel];
    console[nivel] = (...a) => {
      enviar({ console: nivel + ": " + a.map(texto).join(" ") });
      antes.apply(console, a);
    };
  }
  addEventListener(
    "error",
    (e) => e.message && enviar({ console: "error: " + e.message }),
  );
  addEventListener("unhandledrejection", (e) =>
    enviar({ console: "error: " + texto(e.reason) }),
  );
})();
