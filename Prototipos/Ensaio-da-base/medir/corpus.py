"""Junta frases reais em português que já estão nesta máquina (traduções e manuais do sistema) para o teste da busca.
Não lê nada pessoal. Saída: uma frase por linha, com a origem antes do tabulador."""
import gettext, glob, html, os, re, sys

saida = sys.argv[1]
vistas, linhas = set(), []

def guardar(origem, texto):
    texto = html.unescape(re.sub(r"<[^>]+>", " ", texto))
    texto = re.sub(r"%\d+|%[a-z]|\{[^}]*\}|&(?=\w)|[_\\]", "", texto)
    for frase in re.split(r"(?<=[.!?:;])\s+|\n+", texto):
        frase = re.sub(r"\s+", " ", frase).strip()
        palavras = frase.split(" ")
        if not 5 <= len(palavras) <= 60 or frase in vistas:
            continue
        if not re.search(r"\b(de|que|para|com|não|uma?|do|da|os?|as?|em)\b", frase):
            continue
        vistas.add(frase)
        linhas.append(f"{origem}\t{frase}")

for caminho in sorted(glob.glob("/usr/share/locale/pt_BR/LC_MESSAGES/*.mo")):
    try:
        with open(caminho, "rb") as f:
            catalogo = gettext.GNUTranslations(f)._catalog
    except Exception:
        continue
    for chave, valor in catalogo.items():
        if chave and isinstance(valor, str):
            guardar(os.path.basename(caminho)[:-3], valor)
for caminho in sorted(glob.glob("/usr/share/doc/HTML/pt_BR/*/*.docbook")):
    with open(caminho, encoding="utf8", errors="ignore") as f:
        texto = re.sub(r"<!--.*?-->|<!DOCTYPE.*?\]>", " ", f.read(), flags=re.S)
    guardar("manual-" + os.path.basename(os.path.dirname(caminho)), re.sub(r"</(para|title|term|entry)>", "\n", texto).replace("\n", " \n") if False else re.sub(r"\s*\n\s*", " ", re.sub(r"</(para|title|term|entry)>", " \u2029", texto)).replace("\u2029", "\n"))
with open(saida, "w", encoding="utf8") as f:
    f.write("\n".join(linhas))
palavras = sum(l.count(" ") + 1 for l in linhas)
print(f"{len(linhas)} frases, {palavras} palavras, {len({l.split(chr(9))[0] for l in linhas})} origens")
