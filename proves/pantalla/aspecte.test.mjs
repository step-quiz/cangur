// Que tot hi càpiga i es pugui llegir, a l'ordinador i a la tauleta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAU, VETERA, clauDe, corrector } from './ajudes.mjs';

const MEMORIA = { ...VETERA, 'cangur-clau': clauDe('3ESO') };
const NOM = 'Maria dels Àngels Fernández de la Vega i Puigdollers';
const APARELLS = {
  'portàtil petit': { pantalla: { width: 1280, height: 600 } },
  'pantalla gran': { pantalla: { width: 1920, height: 960 } },
  'tauleta de costat': {
    pantalla: { width: 1024, height: 700 },
    opcions: { hasTouch: true, isMobile: true },
  },
  'tauleta dreta': {
    pantalla: { width: 768, height: 1024 },
    opcions: { hasTouch: true, isMobile: true },
  },
};

/** El que es veu i no està bé: lletra de menys de 13 píxels, text que no hi cap i peces que surten de la pantalla. */
const defectes = (p) =>
  p.evaluate(() => {
    const on = document.querySelector('dialog[open]') || document.body;
    const D = [];
    const diu = (e) => `${e.className || e.tagName} «${e.textContent.trim().slice(0, 30)}»`;
    for (const e of on.querySelectorAll('*')) {
      if (!e.checkVisibility() || e.closest('.nomes-lector')) continue;
      const ambText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const estil = getComputedStyle(e);
      if (ambText && parseFloat(estil.fontSize) < 13)
        D.push(`lletra de ${estil.fontSize}: ${diu(e)}`);
      // els punts suspensius ja són la manera de dir que un nom no hi cap
      const talla = ambText && estil.display !== 'inline' && estil.textOverflow !== 'ellipsis';
      if (talla && e.scrollWidth > e.clientWidth + 1) D.push(`no hi cap: ${diu(e)}`);
      if (e.matches('button, input') && !e.closest('.marc-taula, ul')) {
        const r = e.getBoundingClientRect();
        if (r.right > innerWidth + 1 || r.left < -1) D.push(`surt de la pantalla: ${diu(e)}`);
      }
    }
    if (document.documentElement.scrollWidth > innerWidth)
      D.push('la pàgina es desplaça de costat');
    return D;
  });

for (const [aparell, opcions] of Object.entries(APARELLS)) {
  test(`tot hi cap i es llegeix: ${aparell}`, async (t) => {
    const c = await corrector(t, { memoria: MEMORIA, ...opcions });
    const mira = async (on) => assert.deepEqual(await defectes(c.p), [], on);
    await mira('inici');
    await c.aMa();
    await mira('fitxa');
    await c.p.locator('#fitxa-nom').fill(NOM);
    await c.alumne('101', 'A', CLAU.A.slice(0, 29));
    await mira('a mig entrar');
    await c.p.keyboard.type('f');
    assert.match(await c.text('.respostes h2'), new RegExp(NOM), 'el nom es veu sencer');
    assert.match(await c.text('.respostes .nota'), /150 punts/, 'i no tapa la nota');
    await mira('complet');
    await c.boto('Editar').click();
    await mira('dades de l’alumne');
    await c.boto('Cancel·lar').click();
    for (const [nom, obre] of [
      ['ajuda', () => c.boto(/Ajuda/).click()],
      ['baixar', () => c.boto('Baixar').click()],
      ['clau', () => c.pas('Clau').click()],
      ['resultats', () => c.pas('Resultats').click()],
    ]) {
      await obre();
      await c.respira(60);
      await mira(nom);
      await c.p.keyboard.press('Escape');
    }
  });
}

test('amb el dit: els botons escriuen el mateix que el teclat', async (t) => {
  const c = await corrector(t, { memoria: MEMORIA, ...APARELLS['tauleta de costat'] });
  await c.aMa();
  await c.p.locator('#fitxa-codi').fill('101');
  await c.p.getByRole('radio', { name: 'B' }).tap();
  await c.boto('Començar ↵').tap();
  const dits = c.p.locator('.teclat-dits');
  for (const nom of ['A', 'E', '—', '?', 'C', 'Esborrar'])
    await dits.getByRole('button', { name: nom, exact: true }).tap();
  assert.equal(await c.respostes(), `AE_?${'·'.repeat(26)}`);
});

test('es pot plegar la llista d’alumnes, i es recorda', async (t) => {
  const c = await corrector(t, { memoria: MEMORIA });
  await c.aMa();
  await c.alumne('101', 'A', 'AB');
  const ample = () => c.p.locator('.alumnes').evaluate((e) => e.offsetWidth);
  assert.ok((await ample()) > 200);
  await c.boto('Plegar la llista').click();
  assert.ok((await ample()) < 60);
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();
  await c.p.reload();
  await c.boto('Continuar').click();
  await c.p.locator('.casella.ara').waitFor();
  assert.ok((await ample()) < 60);
});

test('amb el teclat es pot arribar a tot arreu', async (t) => {
  const c = await corrector(t, { memoria: MEMORIA });
  await c.aMa();
  await c.alumne('101', 'A', 'AB');
  await c.p.keyboard.press('Escape'); // surt de la graella
  assert.match(await c.p.evaluate(() => document.activeElement.innerText), /Fulls/);
  await c.p.keyboard.press('Tab');
  await c.p.keyboard.press('Tab');
  assert.match(await c.p.evaluate(() => document.activeElement.innerText), /Clau/);
  await c.p.keyboard.press('Enter');
  await c.p.locator('dialog[open]').waitFor();
  await c.p.keyboard.press('Escape');
  await c.p.keyboard.press('?');
  assert.match(await c.text('dialog'), /Totes les tecles/);
});
