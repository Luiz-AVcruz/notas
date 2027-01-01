#!/usr/bin/env python3
"""Refaz o acervo do Notas em arquivos comuns, sem usar o Notas. Só precisa do Python.

uso: python3 refazer.py ORIGEM DESTINO

ORIGEM pode ser uma cópia .tar.zst, a pasta de uma cópia aberta ou a pasta de páginas.
DESTINO é uma pasta nova, com itens/*.json, midia/ e estudos.json. De uma cópia vêm também a lixeira, as versões anteriores e as configurações.

Termina com 0 se veio tudo, com 3 se faltou alguma coisa, que aparece na tela e em faltou.txt, e com 1 se não deu para refazer nada.

Ler o .tar.zst direto pede Python 3.14 ou mais novo. Com um mais antigo, abra a cópia antes e passe a pasta.
"""
import datetime, hashlib, html, json, pathlib, re, shutil, sqlite3, sys, tarfile, tempfile, urllib.parse

# As mesmas regras do Notas. Um nome fora delas poderia gravar em outra pasta.
ID = re.compile(r"[A-Za-z0-9_-]{1,64}")
MIDIA = re.compile(r"[A-Za-z0-9_-]{1,64}\.[A-Za-z0-9]{1,8}")
COLUNAS = ("id", "tipo", "titulo", "criado", "alterado")

class Achado:
    def __init__(self):
        self.itens, self.estudos, self.midias, self.lixeira, self.versoes, self.preferencias, self.faltou = {}, [], {}, [], [], {}, []
    def por(self, i):
        """Aceita só o que tem identidade de item. Devolve se aceitou."""
        if not (isinstance(i, dict) and isinstance(i.get("id"), str) and ID.fullmatch(i["id"]) and isinstance(i.get("tipo"), str)): return False
        self.itens[i["id"]] = i
        return True

resumo = lambda a: hashlib.sha256(a.read_bytes()).hexdigest()
def arquivo_de(i):
    conteudo = i.get("conteudo")
    return conteudo.get("arquivo") if isinstance(conteudo, dict) and i["tipo"] not in ("nota", "quadro") else None

def da_copia(pasta):
    r, estragados = Achado(), set()
    if (lista := pasta / "conferir.sha256").exists():
        for linha in lista.read_text("utf-8").splitlines():
            certo, nome = linha.split("  ", 1)
            if not (pasta / nome).resolve().is_relative_to(pasta.resolve()): sys.exit(f"a lista de conferência aponta para fora da cópia: {nome}")
            if not (pasta / nome).is_file(): estragados.add(nome); r.faltou.append(f"o arquivo {nome}, que não está na cópia")
            elif resumo(pasta / nome) != certo: estragados.add(nome); r.faltou.append(f"o arquivo {nome}, que se estragou")
    else: r.faltou.append("a lista de conferência, e sem ela não dá para saber se algum arquivo se estragou")
    c = sqlite3.connect(f"file:{urllib.parse.quote(str((pasta / 'notas.db').resolve()))}?mode=ro", uri=True)
    try:
        if c.execute("pragma integrity_check").fetchone()[0] != "ok": sys.exit("o banco está estragado")
        # Uma cópia antiga não tem a coluna resto nem as tabelas de versões e de configurações.
        resto = "resto" if any(l[1] == "resto" for l in c.execute("pragma table_info(itens)")) else "'{}'"
        tabelas = {n for n, in c.execute("select name from sqlite_schema where type = 'table'")}
        for *campos, conteudo, outros, apagado in c.execute(f"select {', '.join(COLUNAS)}, conteudo, {resto}, apagado from itens order by n"):
            i = {**dict(zip(COLUNAS, campos)), "conteudo": json.loads(conteudo), **json.loads(outros)}
            if not ID.fullmatch(i["id"]): r.faltou.append(f"o item {i['id']!r}, com um código que não vale"); continue
            if apagado is None: r.por(i)
            else: r.lixeira.append((int(datetime.datetime.fromisoformat(apagado).timestamp() * 1000), i))
        r.estudos = [json.loads(d) for d, in c.execute("select dados from estudos where apagado is null order by ordem")]
        if "versoes" in tabelas: r.versoes = [(id, int(quando), json.loads(item)) for id, quando, item in c.execute("select id, quando, item from versoes") if ID.fullmatch(id)]
        if "preferencias" in tabelas: r.preferencias = dict(c.execute("select nome, valor from preferencias"))
    except (sqlite3.Error, ValueError) as e: sys.exit(f"o banco está estragado: {e}")
    finally: c.close()
    for i in [*r.itens.values(), *(i for _, i in r.lixeira)]:
        if (nome := arquivo_de(i)) and f"midia/{nome}" not in estragados: r.midias.setdefault(nome, pasta / "midia" / str(nome))
    return r

