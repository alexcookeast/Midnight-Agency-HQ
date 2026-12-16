// Unit test for the tripwire client's logging rules (Wave 33).   node tests/tripwire.test.js
const assert = require("assert"); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
global.window = global; global.localStorage = (() => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; })();
require("../js/tripwire.js"); const T = global.Tripwire, now = Date.now(), iso = ms => new Date(ms).toISOString();
const ev = (id, event, ms, o) => Object.assign({ id, device: "D", event, detail: "", armed: true, timestamp: iso(ms) }, o || {});
// same hit under a new id (relay restart) is one event
let r = T.merge([], T.normalize([ev(1, "INTRUDER_ALERT", now)]), now); ok(r.added.length === 1, "first hit saved");
let r2 = T.merge(r.list, T.normalize([ev(1, "INTRUDER_ALERT", now), ev(77, "INTRUDER_ALERT", now)]), now); ok(r2.added.length === 0 && r2.ackIds.length === 2, "same id, and same hit under a new id, are not saved twice - both are still acknowledged");
let r3 = T.merge(r2.list, T.normalize([ev(78, "INTRUDER_ALERT", now + 5000)]), now); ok(r3.added.length === 1, "a different moment is a new event");
let r4 = T.merge(r3.list, T.normalize([ev(79, "TAMPER_ALERT", now)]), now); ok(r4.added.length === 1, "a different kind at the same moment is a new event");
// unknown clocks (1970) are never merged by time
let u1 = T.merge([], T.normalize([ev(1, "INTRUDER_ALERT", 0), ev(2, "INTRUDER_ALERT", 0)]), now); ok(u1.added.length === 2, "two hits from a device with no clock stay two events");
// the cap never drops an alert that has not been shown yet
let list = []; for (let i = 0; i < T.MAX_SAVED; i++) list.push({ key: "k" + i, id: i, device: "D", event: "MOTION_ARMED", timestamp: iso(now - 1e6 + i), seenAt: now, armed: true });
list[0] = { key: "waiting", id: 9999, device: "D", event: "INTRUDER_ALERT", timestamp: iso(now - 5e6), seenAt: now, armed: true };
const big = T.merge(list, T.normalize([ev(5000, "INTRUDER_ALERT", now + 9e4)]), now);
ok(big.list.some(e => e.key === "waiting") && big.list.some(e => e.id === 5000) && big.list.length <= T.MAX_SAVED + 100, "an old unshown alert survives the size cap; status events go first");
// incidents: the same count everywhere
const inc = []; T.rollUp(inc, [Object.assign({ key: "a", seenAt: now }, ev(1, "INTRUDER_ALERT", now)), Object.assign({ key: "b", seenAt: now }, ev(2, "INTRUDER_ALERT", now + 60000)), Object.assign({ key: "c", seenAt: now }, ev(3, "MOTION_ARMED", now))]);
ok(inc.length === 1 && inc[0].hitCount === 2, "two hits a minute apart are one incident; guard changes are not alerts");
// client: warned/mailed flags, incidents(), unwarned()
const store = (() => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; })();
const calls = []; const c = global.createTripwireRelayClient({ url: "https://relay.example/exec?key=x", storage: store, minGapMs: 0, now: () => now, fetch: (u, init) => { calls.push(init && init.method || "GET"); return Promise.resolve({ ok: true, json: () => Promise.resolve(init && init.method === "POST" ? { ok: true } : { ok: true, events: [ev(1, "INTRUDER_ALERT", now - 1000), ev(2, "INTRUDER_ALERT", now - 500)] }) }); } });
c.sync({ force: true }).then(res => {
  ok(res.ok && res.added === 2 && calls.join() === "GET,POST", "saved first, then acknowledged");
  ok(c.unwarned().length === 2 && c.unmailed().length === 2, "both alerts wait for the warning and Comms");
  ok(c.incidents().length === 1 && c.incidents()[0].hitCount === 2, "the terminal sees one incident with two hits");
  c.markWarned(c.unwarned().map(e => e.key)); ok(c.unwarned().length === 0 && c.unmailed().length === 2, "warning and Comms are tracked separately");
  return c.sync({ force: true });
}).then(res => { ok(res.added === 0 && c.events().length === 2, "the relay sending them again adds nothing"); console.log("tripwire.test.js: " + n + " checks passed"); }).catch(e => { console.error(e); process.exit(1); });
