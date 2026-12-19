// Relative-path Service Worker for GitHub Pages & iOS Home-Screen PWA.
// Caches the application shell and WebGPU JS workers while never deleting ZONOS3's
// persistent model weight cache ('zonos3-web-models-*').

const APP_VERSION = '1.23';
const SHELL_CACHE = `epub-zonos-shell-${APP_VERSION}`;
const NETWORK_TIMEOUT_MS = 3500;
const CRITICAL_SHELL_ASSETS = new Set([
  './index.html',
  './styles.css',
  './presets/profiles.json',
  './presets/dictionary.json',
  './vendor/lamejs.js',
]);
function isCriticalShellAsset(asset) {
  return (
    CRITICAL_SHELL_ASSETS.has(asset) ||
    asset.startsWith('./js/') ||
    asset.startsWith('./web-engine/')
  );
}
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
          const results = await Promise.allSettled(
            SHELL_ASSETS.map(async (asset, idx) => {
              const req = requests[idx];
              const res = await fetch(req);
              if (res.status === 200 && res.type === 'basic') {
                await cache.put(req, res);
                return true;
              }
              return false;
            })
          );
          const missingCritical = SHELL_ASSETS.filter(
            (asset, idx) =>
              isCriticalShellAsset(asset) &&
              (results[idx].status !== 'fulfilled' || results[idx].value !== true)
          );
          if (missingCritical.length) {
            throw new Error(`Critical shell assets failed to cache: ${missingCritical.join(', ')}`);
          }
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

async function findCachedShellEntry(request, url) {
  const shell = await caches.open(SHELL_CACHE);
  if (request.mode === 'navigate') {
    return (await shell.match('./index.html')) || (await shell.match('./')) || null;
  }
  return (
    (await shell.match(`${url.origin}${url.pathname}`)) ||
    (await shell.match(request, { ignoreSearch: true })) ||
    null
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.headers && typeof request.headers.has === 'function' && request.headers.has('range')) return;
  const url = new URL(request.url);
  // Leave cross-origin requests (e.g. Hugging Face model shards, remote ZONOS server) untouched
  // so worker.js manages 'zonos3-web-models-v6' directly with streaming progress.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/v1/') || url.pathname.startsWith('/v2/')) return;
  // Let version-check and Pull-to-Refresh probes hit the network directly without SW interception
  if (/[?&](?:_chk|_ptr)=/.test(url.search)) return;

  // Never pass { cache: 'reload' } directly on a navigate Request (throws TypeError in Safari/WebKit)
  const networkFetch =
    request.mode === 'navigate'
      ? fetch(new Request(request.url, { cache: 'reload' }))
      : fetch(request, { cache: 'reload' });

  let timer = null;
  const clearTimer = () => {
    if (timer !== null && typeof clearTimeout === 'function') {
      clearTimeout(timer);
      timer = null;
    }
  };

  const offlineFallback = async () =>
    (await findCachedShellEntry(request, url)) ||
    new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

  let cachePutPromise = Promise.resolve();
  const networkPromise = networkFetch.then(async (res) => {
    clearTimer();
    if (res.status >= 500) {
      const cached = await findCachedShellEntry(request, url);
      if (cached) return cached;
      return res;
    }
    if (res.status === 200 && res.type === 'basic') {
      const copy = res.clone();
      const key = request.mode === 'navigate' ? './index.html' : `${url.origin}${url.pathname}`;
      cachePutPromise = caches
        .open(SHELL_CACHE)
        .then((c) => c.put(key, copy))
        .catch(() => {});
    }
    if (request.mode === 'navigate' && res.redirected) {
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
    }
    return res;
  });

  const networkWithFallback = networkPromise.catch((err) => {
    clearTimer();
    return offlineFallback(err);
  });

  if (typeof event.waitUntil === 'function') {
    event.waitUntil(networkWithFallback.then(() => cachePutPromise).catch(() => {}));
  }

  // Network-first with timeout fallback to SHELL_CACHE when a cached copy exists (prevents lie-fi hangs)
  if (typeof setTimeout === 'function') {
    const timeoutFallback = new Promise((resolve) => {
      timer = setTimeout(async () => {
        timer = null;
        try {
          const cached = await findCachedShellEntry(request, url);
          if (cached) {
            resolve(cached);
            return;
          }
        } catch {
          /* ignore cache lookup error and wait for network */
        }
        resolve(networkWithFallback);
      }, NETWORK_TIMEOUT_MS);
      timer?.unref?.();
    });
    event.respondWith(Promise.race([networkWithFallback, timeoutFallback]));
  } else {
    event.respondWith(networkWithFallback);
  }
});
