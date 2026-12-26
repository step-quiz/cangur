// Que no es perdi res: desar sol, continuar, el fitxer de la feina i els fitxers d'altres anys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAU, VETERA, clauDe, corrector } from './ajudes.mjs';

const P = Array.from({ length: 30 }, (_, i) => ({ titol: `P${i + 1}`, ample: 5 }));

test('es desa sola: si es tanca la pestanya, es continua on era', async (t) => {
  const c = await corrector(t, { memoria: { ...VETERA, 'cangur-clau': clauDe('3ESO') } });
  await c.aMa();
  await c.alumne('101', 'A', CLAU.A);
  await c.p.keyboard.press('Enter');
  await c.alumne('102', 'B', 'ABC_?');
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();
  await c.p.reload();
  assert.match(await c.text('.feines'), /3r ESO\s+2 alumnes/);
  await c.boto('Continuar').click();
  assert.equal(await c.ara(), '102');
  assert.equal(await c.respostes(), `ABC_?${'·'.repeat(25)}`);
  await c.p.keyboard.type('a');
  assert.equal(await c.respostes(), `ABC_?A${'·'.repeat(24)}`, 'el cursor és on el vas deixar');
  await c.p.keyboard.press('PageUp');
  assert.match(await c.text('.respostes .nota'), /150 punts/);
});

test('qui no vol desar res rep l’avís en tancar, i no queda cap nom al navegador', async (t) => {
  const c = await corrector(t, {
    memoria: { 'cangur-desar': false, 'cangur-tecles-vistes': true },
  });
  await c.aMa();
  await c.p.locator('#fitxa-nom').fill('Aina Puig');
  await c.alumne('101', 'A', CLAU.A);
  assert.match(await c.text('.desat'), /Sense desar/);
  await c.respira(900);
  assert.equal(
    await c.p.evaluate(async () =>
      (await import('/comu/magatzem.js')).llista('cangur').then((L) => L.length),
    ),
    0,
  );
  const avis = c.p.waitForEvent('dialog');
  await c.p.evaluate(() => void setTimeout(() => location.reload()));
  const d = await avis;
  assert.equal(d.type(), 'beforeunload');
  await d.dismiss();
  assert.equal(await c.respostes(), CLAU.A, 'si es queda, tot continua igual');
  const { nom } = await c.baixa(c.p.locator('.desat button'));
  assert.match(nom, /^feina-cangur_3ESO_\d{4}-\d\d-\d\d\.xlsx$/);
  assert.match(await c.text('.desat'), /Fitxer baixat/);
  await c.p.keyboard.press('ArrowUp');
  assert.match(await c.text('.desat'), /Fitxer baixat/, 'moure el cursor no és cap canvi');
});

test('el fitxer de la feina s’obre en un altre ordinador amb tot, i avisa si la clau no és la mateixa', async (t) => {
  const c = await corrector(t, { memoria: { ...VETERA, 'cangur-clau': clauDe('3ESO') } });
  await c.aMa();
  await c.p.locator('#fitxa-nom').fill('Łukasz Şahin i Coll');
  await c.alumne('101', 'A', `${CLAU.A.slice(0, 28)}_?`);
  await c.p.getByRole('tab', { name: /4t/ }).click();
  await c.boto(/^Alumne$/).click();
  await c.alumne('201', 'B', CLAU.B);
  await c.boto('Baixar').click();
  const fitxer = await c.baixa(
    c.p.locator('dialog li', { hasText: 'Tota la feina' }).getByRole('button'),
  );
  const altra = clauDe('3ESO');
  altra['3ESO'].A[0] = 'A';

  const d = await corrector(t, { memoria: { ...VETERA, 'cangur-clau': altra } });
  await d.deixa(fitxer);
  assert.match(await d.text('dialog'), /3r ESO A \(pregunta 1\)/);
  await d.boto('Fer servir la del fitxer').click();
  assert.deepEqual(await d.alumnes(), ['101 Łukasz Şahin i Coll']);
  await d.p.locator('.alumnes li button').click();
  assert.equal(await d.respostes(), `${CLAU.A.slice(0, 28)}_?`);
  assert.match(
    await d.text('.respostes .nota'),
    /138,75 punts/,
    'una en blanc (−5) i una de no vàlida (−6,25)',
  );
  await d.p.getByRole('tab', { name: /4t/ }).click();
  assert.deepEqual(await d.alumnes(), ['201']);
});

