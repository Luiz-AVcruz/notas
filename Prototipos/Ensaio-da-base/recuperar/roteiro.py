"""O que os testes de queda têm em comum: ações que mudam várias notas de uma vez e a conferência do que sobrou.

Não usa código do Notas. O estado esperado depois de cada ação é calculado aqui, e o acervo recuperado tem de ser igual a um deles.
"""
import ctypes, hashlib, http.client, io, json, os, pathlib, random, re, shutil, signal, sqlite3, subprocess, tarfile, tempfile, time

ENSAIO = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path.home() / ".cache/notas-ensaio"
SERVIR = CACHE / "target/release/servir"
LIBC = ctypes.CDLL(None)
QUANDO = "2026-12-24T00:00:00.000Z"
resumo = lambda b: hashlib.sha256(b).hexdigest()
paragrafo = lambda t: {"type": "paragraph", "content": [{"type": "text", "text": t}]}
material = lambda i: {"type": "material", "attrs": {"id": i}}

class Roteiro:
    """Cada ação leva um trecho de uma nota para outra, e às vezes cria um áudio, apaga um ou muda um título. Tudo num pedido só."""
    def __init__(self, semente, notas=6, encher=2500):
        self.r = random.Random(semente); self.k = 0; self.midias = {}
        base = lambda i: " ".join(self.r.choices("ataque decay sustain release filtro corte ressonância canto respirar apoio agudo grave compasso ritmo".split(), k=encher))
        itens = {f"n{i}": self.item(f"n{i}", "nota", f"Nota {i}", {"type": "doc", "content": [{"type": "titulo"}, paragrafo(base(i)), paragrafo(f"trechoinicial{i}")]}) for i in range(notas)}
        self.estados = {0: (itens, [self.estudo(0, "n0", "")])}
    item = staticmethod(lambda id, tipo, titulo, conteudo: {"id": id, "tipo": tipo, "titulo": titulo, "criado": QUANDO, "alterado": QUANDO, "conteudo": conteudo})
    estudo = staticmethod(lambda k, nota, trecho: {"id": "e", "nome": "Estudo", "proximo": str(k), "alterado": QUANDO, "abertas": [nota], "ativa": 0, "rolagem": {}, "parada": {"item": nota, "pos": 3, "trecho": trecho, "quando": QUANDO}})
    def primeira(self):
        itens, estudos = self.estados[0]; return {"itens": list(itens.values()), "estudos": estudos}
    def acao(self):
        """Devolve os arquivos a enviar antes e o lote. O estado esperado fica em self.estados[k]."""
        self.k += 1; k, r = self.k, self.r; itens, _ = self.estados[k - 1]; itens = dict(itens)
        a, b = r.sample([i for i in itens if i.startswith("n")], 2); blocos = lambda n: list(itens[n]["conteudo"]["content"])
        ca, cb = blocos(a), blocos(b); soltos = [i for i, x in enumerate(ca) if i > 1 and x["type"] == "paragraph"]
        if soltos: cb.append(ca.pop(r.choice(soltos)))
        ca.append(paragrafo(f"trecho{k}")); antes, apagar, tb = {}, [], itens[b]["titulo"]
        if k % 5 == 0:
            nome, dados = f"a{k}.wav", b"RIFF" + r.randbytes(r.randrange(20_000, 90_000)); antes[nome] = dados; self.midias[nome] = resumo(dados)
            itens[f"a{k}"] = self.item(f"a{k}", "audio", f"Acorde {k % 3}", {"arquivo": nome}); ca.append(material(f"a{k}"))
        elif k % 7 == 0 and (usados := [x["attrs"]["id"] for x in cb if x["type"] == "material"]):
            cb = [x for x in cb if x["type"] != "material" or x["attrs"]["id"] != usados[0]]; apagar = [usados[0]]; del itens[usados[0]]
        if k % 11 == 0: tb = f"Nota {b[1:]}, versão/{k}"
        itens[a] = {**itens[a], "conteudo": {"type": "doc", "content": ca}}; itens[b] = {**itens[b], "titulo": tb, "conteudo": {"type": "doc", "content": cb}}
        estudos = [self.estudo(k, a, f"trecho{k}")]; self.estados[k] = (itens, estudos)
        return antes, {"itens": [itens[x] for x in ([f"a{k}"] if antes else []) + [a, b]], "apagar": apagar, "estudos": estudos}
    def voltar(self, k):
        self.k = k
        for j in [j for j in self.estados if j > k or j < k - 400]: del self.estados[j]

