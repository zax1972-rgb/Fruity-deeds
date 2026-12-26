/* Noor tracker offline cache. Bump V when the app files change. */
const V = "fruitful-deeds-v73";
const SHELL = ["./", "index.html", "app.js", "art.js", "data.js", "pdf.js", "qtimport.js", "config.js",
  "logo.png", "logo-white.png", "logo-banner.png", "bas-white.png", "icon.png", "icon-192.png", "icon-512.png",
  "manifest.webmanifest", "vendor/firebase-bundle.js", "vendor/jspdf.umd.min.js", "vendor/xlsx.full.min.js", "vendor/pdf.min.js", "vendor/pdf.worker.min.js",
  "vendor/baloo-2-latin-600-normal.woff2", "vendor/baloo-2-latin-800-normal.woff2", "vendor/amiri-arabic-700-normal.woff2", "vendor/great-vibes-latin-400-normal.woff2", "vendor/mr-dafoe-latin-400-normal.woff2", "android.js", "tilaawah.js", "tilaawah-icon.png", "stamp.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x.startsWith("fruitful-deeds-")).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname)) return; // Firebase traffic goes straight to the network
  // the app's own pages and code: always the newest from the network (so a change shows on the next opening), the saved copy
  // only when offline; pictures, fonts and the large libraries: the saved copy first
  const code = /\.(html|js|css|json|webmanifest)$/.test(u.pathname) || u.pathname.endsWith("/");
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (code && !/\/vendor\//.test(u.pathname)) return fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit || Response.error());
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
