"""Derruba o programa de verdade (kill -9) em momentos sorteados, enquanto ele salva, copia e publica páginas ao mesmo tempo.

uso: python3 queda.py [segundos] [ao mesmo tempo]
"""
import collections, http.client, multiprocessing, pathlib, random, shutil, sys, tempfile, threading, time
from roteiro import CACHE, Roteiro, Servidor, conferir, ler_disco

def trabalhar(n, segundos):
    raiz = pathlib.Path(tempfile.mkdtemp(prefix="queda-", dir=CACHE)); tmp = tempfile.mkdtemp(prefix="notas-queda-", dir="/dev/shm")
    r, sorte, conta, problemas = Roteiro(n), random.Random(1000 + n), collections.Counter(), []; fim = time.time() + segundos; feita, copias = -1, set()
    try:
        while time.time() < fim and not problemas:
            s = Servidor(raiz); pedida = feita; parar = threading.Event()
            if feita < 0:
                assert s.pedir("PUT", "lote", r.primeira())[0] == 200; feita = pedida = 0
            def aoLado():
                o = s.outra_conexao()
                while not parar.is_set():
                    try:
                        if sorte.random() < .25: conta["cópias"] += o.pedir("POST", "copia", b"")[0] == 200
                        else: conta["edições"] += o.publicar() == 200
                    except (OSError, http.client.HTTPException): return # o programa caiu
                    except Exception as e: problemas.append(f"erro no teste: {e!r}"); return
                    time.sleep(.01)
            t = threading.Thread(target=aoLado); t.start()
            threading.Timer(sorte.uniform(.02, .45), s.p.kill).start()
            try:
                while True:
                    antes, lote = r.acao(); pedida = r.k
                    for nome, dados in antes.items():
                        if s.pedir("PUT", "midia/" + nome, dados)[0] != 200: problemas.append("áudio recusado")
                    if (x := s.pedir("PUT", "lote", lote)[0]) != 200: problemas.append(f"lote recusado: {x}"); break
                    feita = pedida; conta["ações salvas"] += 1
            except (OSError, http.client.HTTPException): conta["quedas durante um pedido"] += 1
            parar.set(); s.p.wait(); t.join(); s.p.stdout.close(); conta["quedas"] += 1
            disco = ler_disco(raiz); conta["quedas ao publicar páginas"] += any(x.startswith("edicao-nova/") for x in disco); conta["quedas ao copiar"] += any(x.startswith("copias/.") for x in disco)
            k, p = conferir(disco, tmp, r, feita, pedida, copias); problemas += p
            if k is not None: conta["salvas sem dar tempo de avisar"] += k - feita; feita = k; r.voltar(k)
            if len(copias) > 6: [f.unlink() for f in sorted((raiz / "copias").glob("Notas *"))[:-2]]
    finally: shutil.rmtree(raiz, True); shutil.rmtree(tmp, True)
    return conta, problemas

if __name__ == "__main__":
    segundos, juntos = int((sys.argv[1:] or [40])[0]), int((sys.argv[2:] or [6])[0])
    with multiprocessing.Pool(juntos) as p: res = p.starmap(trabalhar, [(n, segundos) for n in range(juntos)])
    total = sum((c for c, _ in res), collections.Counter()); problemas = [x for _, p in res for x in p]
    problemas += [f"o teste não chegou a cobrir: {k}" for k in ("edições", "cópias", "quedas ao publicar páginas", "quedas ao copiar", "quedas durante um pedido") if not total[k]]
    print(" · ".join(f"{k}: {v}" for k, v in total.items())); print("problemas:", collections.Counter(problemas) or "nenhum"); sys.exit(bool(problemas))
