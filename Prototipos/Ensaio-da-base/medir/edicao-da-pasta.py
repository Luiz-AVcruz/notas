# Mede quanto custa manter a pasta de páginas em dia com 10 mil notas, publicando uma edição inteira por vez.
# Uma curva é usada em 50 notas, e uma dessas notas aparece dentro de outras. Páginas que não mudaram são reaproveitadas,
# por uma cópia que o btrfs faz sem duplicar os dados. Página alterada ou apagada por fora é refeita.
# uso: python3 edicao-da-pasta.py   (cria os dados em ~/.cache/notas-ensaio e apaga no fim)
import atexit, ctypes, fcntl, os, pathlib, random, shutil, sqlite3, statistics as st, tempfile, time

cache = pathlib.Path.home() / ".cache/notas-ensaio"; cache.mkdir(parents=True, exist_ok=True)
raiz = pathlib.Path(tempfile.mkdtemp(prefix="edicao-", dir=cache)); atexit.register(shutil.rmtree, raiz, True)
N = 10_000; random.seed(7)
PAL = [''.join(random.choices('abcdefghilmnoprstuvz', k=random.randint(2, 9))) for _ in range(3000)]
pagina = lambda i, v: f"<!doctype html><title>Nota {i}</title><p>versao {v}</p>" + " ".join(random.Random(i).choices(PAL, k=900))

c = sqlite3.connect(raiz / "notas.db", isolation_level=None); c.execute("pragma journal_mode=wal")
c.execute("begin"); c.execute("create table notas(id integer primary key, refazer integer not null default 0)")
c.execute("create table usos(quem integer, usa integer, incorpora integer, primary key(usa, incorpora, quem)) without rowid")
c.executemany("insert into notas(id) values(?)", ((i,) for i in range(N)))
c.executemany("insert or ignore into usos values(?,?,?)", ((random.randrange(100, N), random.randrange(100, N), random.random() < .2) for _ in range(30_000)))
CURVA = 0; c.executemany("insert or ignore into usos values(?,?,1)", ((q, CURVA) for q in random.sample(range(100, N), 50))); c.execute("commit")

AFETADAS = """with recursive afetadas(id) as (select ? union select quem from usos join afetadas on usa = afetadas.id where incorpora)
select id from afetadas"""
def ms(f, vezes=5):
    t = []
    for _ in range(vezes): a = time.perf_counter(); r = f(); t.append((time.perf_counter() - a) * 1000)
    return st.median(t), r
t, ids = ms(lambda: [x for x, in c.execute(AFETADAS, (CURVA,))]); print(f"achar as páginas afetadas por uma curva usada em 50 notas: {len(ids)} páginas em {t:.2f} ms")

atual = raiz / "Notas"; atual.mkdir()
for i in range(N): (atual / f"{i:05}.html").write_text(pagina(i, 1))
os.sync()
libc = ctypes.CDLL(None, use_errno=True); TROCAR = 2  # renameat2 com RENAME_EXCHANGE: as duas pastas trocam de nome de uma vez
def trocar(a, b):
    if libc.renameat2(-100, os.fsencode(a), -100, os.fsencode(b), TROCAR): raise OSError(ctypes.get_errno(), "renameat2")
def clonar(de, para):  # FICLONE: os dados são compartilhados no disco, mas alterar um arquivo não muda o outro
    with open(de, "rb") as a, open(para, "wb") as b: fcntl.ioctl(b, 0x40049409, a.fileno())
def marcas(pasta):  # tamanho e data de cada página, como o Notas a deixou
    with os.scandir(pasta) as it: return {int(e.name[:5]): (e.stat().st_size, e.stat().st_mtime_ns) for e in it}
versao, registro = 1, marcas(atual)
def publicar():
    global versao, registro; versao += 1
    nova = raiz / "Notas.preparando"; shutil.rmtree(nova, True); nova.mkdir()
    agora, mudou = marcas(atual), set(ids); refazer = {i for i in range(N) if i in mudou or agora.get(i) != registro[i]}
    for i in range(N):
        if i not in refazer: clonar(atual / f"{i:05}.html", nova / f"{i:05}.html")
    for i in refazer:
        with open(nova / f"{i:05}.html", "w") as f: f.write(pagina(i, versao if i in mudou else 1)); f.flush(); os.fsync(f.fileno())
    registro = marcas(nova); trocar(nova, atual); shutil.rmtree(nova); return len(refazer)
t, _ = ms(publicar); print(f"publicar uma edição nova com {N} páginas, {len(ids)} refeitas: {t:.0f} ms")
def conferir(quais): return sum((atual / f"{i:05}.html").read_text() == pagina(i, versao if i in set(ids) else 1) for i in quais if (atual / f"{i:05}.html").exists())
print(f"páginas conferidas: {conferir(range(N))} de {N}")
fora = [i for i in range(100, N) if i not in set(ids)][:2]
with open(atual / f"{fora[0]:05}.html", "r+") as f: f.write("ALTERADA POR FORA")
os.remove(atual / f"{fora[1]:05}.html"); antes = conferir(fora); n = publicar()
print(f"uma página alterada e outra apagada por fora: certas antes {antes} de 2, depois da edição seguinte {conferir(fora)} de 2, refeitas {n}")
# queda no meio: a edição anterior tem de continuar inteira
nova = raiz / "Notas.preparando"; nova.mkdir(); [clonar(e.path, nova / e.name) for e in list(os.scandir(atual))[:4000]]
print("queda antes da troca: a edição anterior continua com", len(list(atual.glob("*.html"))), "páginas")
