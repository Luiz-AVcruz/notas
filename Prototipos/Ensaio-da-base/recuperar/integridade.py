"""O que já se perdeu em silêncio neste ensaio, para não se perder de novo.

uso: python3 integridade.py
"""
import concurrent.futures, hashlib, json, os, pathlib, shutil, sqlite3, subprocess, sys, tempfile, threading, time
from roteiro import CACHE, ENSAIO, QUANDO, Servidor, material, paragrafo

falhas = []; base = pathlib.Path(tempfile.mkdtemp(prefix="integridade-", dir=CACHE))
def afirmar(certo, o_que, mais=""): print(f"  {'✓' if certo else '✗'} {o_que}" + ("" if certo else f"\n      {str(mais)[:700]}")); certo or falhas.append(o_que)
def pasta(nome, itens=(), estudos=("A",), midias={}):
    d = base / nome; [(d / s).mkdir(parents=True) for s in ("itens", "midia", "lixeira", "resgate")]
    for i in itens: (d / f"itens/{i['id']}.json").write_text(json.dumps(i))
    for n, b in midias.items(): (d / "midia" / n).write_bytes(b)
    if estudos: (d / "estudos.json").write_text(json.dumps([estudo(e) for e in estudos]))
    return d
estudo = lambda id: {"id": id, "nome": id, "proximo": "", "alterado": "", "abertas": [], "ativa": 0, "rolagem": {}}
nota = lambda id, texto, **mais: {"id": id, "tipo": "nota", "titulo": id, "criado": QUANDO, "alterado": QUANDO, "conteudo": {"type": "doc", "content": [{"type": "titulo"}, paragrafo(texto)]}, **mais}
som = {"id": "som", "tipo": "audio", "titulo": "Som", "criado": QUANDO, "alterado": QUANDO, "conteudo": {"arquivo": "som.wav"}, "em": {"A": "Sons"}}
ler = lambda s, rota: json.loads(s.pedir("GET", rota)[1])
por_id = lambda l: {i["id"]: i for i in l}
def fazer_pdf(escrito):
    corpo = f"BT /F1 20 Tf 40 300 Td ({escrito}) Tj ET"
    partes = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", f"<</Length {len(corpo)}>>stream\n{corpo}\nendstream", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"]
    s, onde = "%PDF-1.4\n", []
    for n, p in enumerate(partes, 1): onde.append(len(s)); s += f"{n} 0 obj{p}endobj\n"
    return (s + "xref\n0 6\n0000000000 65535 f \n" + "".join(f"{o:010} 00000 n \n" for o in onde) + f"trailer<</Size 6/Root 1 0 R>>\nstartxref\n{len(s)}\n%%EOF").encode()
# Uma nota sem espaço nenhum aparece no primeiro.
no = lambda espaco, *notas: por_id([{**n, "em": {espaco: ""}} for n in notas])
def fechar(s): s.p.kill(); s.p.wait()
def refazer(*a): return subprocess.run([sys.executable, str(ENSAIO / "recuperar/refazer.py"), *map(str, a)], capture_output=True, text=True)

