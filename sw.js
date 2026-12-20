'use strict';

/* TextMend service worker: versioned app shell, network-first with
   cache fallback. Network-first means a new deployment reaches
   returning users on their next online visit instead of being
   pinned forever to the first cached copy; the cache still makes
   the app fully usable offline after the first load.
   All paths are relative, so the scope stays correct under a
   subpath such as /textmend/ on GitHub Pages. */

var CACHE_VERSION = 'textmend-v3';
var SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];
var SHELL_FILES = SHELL.map(function (path) { return path.slice(2); });

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(function (cache) { return cache.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          // Only ever delete TextMend's own old caches. Other apps
          // on the same origin (e.g. sibling GitHub Pages tools)
          // keep theirs.
          var stale = key.indexOf('textmend-') === 0 && key !== CACHE_VERSION;
          return stale ? caches.delete(key) : null;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function isShellRequest(url) {
  var scopePath = new URL(self.registration.scope).pathname;
  if (url.pathname.indexOf(scopePath) !== 0) return false;
  var relative = url.pathname.slice(scopePath.length);
  return relative === '' || SHELL_FILES.indexOf(relative) >= 0;
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(function (response) {
      // Refresh the cached shell copy; never cache anything else
      // (no arbitrary same-origin responses, no error/partial ones).
      if (response && response.status === 200 && isShellRequest(url)) {
        var copy = response.clone();
        caches.open(CACHE_VERSION).then(function (cache) {
          return cache.put(request, copy);
        }).catch(function () { /* quota etc.: offline copy stays */ });
      }
      return response;
    }).catch(function () {
      var matchOptions = request.mode === 'navigate'
        ? { ignoreSearch: true } : undefined;
      return caches.match(request, matchOptions).then(function (cached) {
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        throw new Error('Offline and not cached: ' + request.url);
      });
    })
  );
});
