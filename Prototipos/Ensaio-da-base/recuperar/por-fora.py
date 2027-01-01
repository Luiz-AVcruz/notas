"""Mexe na pasta de páginas por fora, de todos os jeitos que me ocorreram, e confere que nada se perde sem aviso.

uso: python3 por-fora.py
"""
import json, os, pathlib, shutil, sqlite3, sys, tempfile
from roteiro import CACHE, Roteiro, Servidor, conferir, conferir_pasta, ler_disco

certos = falhas = 0
def afirmar(ok, texto, extra=""):
    global certos, falhas; certos += bool(ok); falhas += not ok; print(f"  {'✓' if ok else '✗'} {texto}", "" if ok else extra)

raiz = pathlib.Path(tempfile.mkdtemp(prefix="por-fora-", dir=CACHE)); tmp = tempfile.mkdtemp(prefix="notas-por-fora-", dir="/dev/shm")
try:
    r = Roteiro(3); s = Servidor(raiz); s.pedir("PUT", "lote", r.primeira()); P, F = raiz / "Páginas", raiz / "Alteradas por fora"
    def agir(n=1):
        for _ in range(n):
            antes, lote = r.acao(); [s.pedir("PUT", "midia/" + a, d) for a, d in antes.items()]; assert s.pedir("PUT", "lote", lote)[0] == 200
    def publicar():
        for _ in range(4):
            _, f = s.pedir("GET", "edicao"); x, b = s.pedir("POST", "edicao", [{**x, "html": f'<h1 class="titulo">{x["id"]}</h1><a href="\ue000n0">nota</a>'} for x in json.loads(f)["faltam"]])
            if x == 200: return json.loads(b)
        raise SystemExit(f"não publicou: {b[:300]}")
    pasta = lambda: conferir_pasta({str(p.relative_to(P)): p.read_bytes() for p in P.rglob("*") if p.is_file()}, r)
    uma = lambda id: next(P.glob(f"*({id}).html")); guardadas = lambda: sorted(str(p.relative_to(F)) for p in F.rglob("*") if p.is_file()) if F.exists() else []
    agir(10); a = publicar(); afirmar(a["refeitas"] == 6 and not pasta() and not guardadas(), "primeira edição completa", a)
    a = publicar(); afirmar(a["refeitas"] == 0 and a["reaproveitadas"] == 6, "sem mudança, nada é refeito", a)

    print("alterar uma página"); p = uma("n1"); certa = p.read_bytes()
    with open(p, "ab") as f: f.write(b"<p>Anotei isto por fora</p>")
    mudada = p.read_bytes(); a = publicar()
    afirmar(uma("n1").read_bytes() == certa and not pasta(), "a página volta ao normal"); afirmar(len(a["guardadas"]) == 1 and (raiz / a["guardadas"][0]).read_bytes() == mudada, "e a versão alterada fica guardada, igual", a)
    a = publicar(); afirmar(not a["guardadas"] and len(guardadas()) == 1, "uma vez só", guardadas())
    print("trocar a página por outra, como fazem os editores"); (P / "x.tmp").write_bytes(b"outra coisa"); os.replace(P / "x.tmp", uma("n2")); a = publicar()
    afirmar(len(a["guardadas"]) == 1 and (raiz / a["guardadas"][0]).read_bytes() == b"outra coisa" and not pasta(), "guardada e refeita", a)
    print("alterar uma página que também mudou no Notas")
    with open(uma("n3"), "ab") as f: f.write(b"mais uma")
    m = uma("n3").read_bytes(); agir(6); a = publicar(); afirmar(any((raiz / g).read_bytes() == m for g in a["guardadas"]) and not pasta(), "guardada, e a página mostra o que está no Notas", a)
    print("alterar e renomear a nota no Notas"); p = uma("n4"); p.write_bytes(b"alterada antes de mudar de nome"); it = dict(r.estados[r.k][0]["n4"], titulo="Outro nome"); r.estados[r.k] = ({**r.estados[r.k][0], "n4": it}, r.estados[r.k][1]); s.pedir("PUT", "lote", {"itens": [it]}); a = publicar()
    afirmar(any(g.endswith(p.name) for g in a["guardadas"]) and not p.exists() and uma("n4").name == "Outro nome (n4).html" and not pasta(), "guardada com o nome antigo, e a página nova tem o nome novo", a)
    print("apagar uma página"); uma("n0").unlink(); n = len(guardadas()); a = publicar(); afirmar(uma("n0").exists() and not pasta() and len(guardadas()) == n, "é refeita")
    print("só abrir e salvar sem mudar nada"); q = uma("n5"); q.write_bytes(q.read_bytes()); os.utime(q); a = publicar(); afirmar(a["refeitas"] == 0 and not a["guardadas"], "não conta como mudança", a)

    print("arquivos seus dentro da pasta"); (P / "PDFs/vazia").mkdir(parents=True); (P / "PDFs/apostila.pdf").write_bytes(b"%PDF meu"); os.utime(P / "PDFs/apostila.pdf", (1e9, 1e9)); (P / "minhas anotações.txt").write_text("ideias"); os.symlink("minhas anotações.txt", P / "atalho"); shutil.copyfile(uma("n1"), P / "Nota 1 (n1) cópia.html")
    agir(3); a = publicar(); b = publicar()
    afirmar((P / "PDFs/apostila.pdf").read_bytes() == b"%PDF meu" and (P / "PDFs/apostila.pdf").stat().st_mtime == 1e9 and (P / "PDFs/vazia").is_dir() and (P / "minhas anotações.txt").read_text() == "ideias" and os.readlink(P / "atalho") == "minhas anotações.txt" and (P / "Nota 1 (n1) cópia.html").exists(), "continuam lá depois de duas edições", b)
    afirmar(sorted(b["levadas"]) == ["Nota 1 (n1) cópia.html", "PDFs/apostila.pdf", "PDFs/vazia", "atalho", "minhas anotações.txt"] and not b["guardadas"], "e não viram cópias repetidas", b)
    (P / "minhas anotações.txt").write_text("ideias novas"); a = publicar(); afirmar((P / "minhas anotações.txt").read_text() == "ideias novas" and not a["guardadas"], "o que você muda neles também continua", a)
    shutil.rmtree(P / "PDFs"); [(P / x).unlink() for x in ("atalho", "minhas anotações.txt", "Nota 1 (n1) cópia.html")]; a = publicar(); afirmar(not pasta() and not (P / "PDFs").exists(), "e o que você apaga não volta", a)

    print("alterar um áudio da pasta"); som = next((P / "audio").glob("*.wav")); id = som.stem.rsplit("(", 1)[1][:-1]; original = (raiz / f"midia/{id}.wav").read_bytes()
    with open(som, "r+b") as f: f.write(b"ESTRAGADO")
    m = som.read_bytes(); afirmar((raiz / f"midia/{id}.wav").read_bytes() == original, "o áudio original não muda"); a = publicar()
    afirmar(som.read_bytes() == original and len(a["guardadas"]) == 1 and (raiz / a["guardadas"][0]).read_bytes() == m, "o da pasta volta ao normal, e a versão alterada fica guardada", a)
    print("mexer durante a publicação"); _, f = s.pedir("GET", "edicao"); uma("n2").write_bytes(b"alterei bem nessa hora"); x, _ = s.pedir("POST", "edicao", []); afirmar(x == 409, "o Notas percebe e não publica por cima"); a = publicar(); afirmar(any((raiz / g).read_bytes() == b"alterei bem nessa hora" for g in a["guardadas"]) and not pasta(), "na tentativa seguinte, guarda e refaz", a)
    aberto = open(uma("n2"), "ab"); agir(2); publicar(); aberto.write(b"salvei com o arquivo antigo ainda aberto"); aberto.close(); a = publicar()
    afirmar(any((raiz / g).read_bytes().endswith(b"antigo ainda aberto") for g in a["guardadas"]), "quem salvou numa edição que já saiu também não perde", a)
    print("salvar uma nota enquanto as páginas são desenhadas"); agir(); _, f = s.pedir("GET", "edicao"); velhas = json.loads(f)["faltam"]; agir(); x, b = s.pedir("POST", "edicao", [{**v, "html": "x"} for v in velhas]); afirmar(x == 409, "não publica uma mistura de momentos", b); publicar(); afirmar(not pasta(), "e a tentativa seguinte sai inteira")
    print("apagar o registro da pasta"); (P / "aparencia/edicao.json").unlink(); (P / "meu.txt").write_text("meu"); q = uma("n1"); q.write_bytes(b"sem registro"); a = publicar(); g = {pathlib.Path(x).name: raiz / x for x in a["guardadas"]}
    afirmar(not pasta() or (P / "meu.txt").exists(), "a pasta é refeita"); afirmar(g["meu.txt"].read_text() == "meu" and g[q.name].read_bytes() == b"sem registro", "e tudo o que havia nela fica guardado", sorted(g))
    print("depois de tudo isso"); s.p.kill(); s.p.wait(); d = ler_disco(raiz); d.pop("Páginas/meu.txt", None); k, p = conferir(d, tmp, r, r.k, r.k); afirmar(k == r.k and not p, "o acervo continua igual ao esperado", p)

    print("o verificador percebe estragos?")
    def estragar(texto, sql=None, muda=None):
        e = dict(d); (b := pathlib.Path(tmp) / "e.db").unlink(missing_ok=True)
        c = sqlite3.connect(raiz / "notas.db"); c.execute("vacuum into ?", (str(b),)); c.close(); c = sqlite3.connect(b); [c.execute(x) for x in sql or []]; c.commit(); c.close(); e["notas.db"] = b.read_bytes(); e.pop("notas.db-wal", None)
        if muda: muda(e)
        p = conferir(e, tmp, r, r.k, r.k)[1]; afirmar(any(texto in x for x in p), f"“{texto}”", p)
    estragar("busca diferente", ["delete from busca where rowid = 2"]); estragar("vínculos diferentes", ["delete from usos where como = 'incorpora'"])
    estragar("nenhum momento", ["update itens set conteudo = (select conteudo from itens where id = 'n1') where id = 'n0'"]); estragar("áudio ausente", muda=lambda e: e.pop(next(x for x in e if x.startswith("midia/") and x[6:-4] in r.estados[r.k][0])))
    def cortar(e): n = next(x for x in e if x.endswith("(n1).html") and x.startswith("Páginas/")); e[n] = e[n][:-9]
    estragar("incompleta", muda=cortar)
    s = Servidor(raiz); c = sqlite3.connect(raiz / "notas.db"); c.execute("delete from busca where rowid < 4"); c.execute("delete from usos"); c.commit(); c.close(); s.pedir("POST", "busca", b""); s.p.kill(); s.p.wait(); d2 = ler_disco(raiz); d2.pop("Páginas/meu.txt", None); afirmar(not conferir(d2, tmp, r, r.k, r.k)[1], "refazer a busca e os vínculos conserta os dois")
finally: shutil.rmtree(raiz, True); shutil.rmtree(tmp, True)
print(f"{certos}/{certos + falhas}"); sys.exit(bool(falhas))
