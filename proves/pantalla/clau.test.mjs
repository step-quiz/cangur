// Posar la clau: enganxada, d'un Excel o teclejada, i que no es perdi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAU, clauDe, corrector, fullDeClaus, tecles } from './ajudes.mjs';

const recordada = (c) => c.p.evaluate(() => JSON.parse(localStorage.getItem('cangur-clau')));
const casella = (c, nom) => c.p.locator('.clau-taula').getByRole('button', { name: nom });

test('enganxada: diu què ha entès i què hi falta, i la recorda un altre dia', async (t) => {
  const c = await corrector(t);
  await c.pas('Clau').click();
  await c.p
    .locator('.clau-zona textarea')
    .fill(`3r ESO A: ${CLAU.A}\n3r ESO B: ${CLAU.B.slice(0, 28)}\nJúnior A: ${CLAU.A}`);
  assert.match(await c.text('.clau-entesa'), /He entès 3r ESO A i 3r ESO B \(28 de 30\)/);
  assert.match(await c.text('.clau-entesa'), /No sé de quin nivell és la fila «Júnior A/);
  assert.equal(await recordada(c), null, 'fins que no s’accepta, no es posa');
  await c.boto('Posar aquesta clau').click();
  assert.match(await c.text('.clau-falta'), /3r ESO B: hi falten la 29 i la 30/);
  await c.boto('Fet').click();
  await c.p.reload();
  assert.match(await c.pas('Clau').innerText(), /3r ESO/);
  assert.equal((await recordada(c))['3ESO'].A.join(''), CLAU.A);
});

test('es pot repassar i corregir una sola lletra', async (t) => {
  const c = await corrector(t, { memoria: { 'cangur-clau': clauDe('3ESO') } });
  await c.pas('Clau').click();
  await casella(c, '3r ESO A: completa').click();
  const lletres = () =>
    c.p
      .locator('.clau-zona .casella b')
      .allInnerTexts()
      .then((v) => v.join(''));
  assert.equal(await lletres(), CLAU.A);
  await c.p.locator('.clau-zona .casella').nth(6).click();
  await c.p.keyboard.press('a');
  assert.equal((await recordada(c))['3ESO'].A[6], 'A');
  await c.p.keyboard.press('x'); // esborra la 8, on és ara el cursor
  assert.equal((await recordada(c))['3ESO'].A[7], null);
  await casella(c, '3r ESO A: 29 de 30').waitFor();
});

test('teclejada: cada lletra queda posada encara que es tanqui a mitges', async (t) => {
  const c = await corrector(t);
  await c.pas('Clau').click();
  await c.p.getByRole('tab', { name: 'Teclejar' }).click();
  await c.p.locator('.tria-nivell').getByRole('button', { name: '4t ESO' }).click();
  await c.p.keyboard.type(tecles(CLAU.A.slice(0, 12)));
  await c.p.keyboard.press('Escape');
  assert.equal(await c.p.locator('dialog[open]').count(), 0);
  await c.pas('Clau').click();
  await casella(c, '4t ESO A: 12 de 30').click();
  await c.p.keyboard.type(tecles(CLAU.A.slice(12))); // continua on s'havia quedat
  await c.p.keyboard.press('Enter'); // i passa al model B
  await c.p.keyboard.type(tecles(CLAU.B));
  const { '4ESO': K } = await recordada(c);
  assert.deepEqual([K.A.join(''), K.B.join('')], [CLAU.A, CLAU.B]);
  await c.p.keyboard.press('Control+f');
  await c.p.keyboard.press('x');
  assert.equal(
    (await recordada(c))['4ESO'].B.join(''),
    CLAU.B.slice(0, 29),
    'una X n’esborra una, i no dues',
  );
});

test('d’un Excel, deixat anar a la pantalla d’inici', async (t) => {
  const c = await corrector(t);
  const parts = { 'Primer ESO model A': CLAU.A, '1r ESO B': CLAU.B, '2n BAT B': CLAU.A };
  await c.deixa(await c.excel('clau.xlsx', [fullDeClaus('Full 1', parts)]));
  await c.p.locator('.avis', { hasText: 'Clau posada: 1r ESO i 2n BAT.' }).waitFor();
  const K = await recordada(c);
  assert.deepEqual([K['1ESO'].B.join(''), K['2BAT'].B.join('')], [CLAU.B, CLAU.A]);
});

test('si un Excel en porta més d’una i es contradiuen, pregunta quin full val', async (t) => {
  const c = await corrector(t);
  const full = (nom, text) => fullDeClaus(nom, { '3r ESO A': text });
  await c.deixa(await c.excel('claus.xlsx', [full('2025', CLAU.A), full('2026', CLAU.B)]));
  await c.boto('2026').click();
  await c.p.locator('.avis', { hasText: 'Clau posada' }).waitFor();
  assert.equal((await recordada(c))['3ESO'].A.join(''), CLAU.B);
});

test('una clau diferent de la que hi ha no la substitueix sense preguntar', async (t) => {
  const c = await corrector(t, { memoria: { 'cangur-clau': clauDe('3ESO') } });
  const canviada = `${CLAU.A.slice(0, 6)}A${CLAU.A.slice(7)}`;
  const excel = await c.excel('clau.xlsx', [fullDeClaus('Clau', { '3r ESO A': canviada })]);
  await c.deixa(excel);
  assert.match(await c.text('dialog'), /3r ESO A \(pregunta 7\)/);
  await c.boto('Quedar-me la que tinc').click();
  await c.respira();
  assert.equal((await recordada(c))['3ESO'].A.join(''), CLAU.A);
  await c.deixa(excel);
  await c.boto('Fer servir la del fitxer').click();
  await c.respira();
  assert.equal((await recordada(c))['3ESO'].A.join(''), canviada);
  assert.equal(
    (await recordada(c))['3ESO'].B.join(''),
    CLAU.B,
    'el model B, que no hi era, es conserva',
  );
});

test('esborrar tota la clau', async (t) => {
  const c = await corrector(t, { memoria: { 'cangur-clau': clauDe('3ESO') } });
  await c.pas('Clau').click();
  await c.boto('Esborrar tota la clau').click();
  await c.boto('Esborrar-la').click();
  assert.equal(await recordada(c), null);
  await c.boto('Fet').click();
  assert.match(await c.pas('Clau').innerText(), /encara no hi és/);
});

test('un text enganxat que no s’ha acceptat no es perd sense dir-ho', async (t) => {
  const c = await corrector(t);
  await c.pas('Clau').click();
  await c.p.locator('.clau-zona textarea').fill(`3r ESO A: ${CLAU.A}`);
  await c.p.keyboard.press('Escape');
  await c.boto('Posar-la').click();
  assert.equal((await recordada(c))['3ESO'].A.join(''), CLAU.A);
  assert.equal(await c.p.locator('dialog[open]').count(), 0);
});
