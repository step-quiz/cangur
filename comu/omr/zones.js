// ═══════════════════════════════════════════════════════════════════════
// comu/omr/zones.js — On és cada cosa en un full que ha passat pel lector.
//
// Una forma és el que torna Sessio.descriu(): { W, H, caselles, files }. Les
// primeres files són les preguntes; les altres, amb `camp`, identifiquen el
// full. Una zona és [x0, y0, x1, y1] en unitats de la forma, on el costat
// d'una casella fa 10,84.
// ═══════════════════════════════════════════════════════════════════════

/** Les caselles de les files que compleixen una condició: [[x, y, mitja cara]]. */
export const casellesDe = (forma, condicio) =>
  forma.files.filter(condicio).flatMap((f) => forma.caselles.slice(f.ini, f.ini + f.n));

/** El rectangle que les conté, amb marges a esquerra, dreta, dalt i baix. */
export const zona = (C, e, d, t, b) => [
  Math.min(...C.map((c) => c[0])) - e,
  Math.min(...C.map((c) => c[1])) - t,
  Math.max(...C.map((c) => c[0])) + d,
  Math.max(...C.map((c) => c[1])) + b,
];

/** La fila d'una pregunta, amb el número i les lletres impreses. */
export const zonaFila = (forma, q) =>
  zona(
    casellesDe(forma, (_, i) => i === q),
    42,
    12,
    17,
    17,
  );

/** Totes les preguntes juntes, amb els títols de les columnes. */
export const zonaPreguntes = (forma) =>
  zona(
    casellesDe(forma, (f) => !f.camp),
    46,
    20,
    42,
    24,
  );