def das_paginas(pasta):
    r = Achado()
    def dados(arquivo, qual):
        try: return (m := re.search(rf'<script type="application/json" id="{qual}">(.*?)</script>', arquivo.read_text("utf-8"), re.S)) and json.loads(m[1])
        except (OSError, ValueError): return None
    try: registro = json.loads((pasta / "aparencia/edicao.json").read_text("utf-8"))["arquivos"]
    except (OSError, ValueError, KeyError, TypeError): registro = None
    if not isinstance(registro, dict): registro = {}; r.faltou.append("o registro da pasta, aparencia/edicao.json, e sem ele não dá para saber se falta alguma nota")
    # O registro pode ser um JSON inteiro e mesmo assim ter perdido partes.
    bons = {nome: m for nome, m in registro.items() if isinstance(m, dict) and isinstance(m.get("sha256"), str) and isinstance(m.get("id"), (str, type(None)))}
    incompleto = len(bons) != len(registro) or bool(registro) and "Índice.html" not in registro
    registro = bons
    mudados = set()
    for nome, m in registro.items():
        if not (pasta / nome).resolve().is_relative_to(pasta.resolve()): sys.exit(f"o registro aponta para fora da pasta: {nome}")
        if (pasta / nome).is_file() and resumo(pasta / nome) != m["sha256"]: mudados.add(nome)
    listadas = set()
    if indice := dados(pasta / "Índice.html", "acervo"):
        r.estudos = indice["estudos"]
        # O índice cita todas as páginas da edição, e serve para conferir o registro.
        visto = re.sub(r"<script.*?</script>", "", (pasta / "Índice.html").read_text("utf-8"), flags=re.S)
        listadas = {nome for h in re.findall(r'<a href="([^"]+)"', visto) if (nome := urllib.parse.unquote(html.unescape(h))).endswith(".html") and "/" not in nome}
        incompleto |= bool(registro) and not listadas <= registro.keys()
        for i in indice["materiais"]:
            if not r.por(i): r.faltou.append(f"um áudio, imagem, vídeo ou PDF com um código que não vale: {str(i)[:80]}")
        if "Índice.html" in mudados: r.faltou.append("a certeza sobre os espaços, os áudios e as imagens, porque Índice.html mudou depois de publicado")
    else: r.faltou.append("os espaços e a lista de áudios e imagens, porque Índice.html não está inteiro na pasta")
    if incompleto: r.faltou.append("partes do registro da pasta, aparencia/edicao.json, e sem elas não dá para saber se tudo está como foi publicado")
    # A mesma nota pode estar em mais de um arquivo, como numa cópia feita à mão. Vale o que o registro diz ser a página dela.
    achadas = {}
    for arquivo in sorted(pasta.glob("*.html")):
        if not (n := dados(arquivo, "nota")): continue
        if not (isinstance(n, dict) and isinstance(n.get("id"), str) and ID.fullmatch(n["id"])): r.faltou.append(f"a nota de {arquivo.name}, com um código que não vale"); continue
        achadas.setdefault(n["id"], {})[arquivo.name] = n
    esperados = {m["id"]: nome for nome, m in registro.items() if m.get("id")}
    for id, paginas in achadas.items():
        certo = esperados.get(id)
        # Sem a página certa, a de mudança mais recente. O nome termina com o código quando foi o Notas que o deu.
        nome = certo if certo in paginas else max(paginas, key=lambda p: (str(paginas[p].get("alterado")), p.endswith(f"({id}).html")))
        if not r.por(paginas[nome]): r.faltou.append(f"a nota de {nome}, com um código que não vale")
        elif nome in mudados: r.faltou.append(f"a certeza sobre {nome}, que mudou depois de publicada")
        elif certo and nome != certo: r.faltou.append(f"a nota {certo}, que não está inteira na pasta. No lugar dela veio {nome}, que pode ser antiga")
        elif registro and not certo: r.faltou.append(f"a certeza sobre {nome}, que não faz parte da edição publicada e pode ser antiga")
        elif not certo and any(p != paginas[nome] for p in paginas.values()): r.faltou.append(f"a certeza sobre {nome}, porque há mais de uma página diferente da mesma nota: " + ", ".join(sorted(paginas)))
    for id, nome in esperados.items():
        if "/" not in nome and id not in r.itens: r.faltou.append(f"a nota {nome}, que não está inteira na pasta")
    # Das que só o índice cita, o código está no fim do nome.
    for nome in sorted(listadas - registro.keys()):
        if not any(nome.endswith(f"({id}).html") for id in r.itens): r.faltou.append(f"a nota {nome}, que não está inteira na pasta")
    soltos = [a for sub in ("audio", "imagens", "videos", "pdfs") if (pasta / sub).is_dir() for a in sorted((pasta / sub).iterdir())]
    for i in r.itens.values():
        if not (nome := arquivo_de(i)): continue
        de = esperados.get(i["id"])
        achado = pasta / de if de else next((a for a in soltos if a.stem.endswith(f"({i['id']})")), None)
        # Dois itens podem usar o mesmo arquivo, que é publicado uma vez para cada um. Basta uma cópia inteira.
        if not r.midias.get(nome): r.midias[nome] = achado if achado and achado.is_file() and de not in mudados else None
    return r

