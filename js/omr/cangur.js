// ═══════════════════════════════════════════════════════════════════════
// cangur.js — El full de respostes de la prova Cangur.
//
// 30 preguntes de 5 opcions, en 3 blocs de 10, i a dalt les caselles que
// identifiquen l'alumne: nivell, número de tres xifres i model de la prova.
// Les posicions no estan escrites enlloc: es dedueixen dels fulls escanejats,
// perquè el disseny canvia una mica cada any i a cada nivell.
//
//   prepara()     deixa al grup principal només les caselles de les preguntes;
//   aprenCangur() dedueix el full sencer, preguntes i identificació;
//   resultat()    passa la lectura d'una pàgina a dades: nivell, codi, model i respostes.
// ═══════════════════════════════════════════════════════════════════════
import { C, aplica, mediana, redreca, aprenForma } from './lector.js';

export const PREGUNTES = 30,
  OPCIONS = 5;
export const MINIM = 0.0062; // les caselles del número són més petites que les de les preguntes
/** Noms dels nivells segons quantes caselles hi ha al camp «Nivell». */
export const NIVELLS = {
  2: ['1BAT', '2BAT'],
  4: ['1ESO', '2ESO', '3ESO', '4ESO'],
  6: ['1ESO', '2ESO', '3ESO', '4ESO', '1BAT', '2BAT'],
};

/** Les files de preguntes tenen 15 caselles; les de la identificació, 4 com a molt. */
export function prepara(pag) {
  if (pag.g.length < 40) return pag;
  const R = redreca(pag, 0),
    q = pag.g.map((z) => aplica(R, z.x, z.y)),
    files = (e) => {
      // e = 1: files; e = 0: el full és apaïsat
      const o = q.map((p, i) => [p[e], i]).sort((a, b) => a[0] - b[0]),
        G = [[]];
      for (const [v, i] of o) {
        const g = G[G.length - 1];
        if (g.length && v - q[g[g.length - 1]][e] > 0.3 * C) G.push([i]);
        else g.push(i);
      }
      return G;
    };
  const a = files(1),
    b = files(0),
    llargues = (G) => G.filter((g) => g.length > 10).length,
    bons = (llargues(a) >= llargues(b) ? a : b).filter((g) => g.length >= 7).flat(); // una columna no passa mai de 10
  return bons.length >= 40 ? { ...pag, g: bons.map((i) => pag.g[i]) } : pag;
}

// Reticle regular en una dimensió: y = a + k·p. Compta quins valors hi cauen i castiga els forats.
function reticle(v, p0, p1, tol) {
  let m = null;
  if (v.length < 2) return null;
  for (let p = p0; p <= p1; p += (p1 - p0) / 160)
    for (const a of v) {
      let n = 0,
        e = 0;
      const K = new Set();
      for (const y of v) {
        const k = Math.round((y - a) / p),
          d = Math.abs(y - a - k * p);
        if (d < tol) {
          n++;
          e += d;
          K.add(k);
        }
      }
      const k0 = Math.min(...K),
        k1 = Math.max(...K),
        s = n - 0.55 * (k1 - k0 + 1 - K.size) - (0.3 * e) / tol / n;
      if (!m || s > m.s) m = { s, a, p, k0, k1, n };
    }
  for (let it = 0; it < 2; it++) {
    // mínims quadrats amb els que hi cauen
    let n = 0,
      x = 0,
      y = 0,
      xx = 0,
      xy = 0;
    for (const z of v) {
      const k = Math.round((z - m.a) / m.p);
      if (Math.abs(z - m.a - k * m.p) < tol) {
        n++;
        x += k;
        y += z;
        xx += k * k;
        xy += k * z;
      }
    }
    const d = n * xx - x * x;
    if (d > 1e-9) {
      const p = (n * xy - x * y) / d;
      m.a = (y - p * x) / n;
      m.p = p;
    }
  }
  return m;
}
function agrupa(L, e, tol) {
  const out = [];
  for (const c of [...L].sort((a, b) => a[e] - b[e])) {
    const g = out[out.length - 1];
    if (g && c[e] - g.m < tol) {
      g.c.push(c);
      g.m += (c[e] - g.m) / g.c.length;
    } else out.push({ m: c[e], c: [c] });
  }
  return out;
}

