// A book as a file: a normal ZIP with readmybook.json, pictures and audio files
// that also open without this app. One format for one book and for a full backup.
import { strToU8, strFromU8, unzipSync, zipSync } from "../vendor/fflate.js";
import { LIMITS, MODES, MODE_IDS } from "./config.js";
import { PICTURE, newId } from "./store.js";

const TYPES = {
  jpg: "image/jpeg", png: "image/png", webp: "image/webp",
  mp3: "audio/mpeg", m4a: "audio/mp4", webm: "audio/webm", ogg: "audio/ogg", wav: "audio/wav",
};
const ALIASES = {
  "audio/mp3": "mp3", "audio/x-m4a": "m4a", "audio/aac": "m4a", "audio/x-wav": "wav", "audio/wave": "wav", "video/webm": "webm",
};
export const extension = (type) => {
  const plain = String(type).split(";")[0];
  return Object.keys(TYPES).find((ext) => TYPES[ext] === plain) ?? ALIASES[plain] ?? null;
};
const fileNames = { [PICTURE]: "bild", ...Object.fromEntries(MODE_IDS.map((id) => [id, MODES[id].code])) };

export const safeName = (text) => String(text).replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "Buch";
const two = (n) => String(n).padStart(2, "0");

/**
 * @param {object[]} books
 * @param {(bookId: string, pageId: string, kind: string) => Promise<Blob | null>} getMedia
 */
export async function pack(books, getMedia) {
  const files = {};
  const list = [];
  for (const [b, book] of books.entries()) {
    const folder = `${two(b + 1)} ${safeName(book.title)}`;
    const pages = [];
    for (const [p, page] of book.pages.entries()) {
      const media = {};
      for (const kind of Object.keys(fileNames)) {
        const blob = await getMedia(book.id, page.id, kind);
        const ext = blob && extension(blob.type);
        if (!ext) continue;
        media[kind] = `${folder}/seite-${two(p + 1)}-${fileNames[kind]}.${ext}`;
        files[media[kind]] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
      }
      pages.push({ text: page.text, description: page.description, media });
    }
    list.push({ id: book.id, title: book.title, note: book.note, pages });
  }
  files["readmybook.json"] = strToU8(JSON.stringify({ format: 1, books: list }, null, 2));
  return new Blob([zipSync(files)], { type: "application/zip" });
}

const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

/**
 * Reads a file made by pack(). The file comes from anywhere, so nothing in it is trusted.
 * @returns {{ book: object, media: { pageId: string, kind: string, blob: Blob }[] }[]}
 */
export function unpack(bytes) {
  const broken = () => new Error("Das ist keine ReadMyBook-Datei.");
  let files;
  let total = 0;
  try {
    files = unzipSync(bytes, {
      filter: (file) => {
        total += file.originalSize;
        if (total > LIMITS.importBytes) throw new Error("too big");
        return true;
      },
    });
  } catch {
    throw total > LIMITS.importBytes ? new Error("Die Datei ist zu groß.") : broken();
  }
  // Repacked by hand, everything may sit one folder deeper.
  const index = Object.keys(files).find((name) => /(^|\/)readmybook\.json$/.test(name));
  if (!index) throw broken();
  const root = index.slice(0, -"readmybook.json".length);
  let data;
  try { data = JSON.parse(strFromU8(files[index])); } catch { throw broken(); }
  if (data?.format !== 1 || !Array.isArray(data.books) || !data.books.length) throw broken();

  return data.books.map((source) => {
    const media = [];
    const pages = (Array.isArray(source?.pages) ? source.pages : []).slice(0, LIMITS.pages).map((page) => {
      const id = newId();
      for (const kind of Object.keys(fileNames)) {
        const name = page?.media?.[kind];
        const ext = typeof name === "string" ? name.split(".").pop().toLowerCase() : "";
        const type = Object.hasOwn(TYPES, ext) && TYPES[ext];
        const wanted = kind === PICTURE ? "image/" : "audio/";
        const content = type && type.startsWith(wanted) && Object.hasOwn(files, root + name) && files[root + name];
        if (content) media.push({ pageId: id, kind, blob: new Blob([content], { type }) });
      }
      return { id, text: text(page?.text, 20000), description: text(page?.description, 20000) };
    });
    const id = /^[0-9a-f-]{36}$/.test(source?.id) ? source.id : newId();
    return {
      book: { id, title: text(source?.title, 120) || "Buch", note: text(source?.note, 200), pages, createdAt: Date.now(), updatedAt: Date.now() },
      media,
    };
  });
}

export function download(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