try:
    completa = nota("n", "texto", em={"A": "Pasta/Dentro", "B": "Outra"}, origem="Cofre/x.md", propriedades={"Artista": "Alguém", "Nota": 9.5, "Feito": True}, icone="estrela", modelo=True, doModelo={"pasta": "Pasta"})
    quadro = {"id": "q", "tipo": "quadro", "titulo": "Quadro", "criado": QUANDO, "alterado": QUANDO, "conteudo": {"elementos": [{"id": "e", "type": "image", "fileId": "som"}]}, "em": {"A": ""}}
    video = {"id": "v", "tipo": "video", "titulo": "Vídeo", "criado": QUANDO, "alterado": QUANDO, "conteudo": {"youtube": "abc"}, "em": {"A": ""}}
    apagada = nota("apagada", "estava na lixeira", em={"A": "Velhas"}); antiga = nota("n", "como era antes")
    def montar(nome):
        d = pasta(nome, [completa, quadro, video, som], ("A", "B"), {"som.wav": b"abcd"})
        (d / "lixeira/1700000000000-apagada.json").write_text(json.dumps(apagada)); (d / "versoes/n").mkdir(parents=True); (d / "versoes/n/1700000000000.json").write_text(json.dumps(antiga)); (d / "preferencias.json").write_text('{"tema": "escuro"}'); return d
    for modo in ("arquivos", "sqlite"):
        print(f"guardando em {modo}"); d = montar("tudo-" + modo); s = Servidor(d, guardar=modo); a = ler(s, "acervo")
        afirmar(por_id(a["itens"]) == por_id([completa, quadro, video, som]) and not a["ilegiveis"], "todos os campos e tipos chegam à tela", a)
        afirmar([e["id"] for e in a["estudos"]] == ["A", "B"] and a["preferencias"] == {"tema": "escuro"}, "espaços e configurações também", a["estudos"])
        l = ler(s, "lixeira"); afirmar([(x["quando"], x["item"]) for x in l] == [("2023-11-14T22:13:20.000Z", apagada)], "a lixeira também", l)
        v = ler(s, "versoes/n"); afirmar([(x["id"], x["conteudo"]) for x in v] == [("1700000000000", antiga["conteudo"])], "as versões anteriores também", v)
        nunca = nota("nunca-gravada", "escrita e excluída na mesma hora"); c1 = s.pedir("DELETE", "itens/nunca-gravada", nunca)[0]
        ultimo = {**completa, "conteudo": nota("n", "o último texto")["conteudo"]}; c2 = s.pedir("PUT", "lote", {"itens": [ultimo], "apagar": ["n"]})[0]
        l = por_id([x["item"] for x in ler(s, "lixeira")]); afirmar((c1, c2) == (200, 200) and l["nunca-gravada"] == nunca and l["n"] == ultimo and "n" not in por_id(ler(s, "acervo")["itens"]), "excluir leva para a lixeira o último texto, mesmo o que não tinha sido gravado", l)
        s.pedir("PUT", "itens/n", ultimo); afirmar(any(x["conteudo"] == completa["conteudo"] for x in ler(s, "versoes/n")) and por_id(ler(s, "acervo")["itens"])["n"] == ultimo, "e o texto de antes vira versão")
        s.pedir("PUT", "preferencias", {"tema": "claro"}); fechar(s); s = Servidor(d, guardar=modo); a = ler(s, "acervo"); afirmar(a["preferencias"] == {"tema": "claro"} and por_id(a["itens"])["n"] == ultimo, "tudo continua depois de reabrir"); fechar(s)

    print("uma gravação que parou no meio, em arquivos"); d = pasta("metade", [nota("a", "velho"), nota("b", "velho")]); (d / "gravando.json").write_text(json.dumps({"itens": [nota("a", "novo"), nota("b", "novo")]})); s = Servidor(d, guardar="arquivos"); a = ler(s, "acervo")
    afirmar(por_id(a["itens"]) == no("A", nota("a", "novo"), nota("b", "novo")) and not (d / "gravando.json").exists(), "termina na próxima abertura", a); fechar(s)

    print("uma gravação que parou no meio, antes de passar para o banco"); d = pasta("metade-banco", [nota("a", "novo"), nota("b", "velho")]); (d / "gravando.json").write_text(json.dumps({"itens": [nota("a", "novo"), nota("b", "novo")], "estudos": [estudo("B")]})); s = Servidor(d); a = ler(s, "acervo")
    afirmar(por_id(a["itens"]) == no("B", nota("a", "novo"), nota("b", "novo")) and [e["id"] for e in a["estudos"]] == ["B"] and not (d / "gravando.json").exists(), "termina antes de os arquivos irem para o banco", a); fechar(s)
    print("outro programa mudou uma nota depois da parada"); d = pasta("metade-mudada", [nota("a", "novo")]); (d / "gravando.json").write_text(json.dumps({"itens": [nota("a", "novo")]})); (d / "itens/a.json").write_text(json.dumps(nota("a", "de fora"))); quando = time.time() + 5; os.utime(d / "itens/a.json", (quando, quando)); s = Servidor(d); ler(s, "acervo")
    v = ler(s, "versoes/a"); afirmar([x["conteudo"] for x in v] == [nota("a", "de fora")["conteudo"]], "o texto dele fica no histórico, também ao passar para o banco", v); fechar(s)

    for modo in ("arquivos", "sqlite"):
        print(f"a volta de uma gravação que parou no meio, em {modo}"); d = pasta("volta-" + modo, [nota("a", "novo")]); (d / "gravando.json").write_text(json.dumps({"itens": [nota("a", "novo")], "estudos": [estudo("B")]})); hora = os.stat(d / "gravando.json").st_mtime - 60
        (d / "itens/a.json").write_text(json.dumps(nota("a", "de fora"))); os.utime(d / "itens/a.json", (hora, hora)); de_fora = json.dumps([{**estudo("A"), "nome": "mudado por fora"}]); (d / "estudos.json").write_text(de_fora); s = Servidor(d, guardar=modo); a = ler(s, "acervo")
        afirmar([x["conteudo"] for x in ler(s, "versoes/a")] == [nota("a", "de fora")["conteudo"]] and por_id(a["itens"])["a"]["conteudo"] == nota("a", "novo")["conteudo"], "a nota mudada por fora fica no histórico, mesmo com a data antiga", a)
        afirmar(de_fora in [x.read_text() for x in (d / "resgate").iterdir()] and [e["id"] for e in a["estudos"]] == ["B"], "e os espaços mudados por fora, no resgate", list((d / "resgate").iterdir())); fechar(s)
        for k, torto in enumerate(({"itens": 7}, [], {"itens": [{"id": "a"}]}, {"itens": [{**nota("a", "x"), "conteudo": 5}]}, {"estudos": [None]}, {"apagar": [3]})):
            d = pasta(f"torta-{k}-{modo}", [nota("a", "bom")]); (d / "gravando.json").write_text(json.dumps(torto)); s = Servidor(d, guardar=modo); a = ler(s, "acervo")
            afirmar(por_id(a["itens"]) == no("A", nota("a", "bom")) and json.dumps(torto) in [x.read_text() for x in (d / "resgate").iterdir()] and not (d / "gravando.json").exists(), f"um registro torto, {json.dumps(torto)[:40]}, vai para o resgate e o resto abre", a); fechar(s)

    ruim = {**quadro, "id": "ruim", "conteudo": {"elementos": [{"id": "e", "type": "embeddable", "link": 42}]}}
    for modo in ("arquivos", "sqlite"):
        print(f"arquivos estragados, em {modo}"); d = pasta("estragados-" + modo, [nota("n", "x"), ruim]); escrito = json.dumps([{**estudo("A"), "pastas": "não é uma lista", "favoritos": ["n", 7]}]); (d / "estudos.json").write_text(escrito); s = Servidor(d, guardar=modo); a = ler(s, "acervo")
        afirmar([i["id"] for i in a["itens"]] == ["n"] and sorted(a["ilegiveis"]) == ["estudos.json", "ruim.json"] and a["estudos"] == [{**estudo("A"), "favoritos": ["n"]}], "o que não serve é apontado, e o resto abre", a)
        afirmar([x.read_text() for x in (d / "resgate").iterdir()] == [escrito] and (d / "itens/ruim.json").exists(), "e os arquivos continuam guardados"); fechar(s)

    print("PDF"); pdf = {**som, "id": "livro", "tipo": "pdf", "titulo": "Livro", "conteudo": {"arquivo": "livro.pdf"}}; conteudo = fazer_pdf("Primeira pagina")
    for modo in ("arquivos", "sqlite"):
        d = pasta("pdf-" + modo, [nota("n", "x"), pdf], midias={"livro.pdf": conteudo}); s = Servidor(d, guardar=modo); a = ler(s, "acervo"); afirmar(por_id(a["itens"])["livro"] == pdf and not a["ilegiveis"], f"{modo}: o que já existia continua", a)
        outro = {**pdf, "id": "outro", "titulo": "Outro"}; c = s.pedir("PUT", "lote", {"itens": [outro]}); afirmar(c[0] == 200 and por_id(ler(s, "acervo")["itens"])["outro"] == outro, f"{modo}: um novo é gravado", c)
        antes = s.pedir("GET", "acervo?espiar"); afirmar(json.loads(antes[1])["sessao"] == json.loads(s.pedir("GET", "acervo?espiar")[1])["sessao"], f"{modo}: espiar não toma a vez da janela")
        desenho = s.pedir("GET", "pdf/livro.pdf/1?largura=200"); linhas = json.loads(s.pedir("GET", "pdf/livro.pdf/1?linhas=2")[1])
        afirmar(ler(s, "pdf/livro.pdf") == [[300, 400]] and "Primeira pagina" in ler(s, "pdf/livro.pdf/texto")[0] and desenho[0] == 200 and desenho[1][:4] == b"\x89PNG" and linhas["blocos"][0][0][4] == "Primeira pagina", f"{modo}: tamanho, texto, desenho e linhas da página", linhas)
        afirmar([s.pedir("GET", x)[0] for x in ("pdf/nada.pdf", "pdf/livro.pdf/0", "pdf/..%2Fnotas.db")] == [404] * 3, f"{modo}: o que não existe é recusado")
        antigo = base / f"poppler-antigo-{modo}"; antigo.mkdir(); (antigo / "pdftoppm").write_text(f'#!/bin/sh\ncase " $* " in *" -pngcompression "*) {shutil.which("pdftoppm")} -h; exit 99;; esac\nexec {shutil.which("pdftoppm")} "$@"\n'); (antigo / "pdftoppm").chmod(0o755); fechar(s); s = Servidor(d, guardar=modo, PATH=f"{antigo}:{os.environ['PATH']}")
        desenhos = [s.pedir("GET", f"pdf/livro.pdf/1?largura={x}") for x in (200, 300)]; afirmar([(x[0], x[1][:4]) for x in desenhos] == [(200, b"\x89PNG")] * 2, f"{modo}: um poppler sem a opção de comprimir menos também desenha", desenhos)
        if modo == "sqlite": afirmar(s.publicar() == 200 and [x.read_bytes() for x in (d / "Páginas/pdfs").glob("*(livro).pdf")] == [conteudo], "vai para as páginas publicadas"); r = refazer(d / "Páginas", base / "pdf-refeito"); afirmar((base / "pdf-refeito/midia/livro.pdf").read_bytes() == conteudo, "e volta delas", r)
        fechar(s)
    print("um banco do formato anterior, que recusava PDF"); c = sqlite3.connect(d / "notas.db"); c.execute("pragma writable_schema = on"); c.execute("delete from itens where tipo = 'pdf'"); c.execute("update sqlite_schema set sql = replace(sql, ?, ?) where name = 'itens'", ("'quadro', 'pdf')", "'quadro')")); c.execute("pragma user_version = 2"); c.commit(); c.close()
    s = Servidor(d); a = ler(s, "acervo"); x = s.pedir("PUT", "lote", {"itens": [outro]}); afirmar(por_id(a["itens"]) == {**no("A", nota("n", "x")), "livro": pdf} and x[0] == 200, "é atualizado, e traz o PDF que tinha ficado de fora", (a, x)); fechar(s)
    s = Servidor(d); afirmar(len(ler(s, "acervo")["itens"]) == 3, "e abre de novo"); fechar(s); c = sqlite3.connect(d / "notas.db"); afirmar(c.execute("pragma integrity_check").fetchone()[0] == "ok", "inteiro"); c.close()

    print("a lista de espaços sumiu"); d = pasta("sem-lista", [nota("ataque", "editada por mim", em={"meu": "Pasta"})], None); s = Servidor(d, guardar="arquivos", NOTAS_EXEMPLO=str(ENSAIO / "exemplo")); a = ler(s, "acervo")
    afirmar([i["conteudo"] for i in a["itens"]] == [nota("ataque", "editada por mim")["conteudo"]] and [e["id"] for e in a["estudos"]] == ["meu"], "o exemplo não entra por cima, e o espaço volta pelas notas", a); fechar(s)

    print("o banco sumiu, sem cópia nem páginas"); d = pasta("sem-banco", [nota("n", "de antes do banco")]); s = Servidor(d); ler(s, "acervo"); s.pedir("PUT", "itens/n", nota("n", "novo, no banco")); fechar(s); [a.unlink() for a in d.glob("notas.db*")]
    try: s = Servidor(d, saida_de_erro=subprocess.PIPE); fechar(s); afirmar(False, "não abre com as notas antigas")
    except RuntimeError as e: afirmar(not (d / "notas.db").exists(), "não abre com as notas antigas"); print("   ", e)

    print("o áudio da pasta do acervo"); d = pasta("midia", [nota("n", "x"), som], midias={"som.wav": b"abcd"}); s = Servidor(d); ler(s, "acervo"); assert s.publicar() == 200
    registro = lambda: next((n, m) for n, m in json.loads((d / "Páginas/aparencia/edicao.json").read_text())["arquivos"].items() if m.get("id") == "som")
    s.pedir("PUT", "midia/som.wav", b"wxyz"); s.publicar(); n, m = registro(); b = (d / "Páginas" / n).read_bytes(); afirmar(b == b"wxyz" and m["sha256"] == hashlib.sha256(b).hexdigest(), "trocado por outro do mesmo tamanho: o resumo é o do novo", m)
    (d / "midia/som.wav").unlink(); r = json.loads(s.pedir("POST", "edicao", [])[1]); s.publicar(); s.publicar(); afirmar((d / "midia/som.wav").read_bytes() == b"wxyz" and r["recuperadas"] == ["som.wav"] and (d / "Páginas" / registro()[0]).exists(), "sumiu: volta da pasta de páginas, e as edições seguintes o mantêm", r)
    (d / "midia/som.wav").unlink(); r = json.loads(s.pedir("POST", "copia", b"")[1]); afirmar(not r["ausentes"] and r["recuperadas"] == ["som.wav"], "sumiu antes da cópia: vai na cópia do mesmo jeito", r)

    print("dez cópias ao mesmo tempo"); [a.unlink() for a in (d / "copias").iterdir()]
    with concurrent.futures.ThreadPoolExecutor(10) as t: rs = [json.loads(x[1]) for x in t.map(lambda o: o.pedir("POST", "copia", b""), [s.outra_conexao() for _ in range(10)])]
    feitas = list((d / "copias").iterdir()); afirmar(len({r["arquivo"] for r in rs}) == len(feitas) == 10 and all(refazer(a, base / f"copia-{i}").returncode == 0 for i, a in enumerate(feitas)), "dez arquivos, todos inteiros", rs)

    print("alguém escrevendo sem parar numa página enquanto as edições saem"); parar = threading.Event(); marca = b""; alvo = next((d / "Páginas").glob("*(n).html"))
    def escrever():
        global marca; k = 0
        with open(alvo, "ab", buffering=0) as f:
            while not parar.is_set(): k += 1; marca = b"<!-- %d -->" % k; f.write(marca)
    t = threading.Thread(target=escrever); t.start()
    for _ in range(6): s.pedir("POST", "edicao", []); s.publicar(); time.sleep(0.05)
    parar.set(); t.join()
    for _ in range(3): s.publicar()
    afirmar(any(p.read_bytes().endswith(marca) for p in d.rglob("*.html")), "a última palavra dele ainda existe", marca); fechar(s)

    print("refazer sem o Notas"); d = montar("origem"); s = Servidor(d); ler(s, "acervo"); s.publicar(); s.pedir("POST", "copia", b""); fechar(s); copia = next((d / "copias").glob("*.zst"))
    r = refazer(copia, base / "da-copia"); f = base / "da-copia"; itens = por_id([json.loads(p.read_text()) for p in (f / "itens").iterdir()])
    afirmar(r.returncode == 0 and itens == por_id([completa, quadro, video, som]) and json.loads((f / "lixeira/1700000000000-apagada.json").read_text()) == apagada and json.loads((f / "versoes/n/1700000000000.json").read_text()) == antiga and json.loads((f / "preferencias.json").read_text()) == {"tema": "escuro"}, "da cópia vem tudo, com a lixeira, as versões e as configurações", r)
    r = refazer(d / "Páginas", base / "das-paginas"); itens = por_id([json.loads(p.read_text()) for p in (base / "das-paginas/itens").iterdir()]); afirmar(r.returncode == 0 and itens == por_id([completa, quadro, video, som]), "das páginas vêm todos os itens", r)
    def com(nome, mexer): p = base / nome; shutil.copytree(d / "Páginas", p); mexer(p); return refazer(p, base / (nome + "-feito")), base / (nome + "-feito")
    r, f = com("sem-uma", lambda p: next(p.glob("*(n).html")).unlink()); afirmar(r.returncode == 3 and "(n).html" in r.stdout and (f / "faltou.txt").exists() and (f / "itens/som.json").exists(), "falta uma página: refaz o resto, diz qual falta e termina com 3", r)
    r, f = com("sem-indice", lambda p: (p / "Índice.html").unlink()); afirmar(r.returncode == 3 and (f / "itens/n.json").exists(), "falta o índice: as notas vêm, com aviso", r)
    r, f = com("sem-som", lambda p: next((p / "audio").iterdir()).unlink()); afirmar(r.returncode == 3 and "som.wav" in r.stdout, "falta um áudio: diz qual", r)
    certa = next((d / "Páginas").glob("*(n).html")); velha = certa.read_text().replace('"texto"', '"de antes"')
    # Antes e depois da página publicada, na ordem dos nomes.
    for nome in ("!antiga (n).html", "~antiga (n).html"):
        r, f = com("copia-" + nome[0], lambda p: (p / nome).write_text(velha)); afirmar(r.returncode == 0 and json.loads((f / "itens/n.json").read_text()) == completa, f"uma cópia antiga da mesma nota na pasta, {nome}: vale a página publicada", r)
    r, f = com("so-a-antiga", lambda p: ((p / "A antiga (n).html").write_text(velha), (p / certa.name).unlink())); afirmar(r.returncode == 3 and "pode ser antiga" in r.stdout and "A antiga (n).html" in (f / "faltou.txt").read_text(), "só resta a cópia antiga: vem, com aviso", r)
    r, f = com("duas-sem-registro", lambda p: ((p / "A antiga (n).html").write_text(velha), (p / "aparencia/edicao.json").unlink())); afirmar(r.returncode == 3 and "mais de uma página diferente" in r.stdout, "sem o registro, avisa que há duas", r)
    # O registro continua sendo um JSON inteiro, mas sem a nota, e a página dela também sumiu.
    def sem_registro(p, *extra):
        f = p / "aparencia/edicao.json"; j = json.loads(f.read_text()); j["arquivos"] = {k: m for k, m in j["arquivos"].items() if m.get("id") != "n" and k not in extra}; f.write_text(json.dumps(j)); next(p.glob("*(n).html")).unlink()
    r, f = com("registro-furado", sem_registro); afirmar(r.returncode == 3 and certa.name in (f / "faltou.txt").read_text() and (f / "itens/som.json").exists(), "o registro perdeu uma nota que também falta na pasta: diz qual", r)
    r, f = com("registro-vazio", lambda p: ((p / "aparencia/edicao.json").write_text('{"arquivos": {}}'), next(p.glob("*(n).html")).unlink())); afirmar(r.returncode == 3 and certa.name in r.stdout, "e também com o registro vazio", r)
    r, f = com("registro-torto", lambda p: (p / "aparencia/edicao.json").write_text('{"arquivos": {"%s": 7}}' % certa.name)); afirmar(r.returncode == 3 and (f / "itens/n.json").exists(), "um registro com partes tortas não impede de refazer", r)
    # Dois itens com o mesmo arquivo, publicado duas vezes.
    dois = pasta("dois", [nota("n", "texto"), som, {**som, "id": "outro"}], midias={"som.wav": b"RIFF----WAVEsom"}); s = Servidor(dois); ler(s, "acervo"); s.publicar(); fechar(s); copias = sorted((dois / "Páginas/audio").iterdir())
    for k, x in enumerate(copias):
        p = base / f"dois-{k}"; shutil.copytree(dois / "Páginas", p); (p / "audio" / x.name).unlink(); r = refazer(p, base / f"dois-{k}-feito"); afirmar(len(copias) == 2 and r.returncode == 0 and (base / f"dois-{k}-feito/midia/som.wav").read_bytes() == b"RIFF----WAVEsom", f"falta uma das duas cópias do mesmo áudio, a {k + 1}ª: vem da outra", r)
    a = base / "aberta"; a.mkdir(); subprocess.run(["tar", "-xf", copia, "-C", a], check=True); (a / "Notas/midia/som.wav").write_bytes(b"ruim"); r = refazer(a / "Notas", base / "estragada"); afirmar(r.returncode == 3 and "som.wav" in r.stdout and (base / "estragada/itens/n.json").exists() and not (base / "estragada/midia/som.wav").exists(), "um áudio estragado na cópia não impede o resto", r)
    (a / "Notas/notas.db").write_bytes(b"isto nao e um banco" * 300); r = refazer(a / "Notas", base / "sem-nada"); afirmar(r.returncode == 1 and not (base / "sem-nada").exists() and not list(base.glob(".sem-nada*")), "o banco estragado: não deixa uma pasta pela metade", r)
    alvo = base / "sentinela.json"; alvo.write_text("intacto"); m = base / "maldosa"; m.mkdir(); script = lambda q, x: f'<script type="application/json" id="{q}">{json.dumps(x)}</script>'
    (m / "Índice.html").write_text(script("acervo", {"materiais": [{**som, "conteudo": {"arquivo": "../../sentinela.json"}}], "estudos": [estudo("A")]})); (m / "x.html").write_text(script("nota", nota("../../sentinela", "de fora"))); (m / "y.html").write_text(script("nota", nota("boa", "de dentro")))
    r = refazer(m, base / "maldosa-feita"); afirmar(alvo.read_text() == "intacto" and r.returncode == 3 and sorted(p.name for p in (base / "maldosa-feita/itens").iterdir()) == ["boa.json", "som.json"], "um código com ../ não grava fora do destino", r)
finally: shutil.rmtree(base, True)
print("tudo certo" if not falhas else f"{len(falhas)} falhas: {falhas}"); sys.exit(bool(falhas))
