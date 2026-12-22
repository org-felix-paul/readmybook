// Book shelf and book editor: photos, texts, audio files, download, upload.
import { photograph } from "./camera-dialog.js";
import { fileToCanvas, toCanvas, toJpeg } from "./camera.js";
import { LIMITS, MODES, MODE_IDS } from "./config.js";
import { readText } from "./ocr.js";
import { download, extension, pack, safeName, unpack } from "./package.js";
import { state } from "./state.js";
import * as store from "./store.js";
import { $, ask, el, toast } from "./ui.js";

let player;
export const setPlayer = (thePlayer) => { player = thePlayer; };

/* ---- pictures as object URLs, released when the screen is redrawn ---- */
let urls = [];
const clearUrls = () => { urls.forEach((url) => URL.revokeObjectURL(url)); urls = []; };
export async function pictureUrl(bookId, pageId, keep = urls) {
  const blob = await store.getMedia(bookId, pageId, store.PICTURE);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  keep.push(url);
  return url;
}

const guard = (work) => async (...args) => {
  try { return await work(...args); } catch (error) {
    toast(error.name === "QuotaExceededError" ? "Der Speicher des Browsers ist voll." : error.message || "Das hat nicht geklappt.");
  }
};
const today = () => new Date().toLocaleDateString("sv-SE");

/* ---- shelf ---- */
export async function openBooks() {
  clearUrls();
  const entries = await Promise.all(state.books.map(async (book) => {
    const [media, url] = await Promise.all([
      store.mediaIndex(book.id),
      book.pages[0] ? pictureUrl(book.id, book.pages[0].id) : null,
    ]);
    const voices = MODE_IDS.filter((id) => [...media.values()].some((kinds) => kinds.has(id))).map((id) => MODES[id].short);
    const pages = `${book.pages.length} ${book.pages.length === 1 ? "Seite" : "Seiten"}`;
    return el("article", { class: "entry" },
      el("img", { src: url ?? "../img/symbole/logo.svg", alt: "", class: url ? undefined : "empty" }),
      el("div", {},
        el("h2", {}, book.title),
        el("p", {}, voices.length ? `${pages} · Aufnahmen: ${voices.join(", ")}` : `${pages} · noch keine Aufnahme`),
        el("div", { class: "actions" },
          el("button", { class: "small-button", onclick: () => { state.goTo(book.id, 0); location.hash = "#/"; } }, "Vorlesen"),
          el("a", { class: "small-button", href: `#/buch/${book.id}` }, "Bearbeiten"))));
  }));
  $("books").replaceChildren(...entries);
  $("export-all").disabled = !state.books.length;
}

$("new-book").onclick = guard(async () => {
  const answer = await ask("Wie heißt das Buch?", [{ id: "ok", label: "Anlegen" }], { input: "", inputLabel: "Titel des Buchs" });
  if (!answer) return;
  store.keepData();
  const book = store.newBook(answer.text || "Mein Buch");
  await store.saveBook(book);
  state.books.push(book);
  state.goTo(book.id, 0);
  location.hash = `#/buch/${book.id}`;
});

const save = async (books, name) => {
  toast("Die Datei wird gepackt …");
  await new Promise((resolve) => setTimeout(resolve, 50));
  download(await pack(books, store.getMedia), `${name}.zip`);
};
$("export-all").onclick = guard(() => save(state.books, `ReadMyBook ${today()}`));

export async function addPackage(bytes, { sample = false } = {}) {
  const added = [];
  for (const { book, media } of unpack(bytes)) {
    if (state.books.some((b) => b.id === book.id)) {
      if (sample) continue;
      const answer = await ask(`„${book.title}“ gibt es hier schon.`, [
        { id: "replace", label: "Ersetzen", style: "danger" }, { id: "copy", label: "Als zweites Buch laden" }]);
      if (!answer) continue;
      if (answer.id === "copy") book.id = store.newId();
      else { await store.deleteBook(book.id); state.books = state.books.filter((b) => b.id !== book.id); }
    }
    for (const { pageId, kind, blob } of media) await store.putMedia(book.id, pageId, kind, blob);
    await store.saveBook(book);
    state.books.push(book);
    added.push(book);
  }
  return added;
}
$("import").onclick = () => $("import-file").click();
$("import-file").onchange = guard(async () => {
  const [file] = $("import-file").files;
  $("import-file").value = "";
  if (!file) return;
  if (file.size > LIMITS.importBytes) throw new Error("Die Datei ist zu groß.");
  store.keepData();
  const added = await addPackage(new Uint8Array(await file.arrayBuffer()));
  await openBooks();
  if (added.length) toast(added.length === 1 ? `„${added[0].title}“ ist da.` : `${added.length} Bücher sind da.`);
});

