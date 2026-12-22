// Everything stays in this browser: books and media live in IndexedDB.
// Media are kept as ArrayBuffer plus type, which every Safari stores reliably.

/** Media kinds of a page: its picture and one recording per mode. */
export const PICTURE = "picture";

let database;
function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("readmybook", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("books", { keyPath: "id" });
      request.result.createObjectStore("media");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function run(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = work(tx);
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

const key = (bookId, pageId, kind) => `${bookId}/${pageId}/${kind}`;
const under = (prefix) => IDBKeyRange.bound(`${prefix}/`, `${prefix}/\uffff`);

export const newId = () => crypto.randomUUID();
export const newPage = () => ({ id: newId(), text: "", description: "" });
export const newBook = (title) => ({ id: newId(), title, pages: [], createdAt: Date.now(), updatedAt: Date.now() });

export const listBooks = async () =>
  (await run(["books"], "readonly", (tx) => tx.objectStore("books").getAll()))
    .sort((a, b) => a.createdAt - b.createdAt);

export function saveBook(book) {
  book.updatedAt = Date.now();
  return run(["books"], "readwrite", (tx) => tx.objectStore("books").put(book));
}

export const deleteBook = (id) =>
  run(["books", "media"], "readwrite", (tx) => {
    tx.objectStore("books").delete(id);
    tx.objectStore("media").delete(under(id));
  });

export async function putMedia(bookId, pageId, kind, blob) {
  const value = { type: blob.type, data: await blob.arrayBuffer() };
  return run(["media"], "readwrite", (tx) => tx.objectStore("media").put(value, key(bookId, pageId, kind)));
}

export async function getMedia(bookId, pageId, kind) {
  const value = await run(["media"], "readonly", (tx) => tx.objectStore("media").get(key(bookId, pageId, kind)));
  return value ? new Blob([value.data], { type: value.type }) : null;
}

export const deleteMedia = (bookId, pageId, kind) =>
  run(["media"], "readwrite", (tx) =>
    tx.objectStore("media").delete(kind ? key(bookId, pageId, kind) : under(`${bookId}/${pageId}`)));

/** @returns {Promise<Map<string, Set<string>>>} page id → media kinds that exist */
export async function mediaIndex(bookId) {
  const keys = await run(["media"], "readonly", (tx) => tx.objectStore("media").getAllKeys(under(bookId)));
  const index = new Map();
  for (const k of keys) {
    const [, pageId, kind] = k.split("/");
    if (!index.has(pageId)) index.set(pageId, new Set());
    index.get(pageId).add(kind);
  }
  return index;
}

/** Small settings. A blocked localStorage only means they are forgotten. */
export const settings = {
  get(name) { try { return localStorage.getItem(`readmybook.${name}`); } catch { return null; } },
  set(name, value) { try { localStorage.setItem(`readmybook.${name}`, value); } catch { /* forgotten */ } },
};

/** Asks the browser not to clear the data when space gets tight. */
export const keepData = () => navigator.storage?.persist?.().catch(() => false);
