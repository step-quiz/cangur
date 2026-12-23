"""El full de respostes del Cangur, dibuixat a 300 ppp amb les mides dels documents oficials.

  eso    2023-2026, de 1r a 4t d'ESO: 4 nivells, número de 3 xifres i models A i B
  bat    2026, batxillerat i cicles: 2 nivells i els models més a la dreta
  c2016  2016: 6 nivells, 4 models i caselles més petites

full(nom) torna un dict: im (grisos), cas = [(x, y, mitja cara, camp, opció)], niv i mod (quants
nivells i quants models té). El camp d'una resposta és el número de la pregunta, de 0 a 29.
"""

import numpy as np
from PIL import Image, ImageDraw, ImageFont

MM = 300 / 25.4  # píxels per mil·límetre
AMPLE, ALT = 2480, 3508
LLETRA = "/usr/share/fonts/truetype/liberation/LiberationSans%s.ttf"
CENTRES = [
    "Institut Escola del Cangur",
    "Institut del Bosc",
    "Escola de les Caselles",
    "Institut de la Quadrícula",
]
ESO = ["1 ESO", "2 ESO", "3 ESO", "4 ESO"]

# Posicions en mm. nivell: x, y del primer, pas, costat. num: x de centenes, desenes i unitats, y del 0, pas.
# model: x de cada un, y, costat. preg: x de la primera casella, pas entre blocs, pas entre opcions, costat.
MODERN = dict(
    nivell=(142.0, 50.3, 7.57, 3.0),
    num=(166.7, 174.4, 183.0, 51.4, 4.616),
    model=([90.8, 135.4], 111.0, 4.1),
    noms=["MODEL A", "MODEL B"],
    preg=(25.95, 64.35, 10.36, 4.03),
    nivells=ESO,
)
FULLS = {
    "eso": MODERN,
    "bat": {
        **MODERN,
        "nivells": ["1 BAT I CFGM", "2 BAT I CFGS"],
        "model": ([102.5, 147.8], 111.0, 4.1),
    },
    "c2016": dict(
        nivell=(150.4, 53.9, 6.51, 2.62),
        num=(168.9, 176.6, 185.4, 50.4, 4.59),
        model=([40.6, 85.4, 130.2, 175.0], 111.1, 2.9),
        noms=["PAB", "PBC", "PCD", "PDE"],
        preg=(27.6, 64.1, 10.38, 3.03),
        nivells=ESO + ["1 BAT", "2 BAT"],
    ),
}
Y_PREG, PAS_PREG = 147.0, 11.8  # primera fila de preguntes i distància entre files
LINIA = 4  # gruix del marc de les caselles, en píxels


class Paper:
    """Un ImageDraw que parla en mil·límetres i apunta on hi ha cada casella."""

    def __init__(self):
        self.im = Image.new("L", (AMPLE, ALT), 255)
        self.d = ImageDraw.Draw(self.im)
        self.cas = []

    def text(self, x, y, s, mm, negreta=False, ancora="lm", estret=False, color=0):
        nom = ("Narrow" if estret else "") + ("-Bold" if negreta else "-Regular")
        lletra = ImageFont.truetype(LLETRA % nom, max(6, int(mm * MM * 1.35)))
        self.d.text((x * MM, y * MM), s, font=lletra, fill=color, anchor=ancora)

    def rect(self, x0, y0, x1, y1, vora=70, gruix=2, fons=None):
        caixa = (x0 * MM, y0 * MM, x1 * MM, y1 * MM)
        self.d.rectangle(caixa, outline=vora, width=gruix, fill=fons)

    def ple(self, x0, y0, x1, y1):
        self.d.rectangle((x0 * MM, y0 * MM, x1 * MM, y1 * MM), fill=0)

    def linia(self, x0, y0, x1, y1, color, gruix):
        self.d.line((x0 * MM, y0 * MM, x1 * MM, y1 * MM), fill=color, width=gruix)

    def barres(self, r, x0, y0, x1, y1, dretes=True):
        x0, y0, x1, y1 = x0 * MM, y0 * MM, x1 * MM, y1 * MM
        a = x0 if dretes else y0
        while a < (x1 if dretes else y1):
            g = r.choice([2, 3, 4, 6])
            barra = (a, y0, a + g - 1, y1) if dretes else (x0, a, x1, a + g - 1)
            self.d.rectangle(barra, fill=0)
            a += g + r.choice([2, 3, 4, 6])

    def casella(self, x, y, costat, camp, opcio):  # costat: de centre a centre de la línia
        X, Y, h = round(x * MM * 2) / 2, round(y * MM * 2) / 2, costat * MM / 2
        for e, color in ((h + LINIA / 2, 0), (h - LINIA / 2, 255)):
            self.d.rectangle((round(X - e), round(Y - e), round(X + e), round(Y + e)), fill=color)
        self.cas.append((X, Y, h, camp, opcio))


def full(nom, llavor=0, ombra=None, model_dret=False):
    """model_dret: les caselles de model del full d'ESO, on són al de batxillerat."""
    r = np.random.default_rng(llavor)
    p, m, vell = Paper(), FULLS[nom], nom == "c2016"
    ombra = (r.random() < 0.35) if ombra is None else ombra
    capcalera(p, r, vell)
    identificacio(p, r, m, vell, model_dret and nom == "eso")
    respostes(p, m, vell, ombra)
    p.barres(r, 132, 273, 162, 278)
    p.rect(170, 272.5, 187, 281, 0, 6)
    for _ in range(9):
        x, y = r.uniform(171, 184), r.uniform(273.5, 279)
        p.ple(x, y, x + 2, y + 1.6)
    return dict(
        im=np.array(p.im), cas=p.cas, nom=nom, niv=len(m["nivells"]), mod=len(m["model"][0])
    )


