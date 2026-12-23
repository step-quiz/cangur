// ═══════════════════════════════════════════════════════════════════════
// sessio.js — Una lectura sencera, de la primera pàgina a l'última.
//
// 1. mira() una mostra de pàgines repartides per tot el document;
// 2. apren() en dedueix el full de respostes i la tinta que hi ha impresa.
//    Si hi ha fulls d'ESO i de batxillerat barrejats, en fa una forma per a cada un;
// 3. llegeix() cada pàgina i n'oblida la imatge: la memòria no creix amb el nombre d'alumnes.
//    Si surt una pàgina d'un full que no era a la mostra (altra: true), es torna a començar
//    pel punt 1 només amb aquestes pàgines: vegeu aprenMes().
//
// El fan servir el worker del web i les proves de proves/omr, amb el mateix codi.
// ═══════════════════════════════════════════════════════════════════════
import { Lector, tancaForma } from './lector.js';
import {
  MINIM,
  prepara,
  aprenCangur,
  confirma,
  campsDe,
  estranya,
  grups,
  resultat,
} from './cangur.js';

export const AMPLE = 1190; // amplada de les imatges redreçades que s'ensenyen: 2 píxels per punt

export const MOSTRA = 30; // pàgines que es miren per deduir el full
const AMB_CASELLES = 30; // amb menys quadrats, una pàgina no és cap full de respostes

/** Pàgines repartides per un document de n. De cada tram no s'agafa sempre la mateixa posició: en un escaneig a
    doble cara, amb un pas parell, totes serien dorsos en blanc. */
export function mostra(n, quantes = MOSTRA) {
  const k = Math.min(n, quantes);
  const lloc = (i) => i + ((0.5 + i * 0.618034) % 1);
  return [...new Set(Array.from({ length: k }, (_, i) => Math.floor((lloc(i) * n) / k)))];
}

/** Tria la mostra. mira(i) mira la pàgina i torna quants quadrats hi ha trobat. Per cada pàgina sense caselles
    se'n mira una altra, i així en un document amb els dorsos també se n'aprèn de prou fulls. */
export async function miraMostra(n, mira, quantes = MOSTRA) {
  const mirades = new Set();
  let bones = 0;
  for (let volta = 0; volta < 4 && bones < quantes; volta++) {
    const queden = [...Array(n).keys()].filter((i) => !mirades.has(i));
    for (const k of mostra(queden.length, quantes - bones)) {
      mirades.add(queden[k]);
      if ((await mira(queden[k])) >= AMB_CASELLES) bones++;
    }
  }
}

