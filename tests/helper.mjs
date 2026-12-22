import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { serve } from "../tools/serve.mjs";
import { unpack } from "../js/package.js";

export const root = new URL("../", import.meta.url);
const server = await serve(createServer);
export const { origin } = server;
const browsers = new Set();
/** Also ends the browsers of failed tests, so that a failure does not hang. */
export const close = async () => { await Promise.all([...browsers].map((browser) => browser.close())); server.close(); };
export const sample = unpack(new Uint8Array(await readFile(new URL("beispiel/mika.zip", root))))[0];
export const pagePicture = async (index) => {
  const { id } = sample.book.pages[index];
  return Buffer.from(await sample.media.find((m) => m.pageId === id && m.kind === "picture").blob.arrayBuffer());
};
const folder = await mkdtemp(join(tmpdir(), "readmybook-"));

/** A photo as a phone takes it: on a table, a little crooked, soft and dark. */
export async function snapshot(picture, type, height) {
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.setContent(`<body style="margin:0;height:720px;display:grid;place-items:center;background:#7b6652;overflow:hidden">
    <img style="height:${height}px;transform:perspective(1600px) rotateX(9deg) rotate(3deg);filter:blur(.6px) brightness(.8) contrast(.9)" src="data:${type};base64,${picture.toString("base64")}">`);
  await page.waitForFunction(() => document.images[0].complete);
  const shot = await page.screenshot({ type: "jpeg", quality: 80 });
  await browser.close();
  return shot;
}

let count = 0;
/** Opens the app; with `camera` (a JPEG) that is what the camera sees. */
export async function app({ camera, hash = "", serviceWorkers = "block" } = {}) {
  const args = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=user-gesture-required"];
  if (camera) {
    const path = join(folder, `${process.pid}-${count++}.mjpeg`);
    await writeFile(path, Buffer.concat([camera, camera]));
    args.push(`--use-file-for-fake-video-capture=${path}`);
  }
  const browser = await chromium.launch({ channel: "chrome", args });
  browsers.add(browser);
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, permissions: ["camera", "microphone"], serviceWorkers });
  const page = await context.newPage();
  const foreign = [];
  const errors = [];
  context.on("request", (request) => { if (!request.url().startsWith(origin) && !/^(blob|data):/.test(request.url())) foreign.push(request.url()); });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(`${origin}/app/${hash}`);
  await page.waitForSelector("[data-ready]");
  return { browser, context, page, foreign, errors };
}
