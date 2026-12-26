// Wakes up when the book rings. The message is empty, so there is nothing in it to read.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => e.waitUntil(self.registration.showNotification("Your book is calling", { body: "It wants to know how the sentence ended.", icon: "/icon-192.png", tag: "ring", renotify: true, requireInteraction: true, vibrate: [400, 200, 400, 1800, 400, 200, 400] })));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(async ([open]) => { if (!open) return self.clients.openWindow("/"); await open.focus(); open.postMessage("ring"); }));
});
