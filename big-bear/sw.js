// Keeps the last good copy of this page on the phone, so it opens where there is no signal. The network always comes first.
const C = "bigbear-2", KEEP = ["./", "report.json", "far.webp", "mtn.webp"];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => Promise.all(KEEP.map(u => fetch(u, { cache: "no-store" }).then(r => r.ok && c.put(u, r)).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("bigbear-") && n != C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), page = e.request.mode == "navigate";
  if (e.request.method != "GET" || u.origin != location.origin || !(page || /\/(report\.json|far\.webp|mtn\.webp)$/.test(u.pathname))) return;
  const key = page ? "./" : u.pathname.split("/").pop();
  const net = fetch(page ? u.href : e.request, { cache: "no-cache" }).then(async r => { if (r.ok) await (await caches.open(C)).put(key, r.clone()); return r });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const old = await (await caches.open(C)).match(key);
    if (!old) return net;
    return Promise.race([net.then(r => r.ok ? r : old), new Promise(d => setTimeout(d, 5000, old))]).catch(() => old);
  })());
});
