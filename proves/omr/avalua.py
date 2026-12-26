"""Mesura el lector amb fulls simulats: què demana revisar i en què s'equivoca sense avisar.

    python3 avalua.py                        repàs ràpid (uns 2 minuts)
    python3 avalua.py --tot                  la mesura sencera que hi ha a js/omr/README.md (un quart)
    python3 avalua.py eso gris 4 25 [100]    un sol cas: full, mode, grups, fulls per grup i llavor

Fulls: eso, bat, c2016 i barrejat (ESO i batxillerat al mateix document, amb dues pàgines estranyes).
Modes: gris (escàner normal), dur (escàner dolent), bit (en blanc i negre pur) i foto.
Columnes: «importants» són els dubtes que el lector consulta sempre, i «lleus», els que només ensenya si el professor vol.
Un «error» és una resposta mal llegida que no és entre els importants. No es busca la perfecció: l'objectiu és preguntar al
voltant d'un 1 % de respostes importants i un 1 % de lleus, amb menys de 5 errors per cada 10.000.
Cal node, numpy, opencv-python i pillow.
"""

import json
import multiprocessing as mp
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np

from simula import NIVELLS, grup, pagina

AQUI = Path(__file__).parent
RAM = "/dev/shm" if os.path.isdir("/dev/shm") else None
LLEU = 512  # bit dels dubtes poc importants, com a comu/omr/motius.js
LLARG = 2340  # com a comu/omr/pagines.js
RAPID = [
    ("eso", "gris", 2, 25),
    ("bat", "gris", 1, 25),
    ("eso", "dur", 1, 25),
    ("bat", "bit", 1, 25),
    ("eso", "foto", 1, 25),
    ("bat", "foto", 1, 25),
    ("barrejat", "gris", 2, 14),
    ("eso", "gris", 8, 1),
]
TOT = [
    ("eso", "gris", 12, 25),
    ("bat", "gris", 8, 25),
    ("eso", "dur", 6, 25),
    ("bat", "dur", 6, 25),
    ("eso", "bit", 6, 25),
    ("bat", "bit", 6, 25),
    ("eso", "foto", 6, 25),
    ("bat", "foto", 4, 25),
    ("c2016", "gris", 4, 25),
    ("barrejat", "gris", 8, 14),
    ("eso", "gris", 40, 1),
    ("bat", "gris", 30, 1),
]


def al_navegador(im, mode):
    """La pàgina tal com arriba al lector: un PDF es dibuixa sempre amb el costat llarg de LLARG píxels."""
    k = LLARG / max(im.shape)
    if k == 1 or (k > 1 and mode == "foto"):
        return im
    mida = round(im.shape[1] * k), round(im.shape[0] * k)
    return cv2.resize(im, mida, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)


def llegeix(imatges, feats=False):
    with tempfile.TemporaryDirectory(dir=RAM) as d:
        for i, im in enumerate(imatges):
            cap = b"P5\n%d %d\n255\n" % (im.shape[1], im.shape[0])
            Path(d, "%d.pgm" % i).write_bytes(cap + im.tobytes())
        ordre = ["node", str(AQUI / "llegeix.mjs"), d, str(len(imatges))]
        q = subprocess.run(
            ordre, capture_output=True, text=True, env={**os.environ, "FEATS": "1" if feats else ""}
        )
    return json.loads(q.stdout) if q.returncode == 0 else dict(error=q.stderr[-400:])


def simula(nom, mode, llavor, n, estres=False):
    """Torna (imatges, veritats). La veritat d'una pàgina que no és cap full és None."""
    noms = ["eso", "bat"] if nom == "barrejat" else [nom]
    P = []
    for k, x in enumerate(noms):
        g = grup(x, llavor, n)
        for i in range(n):
            im, v = pagina(g, i, mode, llavor * 1000 + 500 * k + i, estres)
            v["nivells"], v["cas"] = NIVELLS[g["full"]["niv"]], [c[3:] for c in g["full"]["cas"]]
            P.append((al_navegador(im, mode), v))
    if nom == "barrejat":
        res = np.full((2339, 1653), 246, np.uint8)
        P[5:5] = [(res, None)]
        P[20:20] = [(res, None)]
        if llavor % 2:
            P = [P[i] for i in np.random.default_rng(llavor).permutation(len(P))]
    return [p[0] for p in P], [p[1] for p in P]


