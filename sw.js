// The page is turned off: remove the saved copy and this helper from the phone.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(caches.delete("tahoe-1").then(() => self.registration.unregister())));
