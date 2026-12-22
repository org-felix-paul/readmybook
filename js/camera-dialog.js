// The camera screen: looks for a sticker or a page, or takes photos of pages.
import { fileToCanvas, openCamera, readCode, toCanvas } from "./camera.js";
import { findPage, modeFromCode, modeFromText } from "./matching.js";
import { readText } from "./ocr.js";
import { $ } from "./ui.js";

const dialog = $("camera");
const video = $("video");
const say = (message) => { $("camera-status").textContent = message; };

$("camera-close").onclick = () => dialog.close();

/** Opens the dialog and the camera; `closed` settles when either is gone. */
function show({ photo }) {
  $("shutter").hidden = !photo;
  dialog.showModal();
  let release = () => {};
  let open = true;
  const closed = new Promise((resolve) => {
    dialog.addEventListener("close", () => { open = false; release(); resolve(); }, { once: true });
  });
  const camera = openCamera(video).then(
    (stop) => { release = stop; if (!open) stop(); return true; },
    (error) => {
      say(error.name === "NotAllowedError"
        ? "Die Kamera ist gesperrt. Erlaube sie in den Einstellungen des Browsers oder wähle ein Foto."
        : "Hier ist keine Kamera verfügbar. Wähle stattdessen ein Foto.");
      return false;
    },
  );
  return { closed, camera, isOpen: () => open };
}

/** @returns {Promise<{ mode?: string, bookId?: string, pageIndex?: number, text: string }>} */
export async function identify(canvas, books, bookId) {
  const fromCode = modeFromCode(await readCode(canvas));
  if (fromCode) return { mode: fromCode, text: "" };
  const text = await readText(canvas);
  const mode = modeFromText(text);
  return mode ? { mode, text } : { ...findPage(text, books, bookId), text };
}

const found = (result) => Boolean(result.mode || result.bookId);

/** Scans until something is recognised or the dialog is closed (then null). */
export async function scan(books, bookId) {
  say("Kamera startet …");
  const view = show({ photo: false });
  let answer = null;
  const finish = (result) => {
    if (!view.isOpen()) return;
    answer = result;
    navigator.vibrate?.(60);
    dialog.close();
  };

  $("camera-file").onclick = () => $("scan-file").click();
  $("scan-file").onchange = async () => {
    const [file] = $("scan-file").files;
    $("scan-file").value = "";
    if (!file) return;
    say("Ich schaue mir das Foto an …");
    try {
      const result = await identify(await fileToCanvas(file, 1800), books, bookId);
      if (found(result)) finish(result);
      else say("Auf dem Foto erkenne ich keine Seite aus deinen Büchern.");
    } catch { say("Das Foto lässt sich nicht lesen."); }
  };

  (async () => {
    if (!await view.camera) return;
    say("Halte eine Seite oder einen Aufkleber in den Rahmen.");
    const started = performance.now();
    while (view.isOpen()) {
      try {
        const result = await identify(toCanvas(video), books, bookId);
        if (found(result)) return finish(result);
        if (view.isOpen() && performance.now() - started > 8000) {
          say(result.text.length > 40
            ? "Diese Seite kenne ich noch nicht. Fotografiere sie unter „Bücher“."
            : "Noch nichts erkannt: näher heran, gerade halten, mehr Licht.");
        }
      } catch {
        say("Die Texterkennung lädt nicht. Prüfe beim ersten Mal die Internetverbindung.");
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  })();

  await view.closed;
  return answer;
}

/**
 * Takes one photo or, with `many`, one after the other until the dialog is closed.
 * @param {{ many: boolean, first: number, onPhoto: (canvas: HTMLCanvasElement) => void }} options
 */
export async function photograph({ many, first, onPhoto }) {
  let number = first;
  const invite = () => say(`Seite ${number}: gerade von oben, der ganze Text im Bild.`);
  say("Kamera startet …");
  const view = show({ photo: true });
  const take = (canvas) => {
    onPhoto(canvas);
    if (!many) return dialog.close();
    number++;
    invite();
  };
  $("shutter").disabled = true;
  $("shutter").onclick = () => { navigator.vibrate?.(30); take(toCanvas(video, 1800)); };
  $("camera-file").onclick = () => { $("photo-files").multiple = many; $("photo-files").click(); };
  $("photo-files").onchange = async () => {
    const files = [...$("photo-files").files];
    $("photo-files").value = "";
    for (const file of files) {
      try { take(await fileToCanvas(file, 1800)); } catch { say(`„${file.name}“ ist kein lesbares Bild.`); }
    }
  };
  view.camera.then((ok) => { if (ok) { $("shutter").disabled = false; invite(); } });
  await view.closed;
}
