// Makes everything that is drawn once and then committed: the sticker PDFs, the
// sample book (PDF, page pictures, ZIP), app icons, share image, app picture.
// Run after changing symbols, stickers or the sample book: npm run assets
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "playwright";
import QRCode from "qrcode";
import { MODES, MODE_IDS, stickerUrl } from "../js/config.js";
import { pack } from "../js/package.js";
import { serve } from "./serve.mjs";

const root = new URL("../", import.meta.url);
const file = (path) => new URL(path, root);
const { origin, close } = await serve(createServer);

const browser = await chromium.launch({ channel: "chrome" });

const html = (body) => `<!doctype html><html lang="de"><meta charset="utf-8"><link rel="stylesheet" href="/tools/print.css"><body>${body}</body></html>`;
async function open(body, options = {}) {
  const page = await browser.newPage(options);
  await page.goto(`${origin}/LICENSE`);
  await page.setContent(html(body), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/* ---- stickers ---- */
async function stickers(withCode) {
  const one = async (id) => {
    const code = withCode ? await QRCode.toString(stickerUrl(id), { type: "svg", margin: 0, errorCorrectionLevel: "M" }) : "";
    return `<div class="label"><div class="sticker ${withCode ? "" : "plain"}"><img class="art" src="/${MODES[id].image}">
      <p>${MODES[id].sticker}</p>${withCode ? `<img class="code" src="data:image/svg+xml;base64,${Buffer.from(code).toString("base64")}">` : ""}</div></div>`;
  };
  const row = (await Promise.all(MODE_IDS.map(one))).join("");
  return `<div class="sheet">${row.repeat(4)}</div>`;
}

/* ---- sample book ---- */
const book = JSON.parse(await readFile(file("beispiel/buch.json"), "utf8"));
const mole = (x, y, h, more = "") => `<image href="/img/symbole/nacht.svg" x="${x}" y="${y}" height="${h}" width="${h * 0.657}" ${more}/>`;
const stars = (n) => Array.from({ length: n }, (_, i) =>
  `<circle cx="${(i * 197 + 60) % 1188}" cy="${(i * 89 + 30) % 300}" r="${2 + (i % 3)}" fill="#f1dec9"/>`).join("");
const moon = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f8d777"/><circle cx="${x - r / 3}" cy="${y - r / 4}" r="${r / 6}" fill="#e8c25f"/><circle cx="${x + r / 4}" cy="${y + r / 3}" r="${r / 8}" fill="#e8c25f"/>`;
const flower = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-14 60 18 100-6 170" fill="none" stroke="#7f8a63" stroke-width="7" stroke-linecap="round"/>${
  [0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="0" cy="-30" rx="15" ry="23" fill="#e9a878" transform="rotate(${a})"/>`).join("")}<circle r="16" fill="#5c3a1c"/></g>`;
const openBook = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 12C-40-14-90-10-120 6l-14 74c40-16 96-14 134 8 38-22 94-24 134-8L120 6C90-10 40-14 0 12z" fill="#2f2c36"/><path d="M0 8C-40-18-90-14-118 2l-12 70c40-14 92-12 130 8 38-20 90-22 130-8L118 2C90-14 40-18 0 8z" fill="#fbf6f0"/><path d="M0 8v72" stroke="#ad5b4f" stroke-width="5"/></g>`;
const scenes = [
  `<rect width="1188" height="552" fill="#f1dec9"/><circle cx="960" cy="110" r="52" fill="#f0a53a"/><path d="M0 170c220-60 420-40 640-10s400 10 548-30v422H0z" fill="#a3b07f"/><path d="M0 215c220-55 420-35 640-8s400 8 548-28v373H0z" fill="#8a6a4f"/><ellipse cx="594" cy="390" rx="290" ry="152" fill="#5c4434"/>${flower(190, 60, 0.6)}${flower(300, 78, 0.45)}${mole(500, 250, 285)}`,
  `<rect width="1188" height="552" fill="#17161c"/><path d="M0 120c300 60 700 40 1188 110v170C800 440 400 470 0 450z" fill="#26232c"/><circle cx="1060" cy="310" r="16" fill="#f8d777"/><circle cx="1060" cy="310" r="38" fill="#f8d777" opacity=".18"/><g><circle cx="520" cy="290" r="40" fill="#fff"/><circle cx="640" cy="290" r="40" fill="#fff"/><circle cx="534" cy="294" r="19"/><circle cx="654" cy="294" r="19"/><circle cx="541" cy="286" r="6" fill="#fff"/><circle cx="661" cy="286" r="6" fill="#fff"/><path d="M480 296h-60M560 286c14-12 26-12 40 0M680 296h60" stroke="#77727f" stroke-width="6" fill="none"/></g>`,
  `<rect width="1188" height="552" fill="#4e556a"/>${stars(9)}<path d="M0 420c260-70 560-60 1188-10v142H0z" fill="#7f8a63"/><path d="M720 450c20-90 80-130 150-130s130 50 150 130z" fill="#6b4f3a"/><path d="M800 350c40-24 90-24 130 0" stroke="#52392a" stroke-width="10" fill="none" stroke-linecap="round"/>${flower(470, 190, 1.7)}`,
  `<rect width="1188" height="552" fill="#363c50"/>${stars(12)}<path d="M760 190 380 470h470z" fill="#f8d777" opacity=".35"/>${moon(800, 150, 105)}<path d="M820 250a52 52 0 0 1 20-100 80 80 0 0 1 150-10 60 60 0 0 1 50 110z" fill="#b9bfcd"/><path d="M0 460c320-50 700-40 1188-8v100H0z" fill="#6f7a56"/>${openBook(590, 420, 1.1)}`,
  `<rect width="1188" height="552" fill="#262b3b"/>${stars(24)}${moon(970, 130, 75)}<path d="M0 440c320-60 760-50 1188 0v112H0z" fill="#5d6749"/>${mole(480, 120, 385)}<g fill="#f1dec9" font-family="Jost" font-weight="500"><text x="770" y="230" font-size="44">Z</text><text x="815" y="180" font-size="60">Z</text></g>`,
];
const bookHtml = book.pages.map((page, i) =>
  `<div class="page"><svg viewBox="0 0 1188 552" preserveAspectRatio="xMidYMid slice">${scenes[i]}</svg><p>${page.text}</p></div>`).join("");

await mkdir(file("druck/"), { recursive: true });
await Promise.all([
  ["druck/aufkleber.pdf", await stickers(true), false],
  ["druck/aufkleber-ohne-code.pdf", await stickers(false), false],
  ["druck/beispielbuch.pdf", bookHtml, true],
].map(async ([name, body, landscape]) => {
  const page = await open(body);
  await page.pdf({ path: file(name).pathname, format: "A4", landscape, printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await page.close();
}));

/* ---- pictures of stickers and pages ---- */
{
  const page = await open(await stickers(true), { viewport: { width: 800, height: 1130 }, deviceScaleFactor: 2 });
  for (const [i, id] of MODE_IDS.entries()) {
    await page.locator(".sticker").nth(i).screenshot({ path: file(`img/aufkleber-${MODES[id].code}.png`).pathname, omitBackground: true });
  }
  await page.close();
}
const pictures = [];
{
  const page = await open(bookHtml, { viewport: { width: 1130, height: 800 } });
  for (let i = 0; i < book.pages.length; i++) pictures.push(await page.locator(".page").nth(i).screenshot({ type: "jpeg", quality: 82 }));
  await page.close();
}
const pages = book.pages.map((page, i) => ({ ...page, id: String(i) }));
const zip = await pack([{ ...book, pages }], async (_, id, kind) => {
  if (kind === "picture") return new Blob([pictures[id]], { type: "image/jpeg" });
  const audio = await readFile(file(`beispiel/audio/${Number(id) + 1}-${kind}.mp3`)).catch(() => null);
  return audio && new Blob([audio], { type: "audio/mpeg" });
});
await writeFile(file("beispiel/mika.zip"), Buffer.from(await zip.arrayBuffer()));

/* ---- icons and share image ---- */
const icon = (size, inset) => `<div style="width:${size}px;height:${size}px;background:#f1dec9;display:grid;place-items:center"><img src="/img/symbole/logo.svg" style="width:${100 - inset}%"></div>`;
for (const [name, size, inset] of [["icon-180", 180, 16], ["icon-192", 192, 16], ["icon-512", 512, 16], ["icon-maskable", 512, 38]]) {
  const page = await open(icon(size, inset), { viewport: { width: size, height: size } });
  await page.screenshot({ path: file(`img/${name}.png`).pathname });
  await page.close();
}
{
  const page = await open(`<div style="width:1200px;height:630px;background:#f1dec9;display:flex;align-items:center;gap:60px;padding:70px">
    <img src="/img/symbole/logo.svg" style="width:380px"><div><div style="font-size:92px;line-height:1.05;color:#4e556a">ReadMyBook</div>
    <div style="font-size:42px;color:#b5483e;line-height:1.25;margin-top:14px">lass dir deine Lieblingsbücher vorlesen</div></div></div>`, { viewport: { width: 1200, height: 630 } });
  await page.screenshot({ path: file("img/teilen.png").pathname });
  await page.close();
}

/* ---- the app as shown on the start page ---- */
{
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, serviceWorkers: "block", colorScheme: "light" });
  const page = await context.newPage();
  await page.goto(`${origin}/app/`);
  await page.waitForSelector("[data-ready]");
  await page.waitForSelector("#current-picture:not([hidden])");
  await page.waitForTimeout(300);
  await page.screenshot({ path: file("img/app.png").pathname });
  await page.goto(`${origin}/app/#/aufnehmen`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: file("img/app-aufnahme.png").pathname });
  await context.close();
}
await browser.close();
close();