// Translació petita que fa coincidir més quadrats de Z amb els ja vistos
function desplaca(cl, Z) {
  if (cl.length < 4 || Z.length < 4) return [0, 0];
  let m = [0, 0],
    t = 0;
  const tol = 0.12 * C,
    conta = (dx, dy, f) => {
      let n = 0;
      for (const z of Z) {
        let d = tol,
          b = null;
        for (const c of cl) {
          const e = Math.hypot(z.x - dx - c.x, z.y - dy - c.y);
          if (e < d) {
            d = e;
            b = c;
          }
        }
        if (b) {
          n += 1 - (0.3 * d) / tol;
          f?.(z, b);
        }
      }
      return n;
    };
  for (const z of Z)
    for (const c of cl) {
      const dx = z.x - c.x,
        dy = z.y - c.y;
      if (Math.abs(dx) > 0.6 * C || Math.abs(dy) > 1.7 * C) continue; // més d'una fila del número: n'hi ha que coincidirien a mitges
      const n = conta(dx, dy);
      if (n > t) {
        t = n;
        m = [dx, dy];
      }
    }
  const p = [];
  conta(m[0], m[1], (z, c) => p.push([z.x - c.x, z.y - c.y]));
  return p.length >= 4 ? [mediana(p.map((v) => v[0])), mediana(p.map((v) => v[1]))] : [0, 0];
}

