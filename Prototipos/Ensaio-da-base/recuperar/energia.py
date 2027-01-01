"""Simula a falta de luz depois de cada gravação que o núcleo faz.

O strace anota tudo o que o programa manda para o disco. Aqui cada ponto da sequência vira duas perguntas:
- e se o programa morresse agora? O sistema ainda termina o que recebeu.
- e se faltasse luz agora? O que não passou por fsync, fdatasync ou syncfs pode ter chegado ao disco ou não, em qualquer combinação.

uso: python3 energia.py [sqlite | normal | off | arquivos] [ações]
"""
import collections, json, multiprocessing, os, pathlib, random, re, shutil, sys, tempfile, time
from roteiro import CACHE, Roteiro, Servidor, conferir

CHAMADAS = "openat,open,write,writev,pwrite64,pwritev,ftruncate,fallocate,fsync,fdatasync,syncfs,rename,renameat,renameat2,unlink,unlinkat,mkdir,mkdirat,rmdir,symlink,symlinkat,copy_file_range,sendfile,lseek,sendto,sendmsg"
SETOR = 4096

def gravar(modo, acoes, raiz, notas):
    """Roda o programa de verdade sob o strace. Devolve o roteiro e que ação cada resposta confirma."""
    r = Roteiro(int(os.environ.get("SEMENTE", 5)), encher=1800); respostas = []; ambiente = {"normal": {"NOTAS_FIRMEZA": "NORMAL"}, "off": {"NOTAS_FIRMEZA": "OFF"}}.get(modo, {})
    s = Servidor(raiz, ["strace", "--kill-on-exit", "-ff", "-y", "-xx", "-s", "9999999", "--timestamps=unix,ns", "-e", "trace=" + CHAMADAS, "-e", "signal=none", "-o", str(notas / "t")], "arquivos" if modo == "arquivos" else "sqlite", **ambiente)
    def pedir(metodo, caminho, corpo, acao=None):
        x, corpo = s.pedir(metodo, caminho, corpo); assert x == 200, (caminho, x, corpo[:200]); respostas.append(acao); return corpo
    def lote(l, k):
        if modo != "arquivos": return pedir("PUT", "lote", l, k)
        for i in l["itens"]: pedir("PUT", "itens/" + i["id"], i)
        for i in l.get("apagar", []): pedir("DELETE", "itens/" + i, b"")
        pedir("PUT", "estudos", l["estudos"], k)
    lote(r.primeira(), 0)
    for k in range(1, acoes + 1):
        antes, l = r.acao()
        for nome, dados in antes.items(): pedir("PUT", "midia/" + nome, dados)
        lote(l, k)
        if modo != "arquivos" and k % 12 == 0:
            f = json.loads(pedir("GET", "edicao", None))["faltam"]; pedir("POST", "edicao", [{**x, "html": f'<h1 class="titulo">{x["id"]}</h1><a href="\ue000n0">nota</a>'} for x in f])
        if modo != "arquivos" and k % 25 == 0: pedir("POST", "copia", b"")
    time.sleep(.5); s.p.kill(); s.p.wait(); return r, respostas # o strace ainda escreve a última linha

