/* Service worker de 3DProject. Su alcance es SOLO /3dproject/: el resto de silab3d.com no lo usa.
   Siempre pide primero a la red (las actualizaciones llegan al momento); la copia guardada
   solo se usa si no hay conexión. */
const CACHE = 'dp3-v1';
const BASE = ['./index.html', './offline.html', './manifest.webmanifest', './favicon.svg',
  './pwa.js', './firebase/dpcloud.js', './firebase/firebase-config.js', './firebase/order-states.js',
  './icons/icon-192.png'];
const EXTERNOS = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(BASE.map((u) => c.add(u).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('dp3-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Nunca se guarda una respuesta fallida o vacía.
async function guardar(peticion, respuesta) {
  if (!respuesta || respuesta.status !== 200) return;
  const copia = respuesta.clone();
  if (!(await copia.clone().arrayBuffer()).byteLength) return;
  const c = await caches.open(CACHE);
  await c.put(peticion, copia);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const propio = url.href.startsWith(self.registration.scope);
  if (!propio && !EXTERNOS.includes(url.hostname)) return;
  // Sin la query (?v=, ?dptheme=, ?t=) para no acumular copias del mismo archivo.
  const clave = propio ? url.origin + url.pathname : req.url;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      e.waitUntil(guardar(clave, res.clone()).catch(() => {}));
      return res;
    } catch (err) {
      const copia = await caches.match(clave);
      if (copia) return copia;
      if (req.mode === 'navigate') {
        const sin = await caches.match(new URL('./offline.html', self.registration.scope).href);
        if (sin) return sin;
      }
      return Response.error();
    }
  })());
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || '3DProject', {
    body: d.body || '', tag: d.tag, data: { app: d.app || '' },
    icon: './icons/icon-192.png', badge: './icons/badge-96.png'
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const app = (e.notification.data && e.notification.data.app) || '';
  const inicio = new URL('./index.html', self.registration.scope);
  e.waitUntil((async () => {
    const todas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const hub = todas.find((c) => {
      const u = new URL(c.url);
      return u.href.startsWith(self.registration.scope) && /\/3dproject\/(index\.html)?$/.test(u.pathname) && c.frameType !== 'nested';
    });
    if (hub) { await hub.focus(); if (app) hub.postMessage({ __dp3: true, type: 'aviso', app }); return; }
    if (app) inicio.searchParams.set('app', app);
    await self.clients.openWindow(inicio.href);
  })());
});
