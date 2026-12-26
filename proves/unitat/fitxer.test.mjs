// La feina sencera en un llibre d'Excel, i tornar-la a llegir. Aquí un llibre és una llista de fulls amb files de text;
// que l'ExcelJS els escriu i els llegeix bé es comprova a proves/pantalla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { feinaDeLlibre, fullsDeFeina, perCodi } from '../../js/fitxer.js';
import * as F from '../../comu/feina.js';

const text = (v) => (v === null || v === undefined ? '' : String(v));
const llibre = (fulls) =>
  fulls.map(({ nom, columnes, files, ocult = false }) => ({
    nom,
    ocult,
    files: [...(columnes.some((c) => c.titol) ? [columnes.map((c) => c.titol)] : []), ...files].map(
      (f) => f.map(text),
    ),
  }));

const A = [...'EABCEEBEBBEAEEDDDBDBBCEBDDCCDD'];
const amb = (q, v) => A.map((x, i) => (i === q ? v : x));
const motiu = (q, m) => Array.from({ length: 30 }, (_, i) => (i === q ? m : 0));

function feina() {
  let f = F.novaFeina('cangur', { clau: { '3ESO': { A, B: A }, '1BAT': { A } } });
  f = F.afegeixDocument(f, { fitxers: ['3r ESO.pdf'], pagines: 48 }).feina;
  f = F.obreSeccio(f, '3ESO');
  f = F.afegeix(
    f,
    '3ESO',
    [
      F.nouAlumne(30, {
        codi: '101',
        nom: 'Aina Puig',
        model: 'A',
        respostes: amb(4, '_'),
        full: 2,
      }),
      F.nouAlumne(30, {
        codi: '102',
        nom: '',
        model: 'B',
        respostes: amb(29, '?'),
        motius: motiu(7, 4),
        full: 1,
      }),
      F.nouAlumne(30, { codi: '115', nom: 'Oriol Casas' }),
    ],
    perCodi,
  );
  f = F.obreSeccio(f, '1BAT', ['3ESO', '1BAT']);
  return F.afegeix(
    f,
    '1BAT',
    [F.nouAlumne(30, { codi: '201', model: 'A', respostes: amb(0, null) })],
    perCodi,
  );
}
/** Els alumnes de cada secció, tret del número que els ha tocat. */
const net = (f) => f.seccions.map((s) => [s.id, s.alumnes.map((a) => ({ ...a, id: 0 }))]);

test('una feina es desa i es torna a obrir igual', () => {
  const f = feina();
  const { feina: g, avisos } = feinaDeLlibre(llibre(fullsDeFeina(f)));
  assert.deepEqual(avisos, []);
  assert.deepEqual(net(g), net(f));
  assert.deepEqual(g.clau, f.clau);
  assert.deepEqual(g.documents, f.documents);
  assert.equal(g.activa, '3ESO');
  assert.equal(g.creada, f.creada);
});

test('si algú ordena les files o corregeix una resposta a l’Excel, val el que s’hi veu', () => {
  const L = llibre(fullsDeFeina(feina()));
  const eso = L.find((x) => x.nom === '3r ESO');
  eso.files = [eso.files[0], ...eso.files.slice(1).reverse()];
  eso.files.at(-1)[3] = 'D';
  const [a, b] = F.alumnes(feinaDeLlibre(L).feina, '3ESO');
  assert.deepEqual([a.codi, a.respostes[0], a.full], ['101', 'D', 2]);
  assert.deepEqual([b.codi, b.motius[7], b.full], ['102', 4, 1]);
});

test('obre els fitxers de la versió anterior, amb nivell o sense', () => {
  const cap = ['Codi', 'Nom', 'Model', ...A.map((_, i) => `P${i + 1}`)];
  const files = [
    cap,
    ['101', 'Aina', 'a', ...A],
    ['102', '', 'B', ...A.map((v, i) => (i ? v : '—'))],
  ];
  const meta = [
    ['FORMAT', 'cangur-v1'],
    ['Q', '30'],
    ['LEVEL', '2ESO'],
    ['PAGES', '3,1'],
  ];
  const vell = (m) => [
    { nom: '_meta', ocult: true, files: m },
    { nom: 'Respostes', ocult: false, files },
  ];
  const { feina: f } = feinaDeLlibre(vell(meta));
  assert.deepEqual(
    F.alumnes(f, '2ESO').map((a) => [a.codi, a.model, a.full, a.respostes[0]]),
    [
      ['101', 'A', 3, 'E'],
      ['102', 'B', 1, '_'],
    ],
  );
  const r = feinaDeLlibre(vell(meta.slice(0, 2)));
  assert.ok(r.senseNivell);
  assert.equal(F.alumnes(r.posa('4ESO').feina, '4ESO').length, 2);
});

test('els codis repetits, dolents o que falten no fan perdre ningú', () => {
  const cap = ['Codi', 'Nom', 'Model', ...A.map((_, i) => `P${i + 1}`)];
  const files = [
    cap,
    ['101', 'Aina', 'A', ...A],
    ['101', 'Biel', 'A', ...A],
    ['7', 'Carla', 'A', ...A],
    ['', 'Dídac', 'A', ...A],
  ];
  const meta = [
    ['FORMAT', 'cangur-v1'],
    ['LEVEL', '1ESO'],
  ];
  const { feina: f, avisos } = feinaDeLlibre([
    { nom: '_meta', files: meta, ocult: true },
    { nom: 'Respostes', files },
  ]);
  assert.deepEqual(
    F.alumnes(f).map((a) => `${a.codi} ${a.nom}`),
    ['101 Aina', '102 Biel', '103 Carla', '104 Dídac'],
  );
  assert.equal(avisos.length, 3);
});

test('un llibre que no té respostes no es confon amb una feina', () => {
  for (const files of [
    [],
    [
      ['Nivell', 'Model', 'P1'],
      ['3r ESO', 'A', 'E'],
    ],
    [
      ['codi', 'nom'],
      ['101', 'Aina'],
    ],
  ])
    assert.equal(feinaDeLlibre([{ nom: 'Full 1', files }]), null);
});
