// La clau de respostes i la puntuació del Cangur.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  combina,
  diferencies,
  enFiles,
  esCompleta,
  faltenA,
  filesDeText,
  llegeixClau,
} from '../../js/clau.js';
import { puntua, resultats } from '../../js/puntuacio.js';
import { nouAlumne } from '../../comu/feina.js';

const A = [...'EABCEEBEBBEAEEDDDBDBBCEBDDCCDD'];
const B = [...'CDAEBBACDEEADCBABCDEEDCBAABCDE'];
const fila = (nom, v) => [nom, ...v];

test('entén el nivell i el model escrits de moltes maneres', () => {
  const casos = {
    'Primer ESO model A': ['1ESO', 'A'],
    'Primer ESO model B': ['1ESO', 'B'],
    '1ESOB': ['1ESO', 'B'],
    '1r ESO A': ['1ESO', 'A'],
    '2n ESO model B': ['2ESO', 'B'],
    "3r d'ESO B": ['3ESO', 'B'],
    'Quart ESO A': ['4ESO', 'A'],
    '1r BAT B': ['1BAT', 'B'],
    '2BAT-A': ['2BAT', 'A'],
    'Segon Batxillerat model B': ['2BAT', 'B'],
  };
  for (const [nom, [nivell, model]] of Object.entries(casos)) {
    const { clau, avisos } = llegeixClau([fila(nom, A)]);
    assert.deepEqual(clau, { [nivell]: { [model]: A } }, nom);
    assert.deepEqual(avisos, [], nom);
  }
});

test('el nivell i el model poden ser en caselles separades', () => {
  assert.deepEqual(llegeixClau([['3r ESO', 'B', ...B]]).clau, { '3ESO': { B } });
  assert.deepEqual(llegeixClau([['3r', 'ESO', 'A', ...A]]).clau, { '3ESO': { A } });
  assert.deepEqual(llegeixClau([['1r ESO', 'Model B', ...B]]).clau, { '1ESO': { B } });
});

test('amb capçalera, les columnes manen encara que hi faltin respostes', () => {
  const coixa = A.map((v, i) => (i === 11 || i === 29 ? '' : v));
  const files = [
    ['Nivell', 'Model', ...A.map((_, i) => `P${i + 1}`)],
    ['3r ESO', 'A', ...coixa],
  ];
  const { clau } = llegeixClau(files);
  assert.deepEqual(faltenA(clau['3ESO'].A), [12, 30]);
  assert.equal(clau['3ESO'].A[28], 'D');
});

test('entén el text enganxat, amb tabuladors o sense', () => {
  const text = `3r ESO A: ${A.join('').replace(/(.{5})/g, '$1 ')}\n3r ESO B\t${B.join('\t')}\n`;
  assert.deepEqual(llegeixClau(filesDeText(text)).clau, { '3ESO': { A, B } });
  const senseDosPunts = `2n ESO A ${A.join('')}\n2n ESO B ${B.join(' ')}`;
  assert.deepEqual(llegeixClau(filesDeText(senseDosPunts)).clau, { '2ESO': { A, B } });
  const minuscules = `2n eso b ${B.join('').toLowerCase()}`;
  assert.deepEqual(llegeixClau(filesDeText(minuscules)).clau, { '2ESO': { B } });
});

test('dues línies de lletres, sense nom, són els models A i B del nivell obert', () => {
  const { clau } = llegeixClau(filesDeText(`${A.join('')}\n${B.join('')}`), { nivell: '4ESO' });
  assert.deepEqual(clau, { '4ESO': { A, B } });
  assert.deepEqual(
    llegeixClau(filesDeText(A.join(''))).clau,
    {},
    'sense nivell obert no s’endevina',
  );
});

test('entén la taula posada en columnes', () => {
  const files = [['', '3r ESO A', '3r ESO B'], ...A.map((_, i) => [String(i + 1), A[i], B[i]])];
  assert.deepEqual(llegeixClau(files).clau, { '3ESO': { A, B } });
});

test('diu el que no és una lletra de la A a la E', () => {
  const rara = [...A];
  rara[6] = 'C/D';
  rara[8] = 'X';
  const { clau, avisos } = llegeixClau([fila('3r ESO A', rara)]);
  assert.equal(clau['3ESO'].A[6], 'C');
  assert.equal(clau['3ESO'].A[8], null);
  assert.equal(avisos.length, 2);
  assert.match(avisos[0], /3r ESO A, pregunta 7: hi diu «C\/D»/);
  assert.match(avisos[1], /pregunta 9.*buida/);
});

