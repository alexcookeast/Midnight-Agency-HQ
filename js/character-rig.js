/* Character controller: idle / walk / scan / caught, facing flips, reduced motion.
   Two back ends: a Rive file when the runtime and a registered .riv (js/rive-hook.js) are both there, otherwise a drawn stand-in figure.
   create(canvas, { rig: "sofia" }) looks the rig up in RiveHook; the stand-in draws at once and is swapped out silently if Rive loads.
   No .riv files exist yet. A .riv must have one state machine "Character" with a number input "state" (0 idle, 1 walk, 2 scan, 3 caught).
   Stand-in colours come from the theme tokens (IsoTheme), never literals.
   It knows nothing about landmarks, cities or suspects: the game tells it a state and a direction, nothing else. */
(function (g) {
  "use strict";
  var STATES = ["idle", "walk", "scan", "caught"], HELD = { idle: 0, walk: 0.25, scan: 0.6, caught: 1 };
  function tok(k) { var t = g.IsoTheme && g.IsoTheme.tokens; return (t && t[k]) || "currentColor"; }
  // Joint angles in radians at time t (seconds). Reduced motion returns one still pose per state.
  function pose(state, t, reduced) {
    if (reduced) t = HELD[state] || 0;
    var s = Math.sin, p = { bob: 0, legL: 0.06, legR: -0.06, armL: 0.15, armR: -0.15, head: 0 };
    if (state === "walk") { var a = s(t * 6.3); p.legL = 0.5 * a; p.legR = -0.5 * a; p.armL = -0.45 * a; p.armR = 0.45 * a; p.bob = -Math.abs(a) * 2; }
    else if (state === "scan") { p.head = 0.45 * s(t * 1.8); p.armR = -2.3; p.bob = s(t * 2) * 0.6; }
    else if (state === "caught") { p.armL = 2.6 + 0.08 * s(t * 14); p.armR = -2.6 - 0.08 * s(t * 14); p.legL = 0.2; p.legR = -0.2; p.bob = -Math.min(1, t * 4) * 3; }
    else { p.bob = s(t * 2.2) * 0.8; p.head = 0.05 * s(t * 0.9); }
    return p;
  }
  function draw(ctx, o) {
    var p = o.pose, coat = o.coat || tok("teal");
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale((o.facing < 0 ? -1 : 1) * o.scale, o.scale); ctx.lineCap = "round";
    function limb(x, y, ang, len, w, col) { var ex = x + Math.sin(ang) * len, ey = y + Math.cos(ang) * len; [[tok("ink"), w + 2.5], [col, w]].forEach(function (k) { ctx.strokeStyle = k[0]; ctx.lineWidth = k[1]; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke(); }); }
    ctx.translate(0, p.bob);
    limb(-5, -34, p.legL, 34, 8, tok("side")); limb(5, -34, p.legR, 34, 8, tok("side"));
    limb(-9, -62, -p.armL, 26, 6, coat);
    ctx.fillStyle = coat; ctx.strokeStyle = tok("ink"); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-10, -66); ctx.lineTo(10, -66); ctx.lineTo(13, -32); ctx.lineTo(-13, -32); ctx.closePath(); ctx.fill(); ctx.stroke();
    limb(9, -62, -p.armR, 26, 6, coat);
    ctx.translate(Math.sin(p.head) * 4, -76); ctx.fillStyle = tok("top"); ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = tok("ink"); ctx.beginPath(); ctx.arc(3 + Math.sin(p.head) * 4, -1, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function create(canvas, opts) {
    opts = opts || {};
    var state = "idle", facing = 1, since = 0, raf = 0, riv = null, input = null;
    var mq = g.matchMedia && g.matchMedia("(prefers-reduced-motion: reduce)");
    var now = opts.now || function () { return (g.performance ? g.performance.now() : Date.now()) / 1000; };
    function reduced() { return opts.reduced != null ? !!opts.reduced : !!(mq && mq.matches); }
    function paint() {
      if (riv) return;
      var ctx = canvas.getContext("2d"); ctx.clearRect(0, 0, canvas.width, canvas.height);
      draw(ctx, { x: canvas.width / 2, y: canvas.height - 6, scale: canvas.height / 100, facing: facing, coat: opts.coat, pose: pose(state, now() - since, reduced()) });
    }
    function loop() { paint(); if (!reduced() && g.requestAnimationFrame) raf = g.requestAnimationFrame(loop); else raf = 0; }
    function apply() {
      canvas.style && (canvas.style.transform = riv && facing < 0 ? "scaleX(-1)" : "");
      if (riv) { if (input) input.value = STATES.indexOf(state); if (reduced()) riv.pause(); else riv.play("Character"); return; }
      if (reduced()) { if (raf) g.cancelAnimationFrame(raf); raf = 0; paint(); } else if (!raf) loop();
    }
    var src = opts.riv || (opts.rig && g.RiveHook && g.RiveHook.url(opts.rig)) || null, dead = false;
    function attach(RV) {
      if (dead || !RV || !src) return;
      try {
        var r = new RV.Rive({ src: src, canvas: canvas, stateMachines: "Character", autoplay: !reduced(),
          onLoad: function () { if (dead) { r.cleanup(); return; } riv = r; try { r.resizeDrawingSurfaceToCanvas(); } catch (e) {} input = (r.stateMachineInputs("Character") || []).filter(function (i) { return i.name === "state"; })[0] || null; if (raf) g.cancelAnimationFrame(raf); raf = 0; apply(); },
          onLoadError: function () {} });   // a bad file keeps the stand-in
      } catch (e) {}
    }
    if (src) { if (g.rive) attach(g.rive); else if (g.RiveHook) g.RiveHook.load().then(attach); }
    since = now(); apply();
    return {
      setState: function (s) { if (STATES.indexOf(s) < 0 || s === state) return false; state = s; since = now(); apply(); return true; },
      setFacing: function (f) { facing = f < 0 ? -1 : 1; apply(); },
      get: function () { return { state: state, facing: facing, reduced: reduced(), rive: !!riv, animating: !!raf }; },
      destroy: function () { dead = true; if (raf) g.cancelAnimationFrame(raf); raf = 0; if (riv) riv.cleanup(); }
    };
  }
  var api = { STATES: STATES, pose: pose, draw: draw, create: create };
  if (typeof module === "object" && module.exports) module.exports = api; else g.CharacterRig = api;
})(typeof window !== "undefined" ? window : globalThis);