class Servidor:
    def __init__(self, dados, antes=(), guardar="sqlite", saida_de_erro=subprocess.DEVNULL, **ambiente):
        vazio = CACHE / "exemplo-vazio"; [(vazio / s).mkdir(parents=True, exist_ok=True) for s in ("itens", "midia")]; (vazio / "estudos.json").write_text("[]")
        env = {**os.environ, "NOTAS_DADOS": str(dados), "NOTAS_PORTA": "0", "NOTAS_PAGINA": str(ENSAIO / "pagina"), "NOTAS_FONTES": str(ENSAIO / "pagina/fonts"), "NOTAS_EXEMPLO": str(vazio), "NOTAS_GUARDAR": guardar, **ambiente}
        # Se o teste acabar no meio, por erro ou pelo tempo, o servidor acaba junto.
        self.p = subprocess.Popen([*antes, str(SERVIR)], env=env, stdout=subprocess.PIPE, stderr=saida_de_erro, text=True, preexec_fn=lambda: LIBC.prctl(1, signal.SIGKILL))
        linha = self.p.stdout.readline()
        if not linha: self.p.wait(); raise RuntimeError(self.p.stderr.read().strip() if self.p.stderr else "não abriu")
        self.porta = int(re.search(r":(\d+)/", linha)[1]); self.c = None; self.sessao = str(int(time.time() * 1000))
    def outra_conexao(self):
        """Fala com o mesmo programa ao mesmo tempo que esta."""
        o = Servidor.__new__(Servidor); o.porta, o.sessao, o.c = self.porta, self.sessao, None; return o
    def pedir(self, metodo, caminho, corpo=None):
        c = self.c or http.client.HTTPConnection("127.0.0.1", self.porta, timeout=30); self.c = c
        c.request(metodo, "/api/" + caminho, corpo if isinstance(corpo, (bytes, type(None))) else json.dumps(corpo, ensure_ascii=False).encode(), {"x-notas": self.sessao})
        r = c.getresponse(); codigo, corpo = r.status, r.read()
        # Quem lê o acervo passa a ser a janela em uso. As outras não gravam mais.
        if caminho == "acervo" and codigo == 200 and (m := re.search(rb'"sessao":\s*"?(\d+)', corpo)): self.sessao = m[1].decode()
        return codigo, corpo
    def publicar(self):
        _, f = self.pedir("GET", "edicao"); faltam = json.loads(f)["faltam"]
        return self.pedir("POST", "edicao", [{**x, "html": f'<h1 class="titulo">{x["id"]}</h1><a href="\ue000n0">nota</a>'} for x in faltam])[0]

# ---------- conferência ----------
def ler_banco(pasta):
    """O acervo como outro programa o vê. Devolve None se o banco ainda nem tinha sido criado."""
    c = sqlite3.connect(pasta / "notas.db"); problemas = []
    if c.execute("pragma user_version").fetchone()[0] == 0 and not c.execute("select count(*) from sqlite_schema").fetchone()[0]: c.close(); return None
    if (x := c.execute("pragma integrity_check").fetchall()) != [("ok",)]: return c.close() or ({}, [], [f"banco estragado: {x[:2]}"], set())
    if c.execute("pragma foreign_key_check").fetchall(): problemas.append("chave sem destino")
    itens, por_n, usos = {}, {}, set()
    for n, id, tipo, titulo, criado, alterado, conteudo in c.execute("select n, id, tipo, titulo, criado, alterado, conteudo from itens where apagado is null"):
        por_n[n] = id; itens[id] = {"id": id, "tipo": tipo, "titulo": titulo, "criado": criado, "alterado": alterado, "conteudo": json.loads(conteudo)}
    estudos = [json.loads(d) for d, in c.execute("select dados from estudos where apagado is null order by ordem")]
    achados = {(t, por_n[n]) for t, n in c.execute("select u.usa, u.quem from usos u where como = 'incorpora'") if n in por_n}
    if achados != {(x["attrs"]["id"], i) for i, v in itens.items() if v["tipo"] == "nota" for x in v["conteudo"]["content"] if x["type"] == "material"}: problemas.append("vínculos diferentes das notas")
    c.execute("create virtual table temp.palavras using fts5vocab(main, busca, instance)")
    busca = {(t, por_n[n]) for t, n in c.execute("select term, doc from temp.palavras where term >= 'trecho' and term < 'trechp'") if n in por_n}
    if busca != {(x["content"][0]["text"], i) for i, v in itens.items() if v["tipo"] == "nota" for x in v["conteudo"]["content"][2:] if x["type"] == "paragraph"}: problemas.append("busca diferente das notas")
    c.close(); return itens, estudos, problemas, busca
def qual_estado(roteiro, itens, estudos):
    """Que ação o acervo reflete. Ele tem de ser igual, inteiro, ao estado depois dela."""
    if len(estudos) != 1: return None
    k = int(estudos[0]["proximo"]); e = roteiro.estados.get(k); return k if e and e[0] == itens and e[1] == estudos else None
