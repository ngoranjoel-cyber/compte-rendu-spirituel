# Applique une mise à jour envoyée sous forme de fichier compressé (outils/maj/patch.b64).
# Chaque fichier est vérifié par son empreinte avant et après : s'il y a la moindre différence, rien n'est modifié.
import base64, gzip, json, re, hashlib, os, sys

P = json.loads(gzip.decompress(base64.b64decode(open("outils/maj/patch.b64").read())))

def morceaux(t):
    return re.split(r"(?<=\n)|(?<=\],)", t)

def empreinte(t):
    return hashlib.sha256(t.encode()).hexdigest()[:16]

nouveaux = {}
for f, p in P.items():
    if "full" in p:
        b = p["full"]
    else:
        a = open(f, encoding="utf8", newline="").read()
        if empreinte(a) != p["base"]:
            sys.exit("Fichier différent de celui attendu : " + f)
        t = morceaux(a)
        for i1, i2, texte in reversed(p["ops"]):
            t[i1:i2] = [texte]
        b = "".join(t)
    if empreinte(b) != p["sha"]:
        sys.exit("Résultat incorrect : " + f)
    nouveaux[f] = b

for f, b in nouveaux.items():
    os.makedirs(os.path.dirname(f) or ".", exist_ok=True)
    open(f, "w", encoding="utf8", newline="").write(b)
    print("mis à jour :", f)
# Les dictionnaires de langue (web/langue-*.js) sont reconstruits à partir de i18n/*.txt :
# une mise à jour n'a donc pas besoin de les contenir.
if os.path.exists("outils/construire-langues.js"):
    import subprocess
    if subprocess.run(["node", "outils/construire-langues.js"]).returncode:
        sys.exit("Les traductions (i18n/*.txt) ont un problème : rien n'est enregistré.")
os.remove("outils/maj/patch.b64")
