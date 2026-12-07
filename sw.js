// Service worker.
// Online: always try the network first (so a new version shows up on the next launch), with a short timeout.
// Offline / bad signal at the gym: fall back to the cached copy instantly.
const CACHE = 'workout-coach-v23';
const SHELL = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/store.js', 'js/db.js', 'js/ai.js', 'js/md.js', 'js/charts.js', 'js/importer.js', 'js/manual.js', 'js/exercises.js', 'js/theme.js',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/anton-latin-400-normal.woff2', 'fonts/oswald-latin-500-normal.woff2', 'fonts/oswald-latin-600-normal.woff2', 'fonts/oswald-latin-700-normal.woff2',
  'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-600-normal.woff2', 'fonts/inter-latin-700-normal.woff2',
];
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('install', e => {
  // cache: 'reload' bypasses the browser's HTTP cache, so a new version never installs old files
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function fromNetwork(req, cache) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS);
    fetch(req, { cache: 'no-cache' }).then(res => {
      clearTimeout(t);
      if (res && res.ok) cache.put(req, res.clone());
      resolve(res);
    }, err => { clearTimeout(t); reject(err); });
  });
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Claude API etc. untouched
  e.respondWith(caches.open(CACHE).then(async cache => {
    try {
      return await fromNetwork(e.request, cache);
    } catch (err) {
      return (await cache.match(e.request, { ignoreSearch: true }))
        || (e.request.mode === 'navigate' ? cache.match('index.html') : Response.error());
    }
  }));
});