def estado(s, r):
    """Que momento do acervo o programa mostra. None se for um que nunca existiu."""
    codigo, corpo = s.pedir("GET", "acervo")
    if codigo != 200: return f"erro {codigo}"
    try: a = json.loads(corpo); return qual_estado(r, {i["id"]: {k: i[k] for k in ("id", "tipo", "titulo", "criado", "alterado", "conteudo")} for i in a["itens"]}, a["estudos"]) or f"{len(a['itens'])} itens que não formam nenhum momento do acervo"
    except ValueError: return "um acervo novo, com %d itens" % len(a["itens"]) if "a" in locals() else "dados ilegíveis"
def conferir(disco, tmp, roteiro, minimo, maximo, copias=None):
    """disco: {caminho: bytes}. Devolve (ação refletida, problemas). `minimo` é a última ação que o programa disse ter salvo."""
    tmp = pathlib.Path(tmp); [f.unlink() for f in tmp.iterdir()]
    for n in ("notas.db", "notas.db-wal"):
        if n in disco: (tmp / n).write_bytes(disco[n])
    if "notas.db" not in disco: return None, ([] if minimo < 0 else ["o banco sumiu"])
    try: lido = ler_banco(tmp)
    except sqlite3.Error as e: return None, [f"o banco não abre: {e}"]
    if lido is None or (not lido[0] and not lido[1] and not lido[2]): return None, ([] if minimo < 0 else ["o acervo está vazio"])
    itens, estudos, problemas, _ = lido; k = qual_estado(roteiro, itens, estudos)
    if k is None: problemas.append("o acervo não corresponde a nenhum momento que existiu")
    elif k < minimo: problemas.append(f"perdeu ações dadas como salvas: {minimo - k}")
    elif k > maximo: problemas.append("tem uma ação que ainda não foi pedida")
    for i in itens.values():
        if i["tipo"] == "audio" and resumo(disco.get("midia/" + i["conteudo"]["arquivo"], b"")) != roteiro.midias[i["conteudo"]["arquivo"]]: problemas.append("áudio ausente ou incompleto")
    problemas += conferir_pasta({n[len("Páginas/"):]: d for n, d in disco.items() if n.startswith("Páginas/")}, roteiro)
    for n, d in disco.items():
        if n.startswith("copias/Notas ") and (copias is None or resumo(d) not in copias):
            p = conferir_copia(d, tmp, roteiro)
            if copias is not None and not p: copias.add(resumo(d))
            problemas += p
    return k, problemas
def conferir_pasta(f, roteiro):
    if not f: return []
    if "aparencia/edicao.json" not in f: return ["pasta de páginas sem registro"]
    r = json.loads(f["aparencia/edicao.json"])["arquivos"]
    if r.keys() != f.keys() - {"aparencia/edicao.json"} or any(resumo(f[n]) != m["sha256"] for n, m in r.items()): return ["pasta de páginas incompleta"]
    dados = lambda b, q: (m := re.search(rf'id="{q}">(.*?)</script>', b.decode(), re.S)) and json.loads(m[1])
    ind = dados(f["Índice.html"], "acervo"); notas = [dados(b, "nota") for n, b in f.items() if n.endswith(").html")]; itens = {i["id"]: i for i in notas + ind["materiais"]}
    return [] if qual_estado(roteiro, itens, ind["estudos"]) is not None else ["pasta de páginas mistura momentos diferentes"]
def conferir_copia(d, tmp, roteiro):
    try:
        with tarfile.open(fileobj=io.BytesIO(d)) as t: a = {m.name.removeprefix("Notas/"): t.extractfile(m).read() for m in t}
        if any(resumo(a[l[66:]]) != l[:64] for l in a["conferir.sha256"].decode().splitlines()): return ["cópia com arquivo estragado"]
        s = pathlib.Path(tmp) / "copia"; s.mkdir(exist_ok=True); (s / "notas.db").write_bytes(a["notas.db"]); itens, estudos, p, _ = ler_banco(s); shutil.rmtree(s)
        falta = [i for i in itens.values() if i["tipo"] == "audio" and resumo(a.get("midia/" + i["conteudo"]["arquivo"], b"")) != roteiro.midias[i["conteudo"]["arquivo"]]]
        return ["cópia: " + x for x in p + (["áudio ausente"] if falta else []) + (["não corresponde a nenhum momento"] if qual_estado(roteiro, itens, estudos) is None else [])]
    except Exception as e: return [f"cópia não abre: {e!r}"]
def ler_disco(raiz): return {str(p.relative_to(raiz)): p.read_bytes() for p in raiz.rglob("*") if p.is_file() and p.suffix != ".db-shm"}
