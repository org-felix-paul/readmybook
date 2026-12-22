# ReadMyBook (Android)

Static presentation page of the former Android app **ReadMyBook**, which reads a children's book aloud. Live at https://github.felix-paul.de/readmybook/ (GitHub Pages, branch `main`).

**The project has been relaunched as a web app:** https://d-solve.de/projects/readmybook/. Its source is in `public/projects/readmybook/` of the d-solve.de website, not here. This repository holds only the page about the Android app, not the app's source code.

The app was developed as a complement to a children's book by a private friend, so that children, especially those with busy parents, could have a book read to them by scanning a page. Page recognition used the text recognition of Android's ML Kit; there were three reading modes (the author's recording, the parents' own recording, and the author's recording with audio description). Button designs and graphics were created by Klarissa Okfen.

| File | Content |
|---|---|
| `index.html`, `styles.css`, `favicon.svg`, `img/` | the page, no framework and no build step |
| `app/`, `aufkleber/`, `android-app/` | redirects of addresses used in December 2026; `app/` keeps the reading mode of printed stickers |
| `sw.js` | removes the service worker the web app left behind here |

Preview: `python3 -m http.server 8000`, then open http://localhost:8000.

License: MIT, see [LICENSE](LICENSE).
