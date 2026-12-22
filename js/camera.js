// Camera access, frames and QR codes.
import { LIMITS } from "./config.js";

export async function openCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  });
  video.srcObject = stream;
  await video.play();
  return () => {
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  };
}

/** Draws a video frame or a picture onto a canvas, the longer edge at most `edge`. */
export function toCanvas(source, edge = LIMITS.scanEdge) {
  const width = source.videoWidth ?? source.width;
  const height = source.videoHeight ?? source.height;
  const scale = Math.min(1, edge / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d", { willReadFrequently: true }).drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function fileToCanvas(file, edge) {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  return toCanvas(picture, edge);
}

export const toJpeg = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));

let library;
export async function readCode(canvas) {
  library ??= import("../vendor/jsqr.js");
  await library;
  const { data, width, height } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  return self.jsQR(data, width, height)?.data ?? null;
}
