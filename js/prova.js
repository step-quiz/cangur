// ═══════════════════════════════════════════════════════════════════════
// js/prova.js — Com és la prova Cangur: nivells, models, preguntes i punts.
// ═══════════════════════════════════════════════════════════════════════

export const Q = 30;
export const OPCIONS = [...'ABCDE'];
export const MODELS = ['A', 'B'];

/** Els nivells, en ordre: l'id que porten els fitxers i els dos noms que s'ensenyen. */
const NOMS = {
  '1ESO': ['1r ESO', '1r'],
  '2ESO': ['2n ESO', '2n'],
  '3ESO': ['3r ESO', '3r'],
  '4ESO': ['4t ESO', '4t'],
  '1BAT': ['1r BAT', '1B'],
  '2BAT': ['2n BAT', '2B'],
};
export const NIVELLS = Object.keys(NOMS);
export const nomNivell = (id) => NOMS[id][0];
export const nomCurt = (id) => NOMS[id][1];

/**
 * Els tres blocs. Cada un comença amb uns punts (`base`), que és el que perdria
 * qui ho fallés tot; així ningú no pot treure menys de zero.
 */
export const BLOCS = [
  { titol: '3 punts', des: 0, fins: 10, base: 7.5, encert: 3, error: 0.75 },
  { titol: '4 punts', des: 10, fins: 20, base: 10, encert: 4, error: 1 },
  { titol: '5 punts', des: 20, fins: 30, base: 12.5, encert: 5, error: 1.25 },
];
export const MAXIM = 150;

/** Les preguntes de cada columna de la graella. */
export const COLUMNES = BLOCS.map((b) =>
  Array.from({ length: b.fins - b.des }, (_, i) => b.des + i),
);

/** El codi que porta el full: tres xifres, i la primera no és un zero. */
export const CODI = /^[1-9]\d\d$/;
