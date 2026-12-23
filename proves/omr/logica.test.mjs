// node --test proves/omr/logica.test.mjs     Proves de la lògica sense imatges: llista d’alumnes i revisió.
import test from 'node:test';
import assert from 'node:assert/strict';
import { llegeixLlista, nivellDe } from '../../js/omr/llista.js';
import { miraMostra } from '../../js/omr/sessio.js';
import {
  context,
  creaFull,
  dubtes,
  grups,
  nomDe,
  perCarregar,
  problemes,
  textMotiu,
} from '../../js/omr/revisio.js';

const full = (pag, nivell, codi, model = 'A', canvis = {}) =>
  creaFull(pag, `pàg. ${pag}`, {
    estat: 'ok',
    forma: 0,
    nivell,
    codi,
    model,
    dubtes: {},
    respostes: Array(30).fill('A'),
    motius: Array(30).fill(0),
    ...canvis,
  });
const classe = (n, nivell = '2ESO') =>
  Array.from({ length: n }, (_, i) => full(i + 1, nivell, String(101 + i)));
const textos = (f, ctx) => problemes(f, ctx).map((p) => p.text);

test('reconeix els nivells escrits de moltes maneres', () => {
  const casos = {
    '1ESO': ['1ESO', '1r ESO', "1r d'ESO", '1r d’ESO', 'Primer ESO', "Llista de 1r d'ESO"],
    '4ESO': ['4t ESO', 'Quart d’ESO C', '4 ESO'],
    '1BAT': ['1 BAT', '1r Batxillerat', '1BATX B', 'CFGM Informàtica'],
    '2BAT': ['2n BATX', '2BAT-B', 'CFGS'],
  };
  for (const [nivell, textos] of Object.entries(casos)) {
    for (const t of textos) assert.equal(nivellDe(t), nivell, t);
  }
  for (const t of ['3r BAT', '12 ESO', 'Marta Batlle', 'codi', ''])
    assert.equal(nivellDe(t), null, t);
});

test('llegeix la llista enganxada del full de càlcul', () => {
  const L = llegeixLlista(
    '2n ESO\ncodi\tnom\tcognom1\tcognom2\n101\tMarta\tPuig\tSerra\tS\tN\tD\n102\tJan\tSoler\t\tS\tN\tH\n\n' +
      '3r ESO\n101;Aina;Roca;Vila\n1BAT\t105\tNil\tCosta',
  );
  assert.deepEqual([...L.keys()], ['2ESO', '3ESO', '1BAT']);
  assert.equal(L.get('2ESO').get('101'), 'Marta Puig Serra');
  assert.equal(L.get('2ESO').get('102'), 'Jan Soler');
  assert.equal(L.get('3ESO').get('101'), 'Aina Roca Vila');
  assert.equal(L.get('1BAT').get('105'), 'Nil Costa');
  assert.equal(llegeixLlista('104 Berta Coll i Prat').get('').get('104'), 'Berta Coll i Prat');
});

test('un full net no té res per revisar', () => {
  const F = classe(12);
  assert.deepEqual(dubtes(F, context(F)), []);
});

test('una llista sense nivells només posa noms si hi ha un sol nivell', () => {
  const L = llegeixLlista('101 Marta Puig');
  const un = classe(3);
  assert.equal(nomDe(context(un, L), '2ESO', '101'), 'Marta Puig');
  const dos = [...classe(3), full(4, '3ESO', '101')];
  assert.equal(nomDe(context(dos, L), '2ESO', '101'), '');
});

test('avisa dels codis repetits als dos fulls, i no es poden confirmar', () => {
  const F = [...classe(9), full(10, '2ESO', '103')];
  F[9].vist.add('id');
  const ctx = context(F);
  assert.match(textos(F[2], ctx)[0], /també surt a pàg\. 10/);
  assert.ok(problemes(F[9], ctx)[0].greu);
  const G = [...classe(9), full(10, '3ESO', '103')];
  assert.deepEqual(dubtes(G, context(G)), []); // en un altre nivell, el mateix codi és correcte
});

test('avisa dels codis que queden lluny dels altres, si no hi ha llista', () => {
  const F = [...classe(12), full(13, '2ESO', '170')];
  assert.match(textos(F[12], context(F))[0], /lluny dels altres, que van del 101 al 112/);
  F[12].vist.add('id');
  assert.deepEqual(textos(F[12], context(F)), []);
  assert.deepEqual(grups(F, context(F))[0].falten, []); // el 170 no fa que «faltin» 57 codis
});

