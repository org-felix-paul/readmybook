// Plays a page: a recording, or the voice of the device when there is none.
import { MODES, PAGE_TURN } from "./config.js";

const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

export class Player extends EventTarget {
  /** @type {"idle" | "playing" | "paused"} */
  state = "idle";
  #audio = new Audio();
  #parts = [];
  #run = 0;
  #url;
  #resume;
  #cancel;

  /**
   * @param {(bookId: string, pageId: string, kind: string) => Promise<Blob | null>} getMedia
   */
  constructor(getMedia) {
    super();
    this.getMedia = getMedia;
    this.#audio.preload = "auto";
  }

  #set(state) {
    this.state = state;
    if (navigator.mediaSession) navigator.mediaSession.playbackState = state === "idle" ? "none" : state;
    this.dispatchEvent(new Event("change"));
  }

  /** iOS only allows sound that began with a tap: called when the scan starts. */
  unlock() {
    if (this.state !== "idle") return;
    this.#audio.src = SILENCE;
    this.#audio.play().catch(() => {});
    if ("speechSynthesis" in self) speechSynthesis.speak(new SpeechSynthesisUtterance(""));
  }

  /** What there is to hear on a page, in order. Empty when nothing fits the mode. */
  async partsOf(book, page, mode) {
    const own = await this.getMedia(book.id, page.id, mode);
    if (own) return [own];
    if (mode === "parents") return [];
    const parts = [];
    const author = mode === "night" ? await this.getMedia(book.id, page.id, "author") : null;
    if (author) parts.push(author);
    else if (page.text) parts.push(page.text);
    if (mode === "night" && page.description) parts.push(page.description);
    return parts;
  }

  /**
   * Plays page after page until the book ends.
   * @returns {Promise<"ended" | "stopped" | "empty" | "novoice">}
   */
  async play(book, pageIndex, mode, onPage) {
    this.stop();
    const run = this.#run;
    const gone = () => run !== this.#run;
    let heard = false;
    for (let index = pageIndex; index < book.pages.length; index++) {
      const parts = await this.partsOf(book, book.pages[index], mode);
      if (gone()) return "stopped";
      if (!parts.length) {
        // The tapped page itself has to be there; later gaps are skipped.
        if (index === pageIndex) return "empty";
        continue;
      }
      if (heard) {
        await this.#pageTurn(mode);
        if (gone()) return "stopped";
      }
      heard = true;
      onPage(index);
      this.#set("playing");
      this.#describe(book, index, mode);
      for (const part of parts) {
        const ok = await (part instanceof Blob ? this.#sound(part) : this.#speak(part, gone));
        if (gone()) return "stopped";
        if (!ok) { this.stop(); return "novoice"; }
      }
    }
    this.stop();
    return "ended";
  }

  #sound(blob) {
    URL.revokeObjectURL(this.#url);
    this.#url = URL.createObjectURL(blob);
    this.#audio.src = this.#url;
    // A quick pause interrupts play(), which is fine. Refused without a tap:
    // wait for the play button instead of failing.
    const start = () => this.#audio.play().catch((error) => {
      if (error.name === "NotAllowedError") this.#set("paused");
    });
    this.#resume = start;
    return new Promise((resolve) => {
      this.#cancel = () => resolve(false);
      this.#audio.onended = () => resolve(true);
      this.#audio.onerror = () => resolve(true); // an unreadable recording does not stop the book
      start();
    });
  }

  /** Sentence by sentence, because Android cannot pause within a text. */
  async #speak(text, gone) {
    const voice = await germanVoice();
    if (!voice) return false;
    const sentences = text.match(/[^.!?…\n]+[.!?…]*[»«“”"']*\s*/g) ?? [text];
    for (const sentence of sentences) {
      if (gone()) return true;
      let finished = false;
      while (!finished && !gone()) {
        if (this.state === "paused") await new Promise((resolve) => { this.#resume = this.#cancel = resolve; });
        if (gone()) return true;
        finished = await new Promise((resolve) => {
          const utterance = new SpeechSynthesisUtterance(sentence);
          utterance.voice = voice;
          utterance.lang = voice.lang;
          utterance.rate = 0.9;
          utterance.onend = () => resolve(this.state !== "paused");
          utterance.onerror = () => resolve(this.state !== "paused");
          speechSynthesis.speak(utterance);
        });
      }
    }
    return true;
  }

  async #pageTurn(mode) {
    if (mode !== "night") chime();
    this.#resume = undefined;
    const run = this.#run;
    let left = PAGE_TURN[mode];
    while (left > 0 && run === this.#run) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (this.state !== "paused") left -= 100;
    }
  }

  pause() {
    if (this.state !== "playing") return;
    this.#set("paused");
    this.#audio.pause();
    if ("speechSynthesis" in self) speechSynthesis.cancel();
  }

  resume() {
    if (this.state !== "paused") return;
    this.#set("playing");
    this.#resume?.();
  }

  stop() {
    this.#run++;
    this.#audio.pause();
    this.#audio.onended = this.#audio.onerror = null;
    if ("speechSynthesis" in self) speechSynthesis.cancel();
    const cancel = this.#cancel;
    this.#resume = this.#cancel = undefined;
    cancel?.();
    if (this.state !== "idle") this.#set("idle");
  }

  #describe(book, index, mode) {
    if (!navigator.mediaSession) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `${book.title}, Seite ${index + 1}`, artist: MODES[mode].label, album: "ReadMyBook",
    });
  }
}

/** Only voices that live on the device: the text of a book is sent nowhere. */
export async function germanVoice() {
  if (!("speechSynthesis" in self)) return null;
  const pick = () => {
    const voices = speechSynthesis.getVoices().filter((v) => /^de\b/i.test(v.lang) && v.localService);
    return voices.find((v) => v.default) ?? voices[0] ?? null;
  };
  if (!speechSynthesis.getVoices().length) {
    await new Promise((resolve) => {
      speechSynthesis.addEventListener("voiceschanged", resolve, { once: true });
      setTimeout(resolve, 1500);
    });
  }
  return pick();
}

let context;
/** Two soft notes: time to turn the page. */
function chime() {
  try {
    context ??= new AudioContext();
    context.resume();
    for (const [delay, frequency] of [[0, 659], [0.18, 880]]) {
      const tone = context.createOscillator();
      const volume = context.createGain();
      const start = context.currentTime + delay;
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.12, start + 0.03);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.7);
      tone.connect(volume).connect(context.destination);
      tone.start(start);
      tone.stop(start + 0.75);
    }
  } catch { /* without the chime it still works */ }
}
