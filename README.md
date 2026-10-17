# Corrector Cangur

Corrector per a la prova **Cangur** (30 preguntes, 5 opcions A–E, models A/B), amb tres funcionalitats principals:

1. **Reconeixement automàtic de respostes (OMR)** via crides directes a la API d'Anthropic (Claude) o de Google (Gemini), des del navegador.
2. **Introducció manual** de les respostes amb un teclat ràpid totalment configurable.
3. **Correcció automàtica** un cop carregada la clau de respostes (.xlsx amb una fila per nivell × model).

A més, les respostes introduïdes es poden **exportar** a `respostes.xlsx` i **tornar a importar** més tard per continuar la feina, i els resultats corregits s'exporten a `cangur_<NIVELL>.xlsx`.

## Estructura

```
cangur/
├── index.html              ← shell HTML
├── README.md               ← aquest fitxer
├── LLICENCIA.md / LICENSE
├── styles/                 ← 4 fulls d'estil
│   ├── tokens.css          (variables + reset)
│   ├── animations.css      (@keyframes)
│   ├── layout.css          (header, grid, panes)
│   └── components.css      (buttons, modals, cells, ...)
└── js/                     ← 16 mòduls ES (entry point: init.js)
    ├── config.js           ← constants (Q=30, COL_RULES, DEFAULT_KEYS, ...)
    ├── state.js            ← single source of truth de l'estat mutable
    ├── utils.js            ← helpers (esc, sleep, fmt)
    ├── render.js           ← sync DOM des de l'estat
    ├── grid.js             ← construcció de la graella 3×10 + kbd ref
    ├── keyboard.js         ← config de tecles (desada a localStorage, clau cangur-keys-v1) + modal
    ├── main-keyboard.js    ← handler global d'entrada de respostes
    ├── navigation.js       ← prev/next alumne, navegació entre cel·les
    ├── student-modal.js    ← modal codi+nom+model A/B + rename inline
    ├── pdf-viewer.js       ← wrapper de pdf.js
    ├── key-loader.js       ← lectura de la clau (.xlsx amb nivells)
    ├── scoring.js          ← càlcul Cangur + modal correct + taula resultats
    ├── export.js           ← exportació .xlsx (respostes + resultats) i importació de respostes desades
    ├── ui.js               ← toast, dropdowns, ESC, beforeunload
    ├── ai-recognizer.js    ← reconeixement automàtic via Claude/Gemini
    └── init.js             ← bootstrap — wire DOM + esdeveniments
```

## Desplegament

Les llibreries externes (SheetJS, ExcelJS i pdf.js) es carreguen des de CDN, de manera que cal connexió a internet.

Els ES modules requereixen un servidor HTTP real (`file://` no funciona). Per desenvolupament local:

```bash
cd cangur
python3 -m http.server 8000
```

Després obre <http://localhost:8000/>.

Per a producció, es pot publicar com a estàtic (GitHub Pages, Netlify, Vercel, etc.).

## Format del fitxer de clau (.xlsx)

Una fila per cada combinació de nivell × model. Primer columna: nom del nivell (admet "Primer ESO model A", "1 BAT B", "Quart ESO", etc.). Columnes 2–31: les 30 respostes (A/B/C/D/E; "C/D" → C). Si el llibre té més d'un full, es demana quin usar.

Nivells suportats: 1ESO, 2ESO, 3ESO, 4ESO, 1BAT, 2BAT.

## Puntuació oficial Cangur

| Bloc      | Base | Encert | Error  |
| --------- | ---- | ------ | ------ |
| 1a (P1–10)  | 7,5  | +3     | −0,75  |
| 2a (P11–20) | 10   | +4     | −1     |
| 3a (P21–30) | 12,5 | +5     | −1,25  |

Blanc i invàlid (?) computen 0 (ni penalitzen ni sumen).

## API Keys per al reconeixement automàtic

L'aplicació crida directament les APIs de Claude i Gemini des del navegador. La clau s'introdueix a la modal del reconeixement i **no es desa enlloc** (només viu en memòria mentre la pestanya és oberta).

Models que es poden triar a la modal (`MODEL_CHOICES` a `js/ai-recognizer.js`), en aquest ordre:

- `claude-sonnet-4-6` (opció per defecte)
- `gemini-2.5-pro` (el que va donar més precisió a les proves del corrector de 4t d'ESO)
- `claude-opus-4-7`
- `gemini-2.5-flash`

També es pot triar la resolució de renderitzat del PDF (≈288, 216 o 144 DPI; per defecte 288).
El mateix fitxer té una taula de preus per model que serveix per estimar el cost de cada
reconeixement.

<!-- atribucio-centre:inici -->

---

Material desenvolupat per **David Arso Civil** per al Departament de Matemàtiques de l'INS Miquel Tarradell.
Contingut sota CC BY-NC-SA 4.0, codi sota llicència MIT. Vegeu [`LLICENCIA.md`](LLICENCIA.md).

<!-- atribucio-centre:final -->