def mesura(cas):
    """Un grup: el simula, el llegeix i el compara. Torna els comptes i la llista d'errors."""
    cv2.setNumThreads(1)
    nom, mode, llavor, n = cas
    imatges, V = simula(nom, mode, llavor, n)
    o = llegeix(imatges)
    c = dict.fromkeys("fulls perduts resp rev lleu err id idrev iderr".split(), 0)
    mal = []
    if "error" in o:
        c["fulls"] = c["perduts"] = sum(v is not None for v in V)
        return cas, c, 0, ["grup %d: %s" % (llavor, o["error"])]
    for i, (v, p) in enumerate(zip(V, o["pagines"])):
        on = "llavor %d, pàgina %d" % (llavor, i)
        if v is None:
            if p["estat"] == "ok":
                mal.append(on + ": ha llegit una pàgina que no és cap full")
            continue
        c["fulls"] += 1
        if p["estat"] != "ok":
            c["perduts"] += 1
            continue
        bon = ["?_"[x + 2] if x < 0 else "ABCDE"[x] for x in v["resp"]]
        for q, (a, b, m) in enumerate(zip(p["respostes"], bon, p["motius"])):
            c["resp"] += 1
            important = m > 0 and not m & LLEU
            c["rev"] += important
            c["lleu"] += m & LLEU > 0
            if a != b and not important:
                c["err"] += 1
                com = " (dubte lleu)" if m else ""
                mal.append("%s, pregunta %d: hi diu %s i ha llegit %s%s" % (on, q + 1, b, a, com))
        bon = dict(
            nivell=None if v["nivell"] is None else v["nivells"][v["nivell"]],
            codi=None if v["codi"] is None else str(v["codi"]),
            model=None if v["model"] is None else "ABCD"[v["model"]],
        )
        for camp, b in bon.items():
            dubte = p[camp] is None or p["dubtes"][camp]
            c["id"] += 1
            c["idrev"] += bool(dubte)
            if p[camp] != b and not dubte:
                c["iderr"] += 1
                mal.append("%s, %s: hi diu %s i ha llegit %s" % (on, camp, b, p[camp]))
    return cas, c, o["ms"], mal


def main(casos):
    print(
        "%-19s %6s %7s %9s %10s %7s %7s %9s %7s"
        % (
            "",
            "fulls",
            "perduts",
            "respostes",
            "importants",
            "lleus",
            "errors",
            "id. mirar",
            "errors",
        )
    )
    total, errors = {}, 0
    with mp.Pool() as P:
        for nom, mode, G, n, llavor in casos:
            R = P.map(mesura, [(nom, mode, llavor + g, n) for g in range(G)], chunksize=1)
            c = {k: sum(r[1][k] for r in R) for k in R[0][1]}
            for k in c:
                total[k] = total.get(k, 0) + c[k]
            fila("%s %s%s" % (nom, mode, " d'un en un" if n == 1 else ""), c)
            for r in R:
                errors += len(r[3])
                for x in r[3]:
                    print("    " + x)
    fila("TOTAL", total)
    return errors / max(1, total["resp"])


def fila(nom, c):
    pc = lambda a, b: "%.2f %%" % (100 * a / max(1, b))
    print(
        "%-21s %4d %7d %9d %10s %7s %7d %9s %7d"
        % (
            nom,
            c["fulls"],
            c["perduts"],
            c["resp"],
            pc(c["rev"], c["resp"]),
            pc(c["lleu"], c["resp"]),
            c["err"],
            pc(c["idrev"], c["id"]),
            c["iderr"],
        ),
        flush=True,
    )


if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] != "--tot":
        casos = [(a[0], a[1], int(a[2]), int(a[3]), int(a[4]) if len(a) > 4 else 100)]
    else:
        casos = [(*c, 1000 * (i + 201)) for i, c in enumerate(TOT if a else RAPID)]
    sys.exit(main(casos) > 5e-4)
