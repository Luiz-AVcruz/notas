#!/usr/bin/env python3
"""Refaz o acervo do Notas em arquivos comuns, sem usar o Notas. Só precisa do Python.

uso: python3 refazer.py ORIGEM DESTINO

ORIGEM pode ser uma cópia .tar.zst, a pasta de uma cópia aberta ou a pasta de páginas.
DESTINO é uma pasta nova, com itens/*.json, midia/ e estudos.json.

Ler o .tar.zst direto pede Python 3.14 ou mais novo. Com um mais antigo, abra a cópia antes e passe a pasta.
"""
import hashlib, json, pathlib, re, shutil, sqlite3, sys, tarfile, tempfile, urllib.parse

def da_copia(pasta):
    for linha in (pasta / "conferir.sha256").read_text("utf-8").splitlines():
        resumo, nome = linha.split("  ", 1)
        if hashlib.sha256((pasta / nome).read_bytes()).hexdigest() != resumo: sys.exit(f"arquivo estragado: {nome}")
    c = sqlite3.connect(f"file:{urllib.parse.quote(str((pasta / 'notas.db').resolve()))}?mode=ro", uri=True)
    if c.execute("pragma integrity_check").fetchone()[0] != "ok": sys.exit("o banco está estragado")
    campos = ("id", "tipo", "titulo", "criado", "alterado")
    itens = [dict(zip(campos, l), conteudo=json.loads(l[5])) for l in c.execute("select id, tipo, titulo, criado, alterado, conteudo from itens where apagado is null order by n")]
    estudos = [json.loads(d) for d, in c.execute("select dados from estudos where apagado is null order by ordem")]
    return itens, estudos, {i["conteudo"]["arquivo"]: pasta / "midia" / i["conteudo"]["arquivo"] for i in itens if i["tipo"] != "nota"}

def das_paginas(pasta):
    dados = lambda arquivo, qual: (m := re.search(rf'<script type="application/json" id="{qual}">(.*?)</script>', arquivo.read_text("utf-8"), re.S)) and json.loads(m[1])
    indice = dados(pasta / "Índice.html", "acervo")
    nome = lambda i, sub: next((a for a in sorted((pasta / sub).iterdir()) if a.stem.endswith(f"({i['id']})")), None)
    midias = {i["conteudo"]["arquivo"]: nome(i, "audio" if i["tipo"] == "audio" else "imagens") for i in indice["materiais"]}
    notas = {}
    for arquivo in sorted(pasta.glob("*.html")):
        n = dados(arquivo, "nota")
        # Uma página copiada à mão repete o código. Vale a que tem o nome que o Notas deu.
        if n and (n["id"] not in notas or arquivo.stem.endswith(f"({n['id']})")): notas[n["id"]] = n
    return [*notas.values(), *indice["materiais"]], indice["estudos"], midias

def refazer(origem, destino):
    origem, destino = pathlib.Path(origem), pathlib.Path(destino)
    if destino.exists(): sys.exit(f"{destino} já existe")
    with tempfile.TemporaryDirectory() as tmp:
        if origem.is_file():
            with tarfile.open(origem) as t: t.extractall(tmp, filter="data")
            origem = pathlib.Path(tmp) / "Notas"
        itens, estudos, midias = (da_copia if (origem / "notas.db").exists() else das_paginas)(origem)
        for sub in ("itens", "midia"): (destino / sub).mkdir(parents=True)
        for i in itens: (destino / "itens" / f"{i['id']}.json").write_text(json.dumps(i, ensure_ascii=False), "utf-8")
        for nome, de in midias.items():
            if de and de.exists(): shutil.copyfile(de, destino / "midia" / nome)
            else: print(f"faltou o arquivo {nome}")
        (destino / "estudos.json").write_text(json.dumps(estudos, ensure_ascii=False), "utf-8")
    return len(itens), len(midias), len(estudos)

if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    print("itens: %d · áudios e imagens: %d · estudos: %d" % refazer(*sys.argv[1:]))