# ---------- ler o que o strace anotou ----------
ESC = re.compile(rb"\\x([0-9a-f]{2})|\\([0-7]{1,3})|\\(.)")
limpar = lambda b: ESC.sub(lambda m: bytes([int(m[1], 16)]) if m[1] else bytes([int(m[2], 8)]) if m[2] else m[3], b)
FD = rb"(\d+)<((?:[^<>]|->)*)>"
def ler(notas, raiz):
    linhas = []
    for f in notas.glob("t.*"):
        for l in f.read_bytes().splitlines():
            if m := re.match(rb"(\d+\.\d+) (\w+)\((.*)\)\s+= (-?\d+)", l, re.S):
                if int(m[4]) >= 0: linhas.append((float(m[1]) , m[2].decode(), m[3], int(m[4])))
    linhas.sort(key=lambda x: x[0]); raiz = str(raiz) + "/"; ops, pos, fim = [], {}, {}
    dec = lambda b: limpar(b).decode("utf-8", "surrogateescape"); dentro = lambda p: p.startswith(raiz) and not p.endswith("-shm")
    def fd(a, i=0): m = [*re.finditer(FD, a)][i]; return int(m[1]), dec(m[2])
    for _, n, a, v in linhas:
        textos = lambda: [dec(x) for x in re.findall(rb'"((?:[^"\\]|\\.)*)"', a)]
        if n in ("openat", "open"):
            p = textos()[0]; pos[v] = 0; fim[v] = b"O_APPEND" in a
            if dentro(p) and (b"O_CREAT" in a or b"O_TRUNC" in a): ops.append(("abre", p, b"O_TRUNC" in a))
        elif n in ("write", "pwrite64", "sendto"):
            f, p = fd(a); dados = limpar(re.search(rb'"((?:[^"\\]|\\.)*)"', a)[1])[:v]
            if "socket:" in p: ops.append(("responde",)) if dados.startswith(b"HTTP/1.1 ") else None
            elif dentro(p):
                if n == "pwrite64": ops.append(("poe", p, int(a.rsplit(b", ", 1)[1]), dados))
                else: ops.append(("poe", p, None if fim.get(f) else pos.get(f, 0), dados)); pos[f] = pos.get(f, 0) + v
        elif n in ("writev", "pwritev", "sendmsg", "sendfile", "fallocate"): raise SystemExit(f"chamada que o simulador não conhece: {n} {a[:120]}") if dentro(fd(a)[1]) else None
        elif n == "ftruncate" and dentro(fd(a)[1]): ops.append(("corta", fd(a)[1], int(a.rsplit(b", ", 1)[1])))
        elif n == "copy_file_range" and v and dentro(fd(a, 1)[1]):
            (f1, p1), (f2, p2) = fd(a), fd(a, 1); i, j = pos.get(f1, 0), pos.get(f2, 0)
            ops.append(("copia", p1, i, p2, j, v) if dentro(p1) else ("poe", p2, j, pathlib.Path(p1).read_bytes()[i:i + v])); pos[f1] = pos.get(f1, 0) + v; pos[f2] = pos.get(f2, 0) + v
        elif n == "lseek": pos[fd(a)[0]] = v
        elif n in ("fsync", "fdatasync") and (p := fd(a)[1] + "/").startswith(raiz): ops.append(("firma", p[:-1]))
        elif n == "syncfs": ops.append(("firma tudo",))
        elif n.startswith("rename") and dentro(textos()[0]): ops.append(("troca" if b"RENAME_EXCHANGE" in a else "move", *textos()[:2]))
        elif n in ("mkdir", "mkdirat") and dentro(textos()[0]): ops.append(("pasta", textos()[0]))
        elif n in ("unlink", "unlinkat", "rmdir"):
            p = textos()[0]; p = p if p.startswith("/") else fd(a)[1] + "/" + p
            if dentro(p): ops.append(("tira", p))
    return ops

# ---------- o disco simulado ----------
class Arq:
    def __init__(s): s.agora, s.firme, s.pend = bytearray(), b"", []
class Pasta:
    def __init__(s): s.agora, s.firme = {}, {}
def aplicar(b, op):
    if op[0] == "corta": del b[op[1]:]; b.extend(bytes(op[1] - len(b))) if len(b) < op[1] else None
    else:
        i, d = op[1], op[2]
        if len(b) < i: b.extend(bytes(i - len(b)))
        b[i:i + len(d)] = d
def nomear(op, qual):
    """Aplica uma mudança de nomes ao que está valendo agora ou ao que já está firme no disco."""
    if op[0] == "liga": getattr(op[1], qual)[op[2]] = op[3]
    elif op[0] == "tira": getattr(op[1], qual).pop(op[2], None)
    else:
        a, b = getattr(op[1], qual), getattr(op[3], qual); x, y = a.get(op[2]), b.get(op[4])
        if x is None: return
        if op[0] == "move": a.pop(op[2]); b[op[4]] = x
        elif y is not None: a[op[2]], b[op[4]] = y, x
