// ═══════════════════════════════════════════════════════════════════════
// js/finestra-resultats.js — Els resultats, d'un nivell o de tots.
// ═══════════════════════════════════════════════════════════════════════

import { obreResultats } from '../comu/pantalla/resultats.js';
import { avisosDe, columnes, resumDe } from './documents.js';
import { nomNivell } from './prova.js';
import { resultats } from './puntuacio.js';

const ordre = {}; // com s'ha ordenat cada pestanya, mentre dura la visita

export async function mostraResultats(app, { baixa, clau }) {
  const f = app.feina.ara;
  const de = f.seccions
    .map((s) => ({ id: s.id, R: resultats(s, f.clau?.[s.id]) }))
    .filter((v) => v.R.length);
  const vistes = de.map(({ id, R }) => ({
    id,
    nom: `${nomNivell(id)} · ${R.length}`,
    files: R.map((r) => ({ ...r, classe: r.perQueNo ? 'sense-nota' : '' })),
    columnes: columnes(false),
    avisos: avisosDe(R),
    resum: resumDe(R),
  }));
  if (vistes.length > 1) {
    const R = de.flatMap((v) => v.R);
    vistes.push({
      id: 'tots',
      nom: `Tots · ${R.length}`,
      files: R,
      columnes: columnes(true),
      avisos: de.flatMap((v) => avisosDe(v.R, v.id)),
      resum: '', // la mitjana de nivells diferents no vol dir res
    });
  }
  const triada = await obreResultats({
    titol: 'Resultats',
    vistes,
    activa: f.activa,
    ordre,
    peu: [
      { text: 'Clau', fes: (w) => (w.tanca(), clau()) },
      { text: 'Baixar', fes: baixa },
    ],
  });
  if (triada) app.vesA(triada.alumne.id);
}