// Les 15 columnes de les preguntes segueixen x = a + b·PB + o·PO. Es busca l'encaix que n'explica més, encara que n'hi falti alguna.
function columnes(cl) {
  const X = agrupa(cl, 'x', 0.3 * C)
    .map((g) => ({ x: g.m, n: g.c.length }))
    .filter((g) => g.n >= 3);
  if (X.length < 9) return null;
  const gaps = X.slice(1)
      .map((g, i) => g.x - X[i].x)
      .filter((d) => d > 1.5 * C)
      .sort((a, b) => a - b),
    po = gaps[gaps.length >> 2];
  let m = null;
  for (let f = 5.5; f <= 7.2; f += 0.025)
    for (const g of X)
      for (let b = 0; b < 3; b++)
        for (let o = 0; o < 5; o++) {
          const a = g.x - b * f * po - o * po;
          let s = 0,
            n = 0;
          const t = Array(15).fill(null);
          for (const h of X) {
            let k = -1,
              d = 0.13 * po;
            for (let q = 0; q < 15; q++) {
              const e = Math.abs(a + Math.floor(q / 5) * f * po + (q % 5) * po - h.x);
              if (e < d) {
                d = e;
                k = q;
              }
            }
            if (k >= 0 && (!t[k] || t[k].n < h.n)) {
              if (!t[k]) n++;
              s += h.n * (1 - d / po) - (t[k]?.n || 0);
              t[k] = h;
            } else s -= h.n;
          }
          if (!m || s > m.s) m = { s, n, t, a, f };
        }
  if (m.n < 10) return null; // mínims quadrats per a les que falten
  const S = Array.from({ length: 3 }, () => [0, 0, 0]),
    v = [0, 0, 0];
  m.t.forEach((g, q) => {
    if (!g) return;
    const u = [1, Math.floor(q / 5), q % 5];
    u.forEach((p, i) => {
      u.forEach((r, j) => {
        S[i][j] += p * r;
      });
      v[i] += p * g.x;
    });
  });
  const det = (M) =>
      M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
      M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
      M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]),
    D = det(S),
    c = [0, 1, 2].map((k) => det(S.map((r, i) => r.map((x, j) => (j === k ? v[i] : x)))) / D);
  return m.t.map((g, q) => (g ? g.x : c[0] + Math.floor(q / 5) * c[1] + (q % 5) * c[2]));
}
/** Dedueix el full a partir de les pàgines preparades. Torna { F } o { error }. */
export function aprenCangur(pagines) {
  let millor = null; // la identificació va a dalt: si no hi és, els fulls estan girats
  for (const quart of [0, 2, 1, 3]) {
    const r = dedueix(pagines, quart);
    if (r.F && !r.F.falta.includes('número')) return r;
    if (r.F ? !millor?.F : !millor) millor = r;
  }
  return millor;
}
function dedueix(pagines, quart) {
  const F = aprenForma(pagines, quart);
  if (!F)
    return {
      error:
        'No hi he trobat cap full de respostes: busco el del Cangur, amb 30 preguntes de cinc caselles.',
    };
  // 1 · preguntes: 3 blocs × 10 files × 5 opcions. L'estructura se sap, i per això no cal veure totes les caselles buides.
  const V = F.vists.filter((c) => c.n >= Math.max(1, Math.min(2, F.np - 1), 0.1 * F.np)),
    pre = [],
    files = agrupa(V, 'y', 0.38 * C).filter((g) => g.c.length >= 5),
    linies = files.map((g) => g.m);
  const X = columnes(V.filter((c) => linies.some((l) => Math.abs(l - c.y) < 0.38 * C)));
  if (!X || linies.length !== 10)
    return {
      error:
        X && linies.length === 8
          ? 'Sembla el full de primària, de 24 preguntes. Aquest corrector és per a les proves de 30.'
          : 'Hi ha caselles, però no hi he trobat les 30 preguntes de cinc opcions del full del Cangur.',
    };
  const cols = [0, 1, 2].map((b) => X.slice(5 * b, 5 * b + 5));
  for (let b = 0; b < 3; b++)
    for (const l of linies)
      for (const x of cols[b]) {
        const c = V.find((z) => Math.abs(z.y - l) < 0.38 * C && Math.abs(z.x - x) < 0.38 * C),
          prop = V.filter((z) => Math.abs(z.y - l) < 0.38 * C && Math.abs(z.x - x) < 8 * C);
        pre.push({
          x: c ? c.x : x,
          y: c ? c.y : prop.length ? mediana(prop.map((z) => z.y)) : l,
          linia: l,
          bloc: b,
          vist: c ? c.n : 0,
          segura: true,
        });
      }
  // 2 · la resta de quadrats, de qualsevol mida, superposats a la zona de dalt
  const y0 = linies[0],
    cl = [];
  F.caselles = pre;
  for (const { p, inv } of F.vistes) {
    const Z = [];
    for (const z of p.sq) {
      const r = (z.s + z.t) / p.costat;
      if (r < 0.5 || r > 1.35) continue;
      const [x, y] = aplica(inv, z.x, z.y);
      if (y < y0 - 0.9 * C && y > 0 && x > 0 && x < F.W) Z.push({ x, y, r });
    }
    const [dx, dy] = desplaca(cl, Z); // cada pàgina porta la zona de dalt una mica moguda: el paper no avança igual
    for (const z of Z) {
      const x = z.x - dx,
        y = z.y - dy;
      let b = null,
        d = (0.2 * C) ** 2;
      for (const c of cl) {
        const e = (c.x - x) ** 2 + (c.y - y) ** 2;
        if (e < d) {
          d = e;
          b = c;
        }
      }
      if (b) {
        b.n++;
        b.x += (x - b.x) / b.n;
        b.y += (y - b.y) / b.n;
        b.r += (z.r - b.r) / b.n;
      } else cl.push({ x, y, r: z.r, n: 1 });
    }
  }
  delete F.vistes;
  delete F.vists;
  const junts = []; // dues caselles no es poden encavalcar: si es toquen, són la mateixa
  for (const c of cl.sort((a, b) => b.n - a.n)) {
    const b = junts.find((b) => Math.hypot(b.x - c.x, b.y - c.y) < 0.6 * C * b.r);
    if (b) {
      const n = b.n + c.n;
      b.x += ((c.x - b.x) * c.n) / n;
      b.y += ((c.y - b.y) * c.n) / n;
      b.n = n;
    } else junts.push(c);
  }
  const K = junts.filter((c) => c.n >= Math.max(1, Math.min(2, F.np - 1), 0.06 * F.np)),
    id = [],
    falta = [];
  const posa = (camp, x, y, h, vist, alt) =>
    id.push({
      x,
      y,
      h,
      camp,
      linia: 0,
      bloc: -1,
      vist: 0,
      vistes: vist,
      segura: vist > 0,
      alt,
      grup: (camp === 'model' ? 2 : 1) * (vist > 0 ? 1 : -1),
    }); // vista buida en algun full: hi és segur
  const prop = (L, x, y, t) => {
    let b = null,
      d = t * t;
    for (const c of L) {
      const e = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (e < d) {
        d = e;
        b = c;
      }
    }
    return b;
  };
  // 3 · desenes i unitats: dues columnes de 10 caselles seguides
  const colsX = agrupa(K, 'x', 0.3 * C);
  let D = null;
  for (const a of colsX)
    for (const b of colsX) {
      const dx = b.m - a.m;
      if (dx < 0.9 * C || dx > 3.8 * C) continue;
      const m = reticle(
        [...a.c, ...b.c].map((c) => c.y),
        0.95 * C,
        1.9 * C,
        0.13 * C,
      );
      if (m && (!D || m.s > D.s)) D = { ...m, xd: a.m, xu: b.m, c: [...a.c, ...b.c] };
    }
  if (D && D.k1 - D.k0 > 9) {
    // una pàgina mal superposada hi afegeix una fila que no hi és: valen les deu seguides més vistes
    const fila = (c) => Math.round((c.y - D.a) / D.p);
    const vistes = (k) => D.c.reduce((t, c) => t + (fila(c) >= k && fila(c) < k + 10 ? c.n : 0), 0);
    for (let k = D.k0 + 1, m = D.k0; k <= D.k1 - 9; k++) if (vistes(k) > vistes(m)) D.k0 = m = k;
    D.k1 = D.k0 + 9;
  }
  if (!D || D.n < 11) falta.push('número');
  else {
    const h = mediana(D.c.map((c) => c.r)),
      n = D.k1 - D.k0 + 1,
      marge = 10 - n; // si falta un extrem, es prova a banda i banda
    const files = [];
    for (let k = D.k0 - marge; k <= D.k1 + marge; k++) files.push(k);
    for (const [camp, x] of [
      ['desenes', D.xd],
      ['unitats', D.xu],
    ])
      for (const k of files) {
        const y = D.a + k * D.p,
          c = prop(D.c, x, y, 0.3 * C);
        posa(camp, c ? c.x : x, c ? c.y : y, h, c ? c.n : 0);
      }
    // 4 · centenes: a l'esquerra, a les mateixes files. La de l'1 està marcada a gairebé tots els fulls i no es veu mai buida.
    const pas = D.xu - D.xd,
      esq = K.filter(
        (c) =>
          c.x > D.xd - 1.6 * pas &&
          c.x < D.xd - 0.5 * pas &&
          Math.abs((c.y - D.a) / D.p - Math.round((c.y - D.a) / D.p)) < 0.25,
      ),
      ce = agrupa(esq, 'x', 0.3 * C).sort(
        (a, b) => b.c.reduce((s, c) => s + c.n, 0) - a.c.reduce((s, c) => s + c.n, 0),
      )[0];
    let xc = D.xd - 0.895 * pas;
    if (ce) xc = ce.m;
    for (const k of files) {
      const y = D.a + k * D.p,
        c = ce && prop(ce.c, xc, y, 0.3 * C);
      posa('centenes', c ? c.x : xc, c ? c.y : y, h, c ? c.n : 0);
    }
    // 5 · nivell: una columna amb més separació, a l'esquerra del número
    const N = agrupa(
      K.filter(
        (c) =>
          c.x < xc - 1.2 * C &&
          c.x > xc - 7 * pas &&
          c.y > D.a + (D.k0 - 1.6) * D.p &&
          c.y < D.a + (D.k1 + 0.6) * D.p,
      ),
      'x',
      0.3 * C,
    ).sort((a, b) => b.c.length - a.c.length || b.m - a.m)[0];
    if (!N) falta.push('nivell');
    else {
      const hn = mediana(N.c.map((c) => c.r)),
        ys = N.c.map((c) => c.y).sort((a, b) => a - b),
        m = ys.length > 1 ? reticle(ys, 1.25 * D.p, 2.1 * D.p, 0.13 * C) : null;
      // n'hi ha 2, 4 o 6: si en surt un nombre senar, la que falta és a dalt o a baix, i està marcada a tots els fulls
      if (m)
        for (let k = m.k0 - 1; k <= m.k1 + 1; k++) {
          const y = m.a + k * m.p,
            c = prop(N.c, N.m, y, 0.3 * C),
            dins = k >= m.k0 && k <= m.k1;
          if (dins || (m.k1 - m.k0) % 2 === 0)
            posa(
              'nivell',
              c ? c.x : N.m,
              c ? c.y : y,
              hn,
              c ? c.n : dins ? 0.5 : 0,
              dins ? undefined : 'nivell',
            );
        }
      else {
        posa('nivell', N.c[0].x, N.c[0].y, hn, N.c[0].n);
        for (const s of [-1, 1])
          for (const f of [1.64, 1.418])
            for (const d of [-1, 0, 1])
              posa('nivell', N.m, ys[0] + s * f * D.p + d, hn, 0, 'nivell');
      }
    }
    // 6 · model: una fila entre la identificació i les preguntes
    const M = agrupa(
        K.filter((c) => c.y > D.a + (D.k1 + 1) * D.p && c.y < y0 - 1.5 * C),
        'y',
        0.3 * C,
      ).sort(
        (a, b) =>
          b.c.length - a.c.length ||
          b.c.reduce((s, c) => s + c.n, 0) - a.c.reduce((s, c) => s + c.n, 0),
      )[0],
      bl = cols[1][0] - cols[0][0];
    if (!M) falta.push('model');
    else {
      const hm = mediana(M.c.map((c) => c.r)),
        xs = M.c.map((c) => c.x).sort((a, b) => a - b),
        dx = xs.length > 1 ? Math.min(...xs.slice(1).map((x, i) => x - xs[i])) : 0.698 * bl;
      for (const c of M.c) posa('model', c.x, c.y, hm, c.n);
      if (M.c.length > 2) {
        // fulls antics, amb quatre models: el que hi falta és en un forat o en un extrem
        for (let i = 1; i < xs.length; i++)
          if (xs[i] - xs[i - 1] > 1.6 * dx) posa('model', (xs[i] + xs[i - 1]) / 2, M.m, hm, 0.5);
        if (Math.round((xs[xs.length - 1] - xs[0]) / dx) % 2 === 0)
          for (const x of [xs[0] - dx, xs[xs.length - 1] + dx])
            posa('model', x, M.m, hm, 0, 'model');
      }
      if (M.c.length === 1)
        for (const s of [-1, 1])
          for (let d = -7; d <= 7; d++) posa('model', xs[0] + s * dx + d, M.m, hm, 0, 'model'); // si tothom té el mateix model, l'altra casella no s'ha vist mai buida
    }
  }
  F.caselles = [...pre, ...id];
  F.falta = falta;
  return { F };
}

