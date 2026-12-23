/* sw.js — Service worker offline.
   Stratégie : lot versionné pour le code et les données de référence.
   Les données utilisateur vivent dans IndexedDB, jamais dans
   le cache — rien à synchroniser, une mise à jour ne touche pas l'historique. */
importScripts('./js/repdb.js');
const CACHE = 'chrono-v33';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './proto/coach-silencieux.html',
  './css/app.css', './css/equilibre.css', './css/secondaires.css', './assets/Jakarta.ttf',
  './assets/athlete.webp','./assets/body.webp','./assets/home.webp','./assets/fruit.webp',
  './js/data.js',
  './js/science.js',
  './js/illu-index.js',
  './js/repdb.js',
  ...[...new Set(Object.values(REP_AUTO))].flatMap(id =>
    (REP_MOVES.get(id).single ? ['main'] : ['start', 'peak']).map(p => './illu/repdb/' + id + '-' + p + '.webp')),
  './js/illustrations.js',
  './js/store.js',
  './js/goals.js',
  './js/nutrition.js',
  './js/food.js',
  './data/ciqual.json',
  './js/logic.js',
  './js/ui.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-180.png',
];

self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('install', (e) => {
  // Un nouveau CacheStorage ne vide pas le cache HTTP. Recharger le code
  // pour éviter de réinstaller la version précédente sous le nouveau nom.
  const requests = ASSETS.map(path => new Request(new URL(path, self.registration.scope), {
    cache: path.startsWith('./illu/') ? 'default' : 'reload'
  }));
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(requests)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => /^chrono-v\d+$/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // laisse passer le cross-origin

  const keep = async res => {
    if (res.status === 200) {
      const copy = res.clone();
      await caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
    }
    return res;
  };
  const isShell = req.mode === 'navigate' || /\.(?:js|css|json|html)$/.test(url.pathname);

  if (isShell) {
    // Un lot complet est installé avant activation. Pas de HTML à la place du JS ou du JSON.
    e.respondWith(caches.open(CACHE).then(async cache => {
      const known = ASSETS.some(path => new URL(path, self.registration.scope).pathname === url.pathname);
      if (known) {
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
      }
      return fetch(req).catch(() => new Response('Indisponible hors ligne', { status: 503 }));
    }));
  } else {
    // cache-first : icônes/images stables
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(keep)));
  }
});
