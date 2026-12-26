// Els fulls escanejats: llegir-los, revisar els dubtes, passar-los a la graella i el visor.
// Els fulls els dibuixa el simulador (js/omr/simulador.js), i la llavor fa que siguin sempre els mateixos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAU, VETERA, corrector, fullDeClaus } from './ajudes.mjs';

const TOTES = [
  'dues',
  'fluixa',
  'anullada',
  'encerclada',
  'guixada',
  'ratlla',
  'mitja',
  'nivell',
  'model',
  'codi',
  'tapat',
];
/** Espera que el visor ensenyi un full. */
const dibuixat = (c, n) => c.p.locator(`.visor[data-dibuixat="${n}"]`).waitFor();

test('un PDF amb dos nivells passa a la graella d’un sol cop, cada nivell a la seva pestanya', async (t) => {
  const c = await corrector(t);
  const { fitxer, clau, veritat } = await c.pdf('fulls barrejats.pdf', [
    { n: 8, llavor: 3, nivell: '1ESO' },
    { n: 8, llavor: 11, nivell: '3ESO' },
  ]);
  assert.deepEqual(Object.keys(clau), ['1ESO', '3ESO']);
  await c.p.evaluate((k) => localStorage.setItem('cangur-clau', JSON.stringify(k)), clau);
  await c.deixa(fitxer);
  await c.llegit();
  const resum = await c.text('.lectura');
  assert.match(resum, /16 fulls llegits/);
  assert.match(resum, /1r ESO\s+8 fulls · codis 101–108/);
  assert.match(resum, /No queda cap dubte per mirar/);
  await c.boto('Passar 16 alumnes a la graella').click();
  await dibuixat(c, 1);
  assert.equal((await c.alumnes()).length, 8);
  assert.match(await c.pas('Resultats').innerText(), /16 notes/);

  // el que hi ha a la graella és el que hi havia als fulls, alumne per alumne
  for (const [i, v] of veritat.slice(0, 3).entries()) {
    assert.equal(await c.respostes(), v.respostes.join(''), v.nom);
    await dibuixat(c, i + 1);
    await c.p.keyboard.press('PageDown');
  }
  // el visor i la graella són sempre del mateix alumne
  await c.p.getByRole('tab', { name: /3r/ }).click();
  await dibuixat(c, 9);
  await c.boto('Full següent').click();
  assert.equal(await c.ara(), '102');
  await c.boto('Full anterior').click();
  await c.boto('Full anterior').click();
  assert.match(await c.text('.subtitol'), /1r ESO/);
  assert.equal(await c.ara(), '108');
  for (let i = 0; i < 6; i++) await c.p.keyboard.press('PageUp'); // tan de pressa com es pugui
  await dibuixat(c, 2);
  assert.equal(await c.ara(), '102');
});

test('la fila de la pregunta es marca al full, i les dues mides hi caben', async (t) => {
  const c = await corrector(t);
  const { fitxer } = await c.pdf('grup.pdf', [{ n: 5, llavor: 3 }]);
  await c.deixa(fitxer);
  await c.llegit();
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  const caixa = (s) =>
    c.p
      .locator(s)
      .evaluate((e) =>
        (({ left, top, right, bottom }) => ({ left, top, right, bottom }))(
          e.getBoundingClientRect(),
        ),
      );
  await c.p.locator('.graella .casella').nth(16).click();
  const [marca, finestra] = [await caixa('.marca'), await caixa('.finestra-full')];
  assert.ok(
    marca.left >= finestra.left - 1 &&
      marca.right <= finestra.right + 1 &&
      marca.top >= finestra.top &&
      marca.bottom <= finestra.bottom,
    JSON.stringify({ marca, finestra }),
  );
  // la 17 és a la columna del mig i a la setena fila
  const mig = (finestra.left + finestra.right) / 2;
  assert.ok(marca.left < mig && marca.right > mig);
  await c.boto('Sencer').click();
  await c.respira();
  const [paper, f2] = [await caixa('.paper'), await caixa('.finestra-full')];
  assert.ok(paper.bottom <= f2.bottom + 1 && paper.top >= f2.top - 1);
  const raoPaper = (paper.right - paper.left) / (paper.bottom - paper.top);
  assert.ok(Math.abs(raoPaper - 210 / 297) < 0.01, `el full no es deforma: ${raoPaper}`);
  for (let i = 0; i < 4; i++) await c.boto('Més gran').click();
  const gran = await caixa('.paper');
  assert.ok(
    Math.abs((gran.right - gran.left) / (gran.bottom - gran.top) - raoPaper) < 0.005,
    'ni ampliat',
  );
});

