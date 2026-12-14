// קובץ רקע: עבודה בלי אינטרנט + התראות
const SHELL = "bd-shell-v2";
const CORE = ["./", "index.html", "app.js", "manifest.json", "icon-192.png", "apple-touch-icon.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"];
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
    const store = async (x) => {
      if (!x || !(x.ok || x.type === "opaque")) return;
      if (same) for (const k of await cache.keys()) if (new URL(k.url).pathname === u.pathname && k.url !== r.url) await cache.delete(k);
      await cache.put(r, x.clone());
    };
    // בקשת רענון מפורשת (אחרי עדכון גרסה): רשת קודם, כדי לקבל את הגרסה החדשה
    if (same && r.mode === "navigate" && u.searchParams.has("v")) {
      try { const x = await fetch(r); await store(x); return x; } catch { /* בלי רשת – ממשיכים למטה */ }
    }
    const hit = await cache.match(r);
    // קובץ הקוד נושא מספר גרסה – לא משתנה לעולם
    if (hit && same && u.pathname.endsWith("app.js")) return hit;
    const net = fetch(r).then(async (x) => { await store(x); return x; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }     // מהמכשיר מיד, ומתעדכן ברקע
    const x = await net;
    if (x) return x;
    return (await cache.match(r, { ignoreSearch: true })) || (r.mode === "navigate" ? await cache.match("index.html") : null) || Response.error();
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
