"""O que acontece quando o disco enche ao salvar, publicar ou copiar.

Usa um disco pequeno, na memória, que só este teste enxerga. O disco de verdade não é tocado.
uso: python3 cheio.py [vezes]
"""
import collections, os, pathlib, random, shutil, subprocess, sys, tempfile
if "--dentro" not in sys.argv: os.execvp("unshare", ["unshare", "-Urm", sys.executable, *sys.argv, "--dentro"])
from roteiro import CACHE, Roteiro, Servidor, conferir, estado, ler_disco

VEZES = int(sys.argv[1]) if sys.argv[1].isdigit() else 40; base = pathlib.Path(tempfile.mkdtemp(prefix="cheio-", dir=CACHE)); raiz = base / "acervo"; tmp = base / "tmp"; raiz.mkdir(); tmp.mkdir()
subprocess.run(["mount", "-t", "tmpfs", "-o", "size=40m", "tmpfs", str(raiz)], check=True)
conta, problemas, sorte = collections.Counter(), [], random.Random(9)
livre = lambda: os.statvfs(raiz).f_bavail * 4096
def notar(quando, p): problemas.extend(f"{quando}: {x}" for x in ([p] if isinstance(p, str) else p))
def salvar(s, r):
    """Tenta uma ação. Se não couber, o acervo tem de continuar como estava antes dela."""
    antes, lote = r.acao(); codigos = [s.pedir("PUT", "midia/" + n, d)[0] for n, d in antes.items()]
    if all(c == 200 for c in codigos): codigos.append(s.pedir("PUT", "lote", lote)[0])
    ok = all(c == 200 for c in codigos)
    if 409 in codigos: notar("ao salvar", "recusado por outro motivo, e não por falta de espaço")
    if not ok: del r.estados[r.k]; r.k -= 1
    return ok
def publicar(s):
    try: return s.publicar()
    except KeyError: return "erro"
try:
    r = Roteiro(21, notas=10, encher=2500); s = Servidor(raiz); assert s.pedir("PUT", "lote", r.primeira())[0] == 200
    for _ in range(6): assert salvar(s, r)
    assert publicar(s) == 200 and s.pedir("POST", "copia", b"")[0] == 200
    for v in range(VEZES):
        sobra = sorte.choice((0, 8, 40, 150, 400, 900, 2000)) * 1024 + sorte.randrange(4096); cheio = raiz / "enchimento"
        with open(cheio, "wb") as f: f.write(bytes(max(0, livre() - sobra)))
        for _ in range(4): conta["salvou" if salvar(s, r) else "não coube ao salvar"] += 1
        p = publicar(s); conta["publicou" if p == 200 else "não coube ao publicar"] += 1; c = s.pedir("POST", "copia", b"")[0]; conta["copiou" if c == 200 else "não coube ao copiar"] += 1
        if (e := estado(s, r)) != r.k: notar("com o disco cheio", f"a tela mostra {e}, e o último salvo é {r.k}")
        disco = {n: d for n, d in ler_disco(raiz).items() if n != "enchimento"}; k, p = conferir(disco, tmp, r, r.k, r.k); notar("com o disco cheio", p)
        if v % 3 == 0: s.p.kill(); s.p.wait(); s = Servidor(raiz); conta["reabriu com o disco cheio"] += 1
        cheio.unlink()
        if not salvar(s, r): notar("depois de liberar espaço", "não salvou")
        if publicar(s) != 200: notar("depois de liberar espaço", "não publicou")
        for a in (raiz / "copias").glob("*.tar.zst"): a.unlink()
        x = s.pedir("POST", "copia", b"")
        if x[0] != 200: notar("depois de liberar espaço", f"não copiou: {x}")
        k, p = conferir(ler_disco(raiz), tmp, r, r.k, r.k); notar("depois de liberar espaço", p)
        sobras = [n for n in ler_disco(raiz) if n.endswith(".tmp") or n.startswith("edicao-nova") or (n.startswith("copias/") and not n.endswith(".tar.zst"))]; notar("depois de liberar espaço", [f"sobrou {n}" for n in sobras])
    s.p.kill(); s.p.wait()
finally: subprocess.run(["umount", "-l", str(raiz)]); shutil.rmtree(base, True)
print(" · ".join(f"{k}: {v}" for k, v in sorted(conta.items()))); print("problemas:", collections.Counter(problemas).most_common(8) or "nenhum"); sys.exit(bool(problemas))