test('els dubtes es revisen d’un en un, i els que es deixen queden marcats a la graella', async (t) => {
  const c = await corrector(t);
  const { fitxer } = await c.pdf('amb dubtes.pdf', [
    { n: 10, llavor: 5, nivell: '4ESO', menes: TOTES },
  ]);
  await c.deixa(fitxer);
  await c.llegit();
  const quants = Number(
    (await c.p.getByRole('button', { name: /Revisar/ }).innerText()).match(/\d+/)[0],
  );
  assert.ok(quants >= 5, `${quants} dubtes`);
  await c.boto(/Revisar/).click();
  const vistos = new Set();
  for (let i = 0; i < 3 * quants && (await c.p.locator('.revisio').isVisible()); i++) {
    const titol = await c.text('.revisio .dubte h3');
    vistos.add(titol.replace(/\d+/, 'N'));
    if (titol.startsWith('Pregunta')) {
      await c.p.keyboard.press('ArrowRight'); // es deixa per després
    } else if (titol.startsWith('Pàgina')) {
      await c.p.keyboard.press('Enter');
      assert.equal(await c.text('.revisio .dubte h3'), titol, 'Retorn no descarta una pàgina');
      await c.boto('No és cap full: descartar-la').click();
    } else {
      // es completa el que falta: el nivell dels altres, el model A i, si el codi és repetit, un de lliure
      const problemes = await c.text('.revisio .dubte ul');
      if (/nivell/.test(problemes)) await c.p.locator('.revisio [data-valor="4ESO"]').click();
      if (/model/.test(problemes)) await c.p.keyboard.press('a');
      if (/codi/.test(problemes)) await c.p.locator('.revisio .codi').fill(String(150 + i));
      await c.p.keyboard.press('Enter');
    }
    await c.respira(30);
  }
  assert.deepEqual([...vistos].sort(), [
    'Pregunta N',
    'Pàgina no llegida',
    'Qui és i quina prova fa',
  ]);
  await c.boto(/Passar \d+ alumnes/).click();
  await c.p.locator('.casella.ara.mirar').waitFor();
  assert.match(await c.pas('Respostes').innerText(), /per mirar/);
  assert.notEqual(await c.text('.context p'), '', 'diu per què es dubta');
  // Retorn dona per bo el que s'ha llegit i va al dubte següent
  let queden = await c.p.locator('.alumnes em.mirar').count();
  for (let i = 0; i < 40 && queden; i++) {
    await c.p.keyboard.press('Enter');
    queden = await c.p.locator('.alumnes em.mirar').count();
  }
  assert.equal(queden, 0);
  assert.match(await c.pas('Respostes').innerText(), /alumnes fets/);
});

test('un full que no es pot identificar no passa a la graella, però no es perd', async (t) => {
  const c = await corrector(t);
  const { fitxer } = await c.pdf('sense nivell.pdf', [
    { n: 6, llavor: 3, nivell: '1ESO', menes: ['nivell'] },
  ]);
  await c.deixa(fitxer);
  await c.llegit();
  await c.boto('Passar 5 alumnes a la graella').click();
  assert.match(await c.text('.avisos.fixos'), /No hi ha passat 1 full/);
  assert.match(await c.pas('Fulls').innerText(), /1 per identificar/);
  await c.pas('Fulls').click();
  await c.boto(/Revisar 1 dubte/).click();
  await c.p.locator('.revisio [data-valor="1ESO"]').click();
  await c.p.keyboard.press('Enter');
  await c.boto(/Passar 1 alumne/).click();
  await c.respira();
  assert.equal((await c.alumnes()).length, 6);
  assert.match(await c.pas('Fulls').innerText(), /6 alumnes/);
});

