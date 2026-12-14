/* FreeSeak — the service worker (v1.16.04, the master plan's W2
 * retention: "PWA service worker (true offline)").
 *
 * THE POLICY (deliberately small and honest):
 *  - HASHED build assets (/_next/static/*): cache-first, immutable —
 *    the plan's own caching rule, now on the client side too.
 *  - PAGES (HTML): network-first with a cache fallback — the site stays
 *    fresh when online and the last-seen page answers when it is not.
 *  - ENGINE ASSETS (the pdf/ocr/enhance workers, fonts): cache-first —
 *    a cached engine is a working engine.
 *  - Everything else (search, third parties): straight through.
 *
 * A FIRST VISIT populates nothing eagerly beyond what the page itself
 * needs — no prefetch storms, no surprise bandwidth. True offline means:
 * what you have USED works again when the network is gone.
 */

const VERSION = "freeseak-v1.16.04";
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;

self.addEventListener("install", (event) => {
  event.waitUntil(Promise.all([caches.open(PAGES), caches.open(ASSETS)]).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, ASSETS]);
      for (const name of await caches.keys()) {
        if (!keep.has(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const hashed = url.pathname.startsWith("/_next/static/");
  const engine =
    url.pathname.startsWith("/pdfjs/") ||
    url.pathname.startsWith("/ocr/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.endsWith(".worker.min.mjs") ||
    url.pathname.endsWith(".renderer.min.mjs") ||
    url.pathname.endsWith("-worker.js") ||
    url.pathname.endsWith("-auto.js");

  if (hashed || engine) {
    /* cache-first: the immutable and the stable-named engines */
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  if (request.mode === "navigate") {
    /* network-first for pages: fresh when online, the last-seen page
       when the network is gone */
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(PAGES);
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cache = await caches.open(PAGES);
          const hit = await cache.match(request);
          if (hit) return hit;
          /* an unseen page offline: the offline fallback, or a plain 503 */
          const fallback = await cache.match("/image-tools");
          return fallback ?? new Response("Offline", { status: 503, headers: { "content-type": "text/plain" } });
        }
      })(),
    );
  }
});
