// node tests/relay.test.js : tripwire relay client, incident roll-up, and the Apps Script add-on (with mocked Google services).
const assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
require("../js/tripwire.js"); const T = global.Tripwire;
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const mem = () => { const d = {}; return { getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: k => { delete d[k]; } }; };
const URL_ = "https://relay.example/exec?key=test";
const ev = (id, event, ts) => ({ id, device: "D", event, armed: true, timestamp: ts });
const reply = (j, okay = true) => Promise.resolve({ ok: okay, json: () => Promise.resolve(j) });

(async () => {
  // save first, then ack; a failed ack keeps the event and does not duplicate it
  const store = mem(), posts = []; let failAck = true;
  const c = T.createTripwireRelayClient({ url: URL_, storage: store, minGapMs: 1000, now: () => 5000, fetch: (u, init) => {
    if (init.method !== "POST") return reply({ events: [ev(1, "INTRUDER_ALERT", "2026-12-13T18:10:00Z"), ev(2, "DEVICE_CHECKIN", "2026-12-13T18:11:00Z")] });
    ok(c.events().length === 2, "events are saved before the ack is sent");
    ok(/^text\/plain/.test(init.headers["Content-Type"]), "simple request (no preflight)");
    posts.push(JSON.parse(init.body)); return failAck ? Promise.reject(new Error("offline")) : reply({ ok: true });
  } });
  let r = await c.sync(); ok(r.added === 2 && r.reason === "saved, ack pending", "ack failure keeps events");
  ok((await c.sync()).reason === "skipped", "throttled");
  failAck = false; r = await c.sync({ force: true }); ok(r.added === 0 && r.reason === "saved" && posts[1].ackIds.join() === "1,2", "re-acked, not duplicated");
  ok(c.unmailed().length === 1, "check-ins are not alerts");
  const full = T.createTripwireRelayClient({ url: URL_, storage: { getItem: () => null, setItem: () => { throw new Error("full"); } }, fetch: (u, i) => { ok(i.method !== "POST", "never ack what was not saved"); return reply({ events: [ev(9, "INTRUDER_ALERT", "")] }); } });
  ok((await full.sync()).reason === "could not save", "reports the save failure");
  const off = T.createTripwireRelayClient({ url: URL_, storage: mem(), fetch: () => Promise.reject(new Error("offline")) });
  ok((await off.sync()).ok === false && (await off.setConfig({ armed: true })) === null, "offline is silent");
  const old = T.createTripwireRelayClient({ url: URL_, storage: mem(), fetch: () => reply({ ok: true }) });
  ok((await old.getConfig()) === null, "a relay without the add-on is not treated as confirming orders");
  ok(!c.setUrl("http://192.168.1.5/exec"), "plain http links are refused");

  // roll-up
  const incs = [], at = m => new Date(Date.UTC(2026, 11, 13, 18, m)).toISOString();
  T.rollUp(incs, [ev(1, "INTRUDER_ALERT", at(0)), ev(2, "INTRUDER_ALERT", at(5)), ev(3, "INTRUDER_ALERT", at(40)), ev(4, "TAMPER_ALERT", at(41)), ev(5, "MOTION_ARMED", at(42))]);
  ok(incs.length === 3 && incs[0].hitCount === 2 && incs[0].lastSeen - incs[0].firstSeen === 300000, "close hits are one incident; tamper is separate");
  T.rollUp(incs, [ev(6, "INTRUDER_ALERT", at(12))]); ok(incs.length === 3 && incs[0].hitCount === 3, "a later fetch grows the incident");
  ok(/3 times/.test(T.mailFor(incs[0]).body), "copy counts the hits");
  const nc = T.rollUp([], [{ event: "INTRUDER_ALERT", timestamp: "1970-01-01T00:00:00Z", seenAt: 1000 }]);
  ok(!/ at | from /.test(T.mailFor(nc[0]).body), "no made-up time when the device had no clock");

  // Apps Script add-on
  const props = { TRIPWIRE_KEY: "test" };
  const sb = { PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, ContentService: { MimeType: { JSON: "json" }, createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }) } };
  vm.createContext(sb); vm.runInContext(fs.readFileSync(path.join(__dirname, "../docs/tripwire-relay/RemoteConfig.gs"), "utf8"), sb);
  const post = (body, key = "test") => ({ parameter: { key }, postData: { contents: JSON.stringify(body) } });
  const dev = (event, armed, ts) => sb.tripwireReply_(post({ device: "D", event, armed, timestamp: ts || new Date().toISOString() }), { ok: true });
  ok(sb.tripwireOrder_(post({ ackIds: [1] })) === null && sb.tripwireOrder_(post({ device: "D" })) === null, "other POSTs are left to Code.gs");
  ok(!("armed" in dev("DEVICE_CHECKIN", true)), "optional fields are absent until set");
  ok(sb.tripwireOrder_(post({ setConfig: { armed: false } }, "wrong")).ok === false && !("TW_ARMED" in props), "wrong key changes nothing");
  let o = sb.tripwireOrder_(post({ setConfig: { armed: false, cooldownSec: 120 } })); ok(o.orders && o.armed === false && o.cooldownSec === 120, "order stored");
  o = dev("DEVICE_CHECKIN", true); ok(o.armed === false && o.cooldownSec === 120, "device receives it at check-in");
  dev("MOTION_ARMED", true, "2020-01-01T00:00:00Z"); ok(props.TW_ARMED === "false", "an old queued event does not undo a newer order");
  dev("MOTION_ARMED", true, new Date(Date.now() + 1000).toISOString()); ok(props.TW_ARMED === "true", "a newer badge change wins");
  console.log("relay OK -", n, "checks");
})().catch(e => { console.error(e); process.exit(1); });
