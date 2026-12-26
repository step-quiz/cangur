// Entrar les respostes amb el teclat, corregir-les i passar d'un alumne a l'altre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAU, corrector } from './ajudes.mjs';

test('el primer dia: pregunta si es desa i ensenya les tecles, un sol cop', async (t) => {
  const c = await corrector(t, { memoria: null });
  await c.aMa('3r ESO');
  await c.p.locator('#fitxa-codi').fill('101');
  await c.p.keyboard.press('b');
  await c.p.keyboard.press('Enter');
  await c.boto('Sí, desa-la sola').click();
  assert.match(await c.text('.presentacio'), /A\s+o\s+1/);
  await c.boto('Som-hi').click();
  await c.p.keyboard.type('asdfh12345ul0');
  assert.equal(await c.respostes(), `ABCDEABCDE_?_${'·'.repeat(17)}`);
  await c.p.reload();
  await c.boto('Continuar').click();
  await c.p.keyboard.press('PageDown');
  await c
    .boto(/Alumne$/)
    .first()
    .click();
  await c.p.keyboard.press('a');
  await c.p.keyboard.press('Enter');
  await c.respira();
  assert.equal(await c.p.locator('dialog[open]').count(), 0, 'no torna a preguntar res');
});

test('trenta respostes, i prou: les de més no fan res', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('101', 'A', CLAU.A);
  assert.equal(await c.respostes(), CLAU.A);
  assert.match(await c.text('.context'), /Alumne complet/);
  await c.p.keyboard.type('asdfh');
  assert.equal(await c.respostes(), CLAU.A);
  assert.equal(await c.ara(), '101', 'només Retorn passa al següent');
  await c.p.keyboard.press('Enter');
  assert.equal(await c.p.locator('#fitxa-codi').inputValue(), '102', 'suggereix el codi següent');
});

test('Ctrl+F, Ctrl+D o una tecla mantinguda no escriuen respostes', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('101', 'A', 'AB');
  for (const k of ['Control+f', 'Control+d', 'Control+a', 'Control+h', 'Alt+a', 'Meta+d'])
    await c.p.keyboard.press(k);
  assert.equal(await c.respostes(), `AB${'·'.repeat(28)}`);
  await c.p.keyboard.down('d');
  for (let i = 0; i < 5; i++) await c.p.keyboard.down('d'); // el teclat la repeteix mentre es manté premuda
  await c.p.keyboard.up('d');
  assert.equal(await c.respostes(), `ABC${'·'.repeat(27)}`);
});

test('un codi repetit avisa, i no canvia res de qui ja el té', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.p.locator('#fitxa-nom').fill('Aina Puig');
  await c.alumne('101', 'A', CLAU.A);
  await c.p.keyboard.press('Enter');
  await c.p.locator('#fitxa-codi').fill('101');
  await c.p.keyboard.press('b');
  await c.p.keyboard.press('Enter');
  assert.match(await c.text('.avis-fitxa'), /El 101 ja hi és: Aina Puig, amb 30 respostes/);
  await c.boto('Anar-hi').click();
  assert.match(await c.text('.respostes h2'), /101 ·\s*Aina Puig/);
  assert.match(await c.text('.respostes .dades'), /Model A/);
  assert.equal(await c.respostes(), CLAU.A);
});

test('X a la primera casella porta a l’alumne anterior, i no n’esborra res fins al segon cop', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('101', 'A', CLAU.A);
  await c.p.keyboard.press('Enter');
  await c.alumne('', 'B', '');
  await c.p.keyboard.press('x');
  assert.equal(await c.ara(), '101');
  assert.equal(await c.respostes(), CLAU.A);
  await c.p.keyboard.press('x');
  assert.equal(await c.respostes(), `${CLAU.A.slice(0, 29)}·`);
});

test('desfer i refer', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('101', 'A', 'ABCDE');
  await c.p.keyboard.press('Control+z');
  await c.p.keyboard.press('Control+z');
  assert.equal(await c.respostes(), `ABC${'·'.repeat(27)}`);
  await c.p.keyboard.press('Control+y');
  assert.equal(await c.respostes(), `ABCD${'·'.repeat(26)}`);
});

test('les fletxes i els clics mouen el cursor, i s’hi pot corregir una resposta', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('101', 'A', CLAU.A);
  await c.p.locator('.graella .casella').nth(12).click();
  await c.p.keyboard.press('b'); // no és cap tecla
  await c.p.keyboard.press('a');
  assert.equal((await c.respostes())[12], 'A');
  await c.p.keyboard.press('ArrowLeft');
  await c.p.keyboard.press('ArrowUp');
  await c.p.keyboard.press('5');
  assert.equal((await c.respostes())[2], 'E', 'de la 14, a l’esquerra la 4 i amunt la 3');
});

