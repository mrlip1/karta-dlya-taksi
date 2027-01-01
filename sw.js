// пример работает и без интернета: всё, что уже загружено, лежит в телефоне
const X = 'karta-10';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== X).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const nash = u => u.origin === location.origin && u.pathname.startsWith(new URL('./', location.href).pathname), vechno = u => u.search.startsWith('?v=') || /\/lib\/|granica\.json$/.test(u.pathname), bolshoj = u => /\/(karta|doma)\.pmtiles$/.test(u.pathname);
const vzyat = async r => { const c = await caches.open(X), e = await c.match(r); if (e) return e; const o = await fetch(r); if (o.status === 200) c.put(r, o.clone()); return o; };
self.addEventListener('message', e => e.waitUntil(Promise.all([...e.data, './'].map(x => new URL(x, location.href)).filter(u => nash(u) && !bolshoj(u)).map(u => vzyat(new Request(u.href)).catch(() => 0)))));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !nash(u) || e.request.headers.has('range') || bolshoj(u)) return;
  if (vechno(u)) return e.respondWith(vzyat(e.request));
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(o => { const d = o.clone(); caches.open(X).then(c => c.put(new URL('./', location.href).href, d)); return o; }).catch(() => caches.match(new URL('./', location.href).href)));
});