// Part amb tinta de la casella b d'una pàgina: només l'interior del quadrat (dins) o tota la cel·la
const N = 80,
  A = Math.floor(((3.1 - 0.8) / 6.2) * N);
function tinta(l, b, dins) {
  const p = dins ? A : 0,
    q = N - p,
    o = b * N * N;
  let s = 0,
    n = 0;
  for (let y = p; y < q; y += 2)
    for (let x = p; x < q; x += 2) {
      n++;
      if (l.tinta[o + y * N + x] > 60) s++;
    }
  return s / n;
}
const identificacio = (F) => F.caselles.map((c, b) => b).filter((b) => F.caselles[b].camp);

/** Quines caselles que ningú no ha deixat buides hi són de debò: s'hi veu el marc, o una marca que l'omple.
    Les posa on s'han vist, i torna true si n'ha mogut alguna. Cal cridar-la abans de tancar la forma. */
export function confirma(F, lects) {
  const id = identificacio(F);
  // Una X gruixuda tapa part del marc: compten les pàgines on es veu millor, no la del mig
  const marc = (i) => lects.map((l) => l.marcs[i]).sort((a, b) => b - a)[lects.length >> 2];
  const ref = mediana(id.filter((i) => F.caselles[i].vistes >= 1).map(marc));
  const millor = new Map(); // de cada joc de llocs alternatius, el que té més proves
  for (const i of id) {
    const c = F.caselles[i];
    if (c.segura) continue;
    const m = marc(i) / ref;
    const ple = mediana(lects.map((l) => tinta(l, i, true)));
    c.prova = Math.max(m, ple > 0.45 ? ple : 0);
    if (!c.alt) c.segura = c.prova > 0.36;
    else if (!(millor.get(c.alt)?.prova >= c.prova)) millor.set(c.alt, c);
  }
  for (const c of millor.values()) if (c.prova > 0.36) c.segura = true;

  let mogudes = false;
  for (const i of id) {
    const c = F.caselles[i];
    if (!c.segura) c.fora = true;
    if (!c.segura || c.vistes >= 1) continue;
    const clars = lects.filter((l) => l.marcs[i] > 0.4 * ref);
    if (!clars.length) continue;
    const [dx, dy] = [0, 1].map((k) => mediana(clars.map((l) => l.desv[2 * i + k])));
    if (Math.hypot(dx, dy) < 0.4) continue;
    c.x += dx;
    c.y += dy;
    mogudes = true;
  }
  return mogudes;
}