def capcalera(p, r, vell):
    for x, y in ((14, 16), (196, 16), (14, 277), (196, 277)):
        p.ple(x - 3.3, y - 3.3, x + 3.3, y + 3.3)
    p.d.ellipse((27 * MM, 11 * MM, 41 * MM, 28 * MM), outline=90, width=5)
    p.linia(24, 30, 48, 12, 60, 6)
    p.text(48, 14, "PROVA", 4.6, True, estret=True)
    p.text(48, 20, "CANGUR", 4.6, True, estret=True)
    p.text(48, 26, str(2016 if vell else r.integers(2023, 2028)), 4.6, True, estret=True)
    p.text(70, 13.5, "FULL DE RESPOSTES", 4.2, True)
    p.text(70, 22.5, "Centre:", 3.1)
    p.text(88, 21.8, r.choice(CENTRES), 4.0)
    p.linia(85, 24.5, 185, 24.5, 140, 2)
    p.text(70, 32, "Nom i Cognoms:", 3.1)
    p.linia(102, 34, 185, 34, 140, 2)


def identificacio(p, r, m, vell, model_dret):
    p.rect(7, 40, 204.5, 98 if vell else 97.5)
    p.text(28, 45, "CODI DE CENTRE", 3.2, True)
    p.rect(16.7, 49, 84.5, 60.5, 0, 4)
    p.text(50, 55, str(r.integers(8000000, 43999999)), 4.6, ancora="mm")
    p.barres(r, 14.5, 75.5, 108, 90)
    p.text(137 if vell else 140, 45, "NIVELL", 3.3, True, "mm")
    p.text(178, 45, "NÚMERO", 3.3, True, "mm")
    if vell:
        p.barres(r, 203.5, 56, 207.5, 85, False)

    x, y, pas, costat = m["nivell"]
    for i, s in enumerate(m["nivells"]):
        p.text(x - 2.6, y + pas * i, s, 2.7, ancora="rm", estret=True)
        p.casella(x, y + pas * i, costat, "nivell", i)

    xc, xd, xu, y, pas = m["num"]
    for x, s in ((xc, "centenes"), (xd, "desenes"), (xu, "unitats")):
        p.text(x - 0.5, y - 3.2, s, 1.4, ancora="mm", estret=True)
    for i in (1, 2):
        p.text(xc - 3.6, y + pas * i, str(i), 2.7, ancora="mm")
        p.casella(xc, y + pas * i, costat, "centenes", i - 1)
    for i in range(10):
        for x, camp in ((xd, "desenes"), (xu, "unitats")):
            p.text(x - 2.9, y + pas * i, str(i), 2.7, ancora="mm")
            p.casella(x, y + pas * i, costat, camp, i)

    p.rect(7, 100.5, 204.5, 118)
    p.text(12, 104.3, "Model de la prova (posa una X a l’opció adequada)", 2.8)
    xs, y, costat = FULLS["bat"]["model"] if model_dret else m["model"]
    for i, x in enumerate(xs):
        p.text(x - 3.2, y, m["noms"][i], 2.9, ancora="rm", estret=True)
        p.casella(x, y, costat, "model", i)


def respostes(p, m, vell, ombra):
    p.rect(7, 121, 204.5, 262)
    avis = "( Marca amb una X la resposta correcta. Si has de corregir, segueix les instruccions )"
    p.text(12.5, 127, "RESPOSTES  " + avis, 2.7)
    x, pas_bloc, pas, costat = m["preg"]
    for b in range(3):
        xs = [x + pas_bloc * b + pas * o for o in range(5)]
        x0, x1 = xs[0] - 15, xs[4] + 3.6
        p.ple(x0 + 5, 130.5, x1 - 4, 135.3)
        titol = "PREGUNTES DE %d PUNTS" % (3 + b)
        p.text((x0 + x1) / 2, 133, titol, 2.7, True, "mm", color=255)
        for i in range(10):
            y = Y_PREG + PAS_PREG * i
            dx = 0.35 if vell and (b, i) == (2, 1) else 0  # al full de 2016 la 22 va una mica moguda
            fons = 236 if ombra and i % 2 else 255
            p.rect(x0, y - PAS_PREG / 2, x1, y + PAS_PREG / 2, 0, 3, fons)
            p.text(x0 + 4, y, "%02d" % (10 * b + i + 1), 3.2, ancora="mm", estret=True)
            for o in range(5):
                p.text(xs[o] - 4.1 + dx, y, "ABCDE"[o], 3.3, ancora="mm")
                p.casella(xs[o] + dx, y, costat, 10 * b + i, o)
        p.linia(x0 + 8.3, Y_PREG - PAS_PREG / 2, x0 + 8.3, Y_PREG + 9.5 * PAS_PREG, 0, 3)


if __name__ == "__main__":  # python3 full_cangur.py carpeta → un PNG en blanc de cada full
    import sys

    for nom in FULLS:
        Image.fromarray(full(nom, 1)["im"]).save("%s/%s.png" % (sys.argv[1], nom))