class Disco:
    def __init__(s, raiz): s.raiz, s.topo, s.nomes = str(raiz), Pasta(), []
    def pasta(s, p):
        x = s.topo
        for n in p[len(s.raiz):].strip("/").split("/"): x = x.agora[n] if n else x
        return x
    def onde(s, p): d, n = p.rsplit("/", 1); return s.pasta(d), n
    def muda(s, op): nomear(op, "agora"); s.nomes.append(op)
    def poe(s, a, op): aplicar(a.agora, op); a.pend.append(op)
    def passo(s, op):
        t = op[0]
        if t == "abre":
            d, n = s.onde(op[1])
            if n not in d.agora: s.muda(("liga", d, n, Arq()))
            elif op[2] and d.agora[n].agora: s.poe(d.agora[n], ("corta", 0))
        elif t == "poe": a = s.pasta(op[1]); s.poe(a, ("poe", len(a.agora) if op[2] is None else op[2], op[3]))
        elif t == "corta": s.poe(s.pasta(op[1]), ("corta", op[2]))
        elif t == "copia": s.poe(s.pasta(op[3]), ("poe", op[4], bytes(s.pasta(op[1]).agora[op[2]:op[2] + op[5]])))
        elif t == "pasta": d, n = s.onde(op[1]); n in d.agora or s.muda(("liga", d, n, Pasta()))
        elif t == "tira": s.muda(("tira", *s.onde(op[1])))
        elif t in ("move", "troca"): s.muda((t, *s.onde(op[1]), *s.onde(op[2])))
        elif t == "firma":
            x = s.pasta(op[1])
            if isinstance(x, Arq): x.firme = bytes(x.agora); x.pend = []
            else:
                for o in [o for o in s.nomes if x in (o[1], *o[3:4])]: nomear(o, "firme"); s.nomes.remove(o)
        elif t == "firma tudo":
            for o in s.nomes: nomear(o, "firme")
            s.nomes = []; s.todos(s.topo)
    def todos(s, x):
        for f in x.agora.values():
            if isinstance(f, Pasta): s.todos(f)
            elif f.pend: f.firme = bytes(f.agora); f.pend = []
    def morreu(s): return s.listar(s.topo, "", lambda x: x.agora, lambda f: bytes(f.agora))
    def sem_luz(s, sorte):
        # Nomes: às vezes os últimos se perdem, às vezes um qualquer. Dados: cada pedaço de 4 KB por si.
        ordem = s.nomes[:sorte.randrange(len(s.nomes) + 1)] if sorte.random() < .5 else [o for o in s.nomes if sorte.random() < .5]
        guardado = {}
        def ver(x): return guardado.setdefault(id(x), type("P", (), {"firme": dict(x.firme), "de": x})())
        for o in ordem:
            o = tuple(ver(y) if isinstance(y, Pasta) and i in (1, 3) and o[0] != "liga" or (i == 1) else y for i, y in enumerate(o)); nomear(o, "firme")
        def arquivo(f):
            b = bytearray(f.firme); chance = sorte.choice((0, .3, .7, 1))
            for o in f.pend:
                if o[0] == "corta": aplicar(b, o) if sorte.random() < chance else None
                else:
                    for i in range(0, len(o[2]), SETOR): aplicar(b, ("poe", o[1] + i, o[2][i:i + SETOR])) if sorte.random() < chance else None
            return bytes(b)
        return s.listar(s.topo, "", lambda x: guardado[id(x)].firme if id(x) in guardado else x.firme, arquivo)
    def listar(s, x, antes, filhos, dados):
        saida = {}
        for n, f in filhos(x).items(): saida.update(s.listar(f, antes + n + "/", filhos, dados) if isinstance(f, Pasta) else {antes + n: dados(f)})
        return saida

def conferir_arquivos(disco, r, minimo):
    itens, p = {}, []
    for n, d in disco.items():
        if n.startswith("itens/") and n.endswith(".json"):
            try: i = json.loads(d); itens[i["id"]] = i
            except Exception: p.append("nota ilegível")
    if minimo < 0: return p
    def ver(j): return r.estados[min(j, r.k)][0]
    if any(itens.get(i) not in (ver(minimo).get(i), ver(minimo + 1).get(i)) for i in ver(minimo) if i.startswith("n")): p.append("perdeu uma mudança dada como salva")
    vistos = collections.Counter(b["content"][0]["text"] for i in itens.values() if i["tipo"] == "nota" for b in i["conteudo"]["content"][2:] if b["type"] == "paragraph")
    if not p:
        if any(v > 1 for v in vistos.values()): p.append("trecho em duas notas")
        if any(b["content"][0]["text"] not in vistos for i in ver(minimo).values() if i["tipo"] == "nota" for b in i["conteudo"]["content"][2:] if b["type"] == "paragraph"): p.append("trecho em nenhuma nota")
    return p

