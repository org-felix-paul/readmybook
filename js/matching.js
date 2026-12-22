// Which sticker or which page is this? Pure functions, no browser needed.
import { MODES, MODE_IDS } from "./config.js";

export const normalise = (text) =>
  String(text ?? "")
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Character trigrams per word: a misread letter costs three of them, not the word. */
export function trigrams(text) {
  const out = new Set();
  for (const word of normalise(text).split(" ")) {
    if (word.length < 3) continue;
    const padded = ` ${word} `;
    for (let i = 0; i + 3 <= padded.length; i++) out.add(padded.slice(i, i + 3));
  }
  return out;
}

const overlap = (a, b) => {
  let hits = 0;
  for (const g of a) if (b.has(g)) hits++;
  return hits;
};

export function modeFromCode(data) {
  const code = /[#?&]modus=([a-z]+)/.exec(String(data ?? ""))?.[1];
  return MODE_IDS.find((id) => MODES[id].code === code) ?? null;
}

/** Recognises the caption of a sticker, also on old stickers without a QR code. */
export function modeFromText(text) {
  const seen = trigrams(text);
  // A sticker carries a few words. A whole page that mentions parents is no sticker.
  if (seen.size < 6 || normalise(text).length > 70) return null;
  let best = null;
  for (const id of MODE_IDS) {
    const want = trigrams(MODES[id].sticker);
    const score = overlap(want, seen) / want.size;
    if (score >= 0.6 && score > (best?.score ?? 0)) best = { id, score };
  }
  return best?.id ?? null;
}

/**
 * Finds the scanned page among all pages of all books.
 * @param {string} text  recognised text
 * @param {{ id: string, pages: { id: string, text?: string }[] }[]} books
 * @param {string} [currentBookId]  wins when two books hold the same text
 * @returns {{ bookId: string, pageIndex: number, score: number } | null}
 */
export function findPage(text, books, currentBookId) {
  const seen = trigrams(text);
  if (seen.size < 8) return null;

  const pages = books.flatMap((book) =>
    book.pages.map((page, pageIndex) => ({ bookId: book.id, pageIndex, grams: trigrams(page.text) })),
  ).filter((p) => p.grams.size >= 5);

  // Trigrams that stand on many pages (the hero's name, "und") say little.
  const frequency = new Map();
  for (const p of pages) for (const g of p.grams) frequency.set(g, (frequency.get(g) ?? 0) + 1);
  const weight = (g) => Math.log(1 + pages.length / (frequency.get(g) ?? 1));
  const sum = (grams) => { let s = 0; for (const g of grams) s += weight(g); return s; };

  const scored = pages.map((p) => {
    const common = sum([...p.grams].filter((g) => seen.has(g)));
    // How much of the page was seen, or, when only a part is in the picture,
    // how much of what was seen belongs to the page.
    const ofPage = common / sum(p.grams);
    const known = [...seen].filter((g) => frequency.has(g));
    const ofScan = seen.size >= 20 ? (common / sum(known.length ? known : seen)) * (known.length / seen.size) : 0;
    return { ...p, score: Math.max(ofPage, ofScan) + (p.bookId === currentBookId ? 0.02 : 0) };
  }).sort((a, b) => b.score - a.score);

  const [first, second] = scored;
  if (!first || first.score < 0.45) return null;
  // Two copies of the same page: the current book wins through its bonus.
  const twin = second && overlap(first.grams, second.grams) / first.grams.size > 0.95;
  if (second && !twin && first.score - second.score < 0.1) return null;
  return { bookId: first.bookId, pageIndex: first.pageIndex, score: first.score };
}
