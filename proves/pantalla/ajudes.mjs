// Ajudes de les proves de pantalla del Cangur: obrir-lo com qui ja el fa servir, i fer-li fulls, claus i llistes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { obre } from '../../comu/proves/banc.mjs';

/** Qui ja hi ha entrat alguna vegada: ha dit si es desa i ja ha vist les tecles. */
export const VETERA = { 'cangur-desar': true, 'cangur-tecles-vistes': true };

export const CLAU = { A: 'EABCEEBEBBEAEEDDDBDBBCEBDDCCDD', B: 'CDAEBBACDEEADCBABCDEEDCBAABCDE' };
export const clauDe = (nivell) => ({ [nivell]: { A: [...CLAU.A], B: [...CLAU.B] } });
/** Un full d'Excel amb claus, per a c.excel(). parts: { 'Primer ESO model A': 'EABCE…' } */
export const fullDeClaus = (nom, parts) => ({
  nom,
  columnes: Array.from({ length: 31 }, () => ({})),
  files: Object.entries(parts).map(([part, text]) => [part, ...text]),
});
/** Una lletra → la tecla que l'escriu. */
export const tecles = (text) =>
  [...text].map((v) => ({ A: 'a', B: 's', C: 'd', D: 'f', E: 'h', _: 'u', '?': 'l' })[v]).join('');

/** Obre el corrector i, en acabar la prova, comprova que no hi ha hagut cap error ni cap petició a fora. */
export async function corrector(t, { memoria = VETERA, ...opcions } = {}) {
  const b = await obre({ memoria, ...opcions });
  t.after(async () => {
    await b.tanca();
    assert.deepEqual(b.problemes, []);
  });
  const p = b.pagina;
  const c = {
    p,
    context: b.context,
    adreca: b.adreca,
    problemes: b.problemes,
    boto: (nom) => p.getByRole('button', { name: nom, exact: typeof nom === 'string' }),
    pas: (nom) => p.locator('.pas', { hasText: nom }),
    text: (selector) => p.locator(selector).innerText(),
    /** «ABC···»: les respostes que es veuen a la graella. */
    respostes: () =>
      p
        .locator('.graella .casella b')
        .allInnerTexts()
        .then((v) => v.map((x) => ({ '': '·', '—': '_' })[x] ?? x).join('')),
    alumnes: () =>
      p.locator('.alumnes li button').evaluateAll((v) =>
        v.map((b) =>
          [...b.children]
            .map((x) => x.textContent.trim())
            .filter(Boolean)
            .join(' '),
        ),
      ),
    ara: () => p.locator('.alumnes li button.ara .codi').innerText(),
    async aMa(nivell = '3r ESO') {
      await p.getByText('Entrar les respostes a mà').click();
      await p.locator('dialog').getByRole('button', { name: nivell }).click();
    },
    /** Entra un alumne sencer amb el teclat: codi, model i respostes. */
    async alumne(codi, model, text) {
      if (codi) await p.locator('#fitxa-codi').fill(codi);
      await p.locator('#fitxa-codi').press(model.toLowerCase());
      await p.keyboard.press('Enter');
      await p.keyboard.type(tecles(text));
    },
    /** Deixa anar fitxers sobre la pàgina: [{ nom, dades (Buffer) }]. */
    async deixa(...fitxers) {
      const F = fitxers.map(({ nom, dades }) => ({
        nom,
        b64: Buffer.from(dades).toString('base64'),
      }));
      await p.evaluate((F) => {
        const dt = new DataTransfer();
        for (const { nom, b64 } of F)
          dt.items.add(new File([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))], nom));
        for (const quin of ['dragenter', 'dragover', 'drop'])
          document.body.dispatchEvent(
            new DragEvent(quin, { dataTransfer: dt, bubbles: true, cancelable: true }),
          );
      }, F);
    },
    /** Prem un botó que baixa un fitxer: { nom, dades }. */
    async baixa(boto) {
      const [d] = await Promise.all([p.waitForEvent('download'), boto.click()]);
      return { nom: d.suggestedFilename(), dades: await readFile(await d.path()) };
    },
    /** Un Excel fet amb el codi de l'aplicació. fulls: com els vol fesLlibre() */
    async excel(nom, fulls) {
      const b64 = await p.evaluate(async (fulls) => {
        const { fesLlibre } = await import('/comu/excel.js');
        const b = new Uint8Array(await (await fesLlibre(fulls)).arrayBuffer());
        return btoa(b.reduce((s, x) => s + String.fromCharCode(x), ''));
      }, fulls);
      return { nom, dades: Buffer.from(b64, 'base64') };
    },
    /** Un PDF amb fulls simulats: lots [{ n, llavor, menes }]. Torna { fitxer, clau, veritat }. */
    async pdf(nom, lots) {
      const r = await p.evaluate(async (lots) => {
        const { fesFulls } = await import('/js/omr/simulador.js');
        const { jspdf } = await import('/comu/llibreries.js');
        const JsPDF = await jspdf();
        const doc = new JsPDF({ unit: 'mm', format: 'a4' });
        const [clau, veritat] = [{}, []];
        let k = 0;
        for (const lot of lots) {
          const { fitxers, ...r } = await fesFulls({
            menes: [],
            quants: 1,
            correccions: false,
            ...lot,
          });
          Object.assign(clau, r.clau);
          veritat.push(...r.veritat);
          for (const f of fitxers) {
            if (k++) doc.addPage();
            doc.addImage(new Uint8Array(await f.arrayBuffer()), 'JPEG', 0, 0, 210, 297);
          }
        }
        return { clau, veritat, b64: doc.output('datauristring').split(',')[1] };
      }, lots);
      return {
        fitxer: { nom, dades: Buffer.from(r.b64, 'base64') },
        clau: r.clau,
        veritat: r.veritat,
      };
    },
    /** Espera que s'acabi la lectura òptica. */
    async llegit() {
      await p
        .locator('.lectura[data-pas="resum"], .lectura[data-pas="error"]')
        .waitFor({ timeout: 120e3 });
    },
    /** Que s'hagi pogut desar i pintar tot. */
    respira: (ms = 150) => p.waitForTimeout(ms),
  };
  return c;
}
