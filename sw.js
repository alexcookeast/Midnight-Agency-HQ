// Midnight Agency offline cache. On the first visit it saves every local page, script, style, data file and picture listed in
// sw-manifest.json, so the whole game plays with no internet. Later visits answer from the cache first. When any game file
// changes, scripts/build-sw-manifest.mjs gives the manifest a new version and the tablet quietly fetches the new set.
// Things on other websites (fonts, weather) are never cached here: the game already copes without them.
var PREFIX = 'ma-offline-';
var cacheName = PREFIX + 'v0';

function loadManifest() {
  return fetch('sw-manifest.json', { cache: 'no-store' }).then(function (r) {
    if (!r.ok) throw new Error('manifest');
    return r.json();
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(loadManifest().then(function (m) {
    cacheName = PREFIX + m.version;
    return caches.open(cacheName).then(function (c) {
      // one missing file must not stop the rest: add them one by one
      return Promise.all(m.files.map(function (f) { return c.add(f).catch(function () {}); }));
    });
  }).catch(function () {
    // no manifest (first dev run): fall back to the pages that always exist
    return caches.open(PREFIX + 'fallback').then(function (c) { return c.addAll(['./', 'index.html']).catch(function () {}); });
  }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    loadManifest().then(function (m) { cacheName = PREFIX + m.version; }, function () {}).then(function () {
      return caches.keys().then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== cacheName && (k.indexOf(PREFIX) === 0 || k.indexOf('tablet-check') === 0); })
          .map(function (k) { return caches.delete(k); }));
      });
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;                // other websites go straight to the network
  if (/\/sw\.js$/.test(url.pathname) || /\/sw-manifest\.json$/.test(url.pathname)) return;
  if (/\/js\/dialogue-published\.js$/.test(url.pathname)) {          // published wording: newest first, saved copy when offline
    e.respondWith(fetch(req, { cache: 'no-store' }).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(cacheName).then(function (c) { c.put(req, copy); }).catch(function () {}); }
      return res;
    }).catch(function () { return caches.match(req, { ignoreSearch: true }); }));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {   // ignoreSearch: player-dashboard.html?dev=1 is the same page
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          var copy = res.clone();
          caches.open(cacheName).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        if (req.mode === 'navigate') return caches.match('index.html').then(function (p) { return p || Response.error(); });
        return Response.error();
      });
    })
  );
});
