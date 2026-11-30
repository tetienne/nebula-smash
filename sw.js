// Offline cache for the home-screen app. CI replaces __VERSION__ with the commit SHA so each deploy gets a fresh cache.
const CACHE = 'nebula-smash-__VERSION__';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'fonts/orbitron.woff2',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/core.js', 'js/fx.js', 'js/bg.js', 'js/audio.js', 'js/levels.js', 'js/powerups.js', 'js/ui.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// network first so a new deploy shows up on the next launch; cache when offline
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