/** Quines caselles d'identificació té una pàgina: 1 segur que hi és, −1 segur que no (paper en blanc), 0 no se sap. */
export function presencia(F, l) {
  const id = identificacio(F),
    ref = mediana(id.filter((b) => F.caselles[b].vistes >= 1).map((b) => l.marcs[b])),
    P = new Int8Array(F.caselles.length);
  for (const b of id) {
    const m = l.marcs[b] / ref;
    P[b] = m > 0.5 || tinta(l, b, true) > 0.45 ? 1 : m < 0.1 && tinta(l, b, false) < 0.02 ? -1 : 0;
  }
  return P;
}
/** El full d'ESO i el de batxillerat s'assemblen molt però no tenen les mateixes caselles de nivell ni de model.
    Separa les pàgines en grups de fulls iguals. Torna llistes d'índexs de lects. */
export function grups(F, lects) {
  const b = identificacio(F).filter(
      (b) => F.caselles[b].camp === 'nivell' || F.caselles[b].camp === 'model',
    ),
    P = lects.map((l) => (l.marcs ? presencia(F, l) : null)),
    G = [];
  const xoquen = (p, g) =>
    b.reduce((s, k) => {
      const m = g.reduce((t, i) => t + P[i][k], 0) / g.length;
      return s + (p[k] * m < 0 && Math.abs(m) > 0.3 ? 1 : 0);
    }, 0);
  for (let volta = 0; volta < 3; volta++) {
    // la segona i la tercera volta recol·loquen les pàgines amb els grups ja fets
    const v = G.map((g) => [...g]);
    if (volta)
      G.forEach((g) => {
        g.length = 0;
      });
    P.forEach((p, i) => {
      if (!p) return;
      const L = volta ? v : G,
        x = L.map((g) => (g.length ? xoquen(p, g) : 99)),
        k = x.indexOf(Math.min(...x));
      if (k >= 0 && x[k] < 2) G[k].push(i);
      else if (volta)
        G[
          Math.max(
            0,
            v.findIndex((g) => g.includes(i)),
          )
        ].push(i);
      else G.push([i]);
    });
  }
  return G.filter((g) => g.length).sort((x, y) => y.length - x.length);
}
/** Senyals que una pàgina no és del full F: caselles que hi falten, i quadrats de més a la columna del nivell o a la fila del model. */
export function estranya(F, l, pag) {
  const P = presencia(F, l),
    C1 = F.caselles.filter((c) => c.camp === 'nivell'),
    C2 = F.caselles.filter((c) => c.camp === 'model');
  let falten = 0,
    hiSon = 0,
    sobren = 0;
  F.caselles.forEach((c, b) => {
    if (!c.camp) return;
    if (P[b] < 0) falten++;
    else hiSon++;
  });
  const x1 = mediana(C1.map((c) => c.x)),
    y2 = mediana(C2.map((c) => c.y)),
    D = [];
  for (const z of pag.sq) {
    const [x, y] = aplica(l.inv, z.x, z.y);
    let b = null,
      d = 1e9;
    for (const c of F.caselles) {
      const e = Math.hypot(c.x - x, c.y - y);
      if (e < d) {
        d = e;
        b = c;
      }
    }
    D.push([x, y, b, d, z.s]);
  }
  const de = D.filter(([, , b, d]) => b.camp && d < 0.8 * C),
    dx = mediana(de.map(([x, , b]) => x - b.x)),
    dy = mediana(de.map(([, y, b]) => y - b.y)), // la zona de dalt pot anar una mica moguda
    unitat = mediana(D.filter((q) => q[3] < 0.8 * C).map(([, , b, , s]) => s / (b.h ?? 1)));
  // La O de «MODEL» també és un quadrat buit per al detector: només compta el que fa la mida d'una casella
  const mida = (s, c) => Math.abs(s / unitat / (c.h ?? 1) - 1) < 0.3;
  for (const [x, y, , , s] of D) {
    const X = x - dx,
      Y = y - dy;
    if (F.caselles.some((c) => Math.hypot(c.x - X, c.y - Y) < 0.7 * C)) continue;
    if (
      (C1.length &&
        Math.abs(X - x1) < 0.3 * C &&
        mida(s, C1[0]) &&
        C1.some((c) => Math.abs(c.y - Y) < 8 * C)) ||
      (C2.length && Math.abs(Y - y2) < 0.3 * C && mida(s, C2[0]))
    )
      sobren++;
  }
  return { falten, sobren, punts: hiSon - 2 * falten - 2 * sobren };
}

