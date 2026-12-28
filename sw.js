// Tiene l'app sul telefono: si apre anche senza rete. Una versione nuova entra in uso alla riapertura.
const VERSIONE = 'bambs-72ddc5db77';
const FILE = ['./', 'stile.css', 'dati.js', 'archivio.js', 'sincro.js', 'app.js', 'manifest.webmanifest', 'figtree.woff2', 'icona-192.png', 'icona-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('bambs-') && x !== VERSIONE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSIONE).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
