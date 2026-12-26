// ═══════════════════════════════════════════════════════════════════════
// js/omr/simulador.js — Fulls del Cangur inventats, amb els dubtes que es triïn.
//
// Fa fitxers JPG com els d'un escàner i diu què hi ha posat. El lector els
// llegeix igual que els de debò: no sap que són simulats.
// ═══════════════════════════════════════════════════════════════════════
import { Paper, atzar, contesta, reparteix } from '../../comu/omr/paper.js';

/** Situacions que poden fer dubtar. exemple: com es diu a la llista de comprovació. */
export const MENES = [
  { id: 'dues', lloc: 'resposta', text: 'Dues creus a la mateixa pregunta', exemple: 'dues creus' },
  { id: 'fluixa', lloc: 'resposta', text: 'Una creu molt fluixa', exemple: 'creu molt fluixa' },
  {
    id: 'anullada',
    lloc: 'resposta',
    text: 'Una casella anul·lada i cap resposta nova',
    exemple: 'anul·lada, sense resposta nova',
  },
  {
    id: 'encerclada',
    lloc: 'resposta',
    text: 'Una casella plena i encerclada, que al Cangur no val',
    exemple: 'plena i encerclada',
  },
  {
    id: 'guixada',
    lloc: 'resposta',
    text: 'Una casella guixada de pressa i una creu a una altra',
    exemple: 'una de guixada i una creu',
  },
  {
    id: 'ratlla',
    lloc: 'resposta',
    text: 'Una sola ratlla en comptes d’una creu',
    exemple: 'una sola ratlla',
  },
  { id: 'mitja', lloc: 'resposta', text: 'Una casella a mig omplir', exemple: 'a mig omplir' },
  { id: 'nivell', lloc: 'id', text: 'El nivell sense marcar', exemple: 'nivell sense marcar' },
  { id: 'model', lloc: 'id', text: 'Els dos models marcats', exemple: 'els dos models marcats' },
  { id: 'codi', lloc: 'id', text: 'Un codi repetit', exemple: 'codi repetit' },
  {
    id: 'tapat',
    lloc: 'pagina',
    text: 'Un full mig tapat per un altre paper',
    exemple: 'full mig tapat',
  },
];

/** El que no és cap dubte: una correcció com manen les instruccions, i un tic, que s'entén. */
const CLARES = ['corregida', 'corregida', 'tic'];

const Q = 30;
const NIVELLS = ['1ESO', '2ESO', '3ESO', '4ESO'];
const EN_BLANC = 0.05; // part de les preguntes que no contesta ningú

function dibuixa(p, codi) {
  const negre = { fons: '#1c1c1c' };
  for (const [x, y] of [
    [14, 16],
    [196, 16],
    [14, 277],
    [196, 277],
  ])
    p.rect(x - 3.3, y - 3.3, x + 3.3, y + 3.3, negre);
  p.text(30, 17, 'CORRECTOR', 4, { negreta: true });
  p.text(30, 24, 'CANGUR', 4, { negreta: true });
  p.text(70, 14, 'FULL DE RESPOSTES · SIMULACIÓ', 4.2, { negreta: true });
  p.text(70, 24, 'Centre:   Institut de mentida', 3.2);
  p.text(70, 32, `Nom i cognoms:   Simulat ${codi}`, 3.2);

  p.rect(7, 40, 204.5, 97.5);
  p.text(28, 45, 'CODI DE CENTRE', 3.2, { negreta: true });
  p.rect(16.7, 49, 84.5, 60.5, { vora: '#1c1c1c', gruix: 0.35 });
  p.text(50, 55, '00000000', 4.6, { alinea: 'center' });
  p.text(140, 44.5, 'NIVELL', 3.3, { negreta: true, alinea: 'center' });
  p.text(178, 44.5, 'NÚMERO', 3.3, { negreta: true, alinea: 'center' });
  NIVELLS.forEach((s, i) => {
    p.text(139.4, 50.3 + 7.57 * i, s.replace('ESO', ' ESO'), 2.7, { alinea: 'right' });
    p.casella(`nivell|${i}`, 142, 50.3 + 7.57 * i, 3);
  });
  const xifra = (camp, x, i, o) => {
    p.text(x - 3.1, 51.4 + 4.616 * i, String(i), 2.7, { alinea: 'center' });
    p.casella(`${camp}|${o}`, x, 51.4 + 4.616 * i, 3);
  };
  for (const i of [1, 2]) xifra('centenes', 166.7, i, i);
  for (let i = 0; i < 10; i++) {
    xifra('desenes', 174.4, i, i);
    xifra('unitats', 183, i, i);
  }
  p.rect(7, 100.5, 204.5, 118);
  p.text(12, 104.3, 'Model de la prova (posa una X a l’opció adequada)', 2.8);
  [90.8, 135.4].forEach((x, i) => {
    p.text(x - 3.2, 111, `MODEL ${'AB'[i]}`, 2.9, { alinea: 'right' });
    p.casella(`model|${i}`, x, 111, 4.1);
  });

  p.rect(7, 121, 204.5, 262);
  p.text(12.5, 126.5, 'RESPOSTES   (Marca amb una X la resposta correcta)', 2.7);
  for (let b = 0; b < 3; b++) {
    const xs = [0, 1, 2, 3, 4].map((o) => 25.95 + 64.35 * b + 10.36 * o);
    const [x0, x1] = [xs[0] - 15, xs[4] + 3.6];
    p.rect(x0 + 5, 130.5, x1 - 4, 135.3, negre);
    const titol = `PREGUNTES DE ${3 + b} PUNTS`;
    p.text((x0 + x1) / 2, 133, titol, 2.7, { negreta: true, alinea: 'center', color: '#fff' });
    for (let i = 0; i < 10; i++) {
      const y = 147 + 11.8 * i;
      const q = 10 * b + i;
      p.rect(x0, y - 5.9, x1, y + 5.9, { vora: '#1c1c1c' });
      p.text(x0 + 4, y, String(q + 1).padStart(2, '0'), 3.2, { alinea: 'center' });
      xs.forEach((x, o) => {
        p.text(x - 4.1, y, 'ABCDE'[o], 3.3, { alinea: 'center' });
        p.casella(`${q}|${o}`, x, y, 4.03);
      });
    }
    p.rect(x0 + 8.3, 141.1, x0 + 8.3, 259.1, { vora: '#1c1c1c' });
  }
}