/** Un cop tancada la forma: a quina fila hi ha cada camp, i si la identificació és sencera. */
export function campsDe(F) {
  const k = {};
  F.files.forEach((f, r) => {
    if (f.camp) k[f.camp] = r;
  });
  const n = (c) => (k[c] === undefined ? 0 : F.files[k[c]].n);
  const falta = [];
  if (n('desenes') !== 10 || n('unitats') !== 10 || n('centenes') < 2 || n('centenes') > 3)
    falta.push('número');
  if (!NIVELLS[n('nivell')]) falta.push('nivell');
  if (n('model') < 2) falta.push('model');
  return {
    k,
    falta,
    nivells: NIVELLS[n('nivell')] || [],
    models: 'ABCD'.slice(0, n('model')).split(''),
  };
}

// Un camp d'identificació no pot quedar en blanc ni té anul·lacions que hi comptin sense cap altra marca:
// si només hi ha una casella escrita, és aquella, encara que estigui plena.
function camp(F, l, r) {
  if (r === undefined) return { v: null, motiu: 'no trobat' };
  const f = F.files[r],
    q = l.files[r],
    P = l.probs,
    buida = [...Array(f.n).keys()].map((o) => P[4 * (f.ini + o)]),
    escrites = buida.map((p, o) => [p, o]).filter(([p]) => p < 0.5),
    clar = buida.every((p) => p < 0.1 || p > 0.9);
  if (q.v >= 0 && !(q.motiu & 37)) return { v: q.v };
  if (escrites.length === 1 && clar) return { v: escrites[0][1] };
  if (!escrites.length) return { v: null, motiu: clar ? 'en blanc' : 'dubtós' };
  return { v: q.v >= 0 ? q.v : null, motiu: escrites.length > 1 ? 'més d’una marca' : 'dubtós' };
}
// La lectura oficial només compta les X. Busca un punt proper al centre d'on surtin quatre braços en diagonal:
// d'un tic o d'una ratlla només en surten dos. Torna la part del braç més curt que té tinta (1 = X clara).
const BRACOS = (() => {
  const n = 80,
    P = [];
  for (let dy = -0.45; dy <= 0.46; dy += 0.15)
    for (let dx = -0.45; dx <= 0.46; dx += 0.15)
      P.push(
        [0, 1, 2, 3].map((q) =>
          [0, 1, 2, 3, 4, 5, 6].map((i) => {
            const r = 0.24 + 0.085 * i,
              c = new Set();
            for (let t = -21; t <= 21; t += 6) {
              const a = ((45 + 90 * q + t) * Math.PI) / 180;
              c.add(
                Math.floor(((dy + r * Math.sin(a) * 1.3 + 3.1) / 6.2) * n) * n +
                  Math.floor(((dx + r * Math.cos(a) * 1.3 + 3.1) / 6.2) * n),
              );
            }
            return [...c];
          }),
        ),
      );
  return P;
})();
export function creu(tinta, b, llindar = 60) {
  const o = b * 6400;
  let m = 0;
  for (const P of BRACOS) {
    let k = 1;
    for (const g of P) {
      let s = 0;
      for (const c of g) if (c.some((i) => tinta[o + i] > llindar)) s++;
      k = Math.min(k, s / g.length);
      if (k <= m) break;
    }
    if (k > m) m = k;
    if (m === 1) break;
  }
  return m;
}
/** Caselles d'identificació on no es veu cap marc ni res que el tapi. Més d'una vol dir que la zona no encaixa. */
function senseMarc(F, l) {
  const id = identificacio(F);
  const ref = mediana(id.map((b) => l.marcs[b]));
  return id.filter((b) => l.marcs[b] < 0.3 * ref && tinta(l, b, true) < 0.45).length;
}

