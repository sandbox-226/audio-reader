// Relative-path Service Worker for GitHub Pages & iOS Home-Screen PWA.
// Caches the application shell and WebGPU JS workers while never deleting ZONOS3's
// persistent model weight cache ('zonos3-web-models-*').

const APP_VERSION = 'v0.1.25';
const SHELL_CACHE = `epub-zonos-shell-${APP_VERSION}`;
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './presets/profiles.json',
  './presets/dictionary.json',
  './js/app.js',
  './js/i18n.js',
  './js/storage.js',
  './js/epub.js',
  './js/text-norm.js',
  './js/audio-norm.js',
  './js/chapter-export.js',
  './js/opfs-writer-worker.js',
  './js/zonos-engine.js',
  './js/ios-player.js',
  './vendor/lamejs.js',
  './web-engine/engine.js',
  './web-engine/worker.js',
  './web-engine/codec-worker.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      cache.addAll(SHELL_ASSETS.map((u) => new Request(u, { cache: 'reload' })))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('epub-zonos-shell-') && k !== SHELL_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Leave cross-origin requests (e.g. Hugging Face model shards, remote ZONOS server) untouched
  // so worker.js manages 'zonos3-web-models-v6' directly with streaming progress.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/v1/') || url.pathname.startsWith('/v2/')) return;

  if (url.pathname.includes('/web-engine/')) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      })
    );
    return;
  }

  // Network-first for app shell (HTML, JS, CSS, presets) so iOS/PWA updates apply immediately
  event.respondWith(
    fetch(request.url, { cache: 'reload' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          const key = request.mode === 'navigate' ? './index.html' : request;
          caches.open(SHELL_CACHE).then((c) => c.put(key, copy));
        }
        return res;
      })
      .catch(async () => {
        if (request.mode === 'navigate') {
          return (await caches.match('./index.html')) || (await caches.match('./'));
        }
        return caches.match(request, { ignoreSearch: true });
      })
  );
});
