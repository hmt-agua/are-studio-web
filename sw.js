const prefix = "studio:" + self.registration.scope,
  cache = prefix + "4a236ce80a680cc6e7b2e5e9";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "./",
          "index.html",
          "style.css",
          "app.js",
          "storage.js",
          "studio.svg",
          "unlock.js", "library.bin",
          "manifest.webmanifest",
          "icon-192.png",
          "icon-512.png",
        ]),
      ),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== cache) {
          const previous = await caches.open(k);
          const next = await caches.open(cache);
          // Content-addressed images are unchanged on text-only updates.
          for (const req of await previous.keys()) {
            if (!/\/[a-f0-9]{24}\.bin$/.test(req.url)) continue;
            try {
              await next.put(req, await previous.match(req));
            } catch {
              // Storage pressure: fetch the image again on demand.
            }
          }
          await caches.delete(k);
        }
      await clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method === "GET" &&
    e.request.url.startsWith(self.registration.scope)
  )
    e.respondWith(
      caches.open(cache).then(
        async (c) =>
          (await c.match(e.request, { ignoreSearch: true })) ||
          fetch(e.request).then(async (response) => {
            if (response.ok && /\/[a-f0-9]{24}\.bin$/.test(e.request.url)) {
              try {
                await c.put(e.request, response.clone());
              } catch {}
            }
            return response;
          }),
      ),
    );
});
