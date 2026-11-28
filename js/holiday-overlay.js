(function () {
  'use strict';

  var STORAGE_KEY = 'midnight_agency_config_v1';
  var EVENT_NAME = 'ma:config-updated';
  // show = text in the speech bubble, say = what the voice reads (no commas: they added long gaps between the hos)
  var SANTA_LINES = [
    { show: 'Ho ho ho!', say: 'Ho ho ho!' },
    { show: 'Merry Christmas!', say: 'Merry Christmas!' }
  ];
  var greetingIdx = 0;
  var hohoTimer = null;
  var sleighActive = true;
  var sleighSpeedMult = 1.0;
  var sleighProgress = 0.06;
  var lastFrameTime = null;
  var sleighPath = { baseY: 74, ampY: 22, waves: 1, tilt: 3 };
  var rafId = null;
  var tornDown = false;
  var chimeCtx = null;
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function $(id) { return document.getElementById(id); }
  function rnd(n) { return Math.floor(Math.random() * n); }

  // SCOPE: the snow and sleigh belong to the Pizza Parlour page (index.html) only.
  // The page is recognised by its #pizza cover. Any other page that loads this file
  // (GM suite, passcode gate, player dashboard...) gets nothing: no layer, no styles,
  // no animation loop, no listeners. A page can override with <body data-ma-holiday="on|off">.
  function inScope() {
    var flag = document.body && document.body.getAttribute('data-ma-holiday');
    if (flag === 'off') return false;
    if (flag === 'on') return true;
    return !!$('pizza');
  }

  function readConfig() {
    var fallback = {
      christmasEnabled: true,
      snowDensity: 45,
      snowSpeed: 1.0
    };
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      var density = parsed && typeof parsed.snowDensity === 'number' && !isNaN(parsed.snowDensity)
        ? parsed.snowDensity
        : fallback.snowDensity;
      var speed = parsed && typeof parsed.snowSpeed === 'number' && !isNaN(parsed.snowSpeed)
        ? parsed.snowSpeed
        : fallback.snowSpeed;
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
      '.ma-flake{position:absolute;top:-28px;pointer-events:none;animation:maSnowFall linear infinite}',
      '.ma-flake--dot{border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(58,31,16,.24)}',
      '.ma-flake--svg{color:#fff;filter:drop-shadow(0 1px 1.5px rgba(58,31,16,.25))}',
      '.ma-flake--svg svg{display:block;width:100%;height:100%;animation:maFlakeSpin var(--spin-dur,9s) linear infinite}',
      '@keyframes maFlakeSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}',
      '@keyframes maSnowFall{0%{transform:translate3d(0,-28px,0)}50%{transform:translate3d(var(--drift,16px),50vh,0)}100%{transform:translate3d(calc(var(--drift,16px)*-0.5),106vh,0)}}',
      '.ma-sleigh-wrap{position:fixed;top:0;left:0;width:310px;height:104px;pointer-events:auto;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;filter:drop-shadow(0 8px 12px rgba(58,31,16,.28));will-change:transform}',
      '.ma-sleigh-wrap svg{display:block;width:310px;height:104px}',
      '.ma-sleigh-bubble{position:absolute;top:-34px;left:155px;transform:translateX(-50%) scale(0.9);opacity:0;pointer-events:none;background:#FFFDF9;color:#B8260F;border:2px solid #2F7D3A;border-radius:14px;padding:4px 11px;font:800 14px/1.2 Georgia,"Times New Roman",serif;white-space:nowrap;box-shadow:0 4px 10px rgba(58,31,16,.22);transition:opacity .16s ease,transform .16s ease}',
      '.ma-sleigh-bubble::after{content:"";position:absolute;left:50%;bottom:-6px;transform:translateX(-50%);border-width:6px 6px 0;border-style:solid;border-color:#2F7D3A transparent transparent}',
      '.ma-sleigh-wrap.ma-speaking .ma-sleigh-bubble{opacity:1;transform:translateX(-50%) translateY(-4px) scale(1)}',
      '.ma-reindeer-leg-a{transform-origin:222px 54px;animation:maGallopA .52s ease-in-out infinite alternate}',
      '.ma-reindeer-leg-b{transform-origin:244px 54px;animation:maGallopB .52s ease-in-out infinite alternate}',
      '.ma-star-twinkle{transform-box:fill-box;transform-origin:center;animation:maTwinkle 2s ease-in-out infinite alternate}',
      '.ma-lantern-glow{animation:maLanternPulse 1.6s ease-in-out infinite alternate}',
      '@keyframes maGallopA{from{transform:rotate(-16deg)}to{transform:rotate(18deg)}}',
      '@keyframes maGallopB{from{transform:rotate(18deg)}to{transform:rotate(-16deg)}}',
      '@keyframes maTwinkle{from{opacity:.35;transform:scale(.85)}to{opacity:1;transform:scale(1.2)}}',
      '@keyframes maLanternPulse{from{opacity:.65}to{opacity:1}}',
      '@media (prefers-reduced-motion:reduce){.ma-flake,.ma-flake--svg svg,.ma-sleigh-wrap,.ma-reindeer-leg-a,.ma-reindeer-leg-b,.ma-star-twinkle,.ma-lantern-glow{animation:none}.ma-flake,.ma-sleigh-wrap{display:none}}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function sleighMarkup() {
    // Flat, modern sleigh + two reindeer. Inline SVG only (offline-safe); keeps the gallop/twinkle classes.
    return [
      '<div class="ma-sleigh-wrap" id="maHolidaySleigh" title="Tap Santa!">',
      '  <div class="ma-sleigh-bubble" id="maHolidayBubble">Ho ho ho!</div>',
      '  <svg viewBox="0 0 320 104" width="310" height="104" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Santa in a sleigh pulled by two reindeer">',
      '    <polygon class="ma-star-twinkle" points="28,16 30,21 35,21.4 31,24.6 32.4,29.6 28,26.8 23.6,29.6 25,24.6 21,21.4 26,21" fill="#F4B942"/>',
      '    <polygon class="ma-star-twinkle" points="150,8 151.6,12 156,12.3 152.6,15 153.8,19 150,16.8 146.2,19 147.4,15 144,12.3 148.4,12" fill="#F4B942"/>',
      '    <path d="M120 52 L196 46 L262 40" stroke="#3A1F10" stroke-width="1.4" opacity=".55"/>',
      '    <g>',
      '      <g class="ma-reindeer-leg-b"><path d="M258 56 L254 72 M270 56 L275 71" stroke="#6B3A1E" stroke-width="3" stroke-linecap="round"/></g>',
      '      <g class="ma-reindeer-leg-a"><path d="M262 56 L266 72 M268 56 L265 70" stroke="#8C4B27" stroke-width="3" stroke-linecap="round"/></g>',
      '      <ellipse cx="265" cy="52" rx="13" ry="8" fill="#8C4B27"/>',
      '      <path d="M274 48 L283 36" stroke="#8C4B27" stroke-width="6" stroke-linecap="round"/>',
      '      <ellipse cx="289" cy="35" rx="6" ry="4" fill="#8C4B27"/>',
      '      <path d="M284 32 L281 20 M284 27 L277 24 M289 32 L292 20 M289 27 L296 24" stroke="#4A2410" stroke-width="2" stroke-linecap="round"/>',
      '      <circle class="ma-lantern-glow" cx="295" cy="36" r="3" fill="#E5484D"/>',
      '    </g>',
      '    <g>',
      '      <g class="ma-reindeer-leg-a"><path d="M206 58 L201 73 M219 58 L225 72" stroke="#6B3A1E" stroke-width="3" stroke-linecap="round"/></g>',
      '      <g class="ma-reindeer-leg-b"><path d="M210 58 L214 73 M217 58 L214 71" stroke="#9E5730" stroke-width="3" stroke-linecap="round"/></g>',
      '      <ellipse cx="213" cy="54" rx="14" ry="8.5" fill="#9E5730"/>',
      '      <path d="M222 50 L231 37" stroke="#9E5730" stroke-width="6.5" stroke-linecap="round"/>',
      '      <ellipse cx="237" cy="36" rx="6.5" ry="4.2" fill="#9E5730"/>',
      '      <path d="M232 33 L229 21 M232 28 L225 25 M237 33 L240 21 M237 28 L244 25" stroke="#4A2410" stroke-width="2" stroke-linecap="round"/>',
      '      <circle cx="243" cy="36" r="2.2" fill="#2A1408"/>',
      '    </g>',
      '    <g>',
      '      <path d="M16 78 H122 C134 78 140 72 144 60" stroke="#2D2359" stroke-width="4" stroke-linecap="round"/>',
      '      <path d="M36 70 V78 M72 70 V78 M108 70 V78" stroke="#2D2359" stroke-width="3" stroke-linecap="round"/>',
      '      <path d="M30 50 H128 C128 64 115 70 98 70 H48 C34 70 30 60 30 50 Z" fill="#D2381F"/>',
      '      <path d="M32 56 H124" stroke="#FFF4E0" stroke-width="3" stroke-linecap="round"/>',
      '      <path d="M30 50 C20 48 18 38 24 33" stroke="#F4B942" stroke-width="4" stroke-linecap="round"/>',
      '      <rect x="46" y="36" width="15" height="15" rx="3" fill="#2F7D3A"/><path d="M53.5 36 V51 M46 43.5 H61" stroke="#FFF4E0" stroke-width="2"/>',
      '      <rect x="62" y="40" width="12" height="11" rx="3" fill="#F4B942"/>',
      '      <path d="M88 50 C89 42 94 39 100 39 C106 39 111 42 112 50 Z" fill="#D2381F"/>',
      '      <circle cx="100" cy="32" r="7" fill="#FFD8B2"/><path d="M94 34 C95 43 105 43 106 34 Z" fill="#fff"/>',
      '      <circle cx="102.5" cy="31" r="1.2" fill="#3A1F10"/>',
      '      <path d="M92 29 L100 15 L109 29 Z" fill="#D2381F"/><rect x="91" y="27" width="19" height="4.5" rx="2.2" fill="#fff"/><circle cx="109" cy="22" r="3.2" fill="#fff"/>',
      '    </g>',
      '  </svg>',
      '</div>'
    ].join('\n');
  }

  function detailedFlakeSVG(variant) {
    if (variant === 0) {
      return '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
        + '<line x1="16" y1="3" x2="16" y2="29"/><line x1="4.7" y1="9.5" x2="27.3" y2="22.5"/><line x1="27.3" y1="9.5" x2="4.7" y2="22.5"/>'
        + '<path d="M13 6.5 L16 9.5 L19 6.5 M13 25.5 L16 22.5 L19 25.5"/>'
        + '<path d="M7.5 8 L11 11.2 L7.2 13.5 M24.5 24 L21 20.8 L24.8 18.5"/>'
        + '<path d="M24.8 13.5 L21 11.2 L24.5 8 M7.2 18.5 L11 20.8 L7.5 24"/>'
        + '<circle cx="16" cy="16" r="2.2"/></svg>';
    }
    if (variant === 1) {
      return '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'
        + '<path d="M16 2 V30 M3.9 9 L28.1 23 M28.1 9 L3.9 23"/>'
        + '<polygon points="16,10 21.2,13 21.2,19 16,22 10.8,19 10.8,13"/>'
        + '<path d="M12.5 5.5 L16 8.5 L19.5 5.5 M12.5 26.5 L16 23.5 L19.5 26.5"/>'
        + '<circle cx="16" cy="16" r="1.6" fill="currentColor"/></svg>';
    }
    return '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">'
      + '<line x1="16" y1="4" x2="16" y2="28"/><line x1="5.6" y1="10" x2="26.4" y2="22"/><line x1="26.4" y1="10" x2="5.6" y2="22"/>'
      + '<circle cx="16" cy="4" r="1.5" fill="currentColor"/><circle cx="16" cy="28" r="1.5" fill="currentColor"/>'
      + '<circle cx="5.6" cy="10" r="1.5" fill="currentColor"/><circle cx="26.4" cy="22" r="1.5" fill="currentColor"/>'
      + '<circle cx="26.4" cy="10" r="1.5" fill="currentColor"/><circle cx="5.6" cy="22" r="1.5" fill="currentColor"/>'
      + '<circle cx="16" cy="16" r="2"/></svg>';
  }

  function ensureLayer() {
    injectStyles();
    var layer = $('maHolidayLayer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'maHolidayLayer';
      layer.className = 'ma-holiday-layer';
      layer.setAttribute('aria-hidden', 'true');
      layer.innerHTML = sleighMarkup();
      document.body.appendChild(layer);
    }
    return layer;
  }

  function clearFlakes(layer) {
    var flakes = layer.querySelectorAll('.ma-flake');
    for (var i = 0; i < flakes.length; i++) {
      flakes[i].parentNode.removeChild(flakes[i]);
    }
  }

  function buildSnow(layer, density, speed) {
    clearFlakes(layer);
    if (density <= 0) return;
    var count = Math.round(density * 0.9);
    for (var i = 0; i < count; i++) {
      var useSvg = (i % 3 === 0);
      var flake = document.createElement('span');
      var dur = (8 + rnd(8)) / speed;
      var drift = ((rnd(2) ? 1 : -1) * (10 + rnd(20))) + 'px';
      flake.style.left = ((i * (100 / count)) + rnd(4)) + '%';
      flake.style.setProperty('--drift', drift);
      flake.style.animationDuration = dur.toFixed(2) + 's';
      flake.style.animationDelay = '-' + (rnd(120) / 10).toFixed(1) + 's';
      if (useSvg) {
        var sz = 14 + rnd(13);
        flake.className = 'ma-flake ma-flake--svg';
        flake.style.width = sz + 'px';
        flake.style.height = sz + 'px';
        flake.style.opacity = (0.65 + rnd(30) / 100).toFixed(2);
        flake.style.setProperty('--spin-dur', ((7 + rnd(9)) / speed).toFixed(2) + 's');
        flake.innerHTML = detailedFlakeSVG(i % 3);
      } else {
        var ds = 3 + rnd(5);
        flake.className = 'ma-flake ma-flake--dot';
        flake.style.width = ds + 'px';
        flake.style.height = ds + 'px';
        flake.style.opacity = (0.55 + rnd(40) / 100).toFixed(2);
      }
      layer.appendChild(flake);
    }
  }

  function pickNextPath() {
    var paths = [
      { baseY: 74, ampY: 22, waves: 1, tilt: 3 },
      { baseY: 96, ampY: 26, waves: 2, tilt: 4 },
      { baseY: 118, ampY: -24, waves: 1, tilt: 3.5 }
    ];
    sleighPath = paths[rnd(paths.length)];
  }

  function stepSleigh(now) {
    if (tornDown || !sleighActive || reduceMotion) {   // nothing to animate: stop the loop entirely
      rafId = null;
      lastFrameTime = null;
      return;
    }
    if (lastFrameTime === null) lastFrameTime = now;
    var dt = Math.min(0.1, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    var sleigh = $('maHolidaySleigh');
    if (sleigh) {
      var duration = 22 / sleighSpeedMult;
      sleighProgress += dt / duration;
      if (sleighProgress > 1) {
        sleighProgress -= 1;
        pickNextPath();
      }
      var startX = -330;
      var endX = (window.innerWidth || 1280) + 60;
      var x = startX + (endX - startX) * sleighProgress;
      var angle = Math.PI * sleighPath.waves * sleighProgress;
      var y = sleighPath.baseY - Math.sin(angle) * sleighPath.ampY;
      var rot = -Math.cos(angle) * sleighPath.tilt;
      sleigh.style.transform = 'translate3d(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px, 0) rotate(' + rot.toFixed(2) + 'deg)';
    }
    rafId = requestAnimationFrame(stepSleigh);
  }

  function startLoop() {
    if (rafId || tornDown || !sleighActive || reduceMotion) return;
    lastFrameTime = null;
    rafId = requestAnimationFrame(stepSleigh);
  }

  function fallbackChime() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var c = chimeCtx || (chimeCtx = new AC());
      if (c.state === 'suspended') c.resume();
      [587.33, 659.25, 783.99].forEach(function (freq, i) {
        var o = c.createOscillator();
        var g = c.createGain();
        o.type = 'sine';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.05, c.currentTime + i * 0.11);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + i * 0.11 + 0.16);
        o.connect(g);
        g.connect(c.destination);
        o.start(c.currentTime + i * 0.11);
        o.stop(c.currentTime + i * 0.11 + 0.18);
      });
    } catch (e) {}
  }

  function speakSantaLine(phrase) {
    var av = window.AgencyVoice || window.voiceSynthesizer || window.VoiceSynthesizer;
    if (av) {
      if (typeof av.speak === 'function') {
        try {
          av.speak('santa', phrase, phrase);
          return;
        } catch (e) {}
        try {
          av.speak(phrase, { pitch: 0.5, rate: 1.0, character: 'santa' });
          return;
        } catch (e2) {}
      }
      if (typeof av.say === 'function') {
        try {
          av.say(phrase);
          return;
        } catch (e3) {}
      }
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        var utter = new SpeechSynthesisUtterance(phrase);
        utter.pitch = 0.5;
        utter.rate = 1.0;
        window.speechSynthesis.speak(utter);
        return;
      } catch (e4) {}
    }
    fallbackChime();
  }

  function applySettings(cfg) {
    if (tornDown) return;
    var current = cfg || readConfig();
    var layer = ensureLayer();
    sleighActive = !!current.christmasEnabled;
    sleighSpeedMult = current.snowSpeed;
    document.body.classList.toggle('ma-holiday-active', sleighActive);
    buildSnow(layer, sleighActive ? current.snowDensity : 0, sleighSpeedMult);
    startLoop();
  }

  var onStorage = function (e) {
    if (e.key === STORAGE_KEY) applySettings(readConfig());
  };
  var onConfigEvent = function (e) {
    applySettings((e && e.detail) || readConfig());
  };

  // Full cleanup: used when leaving the parlour for the passcode gate (index.html calls this).
  function teardown() {
    tornDown = true;
    sleighActive = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (hohoTimer) clearTimeout(hohoTimer);
    hohoTimer = null;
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
    ensureLayer();
    var sleigh = $('maHolidaySleigh');
    var bubble = $('maHolidayBubble');
    if (sleigh) {
      sleigh.addEventListener('click', function (e) {
        e.stopPropagation();
        var line = SANTA_LINES[greetingIdx % SANTA_LINES.length];
        greetingIdx += 1;
        if (bubble) bubble.textContent = line.show;
        sleigh.classList.add('ma-speaking');
        speakSantaLine(line.say);
        if (hohoTimer) clearTimeout(hohoTimer);
        hohoTimer = setTimeout(function () {
          sleigh.classList.remove('ma-speaking');
        }, 1500);
      });
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener(EVENT_NAME, onConfigEvent);
    var api = {
      apply: applySettings,
      read: readConfig,
      setEnabled: setEnabled,
      teardown: teardown,
      active: true
    };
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