/** Un escaneig d'1 bit (cada punt és blanc o negre) es menja els bolígrafs fluixos: les marques surten picades o no
    surten. Es coneix perquè a les que queden els falta tinta i perquè a caselles «buides» hi ha punts solts.
    Torna quines files s'han de comparar amb el paper: si es veu que falten traços, totes, perquè on hi ha una marca
    n'hi podia haver dues; i si no, les que tenen una marca molt més plena que les altres, que pot ser una casella
    ennegrida amb forats. */
function esborrades(l, files) {
  const interior = (b) => {
    let n = 0;
    let s = 0;
    for (let y = 31; y < 49; y++)
      for (let x = 31; x < 49; x++) {
        const t = l.tinta[b * N * N + y * N + x];
        if (t > 60) {
          n++;
          s += t;
        }
      }
    return { n, to: n ? s / n / 255 : 0 };
  };
  const marques = files.map(({ ini, v }) => (v >= 0 ? interior(ini + v) : null));
  const M = marques.filter(Boolean);
  const to = mediana(M.map((m) => m.to));
  const plena = 1.6 * mediana(M.map((m) => m.n));
  let picades = 0;
  for (const { ini, n, v } of files)
    for (let o = 0; o < n && v === -1; o++) {
      const punts = interior(ini + o).n;
      if (punts > 0 && punts <= 30) picades++;
    }
  const hiFalta =
    !M.length ||
    l.boli < 0.97 ||
    to < 0.56 ||
    picades > 2 ||
    (to < 0.62 && (picades > 0 || files.filter((f) => f.motiu).length > 7));
  return marques.map((m) => hiFalta || m?.n > plena);
}

