// Text recognition on the device (Tesseract as WebAssembly). Loaded on first use.
const VENDOR = new URL("../vendor/tesseract/", import.meta.url).href;

let worker;
function ready() {
  worker ??= import("../vendor/tesseract/tesseract.esm.min.js")
    .then(({ default: Tesseract }) => Tesseract.createWorker("deu", 1, {
      workerPath: `${VENDOR}worker.min.js`,
      corePath: VENDOR.replace(/\/$/, ""),
      langPath: VENDOR.replace(/\/$/, ""),
      workerBlobURL: false, // the page allows no blob workers
      cacheMethod: "none", // the service worker keeps the files
    }))
    .catch((error) => { worker = undefined; throw error; });
  return worker;
}

let queue = Promise.resolve();
let used = false;

/**
 * @param {HTMLCanvasElement | Blob} image
 * @returns {Promise<string>} paragraphs separated by line breaks, without the noise a drawing produces
 */
export function readText(image) {
  used = true;
  const job = queue.then(async () => {
    const tesseract = await ready();
    const { data } = await tesseract.recognize(image, {}, { text: true, blocks: true });
    return (data.blocks ?? [])
      .flatMap((block) => block.paragraphs)
      .map((paragraph) => paragraph.lines
        .map((line) => line.words
          .filter((word) => word.confidence >= 50 && /[\p{L}\p{N}]/u.test(word.text))
          .map((word) => word.text).join(" "))
        .filter(Boolean).join("\n")
        .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2")
        .replace(/\n/g, " "))
      .filter((line) => (line.match(/\p{L}/gu)?.length ?? 0) >= 3)
      .join("\n");
  });
  queue = job.catch(() => {});
  return job;
}

/** Fetches all files once so that scanning also works without a connection. */
export async function warmUp() {
  if (worker) return;
  try {
    const loaded = await ready();
    if (!used) { worker = undefined; await loaded.terminate(); } // give the memory back
  } catch { /* offline: next time */ }
}
