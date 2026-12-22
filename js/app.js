// Start, navigation and the home screen.
import { scan } from "./camera-dialog.js";
import { MODES, MODE_IDS } from "./config.js";
import { modeFromCode } from "./matching.js";
import { warmUp } from "./ocr.js";
import { Player } from "./player.js";
import { addPackage, openBook, openBooks, pictureUrl, setPlayer } from "./screen-books.js";
import { closeRecord, isRecording, openRecord } from "./screen-record.js";
import { state } from "./state.js";
import * as store from "./store.js";
import { $, el, toast } from "./ui.js";

const player = new Player(store.getMedia);
setPlayer(player);

/* ---- home ---- */
let starting = true;
let coverUrls = [];
let coverOf;
async function renderHome() {
  const { book, pageIndex } = state;
  $("current-title").textContent = book?.title ?? (starting ? "Einen Moment …" : "Noch kein Buch");
  $("current-page").textContent = book?.pages.length ? `Seite ${pageIndex + 1} von ${book.pages.length}` : book ? "Noch keine Seiten" : starting ? "Das Beispielbuch kommt" : "Hier anlegen";
  const playing = player.state === "playing";
  $("play").querySelector("use").setAttribute("href", playing ? "#i-pause" : "#i-play");
  $("play").setAttribute("aria-label", playing ? "Anhalten" : "Vorlesen");
  $("back").disabled = !book || pageIndex === 0;
  $("next").disabled = !book || pageIndex >= book.pages.length - 1;
  document.documentElement.toggleAttribute("data-night", state.mode === "night");
  $("modes").querySelector(`[value="${state.mode}"]`).checked = true;

  const page = book?.pages[pageIndex];
  if (coverOf === page?.id) return;
  coverOf = page?.id;
  const old = coverUrls;
  coverUrls = [];
  const url = page ? await pictureUrl(book.id, page.id, coverUrls) : null;
  if (coverOf !== page?.id) return;
  $("current-picture").hidden = !url;
  if (url) $("current-picture").src = url;
  old.forEach((u) => URL.revokeObjectURL(u));
}

async function play() {
  const { book, mode } = state;
  if (!book?.pages.length) { location.hash = book ? `#/buch/${book.id}` : "#/buecher"; return; }
  const from = state.pageIndex;
  const result = await player.play(book, from, mode, (index) => { state.goTo(book.id, index); renderHome(); });
  if (result === "empty") {
    toast(mode === "parents"
      ? `Für Seite ${from + 1} haben deine Eltern noch nichts aufgenommen.`
      : `Für Seite ${from + 1} gibt es noch keinen Text und keine Aufnahme.`);
  } else if (result === "novoice") {
    toast("Dein Gerät hat keine deutsche Stimme. Nimm das Buch über den Mund-Knopf selbst auf.");
  } else if (result === "ended") {
    state.goTo(book.id, 0);
    renderHome();
    toast(mode === "night" ? "Ende. Gute Nacht!" : "Ende der Geschichte.");
  }
}

function turn(by) {
  const going = player.state === "playing";
  player.stop();
  state.goTo(state.book.id, state.pageIndex + by);
  renderHome();
  if (going) play();
}

function setMode(mode, { start = false } = {}) {
  const going = start || player.state === "playing";
  player.stop();
  state.setMode(mode);
  renderHome();
  toast(MODES[mode].label);
  if (going) play();
}

player.addEventListener("change", renderHome);
$("play").onclick = () => {
  if (player.state === "playing") player.pause();
  else if (player.state === "paused") player.resume();
  else play();
};
$("back").onclick = () => turn(-1);
$("next").onclick = () => turn(1);

$("scan").onclick = async () => {
  player.stop();
  player.unlock();
  const result = await scan(state.books, state.book?.id);
  if (result?.mode) setMode(result.mode, { start: true });
  else if (result?.bookId) {
    state.goTo(result.bookId, result.pageIndex);
    renderHome();
    toast(`Seite ${result.pageIndex + 1}`);
    play();
  }
};

$("modes").append(...["parents", "author", "night"].map((id) => el("label", {},
  el("input", { type: "radio", name: "mode", value: id, onchange: () => setMode(id) }),
  el("img", { src: `../${MODES[id].image}`, alt: "" }),
  MODES[id].short)));

if (navigator.mediaSession) {
  const actions = {
    play: () => player.resume(), pause: () => player.pause(),
    previoustrack: () => !$("back").disabled && turn(-1), nexttrack: () => !$("next").disabled && turn(1),
  };
  for (const [name, action] of Object.entries(actions)) navigator.mediaSession.setActionHandler(name, action);
}

/* ---- navigation ---- */
const screens = {
  "": ["home", renderHome],
  buecher: ["books", openBooks],
  buch: ["book", openBook],
  aufnehmen: ["record", (id) => openRecord(player, id)],
  hilfe: ["help", () => {}],
};
async function navigate() {
  // A sticker scanned with the camera of the phone opens …/app/#modus=nacht
  const mode = modeFromCode(location.hash);
  if (mode) { history.replaceState(null, "", "#/"); setMode(mode); }
  await closeRecord();
  const [, name = "", id] = location.hash.split("/");
  const [screen, open] = screens[name] ?? screens[""];
  if (screen !== "home") player.stop();
  if (screen === "home") coverOf = undefined;
  await open(id);
  document.querySelectorAll("[data-screen]").forEach((section) => { section.hidden = section.dataset.screen !== screen; });
  scrollTo(0, 0);
}
addEventListener("hashchange", navigate);
addEventListener("beforeunload", (event) => { if (isRecording()) event.preventDefault(); });

/* ---- start ---- */
/** The sample book is laid out once; deleted, it stays away. */
async function addSample() {
  if (store.settings.get("sample")) return;
  try {
    const response = await fetch("../beispiel/mika.zip");
    if (!response.ok) return;
    await addPackage(new Uint8Array(await response.arrayBuffer()), { sample: true });
    store.settings.set("sample", "1");
  } catch { /* offline on the very first visit: next time */ }
}

async function keepOffline() {
  if (!("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("../sw.js", { scope: "../" });
  await navigator.serviceWorker.ready;
  if (navigator.connection?.saveData) return;
  setTimeout(() => navigator.serviceWorker.controller && warmUp(), 5000);
}

try {
  await state.load();
  // The home screen is there at once; the sample book follows.
  if (!/^#\/./.test(location.hash)) await navigate();
  await addSample();
  await state.load();
} catch {
  toast("Dieser Browser speichert hier nichts, zum Beispiel im privaten Modus. Aufnahmen gehen verloren.");
}
starting = false;
await navigate();
document.documentElement.dataset.ready = "";
keepOffline().catch(() => {});
