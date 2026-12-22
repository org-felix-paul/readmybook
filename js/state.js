// What is open right now. Every screen works on these same book objects.
import * as store from "./store.js";
import { MODES } from "./config.js";

const remembered = store.settings.get("mode");

export const state = {
  books: [],
  bookId: store.settings.get("book"),
  pageIndex: Number(store.settings.get("page")) || 0,
  mode: MODES[remembered] ? remembered : "author",

  get book() { return this.books.find((book) => book.id === this.bookId) ?? this.books[0] ?? null; },

  async load() {
    this.books = await store.listBooks();
    this.goTo(this.book?.id, this.pageIndex);
  },

  goTo(bookId, pageIndex) {
    this.bookId = bookId;
    this.pageIndex = Math.max(0, Math.min(pageIndex, (this.book?.pages.length ?? 1) - 1));
    store.settings.set("book", bookId ?? "");
    store.settings.set("page", this.pageIndex);
  },

  setMode(mode) {
    this.mode = mode;
    store.settings.set("mode", mode);
  },
};
