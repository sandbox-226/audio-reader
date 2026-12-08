// Relative-path Service Worker for GitHub Pages & iOS Home-Screen PWA.
// Caches the application shell and WebGPU JS workers while never deleting ZONOS3's
// persistent model weight cache ('zonos3-web-models-*').

const APP_VERSION = '1.10';
const SHELL_CACHE = `epub-zonos-shell-${APP_VERSION}`;
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manual_cz.md',
  './manual_en.md',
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
    caches
      .open(SHELL_CACHE)
      .then(async (cache) => {
        const requests = SHELL_ASSETS.map((u) => new Request(u, { cache: 'reload' }));
        try {
          await cache.addAll(requests);
        } catch {
          await Promise.allSettled(
            requests.map(async (req) => {
              const res = await fetch(req);
              if (res.status === 200 && res.type === 'basic') {
                await cache.put(req, res);
              }
            })
          );
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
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
  // Let version-check and Pull-to-Refresh probes hit the network directly without SW interception
  if (/[?&](?:_chk|_ptr)=/.test(url.search)) return;

  if (url.pathname.includes('/web-engine/')) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const res = await fetch(request);
        if (res.status === 200 && res.type === 'basic') {
          event.waitUntil(cache.put(request, res.clone()).catch(() => {}));
        }
        return res;
      })
    );
    return;
  }

  // Never pass { cache: 'reload' } directly on a navigate Request (throws TypeError in Safari/WebKit)
  const networkFetch =
    request.mode === 'navigate'
      ? fetch(new Request(request.url, { cache: 'reload' }))
      : fetch(request, { cache: 'reload' });

  // Network-first for app shell (HTML, JS, CSS, presets) so iOS/PWA updates apply immediately
  event.respondWith(
    networkFetch
      .then((res) => {
        if (res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          const key = request.mode === 'navigate' ? './index.html' : `${url.origin}${url.pathname}`;
          event.waitUntil(
            caches
              .open(SHELL_CACHE)
              .then((c) => c.put(key, copy))
              .catch(() => {})
          );
        }
        if (request.mode === 'navigate' && res.redirected) {
          return new Response(res.body, {
            status: res.status,
            statusText: res.statusText,
            headers: res.headers,
          });
        }
        return res;
      })
      .catch(async () => {
        const shell = await caches.open(SHELL_CACHE);
        if (request.mode === 'navigate') {
          return (
            (await shell.match('./index.html')) ||
            (await shell.match('./')) ||
            new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
          );
        }
        return (
          (await shell.match(`${url.origin}${url.pathname}`)) ||
          (await shell.match(request, { ignoreSearch: true })) ||
          new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
        );
      })
  );
});
