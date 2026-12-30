// Keeps the last good copy of this page on the phone, so it opens where there is no signal.
// The network always comes first; the saved copy is used only when it fails or takes over 5 seconds.
const C = "tahoe-1";
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => Promise.all(["./", "extra.json"].map(u => fetch(u, { cache: "no-store" }).then(r => r.ok && c.put(u, r)).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), page = e.request.mode == "navigate";
  if (e.request.method != "GET" || u.origin != location.origin || !(page || u.pathname.endsWith("/extra.json"))) return;
  const key = page ? "./" : "extra.json";
  // the page is always asked for afresh: the site lets browsers reuse a copy for 10 minutes
  const net = fetch(page ? u.href : e.request, { cache: "no-cache" }).then(async r => { if (r.ok) await (await caches.open(C)).put(key, r.clone()); return r });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const old = await (await caches.open(C)).match(key);
    if (!old) return net;
    return Promise.race([net.then(r => r.ok ? r : old), new Promise(d => setTimeout(d, 5000, old))]).catch(() => old);
  })());
});