test('avisa dels codis que no són a la llista i dels alumnes sense full', () => {
  const F = classe(9);
  const L = llegeixLlista(
    ['2ESO', ...F.slice(1).map((f) => `${f.codi} Nom`), '150 Absent'].join('\n'),
  );
  assert.match(textos(F[0], context(F, L))[0], /no és a la llista/);
  assert.deepEqual(grups(F, context(F, L))[0].falten, ['150']);
});

test('avisa del full que és l’únic del seu nivell', () => {
  const F = [...classe(12), full(13, '4ESO', '113')];
  assert.match(textos(F[12], context(F))[0], /únic full de 4ESO/);
});

test('el que falta o es dubta es demana, i el que confirma una persona ja no', () => {
  const f = full(1, null, '101', 'A', { dubtes: { nivell: 'en blanc', codi: 'dubtós' } });
  const p = problemes(f, context([f]));
  assert.deepEqual(
    p.map((x) => [x.camp, x.greu]),
    [
      ['nivell', true],
      ['codi', false],
    ],
  );
  Object.assign(f, { nivell: '1ESO' }).vist.add('id');
  assert.deepEqual(problemes(f, context([f])), []);
});

test('les respostes que ningú no ha confirmat es carreguen pendents', () => {
  const motius = Array(30).fill(0);
  motius[3] = 4;
  motius[7] = 2;
  const F = [full(5, '2ESO', '101', 'B', { motius, respostes: Array(30).fill('_') })];
  F[0].vist.add(7);
  const ctx = context(F);
  const d = perCarregar(grups(F, ctx)[0], ctx);
  assert.deepEqual([d.map['101'][3], d.map['101'][7], d.pendents], [null, '_', 1]);
  assert.deepEqual([d.order, d.models['101'], d.pages['101']], [['101'], 'B', 5]);
});

test('les pàgines perdudes surten a la revisió; les blanques i les descartades, no', () => {
  const F = [
    creaFull(1, 'pàg. 1', { estat: 'altre' }),
    creaFull(2, 'pàg. 2', { estat: 'blanc' }),
    creaFull(3, 'pàg. 3', { estat: 'dubtos' }),
  ];
  assert.deepEqual(
    dubtes(F, context(F)).map((d) => [d.f.pag, d.tipus]),
    [
      [1, 'pagina'],
      [3, 'pagina'],
    ],
  );
  F[0].estat = 'descartat';
  F[2].estat = 'manual';
  assert.deepEqual(
    dubtes(F, context(F)).map((d) => [d.f.pag, d.tipus]),
    [[3, 'id']],
  );
});

test('diu els dos motius més importants, i la poca certesa només si no n’hi ha cap altre', () => {
  assert.equal(textMotiu(1), 'El lector no n’està prou segur.');
  assert.equal(textMotiu(4 | 1), 'Hi ha més d’una resposta marcada.');
  assert.ok(!textMotiu(2 | 8 | 32).includes('no és clara'));
  assert.ok(textMotiu(128 | 1).includes('mira el paper'));
});

test('la mostra d’un escaneig a doble cara no són només dorsos', async () => {
  for (const n of [1, 2, 60, 120, 300]) {
    const mirades = [];
    await miraMostra(n, (i) => {
      mirades.push(i);
      return i % 2 ? 0 : 150; // els dorsos no tenen caselles
    });
    assert.equal(new Set(mirades).size, mirades.length);
    assert.ok(mirades.filter((i) => i % 2 === 0).length >= Math.min(Math.ceil(n / 2), 25));
  }
});

test('un full que ha perdut traços és un sol dubte, i no es carrega fins que algú el compara', () => {
  const f = full(1, '2ESO', '101', 'A', { motius: Array(30).fill(128) });
  const ctx = context([f]);
  assert.deepEqual(
    dubtes([f], ctx).map((d) => d.tipus),
    ['paper'],
  );
  const g = { nivell: '2ESO', fulls: [f] };
  assert.equal(perCarregar(g, ctx).pendents, 30);
  f.vist.add('paper');
  assert.equal(dubtes([f], ctx).length, 30); // pregunta per pregunta
  for (let q = 0; q < 30; q++) f.vist.add(q);
  assert.equal(dubtes([f], ctx).length, 0);
  assert.equal(perCarregar(g, ctx).pendents, 0);
});
