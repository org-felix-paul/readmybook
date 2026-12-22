import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { strToU8, zipSync } from "../vendor/fflate.js";
import { MODES, MODE_IDS, stickerUrl } from "../js/config.js";
import { findPage, modeFromCode, modeFromText } from "../js/matching.js";
import { pack, unpack } from "../js/package.js";

const sample = JSON.parse(await readFile(new URL("../beispiel/buch.json", import.meta.url), "utf8"));
const books = [{ id: "a", pages: sample.pages }];

test("a sticker is known by its code and by its caption", () => {
  for (const id of MODE_IDS) {
    assert.equal(modeFromCode(stickerUrl(id)), id);
    assert.equal(modeFromText(MODES[id].sticker), id);
  }
  assert.equal(modeFromCode("https://example.org/"), null);
  assert.equal(modeFromText("rneine Eltem lesen mir vor"), "parents");
  assert.equal(modeFromText("Autor'in liest vor"), "author");
  assert.equal(modeFromText("Als es dunkel wird, wollen meine Eltern lesen, aber mir ist nicht danach, und so gehe ich vor das Haus."), null);
});

test("every page is found: whole, in part and misread", () => {
  sample.pages.forEach((page, pageIndex) => {
    assert.equal(findPage(page.text, books)?.pageIndex, pageIndex);
    assert.equal(findPage(page.text.slice(0, page.text.length / 2), books)?.pageIndex, pageIndex, "first half");
    assert.equal(findPage(page.text.replace(/n/g, "m").replace(/l/g, "i"), books)?.pageIndex, pageIndex, "misread");
    assert.equal(findPage(`${page.text} Ilw rrt oof 7 qad`, books)?.pageIndex, pageIndex, "noise");
  });
});

test("foreign text is not taken for a page", () => {
  for (const text of ["", "Mika", "Die Sitzung beginnt am Montag um neun Uhr im großen Saal des Rathauses.",
    "Es war einmal ein König, der hatte drei Töchter, und die jüngste war so schön, dass die Sonne sich wunderte."]) {
    assert.equal(findPage(text, books), null, text);
  }
});

test("the current book wins when two books hold the same page", () => {
  const twins = [{ id: "a", pages: sample.pages }, { id: "b", pages: sample.pages }];
  assert.equal(findPage(sample.pages[2].text, twins, "b").bookId, "b");
});

test("a book survives download and upload", async () => {
  const book = { id: "11111111-2222-3333-4444-555555555555", title: "Ä/ö: Buch?", pages: [{ id: "p", text: "Text", description: "Bild" }] };
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm;codecs=opus" });
  const file = await pack([book], async (_, __, kind) => (kind === "parents" ? blob : null));
  const [read] = unpack(new Uint8Array(await file.arrayBuffer()));
  assert.equal(read.book.title, book.title);
  assert.equal(read.book.pages[0].text, "Text");
  assert.equal(read.media.length, 1);
  assert.equal(read.media[0].kind, "parents");
  assert.deepEqual([...new Uint8Array(await read.media[0].blob.arrayBuffer())], [1, 2, 3]);
});

test("broken and hostile files are refused or cleaned", () => {
  assert.throws(() => unpack(new Uint8Array([1, 2, 3])), /keine ReadMyBook-Datei/);
  assert.throws(() => unpack(zipSync({ "x.txt": strToU8("x") })), /keine ReadMyBook-Datei/);
  const [read] = unpack(zipSync({
    "readmybook.json": strToU8(JSON.stringify({ format: 1, books: [{ id: "../x", title: 7, pages: [{ text: {}, media: { picture: "x.html", author: "__proto__" } }, null] }] })),
    "x.html": strToU8("<script>"),
  }));
  assert.match(read.book.id, /^[0-9a-f-]{36}$/);
  assert.equal(read.book.title, "Buch");
  assert.equal(read.book.pages[0].text, "");
  assert.equal(read.media.length, 0);
});