export class Sessio {
  static async crea(wasm) {
    const s = new Sessio();
    s.modul = await WebAssembly.compile(wasm);
    s.L = await s._lector();
    s.vistes = new Map();
    s.formes = [];
    return s;
  }
  async _lector() {
    const L = await Lector.crea(this.modul);
    L.regla({ encercla: false });
    return L;
  }
  _mira(d, w, h) {
    this.L.posa(d, w, h);
    return prepara(this.L.mira(MINIM));
  }
  /** Primer cop d'ull a una pàgina de la mostra (grisos o RGBA). Torna quants quadrats hi ha trobat. */
  mira(id, d, w, h) {
    const p = this._mira(d, w, h);
    this.vistes.set(id, { p, w, h, d: this.L.grisos() });
    return p.sq.length;
  }
  /** Dedueix el full, o els fulls, de les pàgines mirades. Torna { error } o { formes: [descripció] }. */
  async apren() {
    const e = await this._apren([...this.vistes.values()], true);
    return this.formes.length ? { formes: this.descriu() } : { error: e };
  }
  /** Mides, caselles i files de cada full après. */
  descriu() {
    return this.formes.map(descriu);
  }
  /** Segona ronda, amb pàgines que no eren com les de la mostra. Torna quants fulls nous ha après. */
  async aprenMes() {
    const n = this.formes.length;
    await this._apren([...this.vistes.values()], true);
    this.formes = this.formes.filter(
      (f, i) => i < n || !this.formes.slice(0, i).some((g) => iguals(f.F, g.F)),
    );
    return this.formes.length - n;
  }
  /** Aprèn un full de les pàgines V i l'afegeix a formes. Torna null, o per què no ha pogut. */
  async _apren(V, separa) {
    const { F, error } = aprenCangur(V.map((v) => v.p));
    if (!F) return error;
    const L = await this._lector();
    const llegeixles = () =>
      V.map((v) => {
        L.posa(v.d, v.w, v.h);
        const l = L.llegeix(F, v.p);
        if (l.estat !== 'ok') l.marcs = null;
        return l;
      });
    let lects = llegeixles();
    if (separa) {
      const G = grups(F, lects);
      if (G.length > 1) {
        let e = null;
        for (const g of G) {
          const meves = g.map((i) => V[i]);
          e = (await this._apren(meves, false)) || e;
        }
        return e;
      }
    }
    const bones = () => lects.filter((l) => l.marcs);
    if (!bones().length) return 'He trobat com és el full, però cap pàgina no hi encaixa prou bé.';
    if (confirma(F, bones())) lects = llegeixles(); // alguna casella ha canviat de lloc: es torna a mirar
    const B = bones();
    const marcs = B.map((l) => l.marcs);
    tancaForma(F, marcs);
    for (const l of B) L.compacta(F, l);
    L.aprenTinta(F, B);
    this.formes.push({ L, F, K: campsDe(F) });
    return null;
  }
  /** Llegeix una pàgina. Si era de la mostra no cal tornar a donar la imatge. im: la pàgina redreçada, en grisos. */
  llegeix(id, d, w, h, ambImatge = true) {
    const v = this.vistes.get(id);
    this.vistes.delete(id);
    const p = d ? this._mira(d, w, h) : v.p,
      q = d ? { d: this.L.grisos(), w, h } : v;
    let m = null,
      estat = 'altre';
    for (const [forma, { L, F }] of this.formes.entries()) {
      L.posa(q.d, q.w, q.h);
      const l = L.llegeix(F, p);
      if (!l.tinta) {
        if (l.estat === 'blanc') estat = 'blanc';
        continue;
      }
      const e = estranya(F, l, p);
      if (!m || e.punts > m.e.punts) m = { forma, l, e };
    }
    if (!m) return { estat };
    const { L, F, K } = this.formes[m.forma],
      { l, e } = m;
    const im = ambImatge ? L.pagina(F, AMPLE) : null;
    L.decideix(F, l);
    const r = resultat(F, K, l),
      altra = e.falten >= 2 || e.sobren > 0;
    if (altra) for (const k of ['nivell', 'model']) r.dubtes[k] ||= 'full diferent';
    return {
      estat: Lector.fiable(F, l) && l.estat === 'ok' ? 'ok' : 'dubtos',
      forma: m.forma,
      altra,
      bit1: l.bit1,
      im,
      ...r,
      encaix: {
        cor: l.cor,
        part: l.part,
        marge: l.marge,
        residu: l.residu,
        falten: e.falten,
        sobren: e.sobren,
      },
    };
  }
}
const descriu = ({ F, K }) => ({
  W: F.W,
  H: F.H,
  falta: K.falta,
  caselles: F.caselles.map((c) => [c.x, c.y, (c.h ?? 1) * 5.42]),
  files: F.files.map((f) => ({ ini: f.ini, n: f.n, camp: f.camp || null })),
});
const iguals = (a, b) =>
  a.caselles.length === b.caselles.length &&
  a.caselles.every(
    (c, i) =>
      c.camp === b.caselles[i].camp &&
      Math.hypot(
        c.x - b.caselles[i].x - a.caselles[0].x + b.caselles[0].x,
        c.y - b.caselles[i].y - a.caselles[0].y + b.caselles[0].y,
      ) < 5,
  );
