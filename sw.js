// קובץ רקע: מציג התראות ופותח את האתר בלחיצה
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "ימי הולדת", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "ימי הולדת", {
    body: d.body || "", icon: "icon-192.png", badge: "icon-192.png", dir: "rtl", lang: "he", data: { url: d.url || "./" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
