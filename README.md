# ReadMyBook

Web app that reads children's books aloud: scan a page, listen. German, free, no account, no backend.

Live: https://github.felix-paul.de/readmybook/ (GitHub Pages, branch `main`, a push is live within minutes)

It began as an Android app (working title "TalkingBooks"). This is the rebuild for the browser with the same symbols and layout; `android-app/` keeps the look back.

```mermaid
flowchart LR
  C[Camera] --> Q{QR code of<br>a sticker?}
  Q -->|yes| M[Reading mode]
  Q -->|no| O[Text recognition<br>Tesseract, WebAssembly]
  O -->|caption of a sticker| M
  O -->|text of a page| P[Page]
  M --> S[Player]
  P --> S
  D[(IndexedDB<br>books, photos, audio)] --> S
  R[Microphone] --> D
  D <-->|ZIP| F[Download and upload]
```

## How it works

| Mode | Plays |
|---|---|
| Autor*in liest vor | the author's recording, otherwise the German voice of the device reads the page's text |
| Meine Eltern lesen mir vor | the family's own recordings only |
| Nachtmodus | its own recording, otherwise the author's plus the description of the picture; dark screen |

- **Pages** are recognised by comparing character trigrams of the scanned text with all stored pages (`js/matching.js`). Pages without text are reached with the arrows.
- **Stickers** carry a QR code `…/app/#modus=<autor|eltern|nacht>`. Without a code, the caption is read. The address in `js/config.js` is printed on paper: if the site moves, the old address needs a redirect.
- **Recordings** are one audio file per page, so a single page can be replaced.
- **Everything stays on the device.** The Content Security Policy in `app/index.html` allows connections to the own origin only, and the tests fail on any foreign request. Only device voices are used (`localService`).
- **Offline:** the service worker stores the app on the first visit and the text recognition (5 MB) a few seconds later.

Limits: Safari deletes data of sites not used for seven days unless the app is on the home screen (explained in the app's help). A device without a German voice cannot read pages that have no recording.

## Work on it

No build step: the folder is the site.

```bash
npm install
npm start            # http://localhost:8000
npm test             # needs Google Chrome; a fake camera films the print templates
npm run build        # after every change to a page or script: sw.js, sitemap.xml, llms.txt
npm run assets       # after a change to symbols, stickers or the sample book: PDFs, icons, screenshots, ZIP
```

The voice of the sample book is made by `tools/make-voice.py` (Piper, only needed when its text changes).

| Folder | Content |
|---|---|
| `index.html`, `aufkleber/`, `android-app/` | website, styles in `css/site.css` |
| `app/`, `js/`, `css/app.css` | the app |
| `druck/` | print templates (generated) |
| `beispiel/` | sample book: text, audio, generated ZIP |
| `img/symbole/` | the drawings, traced to SVG from `img/archiv/anleitung-original.jpg` |
| `vendor/` | Tesseract.js 7, jsQR 1.4, fflate 0.8, licences |

## Credits

Drawings: Klarissa Okfen. Voice of the sample book: [Thorsten-Voice](https://www.thorsten-voice.de) (CC0). Fonts: Jost and Inter (OFL). Code: MIT, see [LICENSE](LICENSE).