test('s’obren les respostes desades amb la versió anterior', async (t) => {
  const c = await corrector(t);
  const vell = (meta) => [
    {
      nom: '_meta',
      columnes: [{}, {}],
      files: [['FORMAT', 'cangur-v1'], ['Q', 30], ...meta],
      ocult: true,
    },
    {
      nom: 'Respostes',
      columnes: [{ titol: 'Codi' }, { titol: 'Nom' }, { titol: 'Model' }, ...P],
      files: [
        ['102', 'Biel', 'B', ...CLAU.B],
        ['101', '', 'A', ...`${CLAU.A.slice(0, 29)}—`],
      ],
    },
  ];
  await c.deixa(await c.excel('respostes_2ESO.xlsx', vell([['LEVEL', '2ESO']])));
  await c.p.locator('.alumnes li button').first().waitFor();
  assert.deepEqual(await c.alumnes(), ['101', '102 Biel']);
  assert.match(await c.text('.subtitol'), /2n ESO/);
  assert.equal(await c.respostes(), `${CLAU.A.slice(0, 29)}_`);
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();
  await c.deixa(await c.excel('respostes.xlsx', vell([])));
  await c.p.locator('dialog').getByRole('button', { name: '4t ESO' }).click();
  await c.p.locator('.subtitol', { hasText: '4t ESO · 2 alumnes' }).waitFor();
});

test('un fitxer que no se sap què és ho diu, i no toca res', async (t) => {
  const c = await corrector(t);
  await c.deixa({ nom: 'apunts.docx', dades: 'hola' });
  assert.match(await c.text('.avisos.fixos'), /No sé què fer amb apunts\.docx/);
  await c.deixa({ nom: 'trencat.xlsx', dades: 'això no és cap Excel' });
  await c.p.locator('.avis', { hasText: 'No puc llegir trencat.xlsx' }).waitFor();
  await c.deixa(
    await c.excel('notes.xlsx', [
      { nom: 'Notes', columnes: [{ titol: 'Nom' }, { titol: 'Nota' }], files: [['Aina', 7]] },
    ]),
  );
  await c.p.locator('.avis', { hasText: 'no hi trobo ni respostes ni cap clau' }).waitFor();
  assert.equal(await c.p.locator('.inici').isVisible(), true);
});

test('les feines desades es poden esborrar, i les de fa més de 30 dies desapareixen', async (t) => {
  const c = await corrector(t);
  await c.p.evaluate(async () => {
    const M = await import('/comu/magatzem.js');
    const ara = Date.now;
    const desa = (id, dies) => {
      Date.now = () => ara() - dies * 24 * 3600e3;
      return M.desa(
        { id, prova: 'cangur', resum: { titol: `Feina ${id}`, detall: '1 alumne' }, feina: {} },
        null,
      );
    };
    await desa('vella', 31);
    await desa('nova', 29);
    Date.now = ara;
  });
  await c.p.reload();
  await c.p.locator('.feines', { hasText: 'Feina nova' }).waitFor();
  assert.doesNotMatch(await c.text('.feines'), /vella/);
  await c.p.locator('.feines').getByRole('button', { name: 'Esborrar' }).click();
  await c.boto('Esborrar-la').click();
  await c.p.locator('.feines').waitFor({ state: 'hidden' });
});

test('qui deixa de voler que es desi pot esborrar el que ja hi havia', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('101', 'A', 'AB');
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();
  await c.boto(/Ajuda/).click();
  await c.p.getByText('Què es desa, i on').click();
  await c.p.getByLabel('Desar la feina sola en aquest navegador').click();
  await c.boto('Esborrar-ho').click();
  await c.p.keyboard.press('Escape');
  await c.p.locator('.desat', { hasText: 'Sense desar' }).waitFor();
  const queden = await c.p.evaluate(async () =>
    (await import('/comu/magatzem.js')).llista('cangur'),
  );
  assert.deepEqual(queden, []);
  assert.equal(await c.respostes(), `AB${'·'.repeat(28)}`, 'la feina oberta no es toca');
});

test('la mateixa feina en dues pestanyes: la segona no trepitja la primera', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('101', 'A', 'AB');
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();
  const q = await c.context.newPage();
  await q.goto(c.adreca);
  await q.getByRole('button', { name: 'Continuar' }).click();
  await q.locator('.casella.ara').waitFor();
  await q.keyboard.type('d');
  await q.locator('.desat', { hasText: 'Desant' }).waitFor();
  await q.locator('.desat', { hasText: 'Desat' }).waitFor();
  await c.p.bringToFront();
  await c.p.keyboard.type('hh');
  await c.p.locator('.avis', { hasText: 'oberta en una altra pestanya' }).waitFor();
  const desada = await q.evaluate(async () => {
    const M = await import('/comu/magatzem.js');
    const [f] = await M.llista('cangur');
    return (await M.llegeix(f.id)).feina.seccions[0].alumnes[0].respostes.slice(0, 4);
  });
  assert.deepEqual(desada, ['A', 'B', 'C', null]);
});
