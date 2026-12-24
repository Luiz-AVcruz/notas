"""Quanto demoram a cópia e a pasta de páginas com um acervo grande, e salvar uma nota pesada. uso: python3 escala.py [notas] [áudios]"""
import json, os, pathlib, random, shutil, sqlite3, statistics as st, sys, tempfile, time
from roteiro import CACHE, QUANDO, Servidor, material, paragrafo
N, A = int((sys.argv[1:] or [10_000])[0]), int((sys.argv[2:] or [500])[0]); raiz = pathlib.Path(tempfile.mkdtemp(prefix="escala-", dir=CACHE)); random.seed(7)
def ms(f): t = time.perf_counter(); r = f(); return (time.perf_counter() - t) * 1000, r
try:
    s = Servidor(raiz); pal = ["".join(random.choices("abcdefghilmnoprstuvz", k=random.randint(2, 9))) for _ in range(5000)]
    item = lambda id, tipo, titulo, c: {"id": id, "tipo": tipo, "titulo": titulo, "criado": QUANDO, "alterado": QUANDO, "conteudo": c}; nota = lambda i, usa: item(f"n{i}", "nota", f"Nota {i}", {"type": "doc", "content": [{"type": "titulo"}, *(paragrafo(" ".join(random.choices(pal, k=110))) for _ in range(5)), *map(material, usa)]})
    som = raiz / "midia/a0.wav"; som.write_bytes(os.urandom(5_000_000)); [os.system(f"cp --reflink=auto '{som}' '{raiz}/midia/a{i}.wav'") for i in range(1, A)]
    s.pedir("PUT", "lote", {"itens": [item(f"a{i}", "audio", f"Som {i}", {"arquivo": f"a{i}.wav"}) for i in range(A)]}); curva = set(random.sample(range(100, N), 50))
    itens = [nota(i, [f"n{random.randrange(100, N)}" for _ in range(random.random() < .6)] + (["n0"] if i in curva else []) + ([f"a{random.randrange(A)}"] if i % 5 == 0 else [])) for i in range(N)]
    t, _ = ms(lambda: [s.pedir("PUT", "lote", {"itens": itens[i:i + 1000]}) for i in range(0, N, 1000)]); print(f"{N} notas e {A} áudios de 5 MB · trazer tudo: {t / 1000:.1f} s · banco {(raiz / 'notas.db').stat().st_size / 2**20:.0f} MB")
    html = "<p>" + "texto da página " * 300 + "</p>"
    def publicar():
        t1, (_, f) = ms(lambda: s.pedir("GET", "edicao")); f = json.loads(f)["faltam"]; corpo = json.dumps([{**x, "html": html} for x in f]).encode(); t2, (x, r) = ms(lambda: s.pedir("POST", "edicao", corpo)); assert x == 200, r[:200]; return t1, t2, json.loads(r)
    a, b, r = publicar(); print(f"primeira edição: ver o que falta {a:.0f} ms, publicar {r['refeitas']} páginas {b / 1000:.1f} s")
    v = []
    for i in range(3): itens[0]["conteudo"]["content"][1] = paragrafo(f"curva corrigida {i}"); s.pedir("PUT", "lote", {"itens": [itens[0]]}); v.append(publicar())
    print(f"corrigir uma nota usada em 50: ver o que falta {st.median(x[0] for x in v):.0f} ms, publicar {st.median(x[1] for x in v) / 1000:.1f} s, {v[0][2]['refeitas']} refeitas e {v[0][2]['reaproveitadas']} reaproveitadas")
    t, (x, r) = ms(lambda: s.pedir("POST", "copia", b"")); r = json.loads(r); print(f"cópia de segurança: {t / 1000:.1f} s, {r['tamanho'] / 2**20:.0f} MB, {r['midias']} áudios")
    s.pedir("POST", "busca", b""); t, _ = ms(lambda: s.pedir("POST", "busca", b"")); print(f"refazer a busca e os vínculos: {t / 1000:.1f} s")
    traco = lambda: {"id": "p", "type": "freedraw", "x": 1.5, "y": 2.5, "points": [[round(random.uniform(-9, 99), 2), round(random.uniform(-9, 99), 2)] for _ in range(60)], "strokeColor": "#1e1e1e", "opacity": 100, "customData": None}
    for nome, blocos, riscos in (("comum", 5, 3), ("pesada, com 15 mil palavras e 380 riscos", 400, 380)):
        c = [{"type": "titulo"}] + [paragrafo(" ".join(random.choices(pal, k=38))) for _ in range(blocos)] + [{"type": "espaco", "attrs": {"altura": 300, "tracos": [traco() for _ in range(riscos)]}}]; corpo = json.dumps({"itens": [item("p", "nota", "Pesada", {"type": "doc", "content": c})]}).encode()
        v = [ms(lambda: s.pedir("PUT", "lote", corpo)) for _ in range(60)]; assert v[0][1][0] == 200, v[0][1]; x = sorted(a for a, _ in v); print(f"salvar uma nota {nome} ({len(corpo) / 1024:.0f} KB): {st.median(x):.0f} ms no meio, {x[56]:.0f} em 95% dos casos")
    t, _ = ms(lambda: s.pedir("GET", "acervo")); print(f"ler o acervo inteiro: {t:.0f} ms")
    s.p.kill(); s.p.wait()
    abrir = []
    for _ in range(5): (t, s) = ms(lambda: Servidor(raiz)); s.p.kill(); s.p.wait(); abrir.append(t)
    c = sqlite3.connect(raiz / "notas.db"); confere, ok = ms(lambda: c.execute("pragma quick_check(1)").fetchone()[0]); c.close(); print(f"abrir o programa: {sorted(abrir)[2]:.0f} ms, com a conferência do banco inteiro, que sozinha leva {confere:.0f} ms ({ok})")
finally: shutil.rmtree(raiz, True)