def simular(arg):
    parte, partes, modo, vezes = arg; d, tmp, copias, conta = Disco(RAIZ), tempfile.mkdtemp(prefix="notas-energia-", dir="/dev/shm"), set(), collections.Counter()
    n = 0; exemplos = {}
    try:
        for i, op in enumerate(OPS):
            if op[0] == "responde": n += 1; continue
            d.passo(op)
            if i % partes != parte: continue
            salva = max([-1, *(k for k in RESPOSTAS[:n] if k is not None)])
            for v in range(vezes + 1):
                disco = d.sem_luz(random.Random(i * 100 + v)) if v else d.morreu(); qual = "falta de luz" if v else "programa morto"
                p = conferir_arquivos(disco, ROTEIRO, salva) if modo == "arquivos" else conferir(disco, tmp, ROTEIRO, salva, salva + 1, copias)[1]
                conta[qual] += 1; conta[qual + ", com problema"] += bool(p)
                for x in set(re.sub(r"\d+", "N", x) for x in p): conta[(qual, x)] += 1; exemplos.setdefault(x, (i, v, op[:2]))
    finally: shutil.rmtree(tmp, True)
    return conta, exemplos

if __name__ == "__main__":
    modo, acoes = (sys.argv[1:] or ["sqlite"])[0], int((sys.argv[2:] or [60])[0]); vezes = int(os.environ.get("VEZES", 3))
    base = pathlib.Path(tempfile.mkdtemp(prefix="energia-", dir=CACHE)); RAIZ = base / "dados"; RAIZ.mkdir(); (base / "notas").mkdir()
    try:
        ROTEIRO, RESPOSTAS = gravar(modo, acoes, RAIZ, base / "notas"); OPS = ler(base / "notas", RAIZ)
        # O disco simulado, sem queda nenhuma, tem de terminar igual ao de verdade.
        d = Disco(RAIZ); [d.passo(o) for o in OPS if o[0] != "responde"]; real = {str(p.relative_to(RAIZ)): p.read_bytes() for p in RAIZ.rglob("*") if p.is_file() and not p.name.endswith("-shm")}
        fiel = d.morreu() == real; respostas = sum(o[0] == "responde" for o in OPS)
    finally: shutil.rmtree(base, True)
    print(f"{modo}: {acoes} ações, {len(OPS) - respostas} gravações, {sum(o[0].startswith('firma') for o in OPS)} garantidas no disco · simulação igual ao disco de verdade: {'sim' if fiel else 'NÃO'} · respostas {respostas} de {len(RESPOSTAS)}")
    if modo != "arquivos":
        primeira = next(i for i, o in enumerate(OPS) if o[0] == "responde"); print(f"  o registro (WAL) foi passado para o banco no meio do uso: {sum(o[0] == 'poe' and o[1].endswith('/notas.db') for o in OPS[primeira:])} gravações em notas.db")
    if not fiel or respostas != len(RESPOSTAS): sys.exit("  a anotação está incompleta, e o resultado não valeria")
    partes = int(os.environ.get("JUNTOS", 8))
    with multiprocessing.get_context("fork").Pool(partes) as p: res = p.map(simular, [(i, partes, modo, vezes) for i in range(partes)])
    t = sum((c for c, _ in res), collections.Counter())
    for q in ("programa morto", "falta de luz"): print(f"  {q}: {t[q]} pontos, {t[q + ', com problema']} com problema", {k[1]: v for k, v in t.items() if isinstance(k, tuple) and k[0] == q} or "")
    if os.environ.get("EXEMPLOS"): print({k: v for _, e in res for k, v in e.items()})
    # Em arquivos, ou com outra firmeza, perder é o que se quer ver.
    if modo != "arquivos" and not os.environ.get("NOTAS_FIRMEZA") and any(v for k, v in t.items() if str(k).endswith(", com problema")): sys.exit(1)
