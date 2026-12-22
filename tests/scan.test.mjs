// The camera sees the printed templates; the app has to choose mode and page.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, describe, test } from "node:test";
import { chromium } from "playwright";
import { app, close, origin, pagePicture, root, snapshot } from "./helper.mjs";

after(close);
const png = (name) => readFile(new URL(`img/${name}.png`, root));

async function plainSticker(index) {
  // The sheet without codes exists only as PDF, so the sticker is drawn again here.
  const { MODES, MODE_IDS } = await import("../js/config.js");
  const mode = MODES[MODE_IDS[index]];
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await page.goto(`${origin}/LICENSE`);
  await page.setContent(`<link rel="stylesheet" href="/tools/print.css"><div class="sticker plain"><img class="art" src="/${mode.image}"><p>${mode.sticker}</p></div>`, { waitUntil: "networkidle" });
  const shot = await page.locator(".sticker").screenshot({ omitBackground: true });
  await browser.close();
  return shot;
}

const mode = (page) => page.locator("#modes :checked").inputValue();
const playing = (page) => page.waitForFunction(() => document.querySelector("#play").getAttribute("aria-label") === "Anhalten", null, { timeout: 40000 });

describe("camera", { concurrency: 3 }, () => {
  for (const [name, id] of [["aufkleber-autor", "author"], ["aufkleber-eltern", "parents"], ["aufkleber-nacht", "night"]]) {
    test(`sticker with code: ${id}`, async () => {
      const { browser, page, foreign, errors } = await app({ camera: await snapshot(await png(name), "image/png", 560) });
      await page.click(id === "night" ? "#modes [value=parents]" : "#modes [value=night]");
      await page.click("#scan");
      if (id === "parents") await page.waitForFunction(() => /noch nichts aufgenommen/.test(document.querySelector("#toast").textContent));
      else await playing(page);
      assert.equal(await mode(page), id);
      assert.deepEqual([foreign, errors], [[], []]);
      await browser.close();
    });
  }

  for (const [index, id] of [[0, "author"], [1, "parents"], [2, "night"]]) {
    test(`sticker without code: ${id}`, async () => {
      const { browser, page } = await app({ camera: await snapshot(await plainSticker(index), "image/png", 600) });
      await page.click(id === "night" ? "#modes [value=parents]" : "#modes [value=night]");
      await page.click("#scan");
      await page.waitForFunction(() => !document.querySelector("#camera").open, null, { timeout: 40000 });
      assert.equal(await mode(page), id);
      await browser.close();
    });
  }

  for (const index of [1, 2, 4]) {
    test(`page ${index + 1} is recognised and read`, async () => {
      const { browser, page, foreign, errors } = await app({ camera: await snapshot(await pagePicture(index), "image/jpeg", 660) });
      await page.click("#scan");
      await playing(page);
      assert.equal(await page.textContent("#current-page"), `Seite ${index + 1} von 5`);
      if (index === 1) { // goes on by itself after the page has been read
        await page.waitForFunction(() => document.querySelector("#current-page").textContent === "Seite 3 von 5", null, { timeout: 20000 });
      }
      assert.deepEqual([foreign, errors], [[], []]);
      await browser.close();
    });
  }
});
