// Recording as in the Android app: microphone, clock before every new page, stop.
import { LIMITS, MODES, MODE_IDS } from "./config.js";
import { Recorder } from "./recorder.js";
import * as store from "./store.js";
import { state } from "./state.js";
import { $, ask, el, formatTime, toast } from "./ui.js";

let player;
let book;
let mode = "parents";
let index = 0;
let recorded = new Map();
let listening = false;
let busy = false;

const recorder = new Recorder(async (blob, { bookId, pageId, kind }) => {
  await store.putMedia(bookId, pageId, kind, blob);
  recorded = await store.mediaIndex(bookId);
});
const target = () => ({ bookId: book.id, pageId: book.pages[index].id, kind: mode });
const has = (i) => recorded.get(book.pages[i]?.id)?.has(mode) ?? false;

function render() {
  const active = recorder.state !== "inactive";
  $("record-time").textContent = formatTime(active ? recorder.seconds : 0);
  document.querySelector('[data-screen="record"]').toggleAttribute("data-recording", recorder.state === "recording");
  const text = book?.pages[index]?.text;
  $("record-page").textContent = `Seite ${index + 1}${active ? " wird aufgenommen" : has(index) ? " · aufgenommen" : " · noch leer"}`;
  $("record-text").textContent = text ?? "";
  $("record-text").hidden = !text;
  $("record-start").disabled = active || busy;
  $("record-mark").disabled = $("record-stop").disabled = !active || busy;
  $("record-play").disabled = active ? recorder.state !== "paused" : !has(index) || listening;
  $("record-play").setAttribute("aria-label", active ? "Aufnahme fortsetzen" : "Aufnahme anhören");
  $("record-pause").disabled = active ? recorder.state !== "recording" : !listening;
  $("record-back").disabled = active || index === 0;
  $("record-next").disabled = active || !book || index >= book.pages.length - 1;
  $("record-book").disabled = $("record-mode").disabled = active;
}
setInterval(() => {
  if (recorder.state === "recording") $("record-time").textContent = formatTime(recorder.seconds);
}, 250);

/** One step after the other: a second tap must not start a second recorder. */
const step = (work) => async () => {
  if (busy) return;
  busy = true;
  try { await work(); } catch (error) {
    toast(error.name === "NotAllowedError"
      ? "Das Mikrofon ist gesperrt. Erlaube es in den Einstellungen des Browsers."
      : error.name === "QuotaExceededError" ? "Der Speicher des Browsers ist voll."
        : "Die Aufnahme hat nicht geklappt.");
  } finally { busy = false; render(); }
};

async function choose(bookId) {
  book = state.books.find((b) => b.id === bookId) ?? state.book;
  recorded = await store.mediaIndex(book.id);
  index = Math.min(index, Math.max(0, book.pages.length - 1));
}

export async function openRecord(thePlayer, bookId) {
  player = thePlayer;
  if (!state.books.length) { location.replace("#/buecher"); toast("Lege zuerst ein Buch an."); return; }
  await choose(bookId ?? state.bookId);
  index = book.id === state.book.id ? state.pageIndex : 0;
  $("record-book").replaceChildren(...state.books.map((b) => el("option", { value: b.id }, b.title)));
  $("record-book").value = book.id;
  $("record-mode").replaceChildren(...["parents", ...MODE_IDS.filter((id) => id !== "parents")]
    .map((id) => el("option", { value: id }, MODES[id].short)));
  $("record-mode").value = mode;
  $("record-leave").href = bookId ? `#/buch/${bookId}` : "#/";
  render();
}

export async function closeRecord() {
  listening = false;
  if (recorder.state !== "inactive") { await step(() => recorder.stop())(); toast("Aufnahme gespeichert."); }
}
export const isRecording = () => recorder.state !== "inactive";

$("record-book").onchange = async () => { index = 0; await choose($("record-book").value); render(); };
$("record-mode").onchange = () => { mode = $("record-mode").value; render(); };
$("record-back").onclick = () => { player.stop(); index--; render(); };
$("record-next").onclick = () => { player.stop(); index++; render(); };

$("record-start").onclick = step(async () => {
  player.stop();
  store.keepData();
  if (book.pages.slice(index).some((_, i) => has(index + i))) {
    const answer = await ask(
      `Ab Seite ${index + 1} gibt es schon Aufnahmen. Jede Seite, die du jetzt liest, wird ersetzt.`,
      [{ id: "yes", label: "Neu aufnehmen" }]);
    if (!answer) return;
  }
  if (!book.pages.length) { book.pages.push(store.newPage()); await store.saveBook(book); }
  await recorder.start(target());
});

$("record-mark").onclick = step(async () => {
  if (index + 1 >= LIMITS.pages) { toast(`Mehr als ${LIMITS.pages} Seiten gehen nicht.`); return; }
  index++;
  let added;
  if (index >= book.pages.length) { book.pages.push(store.newPage()); added = store.saveBook(book); }
  const saved = recorder.next(target());
  render();
  await Promise.all([saved, added]);
});

$("record-stop").onclick = step(async () => { await recorder.stop(); toast("Aufnahme gespeichert."); });

$("record-pause").onclick = () => {
  if (recorder.state === "recording") recorder.pause();
  else { listening = false; player.stop(); }
  render();
};
$("record-play").onclick = async () => {
  if (recorder.state === "paused") { recorder.resume(); render(); return; }
  listening = true;
  render();
  // Only this page: a book of one page.
  await player.play({ ...book, pages: [book.pages[index]] }, 0, mode, () => {});
  listening = false;
  render();
};