test('tornar a llegir els mateixos codis pregunta quines respostes valen', async (t) => {
  const c = await corrector(t);
  const { fitxer: a, veritat: va } = await c.pdf('primer.pdf', [
    { n: 5, llavor: 3, nivell: '1ESO' },
  ]);
  const { fitxer: b, veritat: vb } = await c.pdf('segon.pdf', [
    { n: 5, llavor: 16, nivell: '1ESO' },
  ]);
  await c.deixa(a);
  await c.llegit();
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  assert.equal(await c.respostes(), va[0].respostes.join(''));
  await c.deixa(b);
  await c.llegit();
  await c.boto(/Passar 5 alumnes/).click();
  assert.match(await c.text('dialog.pregunta'), /ja hi ha respostes de: 101 de 1r ESO/);
  await c.boto('Les que acabo de llegir').click();
  await dibuixat(c, 6);
  assert.equal(await c.respostes(), vb[0].respostes.join(''));
  assert.match(await c.text('.quin'), /de 10/, 'els documents es van afegint');
});

test('«No és seu…» canvia de mans el full amb les respostes', async (t) => {
  const c = await corrector(t);
  const { fitxer, veritat } = await c.pdf('grup.pdf', [{ n: 5, llavor: 3 }]);
  await c.deixa(fitxer);
  await c.llegit();
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  await c.boto('No és seu…').click();
  await c.p.locator('.tria-alumne button', { hasText: '103' }).click();
  await c.boto('Intercanviar-los').click();
  assert.equal(await c.ara(), '103');
  await dibuixat(c, 1);
  assert.equal(await c.respostes(), veritat[0].respostes.join(''));
  await c.p.keyboard.press('PageUp');
  await c.p.keyboard.press('PageUp');
  await dibuixat(c, 3);
  assert.equal(await c.respostes(), veritat[2].respostes.join(''));
  await c.p.keyboard.press('Control+z');
  await dibuixat(c, 1);
  assert.equal(await c.ara(), '101');
});

test('esborrar un alumne deixa el full lliure, i el visor no n’ensenya mai un d’un altre', async (t) => {
  const c = await corrector(t);
  const { fitxer } = await c.pdf('grup.pdf', [{ n: 5, llavor: 3 }]);
  await c.deixa(fitxer);
  await c.llegit();
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  await c.p.keyboard.press('PageDown');
  await dibuixat(c, 2);
  await c.boto('Editar').click();
  await c.boto('Esborrar l’alumne').click();
  await c.boto('Esborrar').click();
  assert.equal(await c.ara(), '103');
  await dibuixat(c, 3);
  await c.boto('Full anterior').click();
  assert.match(await c.text('.missatge'), /El full 2 no és de cap alumne/);
  await c.boto(/^Alumne$/).click();
  await dibuixat(c, 2); // l'alumne nou té el full lliure a la vista
  await c.boto('Cancel·lar').click();
  await dibuixat(c, 3);
});

