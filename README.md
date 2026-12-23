# Corrector Cangur

Corrector per a la prova **Cangur** (30 preguntes, 5 opcions A–E, models A/B), amb quatre funcionalitats principals:

1. **Lectura òptica dels fulls escanejats**: nivell, codi, model i les 30 respostes, dins del navegador, sense IA i sense enviar res enlloc.
2. **Reconeixement amb IA** via crides directes a la API d'Anthropic (Claude) o de Google (Gemini), des del navegador. Cal una clau d'API.
3. **Introducció manual** de les respostes amb un teclat ràpid totalment configurable.
4. **Correcció automàtica** un cop carregada la clau de respostes (.xlsx amb una fila per nivell × model).

A més, les respostes introduïdes es poden **exportar** a `respostes.xlsx` (o `respostes_<NIVELL>.xlsx`, si el nivell s'ha llegit dels fulls) i **tornar a importar** més tard per continuar la feina, i els resultats corregits s'exporten a `cangur_<NIVELL>.xlsx`.

## Lectura òptica dels fulls

**Com s'escaneja.** En **escala de grisos** (no en blanc i negre pur) i a 200 ppp o més. Serveixen PDF, JPG i PNG, uns quants alhora, i també fotos de mòbil si el full surt sencer. Si s'escaneja a doble cara, els dorsos en blanc no es compten. L'ordre no importa, i es poden barrejar nivells i fulls d'ESO i de batxillerat.

**Com es fa.**

1. *Llegir-les automàticament* a la finestra inicial, o *Accions → Lectura òptica dels fulls escanejats*. Un centenar de fulls són menys d'un minut.
2. El programa ensenya un resum per nivells i pregunta només el que no veu clar: respostes amb més d'una marca, caselles anul·lades, marques molt fluixes o que no són una X, codis en blanc, repetits o que queden lluny dels altres, fulls que són els únics del seu nivell… Cada dubte surt ampliat al costat del full sencer, i es respon amb les mateixes tecles que l'entrada manual. Retorn accepta la lectura del programa.
3. *Carregar 2ESO* passa aquell nivell al corrector, amb el visor sincronitzat amb el full de cada alumne. El corrector treballa amb un nivell cada cop: la lectura es conserva, i els altres nivells es carreguen després des del mateix menú. Les respostes dubtoses que no s'hagin revisat hi entren pendents (·).

**Llista d'alumnes (opcional).** S'hi pot enganxar la llista del full de càlcul (codi, nom i cognoms; les altres columnes no es miren). Si hi ha més d'un nivell, amb el nom del nivell a sobre de cada llista. Posa els noms i avisa dels codis que no hi són i dels alumnes sense full.

**Què es compta.** El mateix que diuen les instruccions oficials: es marca amb una X i, per corregir, s'ennegreix la casella i es fa una X a la bona. Dues X són una resposta no vàlida (?). Els tics i les ratlles es llegeixen, però s'avisa que la lectura oficial no els compta.

**Fins on arriba.** S'ha mesurat amb fulls **simulats**, no amb fulls reals: 1.744 fulls i 52.320 respostes, i cap de mal llegida sense avisar. En escala de grisos demana que se'n mirin entre un 2 i un 4 %. El detall és a [`js/omr/README.md`](js/omr/README.md). Els primers cops, compara'n uns quants amb el paper. En els escanejos en blanc i negre pur es perden els traços fluixos: el programa els reconeix i, on es nota que en falten, demana que tot el full es compari amb el paper. Són bastants més dubtes que en escala de grisos.

## Estructura

```
cangur/
├── index.html              ← shell HTML
├── README.md               ← aquest fitxer
├── LLICENCIA.md / LICENSE
├── styles/                 ← 5 fulls d'estil
│   ├── tokens.css          (variables + reset)
│   ├── animations.css      (@keyframes)
│   ├── layout.css          (header, grid, panes)
│   ├── components.css      (buttons, modals, cells, ...)
│   └── omr.css             (lectura òptica)
├── proves/omr/             ← simulador de fulls i proves del lector òptic (no el fa servir el web)
└── js/                     ← 18 mòduls ES (entry point: init.js)
    ├── config.js           ← constants (Q=30, COL_RULES, DEFAULT_KEYS, ...)
    ├── state.js            ← single source of truth de l'estat mutable
    ├── utils.js            ← helpers (esc, sleep, fmt)
    ├── render.js           ← sync DOM des de l'estat
    ├── grid.js             ← construcció de la graella 3×10 + kbd ref
    ├── keyboard.js         ← config de tecles (desada a localStorage, clau cangur-keys-v1) + modal
    ├── main-keyboard.js    ← handler global d'entrada de respostes
    ├── navigation.js       ← prev/next alumne, navegació entre cel·les
    ├── student-modal.js    ← modal codi+nom+model A/B + rename inline
    ├── pdf-viewer.js       ← visor dels fulls (PDF o imatges), sincronitzat amb l'alumne
    ├── key-loader.js       ← lectura de la clau (.xlsx amb nivells)
    ├── key-editor.js       ← introducció manual de la clau
    ├── scoring.js          ← càlcul Cangur + modal correct + taula resultats
    ├── export.js           ← exportació .xlsx (respostes + resultats) i importació de respostes desades
    ├── ui.js               ← toast, dropdowns, ESC, beforeunload
    ├── ai-recognizer.js    ← reconeixement automàtic via Claude/Gemini
    ├── omr-ui.js           ← lectura òptica: finestra, revisió de dubtes i càrrega per nivells
    ├── omr/                ← motor de la lectura òptica (C → WebAssembly + mòduls ES; vegeu-ne el README)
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

Abans de corregir, el programa avisa si el nivell triat no és el que s'ha llegit dels fulls, si la clau no té el model d'algun alumne o si queden respostes per entrar.

## API Keys per al reconeixement amb IA

L'aplicació crida directament les APIs de Claude i Gemini des del navegador. La clau s'introdueix a la modal del reconeixement i **no es desa enlloc** (només viu en memòria mentre la pestanya és oberta).

Models que es poden triar a la modal (`MODEL_CHOICES` a `js/ai-recognizer.js`), en aquest ordre:

- `claude-sonnet-4-6` (opció per defecte)
- `gemini-2.5-pro` (el que va donar més precisió a les proves del corrector de 4t d'ESO)
- `claude-opus-4-7`
- `gemini-2.5-flash`

També es pot triar la resolució de renderitzat del PDF (≈288, 216 o 144 DPI; per defecte 288).
El mateix fitxer té una taula de preus per model que serveix per estimar el cost de cada
reconeixement.

## Proves

```bash
node --test proves/omr/logica.test.mjs       # llista d'alumnes i revisió de dubtes (un segon)
cd proves/omr && python3 avalua.py           # el lector amb fulls simulats (uns 2 minuts)
```

La segona demana `numpy`, `opencv-python` i `pillow` (`pip install numpy opencv-python pillow`) i la lletra Liberation Sans (`sudo apt install fonts-liberation`). La columna *errors* ha de ser 0: són respostes mal llegides sense avisar. La resta de l'aplicació es comprova obrint-la al navegador.

<!-- atribucio-centre:inici -->

---

Material desenvolupat per **David Arso Civil** per al Departament de Matemàtiques de l'INS Miquel Tarradell.
Contingut sota CC BY-NC-SA 4.0, codi sota llicència MIT. Vegeu [`LLICENCIA.md`](LLICENCIA.md).

<!-- atribucio-centre:final -->
