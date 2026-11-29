(function () {
  'use strict';

  // Holiday touch for the Pizza Parlour page: a light dusting of small snow dots, nothing else.
  // No sleigh, no Santa, no sound. The layer never takes a tap (pointer-events:none) and the flakes are tiny and
  // faint so they never hide text. The static "family greeting" and gingham trim live in index.html and show
  // only while body.ma-holiday-active is set by this file.

  var STORAGE_KEY = 'midnight_agency_config_v1';
  var EVENT_NAME = 'ma:config-updated';
  var MAX_FLAKES = 28;                 // hard cap, whatever the GM density says
  var tornDown = false;
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function $(id) { return document.getElementById(id); }
  function rnd(n) { return Math.floor(Math.random() * n); }

  // SCOPE: the snow belongs to the Pizza Parlour page (index.html) only.
  // The page is recognised by its #pizza cover. Any other page that loads this file
  // (GM suite, passcode gate, player dashboard...) gets nothing: no layer, no styles, no listeners.
  // A page can override with <body data-ma-holiday="on|off">.
  function inScope() {
    var flag = document.body && document.body.getAttribute('data-ma-holiday');
    if (flag === 'off') return false;
    if (flag === 'on') return true;
    return !!$('pizza');
  }

  function readConfig() {
    var fallback = { christmasEnabled: true, snowDensity: 45, snowSpeed: 1.0 };
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      var density = parsed && typeof parsed.snowDensity === 'number' && !isNaN(parsed.snowDensity) ? parsed.snowDensity : fallback.snowDensity;
      var speed = parsed && typeof parsed.snowSpeed === 'number' && !isNaN(parsed.snowSpeed) ? parsed.snowSpeed : fallback.snowSpeed;
      return {
        christmasEnabled: parsed && parsed.christmasEnabled !== undefined ? !!parsed.christmasEnabled : fallback.christmasEnabled,
        snowDensity: Math.max(0, Math.min(100, Number(density))),
        snowSpeed: Math.max(0.2, Math.min(4.0, Number(speed)))
      };
    } catch (e) {
      return fallback;
    }
  }

  function injectStyles() {
    if ($('maHolidayStyles')) return;
    var style = document.createElement('style');
    style.id = 'maHolidayStyles';
    style.textContent = [
      '.ma-holiday-layer{display:none;position:fixed;inset:0;pointer-events:none;z-index:20;overflow:hidden}',
      '.ma-holiday-active .ma-holiday-layer{display:block}',
      '.ma-flake{position:absolute;top:-10px;pointer-events:none;border-radius:50%;background:#fff;box-shadow:0 0 2px rgba(120,90,70,.35);animation:maSnowFall linear infinite}',
      '@keyframes maSnowFall{0%{transform:translate3d(0,-10px,0)}100%{transform:translate3d(var(--drift,10px),108vh,0)}}',
      '@media (prefers-reduced-motion:reduce){.ma-flake{animation:none;top:auto}}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function ensureLayer() {
    injectStyles();
    var layer = $('maHolidayLayer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'maHolidayLayer';
      layer.className = 'ma-holiday-layer';
      layer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(layer);
    }
    return layer;
  }

  function buildSnow(layer, density, speed) {
    var old = layer.querySelectorAll('.ma-flake');
    for (var j = 0; j < old.length; j++) old[j].parentNode.removeChild(old[j]);
    if (density <= 0) return;
    var count = Math.min(MAX_FLAKES, Math.round(density * 0.4));
    for (var i = 0; i < count; i++) {
      var flake = document.createElement('span');
      var size = 2 + rnd(3);                                             // 2-4px dots only
      flake.className = 'ma-flake';
      flake.style.width = size + 'px';
      flake.style.height = size + 'px';
      flake.style.left = ((i * (100 / count)) + rnd(4)) + '%';
      flake.style.opacity = (0.35 + rnd(30) / 100).toFixed(2);          // faint
      flake.style.setProperty('--drift', ((rnd(2) ? 1 : -1) * (6 + rnd(14))) + 'px');
      flake.style.animationDuration = ((12 + rnd(10)) / speed).toFixed(2) + 's';   // slow
      flake.style.animationDelay = '-' + (rnd(200) / 10).toFixed(1) + 's';
      if (reduceMotion) flake.style.top = (rnd(90) + 2) + '%';
      layer.appendChild(flake);
    }
  }

  function applySettings(cfg) {
    if (tornDown) return;
    var current = cfg || readConfig();
    var layer = ensureLayer();
    var on = !!current.christmasEnabled;
    document.body.classList.toggle('ma-holiday-active', on);
    buildSnow(layer, on ? current.snowDensity : 0, current.snowSpeed || 1);
  }

  var onStorage = function (e) { if (e.key === STORAGE_KEY) applySettings(readConfig()); };
  var onConfigEvent = function (e) { applySettings((e && e.detail) || readConfig()); };

  // Full cleanup: used when leaving the parlour for the passcode gate (index.html calls this).
  function teardown() {
    tornDown = true;
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(EVENT_NAME, onConfigEvent);
    var layer = $('maHolidayLayer');
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    var style = $('maHolidayStyles');
    if (style && style.parentNode) style.parentNode.removeChild(style);
    document.documentElement.classList.remove('ma-holiday-active');
    if (document.body) document.body.classList.remove('ma-holiday-active');
  }

  function setEnabled(on) {
    if (tornDown) return;
    var cfg = readConfig();
    cfg.christmasEnabled = !!on;
    applySettings(cfg);
  }

  function init() {
    if (!inScope()) {
      // Not the Pizza Parlour page: stay completely inert, but keep the API safe to call.
      var noop = function () {};
      var inert = { apply: noop, read: readConfig, setEnabled: noop, teardown: noop, active: false };
      window.HolidayOverlay = inert;
      window.MidnightAgencyOverlay = inert;
      return;
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener(EVENT_NAME, onConfigEvent);
    var api = { apply: applySettings, read: readConfig, setEnabled: setEnabled, teardown: teardown, active: true };
    window.HolidayOverlay = api;
    window.MidnightAgencyOverlay = api;
    applySettings(readConfig());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