test('canviar el nom, el codi i el model, i esborrar un alumne', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('105', 'A', CLAU.A);
  await c.boto('+ nom').click();
  await c.p.locator('#fitxa-nom').pressSequentially('Emma');
  await c.p.locator('#fitxa-nom').click(); // tornar a clicar dins del camp no perd el que s'ha escrit
  await c.p.locator('#fitxa-nom').pressSequentially(' Roca');
  await c.p.keyboard.press('Enter');
  assert.match(await c.text('.respostes h2'), /Emma Roca/);
  await c.boto('Editar').click();
  await c.p.locator('#fitxa-codi').fill('99');
  await c.p.keyboard.press('Enter');
  assert.match(await c.text('.avis-fitxa'), /tres xifres/);
  await c.p.locator('#fitxa-codi').fill('107');
  await c.p.keyboard.press('b');
  await c.p.keyboard.press('Enter');
  assert.deepEqual(await c.alumnes(), ['107 Emma Roca']);
  assert.match(await c.text('.respostes .dades'), /Model B/);
  await c.boto('Editar').click();
  await c.boto('Esborrar l’alumne').click();
  await c.boto('Esborrar').click();
  assert.deepEqual(await c.alumnes(), []);
  await c.boto('Desfer').click();
  assert.deepEqual(await c.alumnes(), ['107 Emma Roca']);
});

test('la llista de classe posa els noms i diu qui falta', async (t) => {
  const c = await corrector(t);
  await c.aMa('2n ESO');
  await c.boto('Cancel·lar').click();
  await c.boto('Llista…').click();
  await c.p
    .locator('dialog textarea')
    .fill('101\tMarta\tPuig\n102\tJan\tSoler\n103\tAina\tRoca\n\n3r ESO\n101\tNil\tCosta');
  assert.match(await c.text('.resum-llista'), /3 alumnes de 2n ESO i 1 alumne de 3r ESO/);
  await c.boto('Posar-los').click();
  assert.deepEqual(await c.alumnes(), ['101 Marta Puig —', '102 Jan Soler —', '103 Aina Roca —']);
  await c.boto(/^Alumne$/).click();
  assert.equal(await c.p.locator('#fitxa-codi').inputValue(), '101');
  assert.equal(await c.p.locator('#fitxa-nom').inputValue(), 'Marta Puig');
  await c.p.locator('#fitxa-codi').fill('102');
  assert.equal(await c.p.locator('#fitxa-nom').inputValue(), 'Jan Soler', 'el nom segueix el codi');
  await c.alumne('', 'B', CLAU.B);
  assert.deepEqual(await c.alumnes(), ['101 Marta Puig —', '102 Jan Soler', '103 Aina Roca —']);
  await c.p.keyboard.press('Enter');
  assert.equal(await c.p.locator('#fitxa-codi').inputValue(), '103');
});

test('cada nivell té la seva pestanya, amb els seus alumnes', async (t) => {
  const c = await corrector(t);
  await c.aMa('1r ESO');
  await c.alumne('101', 'A', CLAU.A);
  await c.p.getByRole('tab', { name: /1B/ }).click();
  await c.boto(/^Alumne$/).click();
  await c.alumne('101', 'B', CLAU.B);
  assert.equal(await c.respostes(), CLAU.B);
  await c.p.getByRole('tab', { name: /1r/ }).click();
  assert.equal(await c.respostes(), CLAU.A);
  assert.match(await c.text('.subtitol'), /1r ESO · 1 alumne$/);
});

test('Tab i Maj+Tab van pels forats que han quedat', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('101', 'A', CLAU.A);
  await c.p.keyboard.press('Enter');
  await c.alumne('102', 'A', CLAU.A);
  for (const [codi, k] of [
    ['101', 4],
    ['102', 20],
  ]) {
    await c.p.locator('.alumnes li button', { hasText: codi }).click();
    await c.p.locator('.graella .casella').nth(k).click();
    await c.p.keyboard.press('x');
  }
  const on = async () => [await c.ara(), await c.p.locator('.casella.ara span').innerText()];
  await c.p.keyboard.press('Tab');
  assert.deepEqual(await on(), ['101', '5']);
  await c.p.keyboard.press('Tab');
  assert.deepEqual(await on(), ['102', '21']);
  await c.p.keyboard.press('Shift+Tab');
  assert.deepEqual(await on(), ['101', '5']);
  assert.match(await c.text('.pas:has-text("Respostes")'), /per mirar/);
});
