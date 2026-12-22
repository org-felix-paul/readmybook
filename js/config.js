// The one config file: address, modes, limits. Texts of the three modes are
// used by the app, the stickers and the scanner alike.

/** Public address. It is printed in the QR codes, so a move needs a redirect. */
export const BASE_URL = "https://github.felix-paul.de/readmybook/";

/**
 * The three reading modes. `code` is what the QR code carries (#modus=<code>),
 * `sticker` is the caption printed on the sticker.
 */
export const MODES = {
  author: {
    code: "autor",
    label: "Autor*in liest vor",
    short: "Autor*in",
    sticker: "Autor*in liest vor",
    image: "img/symbole/autor.svg",
  },
  parents: {
    code: "eltern",
    label: "Meine Eltern lesen mir vor",
    short: "Eltern",
    sticker: "meine Eltern lesen mir vor",
    image: "img/symbole/eltern.svg",
  },
  night: {
    code: "nacht",
    label: "Nachtmodus",
    short: "Nacht",
    sticker: "Nachtmodus",
    image: "img/symbole/nacht.svg",
  },
};
export const MODE_IDS = Object.keys(MODES);

export const stickerUrl = (mode) => `${BASE_URL}app/#modus=${MODES[mode].code}`;

export const LIMITS = {
  /** Pages per book and size of an imported file; keeps a broken file from filling the device. */
  pages: 200,
  importBytes: 1024 * 1024 * 1024,
  photoEdge: 1000,
  scanEdge: 1280,
  audioBitsPerSecond: 64000,
};

/** Pause between two pages in ms: time to turn the page, shorter when nobody has to. */
export const PAGE_TURN = { author: 2200, parents: 2200, night: 700 };
