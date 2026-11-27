// Network-first service worker: always tries for the latest version,
// falls back to the cached copy so the booth still opens with bad Wi-Fi.
const CACHE = 'puri2k-v4';
const ASSETS = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/filters.js', 'js/pens.js', 'js/decor.js', 'js/lettering.js', 'js/usamimi-words.js',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-512.png',
  ...['arrow-left', 'camera-rotate', 'camera', 'close-circle', 'copy', 'download', 'gallery', 'layers',
    'magic-stick-3', 'pen', 'share', 'sticker-smile-circle', 'stopwatch', 'text', 'trash-bin-trash',
    'undo-left', 'undo-right', 'video-frame', 'window-frame'].map((n) => `icons/ui/${n}.svg`),
  ...['hina', 'romaco', 'kuon'].flatMap((v) => ['ready', 'n3', 'n2', 'n1', 'cheese', 'next', 'done', 'done4'].map((k) => `audio/${v}/${k}.mp3`)),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
