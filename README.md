# Corrector Cangur

Static web app (vanilla ES modules, no build, no server) that corrects the **Cangur** maths contest of a school: 30 questions, 5 options,
models A/B, levels 1r ESO … 2n BAT. Deployed at <https://cangur.step-quiz.net/> by Cloudflare Pages on every commit to `main`.

Audience of this file: a Claude instance with no prior context. UI strings, identifiers and comments are in Catalan; docs in English.

Read next: `comu/README.md` (shared core, half of the code) and, for the optical reader, `js/omr/README.md`.

## What it does

1. **Sheets.** Drop PDF/JPG/PNG scans anywhere. The reader (C → WebAssembly, in a worker) deduces the layout from the scans themselves and reads
   level, code, model and answers. It asks about ~1 % of the answers. All levels are loaded at once, one tab each. Or type the answers by hand.
2. **Answers.** Student list, sheet with the current row highlighted, answer grid. Fixed keys: `A S D F H` or `1`–`5`, `U`/`0` blank, `L` not
   valid, `X` erase, `Tab` next doubt, `Enter` accept / next student. They are not configurable, by decision of the owner.
3. **Key.** One window: paste, open an `.xlsx` or type. It says what it understood and what is missing. Remembered in the browser: it holds no personal data.
4. **Results.** Live score while correcting, sortable table, documents: results (Excel, PDF), answers, key and the whole work (Excel). No CSV, by decision of the owner.

Nothing leaves the browser: no CDN, no analytics, no AI. `_headers` enforces it with a CSP.

## Scoring (`js/puntuacio.js`)

| Block | Start | Right | Wrong |
| --- | --: | --: | --: |
| Questions 1–10 | 7.5 | +3 | −0.75 |
| Questions 11–20 | 10 | +4 | −1 |
| Questions 21–30 | 12.5 | +5 | −1.25 |

Blank: 0. **Not valid (more than one cross): same penalty as a wrong answer.** The official instructions do not cover that case; the teacher decided
it in December 2026 (before, it scored 0). A student without model, or whose key is missing or incomplete, gets no score and the
reason is shown; missing answers count as blank, with a warning. Annulled questions and double answers are not supported:
`C/D` in a key is read as `C`, with a warning.

## Map of `js/`

| File | Role | DOM |
| --- | --- | --- |
| `main.js` | entry point: hands to `munta()` of the shared core what only this exam knows | yes |
| `corrector.js` | the `prova` object of the shared core | no |
| `prova.js` | constants: levels, models, blocks, points | no |
| `puntuacio.js` | score of a student, rows of the results table | no |
| `clau.js` | the key: understanding tables and pasted text, merging, comparing | no |
| `finestra-clau.js` | key window; where the key is kept; what to do when a file brings a different one | yes |
| `llista.js` | level names written in any way (`nivellDe`), pasted class lists | no |
| `fitxer.js` | work ↔ workbook, including files of the previous version | no |
| `documents.js` | downloadable documents and columns of the results | no |
| `finestra-resultats.js` | results window, per level and all together | yes |
| `lectura.js`, `identifica.js` | optical reading window; sheets that nobody knows whose they are | yes |
| `ajuda.js` | help texts | yes |
| `omr/` | optical reader of the Cangur sheet | no |

## Data

- `feina.clau`: `{ '3ESO': { A: [30], B: [30] }, … }`, each answer a letter or `null`.
- Answers: `'A'`…`'E'`, `'_'` blank, `'?'` not valid, `null` not entered. `motius[q]` ≠ 0: a person still has to look at it.
- localStorage: `cangur-clau` (key), `cangur-desar` (consent to autosave), `cangur-pantalla`, `cangur-tecles-vistes`. IndexedDB `step-quiz`: saved works.
- Work file (`feina-cangur_*.xlsx`): one visible sheet per level (`Codi, Nom, Model, P1…P30`; `—` blank, `?` not valid; amber = to look at), a `Clau` sheet and
  a very hidden `_meta` with doubts and sheet numbers by student code. **What is visible wins**, so it can be edited in Excel. Old `respostes*.xlsx`
  (`_meta` FORMAT `cangur-v1`) can still be opened; if they do not say the level, it is asked.
- Key file: one row per level and model, label first (`Primer ESO model A`, `3r ESO B`, `1BAT-A`…) and then the 30 answers; or the same in columns.
  Several sheets are accepted; if they contradict each other, the user chooses.
- A work carries a copy of its key. If it differs from the one in the browser, the user chooses which is right (`reconcilia`).

## Browser support

Chrome/Edge 110, Firefox 115, Safari 16.4 or later (`<dialog>`, WebAssembly SIMD, `toSorted`). ≥ 768 px wide: computers and tablets, not phones.

## Run and test

ES modules need HTTP: `python3 -m http.server 8000`, then <http://localhost:8000/>.

```bash
node --test "comu/proves/*.test.mjs" "proves/unitat/*.test.mjs" proves/omr/logica.test.mjs   # logic, 1 s, no dependencies
node --test "proves/pantalla/*.test.mjs"                                                    # real browser, 2 min
cd proves/omr && python3 avalua.py                                                          # reader accuracy with simulated sheets, 2 min
```

- Browser tests need Playwright (`npm i --no-save playwright && npx playwright install chromium`, or `PLAYWRIGHT=/path/to/playwright` and `NAVEGADOR=/path/to/chrome`).
  They serve the site with the headers of `_headers` and fail on any external request or console error.
- `avalua.py` needs `numpy`, `opencv-python`, `pillow` and the Liberation Sans font. *Errors* (wrong answers nobody is asked about) must stay under 5 in 10,000.
- Format: `npx prettier --write .` (`.prettierrc`). `js/omr/lector.js` and `cangur.js` are excluded on purpose.
- After touching anything in `comu/`: `node comu/eines/empremta.mjs --fes`, and see *Changing something here* in `comu/README.md`.
- After touching `js/omr/lector.c` or `pesos.h`: `sh js/omr/build.sh`, and commit `lector.wasm`.

## Real-world accuracy

48 real sheets (2n d'ESO, 2026): all read, 48 codes right, 3 of 1,440 answers asked, 4 more offered. 1,744 simulated sheets, badly scanned and
photographed ones included: all read, no silent error in 52,320 answers. Pure black-and-white scans lose faint strokes: many more questions are asked. Details in `js/omr/README.md`.

<!-- atribucio-centre:inici -->

---

Material desenvolupat per **David Arso Civil** per al Departament de Matemàtiques de l'INS Miquel Tarradell.
Contingut sota CC BY-NC-SA 4.0, codi sota llicència MIT. Vegeu [`LLICENCIA.md`](LLICENCIA.md).

<!-- atribucio-centre:final -->