/* ---- editor ---- */
let book;
let media = new Map();
const reading = new Set(); // pages whose text is being recognised

export async function openBook(id) {
  book = state.books.find((b) => b.id === id);
  if (!book) { location.replace("#/buecher"); return; }
  $("book-title").value = book.title;
  $("book-note").textContent = book.note ?? "";
  $("book-record").href = `#/aufnehmen/${book.id}`;
  await renderPages();
}

async function renderPages() {
  const shown = book;
  media = await store.mediaIndex(shown.id);
  clearUrls();
  const items = await Promise.all(shown.pages.map((page, i) => pageItem(shown, page, i)));
  if (book === shown) $("pages").replaceChildren(...items);
}

const saveBook = guard(() => store.saveBook(book));
let typing;
const saveSoon = () => { clearTimeout(typing); typing = setTimeout(saveBook, 400); };

$("book-title").oninput = () => { book.title = $("book-title").value.trim() || "Mein Buch"; saveSoon(); };

async function pageItem(ofBook, page, i) {
  const url = await pictureUrl(ofBook.id, page.id);
  const wait = reading.has(page.id);
  const area = (name, label, placeholder) => el("label", { class: "field" }, label,
    el("textarea", { value: page[name], placeholder, disabled: name === "text" && wait, oninput: (e) => { page[name] = e.target.value; saveSoon(); } }));
  const button = (label, onclick, more = {}) => el("button", { class: "small-button", onclick, ...more }, label);
  const n = i + 1;
  return el("li", { id: `page-${page.id}` },
    el("header", {},
      el("h2", {}, `Seite ${n}`),
      button("↑", guard(() => move(i, -1)), { "aria-label": `Seite ${n} nach vorn`, disabled: i === 0 }),
      button("↓", guard(() => move(i, 1)), { "aria-label": `Seite ${n} nach hinten`, disabled: i === ofBook.pages.length - 1 }),
      button("✕", guard(() => removePage(page, n)), { "aria-label": `Seite ${n} löschen` })),
    url && el("img", { src: url, alt: `Foto von Seite ${n}` }),
    button(url ? "Neu fotografieren" : "Fotografieren", guard(() => retake(page, n))),
    area("text", "Text der Seite", wait ? "Der Text wird erkannt …" : "Kein Text: Diese Seite lässt sich nicht scannen, nur anblättern."),
    area("description", "Bildbeschreibung für den Nachtmodus", "Was ist auf dem Bild zu sehen?"),
    el("ul", { class: "voices" }, ...MODE_IDS.map((mode) => {
      const exists = media.get(page.id)?.has(mode);
      const name = `${MODES[mode].short}, Seite ${n}`;
      return el("li", {},
        el("span", {}, MODES[mode].short),
        exists && button("Anhören", () => listen(page, mode), { "aria-label": `Anhören: ${name}` }) || null,
        exists && button("Download", guard(() => downloadAudio(page, mode, n)), { "aria-label": `Audiodatei herunterladen: ${name}` }) || null,
        button(exists ? "Ersetzen" : "Audiodatei wählen", () => pickAudio(page, mode), { "aria-label": `Audiodatei wählen: ${name}` }),
        exists && button("✕", guard(() => removeAudio(page, mode, name)), { "aria-label": `Aufnahme löschen: ${name}` }) || null);
    })));
}

async function move(i, by) {
  const [page] = book.pages.splice(i, 1);
  book.pages.splice(i + by, 0, page);
  await saveBook();
  await renderPages();
}