def refazer(origem, destino):
    """Devolve quantos itens, arquivos e espaços vieram, e a lista do que faltou."""
    origem, destino = pathlib.Path(origem), pathlib.Path(destino)
    if destino.exists() or destino.is_symlink(): sys.exit(f"{destino} já existe")
    destino.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        if origem.is_file():
            with tarfile.open(origem) as t: t.extractall(tmp, filter="data")
            origem = pathlib.Path(tmp) / "Notas"
        if not (origem / "notas.db").exists() and not any(origem.glob("*.html")): sys.exit(f"{origem} não é uma cópia nem uma pasta de páginas do Notas")
        r = (da_copia if (origem / "notas.db").exists() else das_paginas)(origem)
        if not r.itens and r.faltou: sys.exit("nada para refazer. Faltou " + "; ".join(r.faltou))
        # Montado ao lado e trocado de nome no fim. Um DESTINO que existe está sempre completo.
        montando = pathlib.Path(tempfile.mkdtemp(prefix=f".{destino.name}-", dir=destino.parent))
        try:
            gravar = lambda onde, dados: (onde.parent.mkdir(parents=True, exist_ok=True), onde.write_text(json.dumps(dados, ensure_ascii=False), "utf-8"))
            for sub in ("itens", "midia"): (montando / sub).mkdir()
            for i in r.itens.values(): gravar(montando / "itens" / f"{i['id']}.json", i)
            for quando, i in r.lixeira: gravar(montando / "lixeira" / f"{quando}-{i['id']}.json", i)
            for id, quando, i in r.versoes: gravar(montando / "versoes" / id / f"{quando}.json", i)
            if r.preferencias: gravar(montando / "preferencias.json", r.preferencias)
            vieram = 0
            for nome, de in r.midias.items():
                if not (isinstance(nome, str) and MIDIA.fullmatch(nome)): r.faltou.append(f"um arquivo com um nome que não vale: {nome!r}")
                elif de and de.is_file(): shutil.copyfile(de, montando / "midia" / nome); vieram += 1
                elif not any(f"midia/{nome}," in f for f in r.faltou): r.faltou.append(f"o arquivo {nome}")
            # Sem a lista de espaços, o Notas monta uma a partir das notas.
            if r.estudos: gravar(montando / "estudos.json", r.estudos)
            if r.faltou: (montando / "faltou.txt").write_text("\n".join(r.faltou) + "\n", "utf-8")
            montando.chmod(0o755)
            montando.rename(destino)
        except BaseException: shutil.rmtree(montando, True); raise
    return len(r.itens), vieram, len(r.estudos), r.faltou

if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    *contas, faltou = refazer(*sys.argv[1:])
    print("itens: %d · áudios, imagens, vídeos e PDFs: %d · estudos: %d" % tuple(contas))
    for f in faltou: print("faltou " + f)
    sys.exit(3 if faltou else 0)
