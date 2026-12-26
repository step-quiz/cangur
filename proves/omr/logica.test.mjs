// node --test proves/omr/logica.test.mjs     Proves de la lògica sense imatges: llista d’alumnes, revisió, forma de les
// marques i simulador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resultat } from '../../js/omr/cangur.js';
import { llegeixLlista, nivellDe } from '../../js/llista.js';
import { coberta, forma as formaDe, repassa, taca } from '../../comu/omr/marques.js';
import { LLEU } from '../../comu/omr/motius.js';
import { atzar, compara, contesta, reparteix } from '../../comu/omr/paper.js';
import { miraMostra } from '../../js/omr/sessio.js';
import {
  alumnesDe,
  context,
  creaFull,
  dubtes,
  dubtesLleus,
  grups,
  nomDe,
  problemes,
  textMotiu,
} from '../../js/omr/revisio.js';
import { MENES } from '../../js/omr/simulador.js';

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
  assert.match(textos(F[12], context(F))[0], /únic full de 4t ESO/);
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

test('les respostes que ningú no ha confirmat passen a la graella amb el que s’ha llegit i marcades', () => {
  const motius = Array(30).fill(0);
  motius[3] = 4;
  motius[7] = 2;
  const F = [full(5, '2ESO', '101', 'B', { motius, respostes: Array(30).fill('_') })];
  F[0].vist.add(7);
  const ctx = context(F);
  const [a, ...altres] = alumnesDe(grups(F, ctx)[0], ctx);
  assert.deepEqual([a.respostes[3], a.motius[3], a.motius[7]], ['_', 4, 0]);
  assert.deepEqual([a.codi, a.model, a.full, altres], ['101', 'B', 5, []]);
});