async function removePage(page, n) {
  if (!await ask(`Seite ${n} mit Foto und Aufnahmen löschen?`, [{ id: "yes", label: "Seite löschen", style: "danger" }])) return;
  book.pages.splice(book.pages.indexOf(page), 1);
  await saveBook();
  await store.deleteMedia(book.id, page.id);
  state.goTo(state.book?.id, state.pageIndex);
  await renderPages();
}

$("add-page").onclick = guard(async () => {
  if (book.pages.length >= LIMITS.pages) throw new Error(`Mehr als ${LIMITS.pages} Seiten gehen nicht.`);
  const page = store.newPage();
  book.pages.push(page);
  await saveBook();
  await renderPages();
  $(`page-${page.id}`).scrollIntoView({ block: "start" });
});

/** Stores the photo at once and fills in the text when it has been recognised. */
async function addPhoto(ofBook, page, canvas) {
  reading.add(page.id);
  await store.putMedia(ofBook.id, page.id, store.PICTURE, await toJpeg(toCanvas(canvas, LIMITS.photoEdge)));
  await store.saveBook(ofBook);
  if (book === ofBook) await renderPages();
  try {
    page.text = await readText(canvas);
    await store.saveBook(ofBook);
    if (!page.text) toast("Auf dem Foto habe ich keinen Text erkannt.");
  } catch {
    toast("Die Texterkennung lädt nicht. Du kannst den Text auch selbst eintippen.");
  } finally {
    reading.delete(page.id);
    const item = book === ofBook && $(`page-${page.id}`);
    if (item) item.replaceWith(await pageItem(ofBook, page, ofBook.pages.indexOf(page)));
  }
}

$("photograph").onclick = guard(async () => {
  const ofBook = book;
  store.keepData();
  await photograph({
    many: true,
    first: ofBook.pages.length + 1,
    onPhoto: guard(async (canvas) => {
      if (ofBook.pages.length >= LIMITS.pages) throw new Error(`Mehr als ${LIMITS.pages} Seiten gehen nicht.`);
      const page = store.newPage();
      ofBook.pages.push(page);
      await addPhoto(ofBook, page, canvas);
    }),
  });
});
const retake = (page, n) => {
  const ofBook = book;
  return photograph({ many: false, first: n, onPhoto: guard((canvas) => addPhoto(ofBook, page, canvas)) });
};

const listen = (page, mode) => player.play({ ...book, pages: [page] }, 0, mode, () => {});

async function downloadAudio(page, mode, n) {
  const blob = await store.getMedia(book.id, page.id, mode);
  download(blob, `${safeName(book.title)} Seite ${n} ${MODES[mode].short.replace("*", "")}.${extension(blob.type) ?? "audio"}`);
}
function pickAudio(page, mode) {
  const ofBook = book;
  $("audio-file").onchange = guard(async () => {
    const [file] = $("audio-file").files;
    $("audio-file").value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/") || !extension(file.type)) throw new Error("Bitte eine Audiodatei wählen: MP3, M4A, OGG, WebM oder WAV.");
    await store.putMedia(ofBook.id, page.id, mode, file);
    await renderPages();
  });
  $("audio-file").click();
}
async function removeAudio(page, mode, name) {
  if (!await ask(`Aufnahme löschen: ${name}?`, [{ id: "yes", label: "Aufnahme löschen", style: "danger" }])) return;
  await store.deleteMedia(book.id, page.id, mode);
  await renderPages();
}

$("book-export").onclick = guard(() => save([book], `${safeName(book.title)} ${today()}`));
$("delete-book").onclick = guard(async () => {
  if (!await ask(`„${book.title}“ mit allen Fotos und Aufnahmen löschen? Das lässt sich nicht rückgängig machen.`,
    [{ id: "yes", label: "Buch löschen", style: "danger" }])) return;
  clearTimeout(typing);
  await store.deleteBook(book.id);
  state.books = state.books.filter((b) => b !== book);
  state.goTo(state.book?.id, 0);
  location.hash = "#/buecher";
});
