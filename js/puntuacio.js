// ═══════════════════════════════════════════════════════════════════════
// js/puntuacio.js — Els punts d'un alumne i la taula de resultats.
//
// Una resposta en blanc no suma ni resta. Una de no vàlida (més d'una creu)
// resta igual que un error: és la decisió del professorat que fa servir
// l'aplicació, perquè les instruccions oficials no en parlen.
// ═══════════════════════════════════════════════════════════════════════

import { BLANC, NO_VALIDA, situacio } from '../comu/feina.js';
import { BLOCS, Q } from './prova.js';
import { faltenA } from './clau.js';

/** { parts: [3], total, encerts, errors, blancs, noValides }. El que encara no s'ha entrat compta com a blanc. */
export function puntua(respostes, clau) {
  const r = { parts: [], total: 0, encerts: 0, errors: 0, blancs: 0, noValides: 0 };
  for (const { des, fins, base, encert, error } of BLOCS) {
    let punts = base;
    for (let q = des; q < fins; q++) {
      const v = respostes[q] ?? BLANC;
      if (v === BLANC) {
        r.blancs++;
      } else if (v === clau[q]) {
        r.encerts++;
        punts += encert;
      } else {
        r[v === NO_VALIDA ? 'noValides' : 'errors']++;
        punts -= error;
      }
    }
    r.parts.push(punts);
    r.total += punts;
  }
  return r;
}

/** Per què no es pot puntuar un alumne, o null si es pot. */
export function motiuSenseNota(alumne, clauNivell) {
  if (!alumne.model) return 'Falta el model';
  const clau = clauNivell?.[alumne.model];
  if (!clau) return `Falta la clau del model ${alumne.model}`;
  if (faltenA(clau).length) return `La clau del model ${alumne.model} no està completa`;
  return null;
}

/** Encert, error, blanc o no vàlida, per pintar una casella. null si encara no se sap. */
export function comHaAnat(valor, correcta) {
  if (valor === null || !correcta) return null;
  if (valor === BLANC) return 'blanc';
  return valor === correcta ? 'encert' : 'error';
}

/**
 * Una fila per alumne amb respostes: { alumne, nivell, punts, falten, perQueNo }.
 * punts és null quan no se'n pot dir la nota, i llavors perQueNo diu per què.
 */
export function resultats(seccio, clauNivell) {
  return seccio.alumnes
    .filter((a) => !situacio(a).buit)
    .map((alumne) => {
      const perQueNo = motiuSenseNota(alumne, clauNivell);
      return {
        alumne,
        nivell: seccio.id,
        punts: perQueNo ? null : puntua(alumne.respostes, clauNivell[alumne.model]),
        falten: Q - situacio(alumne).fets,
        perQueNo,
      };
    });
}