test('un full que encara no se sap de qui és no passa a la graella', () => {
  const F = [...classe(9), full(10, '2ESO', '103'), full(11, '2ESO', null)];
  const ctx = context(F);
  const codis = alumnesDe(grups(F, ctx)[0], ctx).map((a) => a.codi);
  assert.deepEqual(codis, ['101', '102', '104', '105', '106', '107', '108', '109']);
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

test('un full que ha perdut traços és un sol dubte, i fins que algú el compara queda tot marcat', () => {
  const marcades = (g, ctx) => alumnesDe(g, ctx)[0].motius.filter(Boolean).length;
  const f = full(1, '2ESO', '101', 'A', { motius: Array(30).fill(128) });
  const ctx = context([f]);
  assert.deepEqual(
    dubtes([f], ctx).map((d) => d.tipus),
    ['paper'],
  );
  const g = { nivell: '2ESO', fulls: [f] };
  assert.equal(marcades(g, ctx), 30);
  f.vist.add('paper');
  assert.equal(dubtes([f], ctx).length, 30); // pregunta per pregunta
  for (let q = 0; q < 30; q++) f.vist.add(q);
  assert.equal(dubtes([f], ctx).length, 0);
  assert.equal(marcades(g, ctx), 0);
});

// ─── La forma de les marques i el simulador ──────────────────────────
/** La imatge d'una casella (80 × 80) amb uns quants traços rectes. Les coordenades van de −1 a 1, de marc a marc. */
function casella(traços, gruix = 1.5) {
  const t = new Uint8Array(6400);
  for (const [x0, y0, x1, y1] of traços)
    for (let k = 0; k <= 80; k++) {
      const [x, y] = [x0 + ((x1 - x0) * k) / 80, y0 + ((y1 - y0) * k) / 80].map(
        (v) => 40 + 12.9 * v,
      );
      for (let j = 0; j < 80; j++)
        for (let i = 0; i < 80; i++) if (Math.hypot(i - x, j - y) < gruix) t[j * 80 + i] = 200;
    }
  return t;
}
const X = [
  [-1.1, -1.1, 1.1, 1.1],
  [-1.1, 1.1, 1.1, -1.1],
];
const TIC = [
  [-0.8, -0.1, -0.2, 0.75],
  [-0.2, 0.75, 1.2, -1.1],
];
const RATLLA = [X[1]];
const GARGOT = [-0.8, -0.4, 0, 0.4, 0.8].flatMap((x) => [
  [x - 0.3, 1, x + 0.3, -1],
  [x + 0.3, -1, x + 0.1, 1],
]);

test('una X, un tic i una ratlla es distingeixen per com s’escampen', () => {
  const mida = (traços) => formaDe(casella(traços), 0, 80).amplada;
  assert.ok(mida(X) > 0.9);
  assert.ok(mida(TIC) > 0.28 && mida(TIC) < 0.62, `tic ${mida(TIC)}`);
  assert.ok(mida(RATLLA) < 0.28, `ratlla ${mida(RATLLA)}`);
  assert.equal(mida([]), 0);
  const petita = X.map((t) => t.map((v) => 0.5 * v + 0.2)); // una X petita i descentrada també és una X
  assert.ok(mida(petita) > 0.9);
  assert.equal(taca(casella(X), 0, 80), false);
  assert.equal(taca(casella([[-0.5, -1, -0.5, 1]], 7), 0, 80), true); // mitja casella plena
});

/** La lectura d'una fila. caselles: [traços, estat, probabilitat que ho sigui]. */
function fila(
  v,
  motiu,
  caselles,
  { p = 1, recupera = false, rodones = true, gruix = 1.5, k = 1 } = {},
) {
  const tinta = new Uint8Array(6400 * caselles.length);
  const probs = new Float32Array(4 * caselles.length);
  caselles.forEach(([traços, estat, prob = 1], b) => {
    tinta.set(casella(traços, traços === PLENA ? 4 : gruix), 6400 * b);
    probs[4 * b + estat] = prob;
    probs[4 * b + ((estat + 1) % 4)] = 1 - prob;
  });
  const l = { estats: caselles.map(([, e]) => e), tinta, probs, boli: 1, bit1: false };
  const r = repassa(l, { ini: 0, n: caselles.length, v, p, motiu }, { recupera, rodones, k });
  const { [r.v]: lletra = r.v === -1 ? '_' : '!' } = [...'ABCDE'];
  return [lletra, r.motiu & ~LLEU, !r.motiu ? 'segura' : r.motiu & LLEU ? 'lleu' : 'important'];
}
const PLENA = [-0.8, -0.4, 0, 0.4, 0.8].map((x) => [x, -1, x, 1]);
const buida = [[], 0];

test('la correcció que manen les instruccions no es consulta, encara que la casella plena estigui mal feta', () => {
  assert.ok(coberta(casella(X), 0, 80) < 0.42 && coberta(casella(PLENA, 4), 0, 80) > 0.9);
  assert.deepEqual(fila(1, 33, [[PLENA, 2, 0.8], [X, 1], buida]), ['B', 0, 'segura']);
  assert.deepEqual(fila(0, 1, [[X, 1], buida]), ['A', 0, 'segura']);
  assert.deepEqual(fila(0, 0, [[TIC, 1], buida]), ['A', 0, 'segura']); // un tic s'entén
});

test('dues creus són un dubte important; un gargot i una creu, un de lleu, i es proposa la creu', () => {
  assert.deepEqual(fila(-2, 4, [buida, [X, 1], buida, [X, 1]]), ['!', 4, 'important']);
  assert.deepEqual(fila(-2, 4, [[GARGOT, 1], [X, 1], buida]), ['B', 4, 'lleu']);
});

test('una casella plena i cap creu nova: al Cangur és en blanc i prou; a 4t, un dubte lleu, per si hi ha una rodona', () => {
  assert.deepEqual(fila(-1, 3, [[PLENA, 2], buida]), ['_', 0, 'segura']);
  assert.deepEqual(fila(-1, 2, [[PLENA, 2], buida], { recupera: true }), ['_', 2, 'lleu']);
  assert.deepEqual(fila(-1, 2, [[PLENA, 2], buida], { recupera: true, rodones: false }), [
    '_',
    2,
    'important',
  ]);
  assert.deepEqual(
    fila(-1, 2, [
      [PLENA, 3],
      [PLENA, 2],
    ]),
    ['_', 0, 'segura'],
  ); // encerclada: al Cangur no val
});

test('una sola casella molt carregada es consulta; si és gairebé plena, es proposa que està anul·lada', () => {
  assert.deepEqual(fila(0, 33, [[PLENA, 1, 0.8], buida]), ['_', 35, 'important']);
  const gruixuda = coberta(casella(X, 3.2), 0, 80);
  assert.ok(gruixuda > 0.6 && gruixuda < 0.75, `coberta ${gruixuda}`);
  assert.deepEqual(fila(0, 32, [[X, 1], buida], { gruix: 3.2 }), ['A', 32, 'lleu']);
  assert.deepEqual(fila(0, 33, [[X, 1, 0.9], buida], { gruix: 3.2 }), ['A', 33, 'important']);
});

test('a les caselles petites dels fulls antics, el mateix bolígraf ocupa més lloc', () => {
  assert.deepEqual(fila(0, 32, [[X, 1], buida], { gruix: 3.2, k: 1.2 }), ['A', 0, 'segura']);
  const molta = coberta(casella(X, 5.7), 0, 80);
  assert.ok(molta > 0.9 && molta < 0.97, `coberta ${molta}`);
  assert.deepEqual(fila(-1, 2, [[X, 2], buida], { gruix: 5.7 }), ['_', 0, 'segura']);
  assert.deepEqual(fila(-1, 2, [[X, 2], buida], { gruix: 5.7, k: 1.2 }), ['_', 2, 'important']); // pot ser una creu
  assert.deepEqual(fila(-1, 2, [[PLENA, 2], buida], { k: 1.2 }), ['_', 0, 'segura']);
});

test('un tros de rodona de la fila del costat no passa per una resposta sense dir res', () => {
  const arc = [-0.6, -0.3, 0, 0.3].map((x) => [x, -0.75 + x * x, x + 0.3, -0.75 + (x + 0.3) ** 2]);
  assert.deepEqual(fila(0, 0, [[arc, 1], buida]), ['A', 64, 'lleu']);
});

test('un puntet no és cap marca, i poca certesa o una marca fluixa sí que són un dubte important', () => {
  assert.deepEqual(fila(-1, 1, [[[[0, 0, 0, 0]], 0, 0.93], buida]), ['_', 0, 'segura']);
  assert.deepEqual(fila(0, 1, [[TIC, 1, 0.9], buida], { p: 0.9 }), ['A', 1, 'important']);
  assert.deepEqual(fila(0, 9, [[X, 1, 0.95], buida]), ['A', 9, 'important']);
});

test('una ratlla entre moltes creus es consulta com a dubte lleu; si l’alumne ho fa sempre, no', () => {
  const lectura = (T) => {
    const tinta = new Uint8Array(6400 * T.length);
    const probs = new Float32Array(4 * T.length);
    T.forEach((t, b) => {
      tinta.set(casella(t), 6400 * b);
      probs[4 * b + 1] = 1;
    });
    const files = T.map(() => ({ v: 0, p: 1, motiu: 0 }));
    const F = { files: T.map((_, ini) => ({ ini, n: 1 })), caselles: T.map(() => ({})) };
    const l = { files, estats: T.map(() => 1), tinta, probs, marcs: [], boli: 1, bit1: false };
    return resultat(F, { k: {}, nivells: [], models: [] }, l);
  };
  assert.deepEqual(lectura([X, RATLLA, X, X, X, X]).motius, [0, 64 | LLEU, 0, 0, 0, 0]);
  const r = lectura([RATLLA, TIC, RATLLA, RATLLA, X, X]);
  assert.deepEqual([r.noCreus, r.motius], [4, [0, 0, 0, 0, 0, 0]]);
});

test('els dubtes lleus no es demanen ni queden marcats, i es poden mirar a part', () => {
  const motius = Array(30)
    .fill(0)
    .map((_, q) => ({ 1: 4, 2: 64 | LLEU, 3: 33 | LLEU })[q] || 0);
  const f = full(1, '2ESO', '101', 'A', { motius });
  const ctx = context([f], new Map());
  const deResposta = (D) => D.filter((d) => d.tipus === 'resposta').map((d) => d.q);
  assert.deepEqual(deResposta(dubtes([f], ctx)), [1]);
  assert.deepEqual(deResposta(dubtesLleus([f])), [2, 3]);
  assert.deepEqual(alumnesDe(grups([f], ctx)[0], ctx)[0].motius.filter(Boolean), [4]);
  f.vist.add(2);
  assert.deepEqual(deResposta(dubtesLleus([f])), [3]);
  assert.equal(textMotiu(64 | LLEU), 'Només s’hi veu una ratlla, no una creu.');
  assert.equal(textMotiu(1 | LLEU), 'El lector no n’està prou segur.');
});

/** Un full de mentida que només apunta les marques que s'hi fan. */
function paper(llavor) {
  const marques = [];
  return { r: atzar(llavor), marques, marca: (clau, tipus = 'x') => marques.push([clau, tipus]) };
}

test('el simulador: el mateix atzar dona els mateixos fulls, i cada mena surt els cops que toca', () => {
  const menes = MENES.map(({ id, lloc }) => ({ id, lloc }));
  const plans = () => reparteix(atzar(7), 25, 30, menes, 3);
  assert.deepEqual(plans(), plans());
  const P = plans();
  const cops = (id) =>
    P.reduce(
      (s, f) =>
        s +
        (f.pagina === id) +
        (f.id === id) +
        [...f.respostes.values()].filter((m) => m === id).length,
      0,
    );
  for (const { id } of menes) assert.equal(cops(id), 3, id);
  for (const f of P) if (f.pagina) assert.equal(f.respostes.size + (f.id ? 1 : 0), 0); // un full tapat no porta res més
  assert.equal(reparteix(atzar(1), 5, 30, menes, 3).filter((f) => f.pagina).length, 1);
});

test('el simulador diu la resposta de debò, i null quan ni una persona la sabria', () => {
  const fa = (mena) => {
    const p = paper(3);
    const v = contesta(p, 0, 4, 1, mena);
    return [v, p.marques.map(([clau, tipus]) => `${clau === '0|1' ? 'bona' : 'altra'} ${tipus}`)];
  };
  assert.deepEqual(fa('x'), ['B', ['bona x']]);
  assert.deepEqual(fa('tic'), ['B', ['bona tic']]);
  assert.deepEqual(fa('ratlla'), ['B', ['bona ratlla']]);
  assert.deepEqual(fa('dues'), [null, ['bona x', 'altra x']]);
  assert.deepEqual(fa('anullada'), ['_', ['bona x', 'bona plena']]);
  assert.deepEqual(fa('corregida'), ['B', ['altra x', 'altra plena', 'bona x']]);
  assert.deepEqual(fa('guixada'), ['B', ['altra x', 'altra gargot', 'bona x']]);
  assert.deepEqual(fa('recuperada'), ['B', ['altra x', 'altra plena', 'bona encerclada']]);
  assert.deepEqual(fa('encerclada'), ['_', ['bona encerclada']]);
});

test('la llista de comprovació compta el que s’ha demanat, el que no calia i el que s’ha llegit malament', () => {
  const V = [
    {
      nom: 'a',
      respostes: ['A', null, 'C', 'D'],
      dubtes: [{ lloc: 'resposta', q: 1, mena: 'dues' }],
    },
    { nom: 'b', respostes: ['A', 'B', 'C', 'D'], dubtes: [{ lloc: 'pagina', mena: 'tapat' }] },
  ];
  const lectura = [
    ['A', 0],
    ['!', 2],
    ['C', 2],
    ['B', 1],
  ];
  const llegit = (v, q) => (v.nom === 'b' ? null : { valor: lectura[q][0], dubte: lectura[q][1] });
  const r = compara(V, (v) => (v.nom === 'a' ? 2 : 0), llegit);
  assert.deepEqual([r.respostes, r.errors, r.demes], [4, 1, 1]);
  assert.deepEqual(
    r.dubtes.map((d) => [d.nom, d.vist]),
    [
      ['a', 2],
      ['b', 0],
    ],
  );
});
