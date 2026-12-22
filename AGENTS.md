# Agent rules for readmybook

- Read `README.md` first. English in code, docs and commits; everything a visitor sees is German.
- No backend, no foreign requests, no tracking. User data lives in IndexedDB and in the files people download.
- No framework and no build step for the app. Libraries are copied into `vendor/` with their licence.
- Modes, address and limits live only in `js/config.js`.
- Never by hand: `sw.js`, `sitemap.xml`, `llms.txt` (`npm run build`), everything in `druck/`, `beispiel/mika.zip`, icons and screenshots (`npm run assets`).
- Run `npm run build && npm test` before every commit. An outdated `sw.js` means visitors keep the old app.
- Imported ZIP files are untrusted: checks belong in `js/package.js`, and text goes into the page as text, never as HTML.
- The address in the QR codes is printed on paper. Do not change it without a redirect.
- Git: small changes go directly on `main`. Ask before committing or pushing.
- Links: this site links out only to d-solve.de (and the old demo video).