test('avisa de les files repetides, sense model o d’un nivell que no coneix', () => {
  const r = llegeixClau([fila('3r ESO A', A), fila('3r ESO A', B)]);
  assert.deepEqual(r.clau, { '3ESO': { A } });
  assert.match(r.avisos[0], /més d’una fila de 3r ESO A/);
  const s = llegeixClau([fila('4t ESO', A), fila('4t ESO', B)]);
  assert.deepEqual(s.clau, { '4ESO': { A, B } });
  assert.equal(s.avisos.length, 2);
  const t = llegeixClau([fila('Júnior A', A)]);
  assert.deepEqual(t.clau, {});
  assert.match(t.avisos[0], /No sé de quin nivell/);
});

test('no confon amb una clau una llista d’alumnes ni un full de resultats', () => {
  for (const files of [
    [
      ['codi', 'nom'],
      ['101', 'Marta Puig'],
      ['102', 'Jan Soler'],
    ],
    [
      ['Codi', 'Nom', 'Model', 'Total'],
      ['101', 'Aina', 'A', '96,25'],
    ],
    [],
  ])
    assert.deepEqual(llegeixClau(files).clau, {});
});

test('el que s’escriu es torna a llegir igual', () => {
  const clau = { '1ESO': { A, B }, '2BAT': { B: B.map((v, i) => (i === 3 ? null : v)) } };
  assert.deepEqual(llegeixClau(enFiles(clau)).clau, clau);
  assert.ok(esCompleta(clau['1ESO']) && !esCompleta(clau['2BAT']));
});

test('combina i compara claus', () => {
  const vella = { '1ESO': { A }, '3ESO': { A } };
  const nova = { '3ESO': { A: A.map((v, i) => (i === 6 ? 'A' : v)), B } };
  assert.deepEqual(Object.keys(combina(vella, nova)), ['1ESO', '3ESO']);
  assert.deepEqual(combina(vella, nova)['3ESO'], nova['3ESO']);
  assert.deepEqual(diferencies(vella, nova), [{ nivell: '3ESO', model: 'A', preguntes: [7] }]);
  assert.deepEqual(diferencies(vella, vella), []);
});

test('puntua com el Cangur: 150 si tot és bo, 0 si tot és dolent i 30 en blanc', () => {
  const malament = A.map((v) => (v === 'A' ? 'B' : 'A'));
  assert.equal(puntua(A, A).total, 150);
  assert.equal(puntua(malament, A).total, 0);
  assert.equal(puntua(Array(30).fill('_'), A).total, 30);
  assert.deepEqual(puntua(A, A).parts, [37.5, 50, 62.5]);
});

test('una resposta no vàlida resta com un error, i es compta a part', () => {
  const amb = (q, v) => A.map((x, i) => (i === q ? v : x));
  for (const [q, resta] of [
    [0, 3 + 0.75],
    [10, 4 + 1],
    [20, 5 + 1.25],
  ]) {
    assert.equal(puntua(amb(q, '?'), A).total, 150 - resta);
    assert.equal(puntua(amb(q, '?'), A).noValides, 1);
    assert.equal(puntua(amb(q, '?'), A).errors, 0);
  }
  assert.equal(puntua(amb(0, '_'), A).total, 147);
  assert.equal(puntua(amb(0, null), A).total, 147);
});

test('els resultats no inventen cap nota', () => {
  const alumnes = [
    { codi: '101', model: 'A', respostes: A },
    { codi: '102', model: 'B', respostes: B },
    { codi: '103', model: '', respostes: A },
    { codi: '104', model: 'A' }, // de la llista, sense full
    { codi: '105', model: 'A', respostes: A.map((v, i) => (i < 4 ? null : v)) },
  ].map((a) => nouAlumne(30, a));
  const R = resultats({ id: '3ESO', alumnes }, { A });
  assert.deepEqual(
    R.map((r) => r.alumne.codi),
    ['101', '102', '103', '105'],
  );
  assert.equal(R[0].punts.total, 150);
  assert.match(R[1].perQueNo, /clau del model B/);
  assert.match(R[2].perQueNo, /model/);
  assert.equal(R[3].falten, 4);
  const coixa = { A: A.map((v, i) => (i === 2 ? null : v)) };
  assert.match(resultats({ id: '3ESO', alumnes }, coixa)[0].perQueNo, /no està completa/);
});
