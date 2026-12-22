// Playing, recording, photographing, download and upload, offline.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, describe, test } from "node:test";
import { unpack } from "../js/package.js";
import { app, close, origin, pagePicture, snapshot } from "./helper.mjs";

after(close);
const label = (page, id) => page.getAttribute(id, "aria-label");
const read = async (download) => new Uint8Array(await readFile(await download.path()));

describe("books", { concurrency: 3 }, () => {
  test("play, pause, go on, turn pages; a sticker link opens the mode", async () => {
    const { browser, page, errors } = await app({ hash: "#modus=nacht" });
    assert.equal(await page.locator("#modes :checked").inputValue(), "night");
    assert.ok(await page.evaluate(() => document.documentElement.hasAttribute("data-night")));
    await page.click("#play");
    await page.waitForFunction(() => document.querySelector("#play").getAttribute("aria-label") === "Anhalten");
    await page.click("#play");
    assert.equal(await label(page, "#play"), "Vorlesen");
    await page.click("#play");
    assert.equal(await label(page, "#play"), "Anhalten");
    await page.click("#next");
    await page.waitForFunction(() => document.querySelector("#current-page").textContent === "Seite 2 von 5");
    await page.waitForFunction(() => document.querySelector("#play").getAttribute("aria-label") === "Anhalten");
    await page.click("#back");
    assert.equal(await page.textContent("#current-page"), "Seite 1 von 5");
    assert.deepEqual(errors, []);
    await browser.close();
  });

  test("record two pages, listen, download, load on another device", async () => {
    const { browser, page, errors } = await app({ hash: "#/aufnehmen" });
    await page.click("#record-start");
    await page.waitForSelector("[data-recording]");
    await page.waitForTimeout(1500);
    await page.click("#record-mark");
    await page.waitForFunction(() => /^Seite 2 wird/.test(document.querySelector("#record-page").textContent));
    await page.waitForTimeout(1200);
    await page.click("#record-pause");
    const paused = await page.textContent("#record-time");
    await page.waitForTimeout(1200);
    assert.equal(await page.textContent("#record-time"), paused);
    await page.click("#record-play");
    await page.waitForTimeout(500);
    await page.click("#record-stop");
    await page.waitForFunction(() => document.querySelector("#record-page").textContent === "Seite 2 · aufgenommen");
    await page.click("#record-back");
    assert.equal(await page.textContent("#record-page"), "Seite 1 · aufgenommen");

    await page.click("#record-leave");
    await page.click("#modes [value=parents]");
    await page.click("#play");
    await page.waitForFunction(() => document.querySelector("#current-page").textContent === "Seite 2 von 5", null, { timeout: 15000 });

    await page.goto(`${origin}/app/#/buecher`);
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#export-all")]);
    const file = await read(download);
    const [{ media }] = unpack(file);
    const own = media.filter((m) => m.kind === "parents");
    assert.equal(own.length, 2);
    assert.ok(own.every((m) => m.blob.size > 1000), "recordings hold sound");
    assert.deepEqual(errors, []);
    await browser.close();

    const other = await app({ hash: "#/buecher" });
    await other.page.setInputFiles("#import-file", { name: "b.zip", mimeType: "application/zip", buffer: Buffer.from(file) });
    await other.page.click("text=Ersetzen");
    await other.page.waitForFunction(() => /Aufnahmen: Autor\*in, Eltern, Nacht/.test(document.querySelector("#books").textContent));
    assert.equal(await other.page.locator("#books article").count(), 1);
    await other.browser.close();
  });

  test("own book: photograph pages, then find one again; add and delete", async () => {
    const { browser, page, errors } = await app({ hash: "#/buecher" });
    await page.click("#new-book");
    await page.fill("#question-input", "Mein <b>Test</b>");
    await page.click("#question-buttons button");
    await page.waitForSelector("#photograph:visible");
    await page.click("#photograph");
    const photo = async (index) => ({ name: `${index}.jpg`, mimeType: "image/jpeg", buffer: await snapshot(await pagePicture(index), "image/jpeg", 660) });
    await page.setInputFiles("#photo-files", [await photo(3), await photo(4)]);
    await page.waitForFunction(() => document.querySelector("#camera-status").textContent.startsWith("Seite 3"));
    await page.click("#camera-close");
    await page.waitForFunction(() => {
      const texts = [...document.querySelectorAll("#pages li label:first-of-type textarea")].map((t) => t.value);
      return texts.length === 2 && /Wolke/.test(texts[0]) && /Geschichte/.test(texts[1]);
    }, null, { timeout: 45000 });

    // The sample book holds the same page; without it only the new one is left.
    await page.goto(`${origin}/app/#/buecher`);
    await page.locator("#books article", { hasText: "Mika" }).getByText("Bearbeiten").click();
    await page.click("#delete-book");
    await page.click("#question-buttons .danger");
    await page.waitForFunction(() => document.querySelectorAll("#books article").length === 1);
    assert.equal(await page.textContent("#books h2"), "Mein <b>Test</b>");
    await page.click("#books button");
    await page.click("#scan");
    await page.setInputFiles("#scan-file", await photo(4));
    await page.waitForFunction(() => document.querySelector("#current-page").textContent === "Seite 2 von 2", null, { timeout: 40000 });
    assert.deepEqual(errors, []);
    await browser.close();
  });

  test("works without a connection after the first visit, scanning included", async () => {
    const { browser, context, page } = await app({ serviceWorkers: "allow" });
    const stored = () => page.evaluate(async () => {
      const name = (await caches.keys()).find((n) => n.startsWith("ocr-"));
      return name ? (await (await caches.open(name)).keys()).length : 0;
    });
    for (let i = 0; i < 60 && await stored() < 4; i++) await page.waitForTimeout(500);
    assert.equal(await stored(), 4);
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector("[data-ready]");
    await page.click("#scan");
    await page.setInputFiles("#scan-file", { name: "p.jpg", mimeType: "image/jpeg", buffer: await pagePicture(2) });
    await page.waitForFunction(() => document.querySelector("#current-page").textContent === "Seite 3 von 5", null, { timeout: 40000 });
    await browser.close();
  });
});