test('en continuar una feina, es demana el PDF i torna a quedar com abans', async (t) => {
  const c = await corrector(t);
  const { fitxer } = await c.pdf('grup de tarda.pdf', [{ n: 5, llavor: 3 }]);
  await c.deixa(fitxer);
  await c.llegit();
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();
  await c.p.reload();
  await c.boto('Continuar').click();
  await c.p.locator('.missatge', { hasText: 'Els fulls no es desen mai' }).waitFor();
  assert.match(await c.text('.missatge'), /grup de tarda\.pdf/);
  await c.pas('Fulls').click();
  assert.match(await c.text('dialog'), /obre un altre cop grup de tarda\.pdf \(5 pàgines\)/);
  await c.p.keyboard.press('Escape');
  await c.deixa(fitxer);
  await dibuixat(c, 1);
  assert.equal(
    await c.p.locator('dialog[open]').count(),
    0,
    'no els torna a llegir com si fossin nous',
  );
  assert.equal((await c.alumnes()).length, 5);
  await c.p.locator('.graella .casella').nth(4).click();
  await c.p.locator('.marca').waitFor(); // i al cap d'una estona també sap marcar-hi la fila
});

test('entrar les respostes a mà amb els fulls a la vista', async (t) => {
  const c = await corrector(t);
  const { fitxer } = await c.pdf('grup.pdf', [{ n: 5, llavor: 3 }]);
  await c.deixa(fitxer);
  await c.boto('No els llegeixis: entraré jo les respostes').click();
  await c.p.locator('dialog').getByRole('button', { name: '1r ESO' }).click();
  await dibuixat(c, 1);
  await c.alumne('101', 'A', 'ABCDE');
  assert.match(await c.text('.de-qui'), /101/);
  await c.boto(/^Alumne$/).click();
  await dibuixat(c, 2);
  await c.alumne('102', 'B', 'E');
  assert.match(await c.text('.quin'), /Full 2 de 5/);
  assert.equal(await c.ara(), '102');
});

test('uns fulls que no són del Cangur es diuen, i es poden entrar a mà', async (t) => {
  const c = await corrector(t);
  const png = await c.p.evaluate(() => {
    const x = Object.assign(document.createElement('canvas'), {
      width: 1200,
      height: 1700,
    }).getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 1200, 1700);
    x.fillStyle = '#000';
    x.font = '40px serif';
    for (let i = 1; i < 30; i++)
      x.fillText('Això és una redacció, i no cap full de respostes.', 90, 50 * i);
    return x.canvas.toDataURL().split(',')[1];
  });
  await c.deixa({ nom: 'redacció.png', dades: Buffer.from(png, 'base64') });
  await c.llegit();
  assert.match(await c.text('.lectura'), /No s’han pogut llegir/);
  await c.boto('Entrar jo les respostes').click();
  await c.p.locator('dialog').getByRole('button', { name: '2n BAT' }).click();
  await dibuixat(c, 1);
});

test('fulls inventats: porten la clau i no es barregen amb la feina de debò', async (t) => {
  const c = await corrector(t, { memoria: { ...VETERA, 'cangur-clau': null } });
  await c.p.getByText('Provar-ho amb fulls inventats').click();
  await c.p.evaluate(() => (Math.random = () => 0.4321)); // que siguin sempre els mateixos fulls
  await c.boto('Fer els fulls').click();
  await c.llegit();
  assert.match(await c.text('.simulacio'), /llocs? dubtós|llocs dubtosos/);
  await c.boto(/Passar \d+ alumne/).click();
  await c.respira();
  assert.match(await c.text('.desat'), /Fulls inventats/);
  assert.match(await c.pas('Resultats').innerText(), /not/);
  assert.equal(
    await c.p.evaluate(() => localStorage.getItem('cangur-clau')),
    'null',
    'la clau inventada no es recorda',
  );

  // si arriba una clau de debò, els inventats es tanquen: no es comparen ni es barregen
  await c.deixa(await c.excel('clau.xlsx', [fullDeClaus('Clau', { '3r ESO A': CLAU.A })]));
  await c.p.locator('.avis', { hasText: 'Clau posada: 3r ESO' }).waitFor();
  assert.equal(await c.p.locator('dialog').count(), 0);
  assert.match(await c.pas('Clau').innerText(), /3r ESO/);
  await c.p.locator('.inici').waitFor();
  assert.equal(await c.p.locator('.feines').isVisible(), false, 'no es desa');
});