/** Fa n fulls d'un mateix nivell, amb codis seguits a partir del 101. menes: ids de MENES; quants: de cada mena.
    Si no es diu el nivell («3ESO»), és a l'atzar; amb la mateixa llavor surten els mateixos fulls.
    progres(k) s'espera abans de cada full. Torna { fitxers, clau, veritat: [{ nom, respostes, dubtes: [{ lloc, q, mena }] }] }.
    La clau també és inventada, i cada alumne n'encerta més o menys; una resposta null vol dir que ni una persona ho podria dir. */
export async function fesFulls({ n, menes, quants, correccions, nivell = null, llavor, progres }) {
  const r = atzar(llavor);
  const plans = reparteix(
    r,
    n,
    Q,
    MENES.filter((m) => menes.includes(m.id)),
    quants,
  );
  const aLAtzar = r.sencer(NIVELLS.length);
  const elNivell = nivell ? NIVELLS.indexOf(nivell) : aLAtzar;
  const models = [0, 1].map(() => Array.from({ length: Q }, () => r.sencer(5)));
  // El codi repetit és el d'un full que no té cap altre problema, perquè el dubte sigui de debò
  const net = plans.findIndex((pla) => !pla.pagina && !pla.id);
  const fitxers = [];
  const veritat = [];
  for (const [i, pla] of plans.entries()) {
    await progres?.(i);
    const nom = `simulat ${String(i + 1).padStart(2, '0')}`;
    const codi = 101 + (pla.id === 'codi' ? Math.max(0, net) : i);
    const p = new Paper(r);
    dibuixa(p, codi);
    const dubtes = [];
    if (pla.id) dubtes.push({ lloc: 'id', mena: pla.id });
    if (pla.id !== 'nivell') p.marca(`nivell|${elNivell}`);
    p.marca(`model|${i % 2}`);
    if (pla.id === 'model') p.marca(`model|${1 - (i % 2)}`);
    p.marca(`centenes|${Math.floor(codi / 100)}`);
    p.marca(`desenes|${Math.floor(codi / 10) % 10}`);
    p.marca(`unitats|${codi % 10}`);
    const clares = new Map(correccions ? CLARES.map((mena) => [r.sencer(Q), mena]) : []);
    const encerta = r.entre(0.3, 0.9);
    const respostes = Array.from({ length: Q }, (_, q) => {
      const mena = pla.respostes.get(q) || clares.get(q);
      if (pla.respostes.has(q)) dubtes.push({ lloc: 'resposta', q, mena });
      if (!mena && r() < EN_BLANC) return '_';
      const tria = r() < encerta ? models[i % 2][q] : r.sencer(5);
      return contesta(p, q, 5, tria, mena || 'x');
    });
    if (pla.pagina) {
      p.tapa();
      dubtes.push({ lloc: 'pagina', mena: pla.pagina });
    }
    fitxers.push(await p.escaneja(nom));
    veritat.push({ nom, respostes, dubtes });
  }
  const [A, B] = models.map((m) => m.map((i) => 'ABCDE'[i]));
  return { fitxers, veritat, clau: { [NIVELLS[elNivell]]: { A, B } } };
}
