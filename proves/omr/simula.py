"""Grups d'alumnes que omplen el full del Cangur, amb la veritat al costat.

Un grup és el que porta un centre: el mateix full, codis seguits a partir del 101, un nivell o uns quants
i, de vegades, el nivell ja marcat abans de fer les còpies.

    g = grup("eso", llavor, 25)
    im, v = pagina(g, i, "gris", llavor * 1000 + i)

v és la veritat: nivell i model (índexs), codi, resp (30 índexs d'opció; -1 en blanc, -2 no vàlida),
marques (índex de casella → "x", "tic", "ratlla", "mes" o "plena"), mode ("gris", "1 bit" o "foto") i A
(vegeu escaner.py). nivell, codi i model són None si l'alumne no els ha marcat o n'ha marcat més d'un.
"""

import cv2
import numpy as np

import ma
from escaner import escaneja, fotografia
from full_cangur import full

NIVELLS = {
    4: ["1ESO", "2ESO", "3ESO", "4ESO"],
    2: ["1BAT", "2BAT"],
    6: ["1ESO", "2ESO", "3ESO", "4ESO", "1BAT", "2BAT"],
}


def grup(nom, llavor, n):
    r = np.random.default_rng(llavor * 7 + 1)
    f = full(nom, llavor, model_dret=r.random() < 0.5)
    un_nivell = r.random() < 0.7
    nivell = np.full(n, r.integers(f["niv"])) if un_nivell else np.sort(r.integers(0, f["niv"], n))
    codi = np.zeros(n, int)
    for k in range(f["niv"]):  # codis seguits, amb algun forat
        seus = np.flatnonzero(nivell == k)
        codi[seus] = 101 + np.arange(len(seus)) + (r.random(len(seus)) < 0.06).cumsum()
    if r.random() < 0.5:
        i = r.permutation(n)
        nivell, codi = nivell[i], codi[i]
    tots_a = r.random() < 0.2
    return dict(
        llavor=llavor,
        full=f,
        nivell=nivell,
        codi=codi,
        model=np.zeros(n, int) if tots_a else np.arange(n) % min(2, f["mod"]),
        marcat=un_nivell and r.random() < 0.3,  # el centre ha marcat el nivell abans de fer còpies
    )


