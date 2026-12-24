"""O que o núcleo faz quando o banco some ou se estraga.

Ele não pode abrir um acervo vazio ou com defeito por cima do que existia: a próxima edição trocaria as páginas boas, e a próxima cópia guardaria o defeito.
Quando não abre, não pode mexer em nada, e a última cópia tem de bastar para continuar.

uso: python3 estragado.py [sorteios]
"""
import collections, concurrent.futures, json, os, pathlib, random, shutil, sqlite3, subprocess, sys, tempfile
from refazer import refazer
from roteiro import CACHE, Roteiro, Servidor, conferir_pasta, estado, ler_disco, resumo

SORTEIOS = int((sys.argv[1:] or [24])[0]); falhas = []
def afirmar(certo, o_que, mais=""): print(f"  {'✓' if certo else '✗'} {o_que}" + ("" if certo else f"\n      {str(mais)[:600]}")); certo or falhas.append(o_que)
def olhar(pasta, r):
    try: return conferir_pasta(pasta, r) or "boas"
    except ValueError: return "com dados ilegíveis"
def usar(raiz, r, acoes, publicar=True):
    s = Servidor(raiz)
    if r.k == 0: assert s.pedir("PUT", "lote", r.primeira())[0] == 200
    for _ in range(acoes):
        antes, lote = r.acao(); [s.pedir("PUT", "midia/" + n, d) for n, d in antes.items()]; assert s.pedir("PUT", "lote", lote)[0] == 200
    if publicar: assert s.publicar() == 200 and s.pedir("POST", "copia", b"")[0] == 200
    s.p.kill(); s.p.wait()

base = pathlib.Path(tempfile.mkdtemp(prefix="estragado-", dir=CACHE)); raiz = base / "acervo"; raiz.mkdir()
try:
    r = Roteiro(11, notas=40, encher=1500); usar(raiz, r, 25); na_copia = r.k; usar(raiz, r, 5, publicar=False); agora = r.k
    c = sqlite3.connect(raiz / "notas.db"); c.execute("pragma wal_checkpoint(truncate)"); c.close(); tamanho = (raiz / "notas.db").stat().st_size; sorte = random.Random(3)
    def bloco(como):
        onde = sorte.randrange(tamanho // 4096) * 4096
        def f(p):
            with open(p / "notas.db", "r+b") as a: a.seek(onde); a.write(como())
        return f
    def cortar(p): os.truncate(p / "notas.db", tamanho // 8192 * 4096)
    casos = [("o banco sumiu", lambda p: (p / "notas.db").unlink()), ("o banco ficou vazio", lambda p: os.truncate(p / "notas.db", 0)), ("metade do banco sumiu", cortar), ("outro arquivo no lugar do banco", lambda p: (p / "notas.db").write_text("isto não é um banco\n" * 500))]
    casos += [("um bloco zerado", bloco(lambda: bytes(4096))) for _ in range(SORTEIOS)] + [("um bloco com lixo", bloco(lambda: sorte.randbytes(4096))) for _ in range(SORTEIOS)]
    def provar(caso):
        n, (nome, estragar) = caso; p = base / f"caso-{n}"; subprocess.run(["cp", "-a", "--reflink=auto", str(raiz), str(p)], check=True); estragar(p); antes = {k: resumo(v) for k, v in ler_disco(p).items()}
        try: s = Servidor(p, saida_de_erro=subprocess.PIPE)
        except RuntimeError as e: return nome, "não abriu", str(e), {k: resumo(v) for k, v in ler_disco(p).items() if k != "notas.db-wal" or v} == antes
        e = estado(s, r)
        try: pub = s.publicar()
        except KeyError: pub = "com erro"
        s.p.kill(); s.p.wait(); pasta = {k[len("Páginas/"):]: v for k, v in ler_disco(p).items() if k.startswith("Páginas/")}
        return nome, "abriu certo" if e == agora else "ABRIU ERRADO", f"mostra {e}, devia ser {agora} · publicar respondeu {pub} · páginas {len([k for k in pasta if k.endswith(').html')])} {olhar(pasta, r)}", True
    with concurrent.futures.ThreadPoolExecutor(8) as t: res = list(t.map(provar, enumerate(casos)))
    print(f"acervo com {len(r.estados[agora][0])} itens, banco de {tamanho / 1e6:.1f} MB, uma cópia e uma edição"); conta = collections.defaultdict(collections.Counter); exemplo = {}
    for nome, fim, texto, intacto in res: conta[nome][fim] += 1; exemplo.setdefault((nome, fim), texto); intacto or conta[nome].update(["MEXEU NA PASTA"])
    for nome, c in conta.items(): afirmar(not any(k.isupper() or k.startswith("ABRIU") for k in c), f"{nome}: " + ", ".join(f"{k} {v}" for k, v in c.items()), [v for (n, _), v in exemplo.items() if n == nome])
    print("  mensagem:", next((v for (n, f), v in exemplo.items() if f == "não abriu"), "nenhuma"))
    p = base / "devolvida"; p.mkdir(); r2 = Roteiro(5, notas=30, encher=3000); usar(p, r2, 110); usar(p, r2, 4, publicar=False); a = base / "aberta2"; a.mkdir(); subprocess.run(["tar", "-xf", str(next((p / "copias").glob("*.tar.zst"))), "-C", str(a)], check=True)
    shutil.copyfile(a / "Notas/notas.db", p / "notas.db"); (p / "notas.db-shm").unlink(missing_ok=True); antes = {k: resumo(v) for k, v in ler_disco(p).items()}
    try: s = Servidor(p, saida_de_erro=subprocess.PIPE); e = f"mostra {estado(s, r2)}"; s.p.kill(); s.p.wait()
    except RuntimeError as x: e = "" if antes == {k: resumo(v) for k, v in ler_disco(p).items()} else "mexeu na pasta"
    afirmar(not e, "só o notas.db da cópia devolvido para a pasta antiga, com o registro do banco perdido ao lado: não abriu", e)
    print("voltar a usar depois da perda")
    copia = next((raiz / "copias").glob("*.tar.zst")); aberta = base / "aberta"; aberta.mkdir(); subprocess.run(["tar", "-xf", str(copia), "-C", str(aberta)], check=True)
    for nome, pasta in [("a cópia aberta, direto", aberta / "Notas"), ("a cópia refeita em arquivos", None), ("a pasta de páginas refeita em arquivos", None)]:
        if pasta is None: pasta = base / ("r" + str(len(nome))); refazer(copia if "cópia" in nome else raiz / "Páginas", pasta)
        s = Servidor(pasta); e = estado(s, r); s.p.kill(); s.p.wait(); audios = [i["conteudo"]["arquivo"] for i in r.estados[na_copia][0].values() if i["tipo"] == "audio"]
        afirmar(e == na_copia and audios and all(resumo((pasta / "midia" / a).read_bytes()) == r.midias[a] for a in audios), f"{nome}: o núcleo abre, igual ao momento da cópia, com {len(audios)} áudios", e)
finally: shutil.rmtree(base, True)
print("tudo certo" if not falhas else f"{len(falhas)} falhas"); sys.exit(bool(falhas))
