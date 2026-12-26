// Wakes up when the book rings. The message is empty, so there is nothing in it to read.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
const windows = async () => (await self.clients.matchAll({ type: "window" })).sort((a, b) => (b.visibilityState === "visible") - (a.visibilityState === "visible"));
self.addEventListener("push", (e) => e.waitUntil((async () => {
  await self.registration.showNotification("Your book is calling", { body: "It wants to know how the sentence ended.", icon: "/icon-192.png", tag: "ring", renotify: true, requireInteraction: true, vibrate: [400, 200, 400, 1800, 400, 200, 400] });
  (await windows())[0]?.postMessage("ring"); // a page that is still open rings by itself
})()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(windows().then(async ([open]) => { if (!open) return self.clients.openWindow("/"); await open.focus(); open.postMessage("ring"); }));
});
