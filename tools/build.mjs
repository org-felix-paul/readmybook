// Makes sw.js, sitemap.xml and llms.txt from the pages and files of this repo.
// `--check` changes nothing and fails when one of them is out of date or a link is dead.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BASE_URL, MODES } from "../js/config.js";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const check = process.argv.includes("--check");
const problems = [];
function output(name, content) {
  if (existsSync(name) && readFileSync(name, "utf8") === content) return;
  if (check) problems.push(`${name} is out of date: npm run build`);
  else { writeFileSync(name, content); console.log("written", name); }
}

const PAGES = ["index.html", "app/index.html", "aufkleber/index.html", "android-app/index.html"];
const list = (folder, pattern) => readdirSync(folder).filter((name) => pattern.test(name)).sort().map((name) => `${folder}/${name}`);

/* ---- links ---- */
for (const page of PAGES) {
  const html = readFileSync(page, "utf8");
  for (const [, link] of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) {
    const path = new URL(link, `http://x/${page}`).pathname.slice(1);
    const target = path === "" || path.endsWith("/") ? `${path}index.html` : path;
    if (!existsSync(target)) problems.push(`${page}: dead link ${link}`);
  }
}

/* ---- service worker: the app is stored at once, everything big on first use ---- */
const shell = [
  "app/index.html", "css/app.css", "fonts/jost.woff2", "manifest.webmanifest", "img/icon-192.png",
  ...list("js", /\.js$/), ...list("img/symbole", /\.svg$/), "vendor/fflate.js", "vendor/jsqr.js", "beispiel/mika.zip",
];
const lazy = list("vendor/tesseract", /./);
const hash = (files) => {
  const sum = createHash("sha256");
  for (const file of files) sum.update(file).update(readFileSync(file));
  return sum.digest("hex").slice(0, 12);
};
const template = readFileSync("tools/sw.template.js", "utf8");
output("sw.js", template
  .replace("__SHELL_VERSION__", hash([...shell, "tools/sw.template.js"])).replace("__OCR_VERSION__", hash(lazy))
  .replace("__SHELL__", JSON.stringify(shell.map((file) => file.replace(/index\.html$/, "")))));

/* ---- sitemap and llms.txt ---- */
const url = (page) => BASE_URL + page.replace(/index\.html$/, "");
output("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map((page) => `  <url><loc>${url(page)}</loc></url>`).join("\n")}
</urlset>
`);
const meta = (page) => {
  const html = readFileSync(page, "utf8");
  return { title: /<title>(.*?)<\/title>/.exec(html)[1], text: /name="description" content="(.*?)"/.exec(html)[1] };
};
output("llms.txt", `# ReadMyBook

> ${meta("index.html").text}

ReadMyBook läuft vollständig im Browser. Es gibt keinen Server, kein Konto und keine API: Wer ein Buch einrichten oder anhören will, braucht den Link zur App und ein Gerät mit Kamera und Mikrofon.

## Seiten

${PAGES.map((page) => `- [${meta(page).title}](${url(page)}): ${meta(page).text}`).join("\n")}

## Druckvorlagen

- [Aufkleber mit QR-Code](${BASE_URL}druck/aufkleber.pdf): A4, 12 Stück
- [Aufkleber ohne QR-Code](${BASE_URL}druck/aufkleber-ohne-code.pdf): A4, 12 Stück
- [Beispielbuch](${BASE_URL}druck/beispielbuch.pdf): fünf Seiten zum Ausprobieren

## Vorlesemodi

${Object.values(MODES).map((mode) => `- ${mode.label}: ${BASE_URL}app/#modus=${mode.code}`).join("\n")}
`);

if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(check ? "all generated files are up to date, no dead links" : "done");
