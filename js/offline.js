/* Registers the offline cache (sw.js). Quiet and optional: no service worker support, or a plain http page that is not
   localhost, simply means no offline cache, and the game works exactly as before. */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  var path = /\/gm-suite\//.test(location.pathname) ? '../sw.js' : 'sw.js';
  // Wait a few seconds after the page has loaded, so saving ~4 MB for offline play never competes with the page the child is looking at.
  window.addEventListener('load', function () {
    setTimeout(function () {
      try { navigator.serviceWorker.register(path).catch(function () {}); } catch (e) {}
    }, 4000);
  });
})();
