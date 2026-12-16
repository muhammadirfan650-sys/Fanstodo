/* ==========================================================================
   Fanstodo Service Worker — Offline Static Asset Cache (PWA)
   ========================================================================== */
var CACHE_NAME = 'fanstodo-static-v12';
var STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './css/tokens.css?v=11',
  './css/layout.css?v=11',
  './css/components.css?v=11',
  './js/utils.js?v=11',
  './js/security.js?v=11',
  './js/store.js?v=11',
  './js/sheets.js?v=11',
  './js/focus.js?v=11',
  './js/motion.js?v=11',
  './js/meniscus.js?v=11',
  './js/render.js?v=11',
  './js/detail.js?v=11',
  './js/interactions.js?v=11',
  './js/app.js?v=11'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(STATIC_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }

  // Never intercept Google Apps Script sync requests
  if (url.hostname === 'script.google.com' || url.hostname === 'script.googleusercontent.com') {
    return;
  }

  // Same-origin static assets: Network-first for HTML, CSS, JS, and manifest (instant Vercel deploy updates + offline fallback)
  if (url.origin === self.location.origin) {
    var isCoreAsset = req.mode === 'navigate' ||
      url.pathname.endsWith('.html') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.json') ||
      url.pathname === '/' ||
      url.pathname.endsWith('/');

    if (isCoreAsset) {
      event.respondWith(
        fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
          }
          return res;
        }).catch(function () {
          return caches.match(req).then(function (cached) {
            return cached || (req.mode === 'navigate' ? caches.match('./index.html') : undefined);
          });
        })
      );
      return;
    }

    // Icons & images: cache-first with background refresh
    event.respondWith(
      caches.match(req).then(function (cached) {
        var networkFetch = fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
          }
          return res;
        }).catch(function () { return cached; });
        return cached || networkFetch;
      })
    );
    return;
  }

  // Google Fonts: stale-while-revalidate for smooth offline typography
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(req).then(function (cached) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
          }
          return res;
        }).catch(function () { return cached; });
        return cached || net;
      })
    );
  }
});
