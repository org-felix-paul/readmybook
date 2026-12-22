// Records a book in one go. Every page becomes its own audio file: the next
// recorder starts before the old one stops, so no syllable is lost, and a
// single page can be recorded again later.
import { LIMITS } from "./config.js";

const TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];

export class Recorder {
  #stream;
  #part;
  #before = 0;
  #since = 0;

  /** @param {(blob: Blob, page: unknown) => void | Promise<void>} onPage receives every finished page */
  constructor(onPage) { this.onPage = onPage; }

  get state() { return this.#part?.recorder.state ?? "inactive"; }
  get seconds() { return (this.#before + (this.state === "recording" ? performance.now() - this.#since : 0)) / 1000; }

  async start(page) {
    this.#stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
    });
    this.#before = 0;
    this.#since = performance.now();
    this.#part = this.#record(page);
  }

  #record(page) {
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(this.#stream, { mimeType, audioBitsPerSecond: LIMITS.audioBitsPerSecond });
    const chunks = [];
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    const done = new Promise((resolve, reject) => {
      recorder.onstop = async () => {
        try {
          const type = (recorder.mimeType || mimeType || "audio/webm").split(";")[0];
          if (chunks.length) await this.onPage(new Blob(chunks, { type }), page);
          resolve();
        } catch (error) { reject(error); }
      };
    });
    done.catch(() => {}); // reported by the caller of next() or stop()
    recorder.start();
    return { recorder, done };
  }

  /** The clock button: from here on it is the next page. */
  next(page) {
    if (this.state === "paused") this.resume();
    const old = this.#part;
    this.#part = this.#record(page);
    old.recorder.stop();
    return old.done;
  }

  pause() {
    if (this.state !== "recording") return;
    this.#before += performance.now() - this.#since;
    this.#part.recorder.pause();
  }

  resume() {
    if (this.state !== "paused") return;
    this.#since = performance.now();
    this.#part.recorder.resume();
  }

  async stop() {
    const part = this.#part;
    if (!part) return;
    if (this.state === "recording") this.#before += performance.now() - this.#since;
    part.recorder.stop();
    this.#part = undefined;
    try { await part.done; } finally { this.#stream.getTracks().forEach((track) => track.stop()); }
  }
}
