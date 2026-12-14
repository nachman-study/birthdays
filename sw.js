// קובץ רקע: עבודה בלי אינטרנט + התראות
const SHELL = "bd-shell-v1";
const CORE = ["./", "index.html", "manifest.json", "icon-192.png", "apple-touch-icon.png",
  "https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js",
  "https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
  "https://cdn.jsdelivr.net/npm/@babel/standalone@7.26.4/babel.min.js"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("bd-shell-") && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  const same = u.origin === self.location.origin;
  const lib = u.hostname === "cdn.jsdelivr.net" || u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com";
  if (!same && !lib) return;                       // סופאבייס וכו' – ישר לרשת
  if (same && u.pathname.endsWith("version.json")) return;
  e.respondWith((async () => {
    const cache = await caches.open(SHELL);
    if (lib) {                                     // ספריות: מהמכשיר קודם, ומתעדכנות ברקע
      const hit = await cache.match(r);
      const net = fetch(r).then((x) => { if (x && (x.ok || x.type === "opaque")) cache.put(r, x.clone()); return x; }).catch(() => null);
      return hit || (await net) || Response.error();
    }
    try {                                          // האתר עצמו: רשת קודם (כדי שעדכונים יגיעו), ואם אין – מהמכשיר
      const x = await fetch(r);
      if (x && x.ok) cache.put(r, x.clone());
      return x;
    } catch {
      return (await cache.match(r, { ignoreSearch: true })) || (r.mode === "navigate" ? await cache.match("index.html") : null) || Response.error();
    }
  })());
});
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
