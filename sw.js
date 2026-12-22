// The web app lived here for a short time in December 2026 and left a service
// worker in the browsers of its visitors. This one removes it with its files,
// so that they reach the redirects in app/ and aufkleber/.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (/^(app|ocr)-/.test(name)) await caches.delete(name);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: "window" })) {
      // With the same address and a #, the browser would only scroll. The query makes it load the page.
      const url = new URL(client.url);
      url.search = "?umzug";
      client.navigate(url.href);
    }
  })());
});
