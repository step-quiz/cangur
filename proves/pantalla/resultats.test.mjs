// Les notes, la taula de resultats i els documents.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAU, VETERA, clauDe, corrector } from './ajudes.mjs';

const MEMORIA = { ...VETERA, 'cangur-clau': clauDe('3ESO') };
const files = (c) =>
  c.p
    .locator('.resultats tbody tr')
    .evaluateAll((v) => v.map((f) => [...f.cells].map((x) => x.textContent)));

/** Tres alumnes de 3r: 150 punts, 30 punts i a mig entrar. */
async function ambTres(t, memoria = MEMORIA) {
  const c = await corrector(t, { memoria });
  await c.aMa();
  await c.p.locator('#fitxa-nom').fill('Zoe Vila');
  await c.alumne('101', 'A', CLAU.A);
  await c.p.keyboard.press('Enter');
  await c.p.locator('#fitxa-nom').fill('Àlex Roca');
  await c.alumne('102', 'B', '_'.repeat(30));
  await c.p.keyboard.press('Enter');
  await c.p.locator('#fitxa-nom').fill('Martí Pons');
  await c.alumne('103', 'A', CLAU.A.slice(0, 10));
  return c;
}

test('la nota es veu mentre es corregeix, amb els errors, i es pot amagar', async (t) => {
  const c = await corrector(t, { memoria: MEMORIA });
  await c.aMa();
  await c.alumne('101', 'A', `A${CLAU.A.slice(1, 29)}`);
  assert.equal(await c.text('.respostes .nota'), '', 'a mig entrar no hi ha nota');
  await c.p.keyboard.type('f');
  assert.match(await c.text('.respostes .nota'), /146,25 punts/);
  assert.deepEqual(
    await c.p
      .locator('.casella.error')
      .allInnerTexts()
      .then((v) => v.map((x) => x.replace(/\s+/g, ' ').trim())),
    ['1 A E'],
  );
  await c.boto('Punts i errors a la vista').click();
  assert.equal(await c.p.locator('.casella.error').count(), 0);
  assert.equal(await c.text('.respostes .nota'), '');
});

test('la taula s’ordena, es copia i porta a l’alumne', async (t) => {
  const c = await ambTres(t);
  await c.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await c.pas('Resultats').click();
  assert.match(
    await c.text('.avisos-resultats'),
    /Hi ha respostes per entrar.*103 Martí Pons \(20\)/,
  );
  assert.deepEqual(
    (await files(c)).map((f) => [f[0], f[6]]),
    [
      ['101', '150,00'],
      ['102', '30,00'],
      ['103', '60,00'],
    ],
  );
  await c.boto(/^Nom/).click();
  assert.deepEqual(
    (await files(c)).map((f) => f[1]),
    ['Àlex Roca', 'Martí Pons', 'Zoe Vila'],
    'en ordre alfabètic català',
  );
  await c.boto(/^Total/).click();
  assert.deepEqual(
    (await files(c)).map((f) => f[6]),
    ['150,00', '60,00', '30,00'],
    'primer els punts més alts',
  );
  await c.boto('Copiar la taula').click();
  await c.boto('Copiada ✓').waitFor();
  const [cap, primera] = (await c.p.evaluate(() => navigator.clipboard.readText())).split('\n');
  assert.equal(
    cap,
    'Codi\tNom\tModel\t3 punts\t4 punts\t5 punts\tTotal\tEncerts\t%\tErrors\tBlanc\tNo vàl.',
  );
  assert.equal(primera, '101\tZoe Vila\tA\t37,50\t50,00\t62,50\t150,00\t30\t100 %\t0\t0\t0');
  await c.p.locator('.resultats tbody tr', { hasText: 'Àlex' }).click();
  assert.equal(await c.ara(), '102');
});

test('sense la clau d’un model no s’inventa cap nota', async (t) => {
  const { A } = clauDe('3ESO')['3ESO'];
  const c = await ambTres(t, { ...VETERA, 'cangur-clau': { '3ESO': { A } } });
  assert.match(await c.pas('Clau').innerText(), /només el model A/);
  await c.pas('Resultats').click();
  assert.match(
    await c.text('.avisos-resultats'),
    /Falta la clau del model B, i no puc puntuar 102 Àlex Roca/,
  );
  assert.equal((await files(c))[1][6], '');
});

test('es baixen els quatre documents, amb el nivell i la data al nom', async (t) => {
  const c = await ambTres(t);
  await c.boto('Baixar').click();
  const noms = [];
  for (const b of await c.p.locator('.baixar .formats .boto').all()) {
    const { nom, dades } = await c.baixa(b);
    noms.push(nom.replace(/\d{4}-\d\d-\d\d/, 'DATA'));
    assert.ok(dades.length > 3000, nom);
    assert.equal(dades.subarray(0, 2).toString(), nom.endsWith('.pdf') ? '%P' : 'PK');
  }
  assert.deepEqual(noms, [
    'cangur_3ESO_DATA.xlsx',
    'cangur_3ESO_DATA.pdf',
    'respostes_3ESO_DATA.xlsx',
    'clau-cangur_DATA.xlsx',
    'feina-cangur_3ESO_DATA.xlsx',
  ]);
});

test('amb més d’un nivell hi ha una pestanya per a cada un i una de tots', async (t) => {
  const c = await corrector(t, {
    memoria: { ...VETERA, 'cangur-clau': { ...clauDe('3ESO'), ...clauDe('1BAT') } },
  });
  await c.aMa('1r BAT');
  await c.alumne('101', 'A', CLAU.A);
  await c.p.getByRole('tab', { name: /3r/ }).click();
  await c.boto(/^Alumne$/).click();
  await c.alumne('101', 'B', CLAU.B);
  await c.pas('Resultats').click();
  const pestanyes = c.p.locator('dialog [role=tab]');
  assert.deepEqual(await pestanyes.allInnerTexts(), ['3r ESO · 1', '1r BAT · 1', 'Tots · 2']);
  await pestanyes.last().click();
  assert.deepEqual(
    (await files(c)).map((f) => f.slice(0, 2)),
    [
      ['101', '3r ESO'],
      ['101', '1r BAT'],
    ],
  );
  await c.p.locator('.resultats tbody tr').last().click();
  assert.match(await c.text('.subtitol'), /1r BAT/);
});
