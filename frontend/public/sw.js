const CACHE = 'seeta-permits-instantstudent-202612082024';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.includes('/api/')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r && r.ok) { const cl = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, cl)).catch(() => {}); }
    return r;
  }).catch(async error => {
    const cached = await caches.match(e.request);
    if (cached) return cached;
    if (e.request.mode === 'navigate') {
      const shell = await caches.match('./index.html');
      if (shell) return shell;
    }
    throw error;
  }));
});
