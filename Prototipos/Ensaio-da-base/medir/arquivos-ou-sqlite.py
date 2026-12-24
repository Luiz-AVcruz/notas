# Compara guardar 10 mil notas em arquivos, com a busca num SQLite à parte, e guardar tudo no SQLite.
# uso: python3 arquivos-ou-sqlite.py   (cria os dados em ~/.cache/notas-ensaio e apaga no fim)
import atexit, json, os, pathlib, random, re, shutil, sqlite3, statistics as st, subprocess, tempfile, time

cache = pathlib.Path.home() / ".cache/notas-ensaio"; cache.mkdir(parents=True, exist_ok=True)
raiz = pathlib.Path(tempfile.mkdtemp(prefix="comparar-", dir=cache)); atexit.register(shutil.rmtree, raiz, True)
fonte = pathlib.Path(__file__).resolve().parents[3] / "Docs"; N = 10_000
random.seed(7)
palavras = re.findall(r"[A-Za-zÀ-ÿ]{2,}", " ".join(p.read_text(errors="ignore") for p in fonte.glob("*.md")))
frase = lambda k: " ".join(random.choices(palavras, k=k))

def nota(i):
    blocos = [{"type": "paragraph", "attrs": {"id": f"{random.getrandbits(48):x}"},
               "content": [{"type": "text", "text": frase(48)}]} for _ in range(9)]
    return {"id": i, "titulo": frase(4), "doc": {"type": "doc", "content": blocos}}

texto = lambda n: " ".join(b["content"][0]["text"] for b in n["doc"]["content"])
serie = lambda n: json.dumps(n, ensure_ascii=False)

def medir(f, vezes):
    t = []
    for _ in range(vezes):
        a = time.perf_counter(); f(); t.append((time.perf_counter() - a) * 1000)
    t.sort(); return f"{st.median(t):7.2f} ms no meio, {t[int(len(t)*.95)-1]:7.2f} em 95%"

def uma(f):
    a = time.perf_counter(); r = f(); return (time.perf_counter() - a) * 1000, r

# ---------- arquivos
pasta = raiz / "arquivos"; pasta.mkdir()
notas = [nota(i) for i in range(N)]
t, _ = uma(lambda: [(pasta / f"{n['id']:05}.json").write_text(serie(n)) for n in notas]); os.sync()
print(f"tamanho medio de uma nota: {sum(len(serie(n).encode()) for n in notas)/N/1024:.1f} KB")

def conferir():
    with os.scandir(pasta) as it: return sum(e.stat().st_mtime_ns & 1 for e in it)
def sincronizar_pasta():
    d = os.open(pasta, os.O_RDONLY); os.fsync(d); os.close(d)
def gravar(i, dados, so_troca=False):
    destino = pasta / f"{i:05}.json"; tmp = destino.with_suffix(".tmp")
    with open(tmp, "w") as f: f.write(dados); f.flush(); os.fsync(f.fileno())
    os.rename(tmp, destino)
    if not so_troca: sincronizar_pasta()

def banco(nome, com_notas):
    c = sqlite3.connect(raiz / nome, isolation_level=None)
    c.execute("pragma journal_mode=wal"); c.execute("pragma synchronous=" + ("full" if com_notas else "normal"))
    c.execute("begin")
    if com_notas: c.execute("create table notas(id integer primary key, titulo text, doc text)")
    c.execute("create virtual table busca using fts5(titulo, texto, tokenize='unicode61 remove_diacritics 2')")
    for n in notas:
        if com_notas: c.execute("insert into notas values(?,?,?)", (n["id"], n["titulo"], serie(n)))
        c.execute("insert into busca(rowid,titulo,texto) values(?,?,?)", (n["id"], n["titulo"], texto(n)))
    c.execute("commit"); return c
t_ind, indice = uma(lambda: banco("indice.db", False)); t_ban, tudo = uma(lambda: banco("tudo.db", True))

