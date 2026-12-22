// A tiny static server for the tools and tests.
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".zip": "application/zip", ".pdf": "application/pdf", ".gz": "application/gzip", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml" };

export function serve(createServer, port = 0) {
  const server = createServer(async (request, response) => {
    let path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
    if (path.endsWith("/")) path += "index.html";
    try {
      const content = await readFile(join(root, path));
      response.writeHead(200, { "Content-Type": types[extname(path)] ?? "text/plain; charset=utf-8" }).end(content);
    } catch { response.writeHead(404).end("not found"); }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () =>
    resolve({ origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}
