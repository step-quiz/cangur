// ═══════════════════════════════════════════════════════════════════════
// js/ajuda.js — El que diu l'ajuda sobre la prova Cangur.
// ═══════════════════════════════════════════════════════════════════════

import { el } from '../comu/base.js';
import { passes } from '../comu/pantalla/ajuda.js';

const b = (text) => el('b', null, text);

const passos = () => [
  passes(
    [
      b('Escaneja els fulls'),
      ' en escala de grisos, no en blanc i negre pur, i a 200 ppp o més. Tant és l’ordre, i es poden barrejar nivells.',
    ],
    [
      b('Deixa’ls anar a la pantalla d’inici.'),
      ' L’aplicació llegeix el nivell, el codi, el model i les 30 respostes, i et pregunta només el que no veu clar.',
    ],
    [
      b('Repassa les respostes.'),
      ' Amb Tab vas de dubte en dubte: el full es mou sol fins a la pregunta. Retorn accepta el que s’ha llegit; si no és això, prem la tecla bona.',
    ],
    [
      b('Posa la clau.'),
      ' La pots enganxar, obrir d’un Excel o teclejar. El navegador la recorda.',
    ],
    [b('Mira els resultats'), ' i baixa’ls en Excel o en PDF.'],
  ),
  el('p', null, 'Sense escàner, tria «Entrar les respostes a mà» i tecleja-les mirant el paper.'),
];

const pregunta = (que, ...resposta) => [el('dt', null, que), el('dd', null, ...resposta)];
const preguntes = () => [
  el(
    'dl',
    null,
    ...pregunta(
      'Com compta una pregunta amb dues creus?',
      'Com un error: resta 0,75, 1 o 1,25 punts segons el bloc. En blanc no suma ni resta.',
    ),
    ...pregunta(
      'I una casella plena?',
      'Segons les instruccions del Cangur, està anul·lada. Si no hi ha cap creu nova, la pregunta queda en blanc, encara que la casella estigui encerclada.',
    ),
    ...pregunta(
      'Un full no és de l’alumne que diu.',
      'A sobre del full, prem «No és seu…». Si té el codi mal marcat, prem «Editar» i corregeix-lo.',
    ),
    ...pregunta(
      'Com poso els noms?',
      'Prem «Llista…», a sota dels alumnes, i enganxa les columnes del codi i el nom copiades del Google Sheets.',
    ),
    ...pregunta(
      'Com ho passo a un altre professor?',
      'Amb «Baixar» i «Tota la feina». És un Excel: el pot obrir des de la pantalla d’inici, i porta la clau a dins.',
    ),
    ...pregunta(
      'Els fulls s’envien enlloc?',
      'No. Es llegeixen dins del navegador i, quan tanques la pestanya, desapareixen.',
    ),
  ),
];

/** Els apartats de l'ajuda que són d'aquesta prova. */
export const ajuda = () => ({ passos: passos(), preguntes: preguntes() });