class Alumne:
    """Un alumne amb un full a les mans."""

    def __init__(self, r, f):
        self.r, self.f = r, f
        self.paper = f["im"].copy()
        self.pols = ma.pols(r)
        self.casella = {(c[3], c[4]): b for b, c in enumerate(f["cas"])}
        self.marques = {}

    def _pinta(self, b, pols, r, dibuixa):
        x, y, H = self.f["cas"][b][:3]
        ma.pinta(self.paper, r, pols, x, y, lambda m: dibuixa(m, r, pols, H))

    def marca(self, b, fantasma=None):
        """fantasma: el pols d'una marca que es veu però no compta (un esborrat)."""
        tipus = "x"
        if self.pols["variat"]:
            tipus = str(self.r.choice(["x", "tic", "ratlla", "mes"], p=[0.4, 0.35, 0.15, 0.1]))
        dibuixa = lambda m, r, s, H: ma.marca(m, r, s, H, tipus)
        self._pinta(b, fantasma or self.pols, self.r, dibuixa)
        if not fantasma:
            self.marques[b] = tipus

    def ennegreix(self, b):
        self._pinta(b, self.pols, self.r, ma.ennegreix)
        self.marques[b] = "plena"

    def ja_marcada(self, b, llavor):
        """La marca que hi ha posat el centre: la mateixa a tots els fulls."""
        r = np.random.default_rng(llavor)
        pols = {**ma.pols(r), "foscor": 0.9, "variat": False}
        x = r.random() < 0.6
        self._pinta(b, pols, r, ma.marca if x else ma.ennegreix)
        self.marques[b] = "x" if x else "plena"

    def identifica(self, g, i, amb_plenes):
        r, posa = self.r, self.ennegreix if amb_plenes else self.marca
        v = dict(nivell=int(g["nivell"][i]), codi=int(g["codi"][i]), model=int(g["model"][i]))
        camps = [
            ("nivell", "nivell", v["nivell"]),
            ("codi", "centenes", v["codi"] // 100 - 1),
            ("codi", "desenes", v["codi"] // 10 % 10),
            ("codi", "unitats", v["codi"] % 10),
            ("model", "model", v["model"]),
        ]
        if g["marcat"]:
            self.ja_marcada(self.casella["nivell", v["nivell"]], g["llavor"] + 5)
            camps = camps[1:]
        for que, camp, o in camps:
            u, n = r.random(), sum(c[3] == camp for c in self.f["cas"])
            if u < 0.012:  # se n'ha oblidat
                v[que] = None
                continue
            posa(self.casella[camp, o])
            if u < 0.018:  # dues marques
                posa(self.casella[camp, (o + 1) % n])
                v[que] = None
            elif u < 0.034 and not amb_plenes:  # una altra d'anul·lada
                altra = (o + 1 + r.integers(n - 1)) % n if n > 2 else 1 - o
                self.ennegreix(self.casella[camp, altra])
        return v

    def respon(self, en_blanc, estres):
        """30 respostes. estres: moltes més correccions i dobles marques, per entrenar el classificador."""
        r, resp = self.r, []
        for q in range(30):
            u, ordre = r.random(), r.permutation(5)
            b = [self.casella[q, int(o)] for o in ordre]
            if u < en_blanc * (1.5 if q >= 20 else 0.8):
                resp.append(-1)
            else:
                if estres:
                    u = r.choice([0.5, 0.96, 0.981, 0.985, 0.995], p=[0.45, 0.32, 0.07, 0.12, 0.04])
                else:
                    u = r.random()
                if 0.945 <= u < 0.983:  # n'anul·la una o dues i en marca una altra
                    self.ennegreix(b[1])
                    if u >= 0.98:
                        self.ennegreix(b[2])
                if 0.983 <= u < 0.990:  # l'anul·la i no en marca cap més
                    self.ennegreix(b[0])
                    resp.append(-1)
                else:
                    self.marca(b[0])
                    if u >= 0.990:  # dues marques
                        self.marca(b[1])
                    resp.append(-2 if u >= 0.990 else int(ordre[0]))
            for j in range(1, 5):
                if r.random() < 0.004:  # una marca mal esborrada
                    foscor = r.uniform(0.06, 0.17)
                    if resp[-1] != ordre[j]:
                        self.marca(b[j], {**self.pols, "foscor": foscor})
        return resp

    def signa(self):
        r = self.r
        w, k, y = r.uniform(300, 700), 30, 300
        x = np.linspace(0, w, k) + r.normal(0, w / k, k)
        t = np.stack([x, np.cumsum(r.normal(0, 12, k)) * 0.3 + r.normal(0, 13, k)], 1) + [1215, 375]
        franja = self.paper[y : y + 150]
        m = np.zeros_like(franja)
        gruix = max(2, int(self.pols["gruix"] * 0.8))
        punts = np.round((t - [0, y]) * 16).astype(np.int32)
        cv2.polylines(m, [punts], False, 255, gruix, cv2.LINE_AA, 4)
        franja[:] = (franja * (1 - m / 255.0 * self.pols["foscor"])).astype(np.uint8)


def pagina(g, i, mode, llavor, estres=False):
    """mode: "gris" (escàner normal), "dur" (escàner dolent), "bit" (en blanc i negre pur) o "foto"."""
    r = np.random.default_rng(llavor)
    a = Alumne(r, g["full"])
    amb_plenes = r.random() < 0.08  # omple les caselles de la identificació en lloc de fer-hi una X
    en_blanc = np.clip(r.normal(0.2, 0.16), 0, 0.7)
    v = a.identifica(g, i, amb_plenes)
    v["resp"] = a.respon(en_blanc, estres)
    if r.random() < 0.7:
        a.signa()
    if mode == "foto":
        im, dades = fotografia(r, a.paper)
    else:
        im, dades = escaneja(r, a.paper, 1.8 if mode == "dur" else 1.0, mode == "bit")
    v.update(marques=a.marques, variat=a.pols["variat"], mode=dades["mode"], A=dades["A"].tolist())
    return im, v
