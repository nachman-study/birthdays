const C='wedding-v4',F=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C&&n.startsWith('wedding-')).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
/* fast: serve the saved copy at once and refresh it in the background; forced reloads go to the network */
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return;
 const net=()=>fetch(r.url,{cache:'no-cache'}).then(x=>{if(x.ok){const k=x.clone();caches.open(C).then(c=>c.put(r,k))}return x});
 if(r.cache==='reload'||r.cache==='no-store'||/version\.txt/.test(r.url)){e.respondWith(net().catch(()=>caches.match(r,{ignoreSearch:true})));return}
 e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>{const n=net().catch(()=>m);if(m){e.waitUntil(n);return m}return n}))});