/** Bits de motiu que s'afegeixen als de lector.c. */
export const NO_ES_X = 64; // la marca triada no té forma de X
export const ESBORRAT = 128; // en aquest escaneig s'han perdut traços, i potser també en aquesta fila

/** Lectura d'una pàgina en dades. respostes: 'A'..'E', '_' en blanc, '?' no vàlida. */
export function resultat(F, K, l) {
  const c = {};
  for (const n of ['nivell', 'centenes', 'desenes', 'unitats', 'model']) c[n] = camp(F, l, K.k[n]);
  if (!K.nivells.length) c.nivell = { v: null, motiu: 'no trobat' };
  if (K.models.length < 2) c.model = { v: null, motiu: 'no trobat' };
  const xifres = [c.centenes, c.desenes, c.unitats];
  const codi = xifres.every((x) => x.v !== null)
    ? String((c.centenes.v + 1) * 100 + c.desenes.v * 10 + c.unitats.v)
    : null;
  const dubtes = {
    nivell: c.nivell.motiu || null,
    codi: xifres.map((x) => x.motiu).find(Boolean) || null,
    model: c.model.motiu || null,
  };
  if (senseMarc(F, l) > 1) for (const k in dubtes) dubtes[k] ||= 'zona moguda';

  // Un alumne que marca sempre amb tics es diu un sol cop; una marca estranya entre moltes X, a la seva fila
  const llindar = 84 * (l.boli || 0.8);
  const rares = new Set();
  let marques = 0;
  let poc = 0;
  for (let r = 0; r < PREGUNTES; r++) {
    const v = l.files[r].v;
    if (v < 0) continue;
    const b = F.files[r].ini + v;
    const x = creu(l.tinta, b, llindar);
    marques++;
    if (x < 0.9) poc++;
    if (x < 0.8 || (x < 0.9 && tinta(l, b, true) > 0.45)) rares.add(r);
  }
  const noCreus = poc >= 4 && poc > 0.4 * marques ? poc : 0;
  const files = l.files
    .slice(0, PREGUNTES)
    .map((f, r) => ({ ...f, ini: F.files[r].ini, n: F.files[r].n }));
  const perdudes = l.bit1 ? esborrades(l, files) : [];
  return {
    noCreus,
    nivell: c.nivell.v === null ? null : (K.nivells[c.nivell.v] ?? null),
    nivells: K.nivells,
    codi,
    model: c.model.v === null ? null : (K.models[c.model.v] ?? null),
    models: K.models,
    dubtes,
    camps: c,
    respostes: files.map(({ v }) => (v === -1 ? '_' : v === -2 ? '?' : 'ABCDE'[v])),
    motius: files.map(
      ({ motiu }, r) =>
        motiu | (rares.has(r) && !noCreus ? NO_ES_X : 0) | (perdudes[r] ? ESBORRAT : 0),
    ),
  };
}