novas = [nota(random.randrange(N)) for _ in range(900)]; fila = iter(novas)
busca = lambda c, n: c.execute("update busca set titulo=?, texto=? where rowid=?", (n["titulo"], texto(n), n["id"]))

def salvar_arquivo():
    n = next(fila); gravar(n["id"], serie(n)); indice.execute("begin"); busca(indice, n); indice.execute("commit")
def salvar_banco():
    n = next(fila); tudo.execute("begin"); tudo.execute("update notas set titulo=?, doc=? where id=?", (n["titulo"], serie(n), n["id"])); busca(tudo, n); tudo.execute("commit")
def duas_arquivo():
    a, b = next(fila), next(fila); diario = pasta / "mudanca.diario"
    with open(diario, "w") as f: f.write(serie([a, b])); f.flush(); os.fsync(f.fileno())
    sincronizar_pasta(); gravar(a["id"], serie(a), True); gravar(b["id"], serie(b)); os.unlink(diario); sincronizar_pasta()
    indice.execute("begin"); busca(indice, a); busca(indice, b); indice.execute("commit")
def duas_banco():
    tudo.execute("begin")
    for n in (next(fila), next(fila)):
        tudo.execute("update notas set titulo=?, doc=? where id=?", (n["titulo"], serie(n), n["id"])); busca(tudo, n)
    tudo.execute("commit")

print("conferir data e tamanho dos 10 mil:", medir(conferir, 9))
t, _ = uma(lambda: [json.loads(p.read_text()) for p in pasta.iterdir()]); print(f"ler os 10 mil arquivos: {t:.0f} ms")
print(f"montar so a busca: {t_ind:.0f} ms · montar banco com notas e busca: {t_ban:.0f} ms")
for rotulo, f, v in (("salvar 1 nota  · arquivo + busca", salvar_arquivo, 150), ("salvar 1 nota  · banco", salvar_banco, 150),
                     ("mudar 2 notas  · arquivo com diario", duas_arquivo, 100), ("mudar 2 notas  · banco", duas_banco, 100)):
    print(f"{rotulo:38}", medir(f, v))

def copia_banco():
    d = sqlite3.connect(raiz / "copia.db"); tudo.backup(d); d.close(); subprocess.run(["zstd", "-q", "-f", raiz / "copia.db"], check=True)
t, _ = uma(lambda: subprocess.run(["tar", "-C", raiz, "--zstd", "-cf", raiz / "arquivos.tar.zst", "arquivos"], check=True)); print(f"copia compactada · arquivos: {t:.0f} ms")
t, _ = uma(copia_banco); print(f"copia compactada · banco: {t:.0f} ms")
tudo.execute("pragma wal_checkpoint(truncate)")
tam = lambda *a: int(subprocess.run(["du", "-sB1", *a], capture_output=True, text=True).stdout.split()[0]) / 2**20
print(f"espaco · pasta {tam(pasta):.0f} MB + busca {tam(raiz/'indice.db'):.0f} MB · banco com tudo {tam(raiz/'tudo.db'):.0f} MB")

# ---------- primeira leitura depois de ligar: pastas do sistema que provavelmente nao estao na memoria
def varrer(d, limite=10_000):
    k = 0
    for base, _, nomes in os.walk(d):
        for x in nomes:
            os.lstat(os.path.join(base, x)); k += 1
            if k == limite: return k
    return k
print("primeira passada / segunda passada, em pastas do sistema:")
for d in ("/usr/share/doc", "/usr/include", "/usr/lib/modules", "/usr/share/texmf-dist", "/usr/share/man/man3", "/usr/share/wine", "/usr/lib/firmware", "/usr/share/gir-1.0", "/usr/lib/go"):
    if os.path.isdir(d):
        a, k = uma(lambda: varrer(d)); b, _ = uma(lambda: varrer(d)); print(f"  {d:24} {k:6} arquivos  {a:7.0f} ms / {b:6.0f} ms")
