// Acedia service worker: avoid serving stale application shells after deployments.
const CACHE = "acedia-static-v8";
const STATIC_ASSET = /\.(?:js|css|png|jpg|jpeg|webp|svg|woff2?)$/i;

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("acedia-") && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/uploads/")) return;

  // Always ask the server for the current document. Never substitute a cached
  // homepage for a failed deep-link navigation: that can boot the wrong route.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(() => new Response(
      "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Acedia temporarily unavailable</title><body style=\"font:16px system-ui;padding:32px;color:#18324b;background:#f5f8fc\"><h1>Unable to load Acedia</h1><p>Your connection to the server could not be completed. Check your connection and try again.</p><button onclick=\"location.reload()\">Try again</button></body></html>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
    )));
    return;
  }

  // Network-first assets prevent an old cached JS/CSS bundle from being mixed
  // with a newly deployed index.html. Cache only successful same-origin assets.
  if (STATIC_ASSET.test(url.pathname) && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/"))) {
    event.respondWith(fetch(request, { cache: "no-store" }).then(response => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
      }
      return response;
    }).catch(async () => (await caches.match(request)) || Response.error()));
  }
});
