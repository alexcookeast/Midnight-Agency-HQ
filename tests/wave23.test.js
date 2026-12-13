// node tests/wave23.test.js (repo root): Wave 23 - tripwire offload helper (dedupe, ack only what was saved, silent failure)
const assert = require("assert"); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const mem = {}; global.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
global.window = global; global.location = { protocol: "http:", search: "" };
require("../js/tripwire.js"); const T = global.Tripwire;

ok(T.normalize(null).length === 0 && T.normalize({ events: "x" }).length === 0, "bad replies give nothing");
const good = T.normalize({ events: [{ id: 3, event: "INTRUDER_ALERT", detail: "AM312_PIR_LIVE", armed: true, timestamp: "2026-12-13T14:00:00Z" }, { id: 0 }, null, { id: "x" }, { id: 4.9, event: "E" }] });
ok(good.length === 2 && good[0].id === 3 && good[1].id === 4, "only well-formed events kept");
const m1 = T.merge([], good, "HQ", 1000); ok(m1.added.length === 2 && m1.list.length === 2 && m1.ackIds.join() === "3,4", "first merge adds and acks both");
const m2 = T.merge(m1.list, good, "HQ", 2000); ok(m2.added.length === 0 && m2.list.length === 2 && m2.ackIds.join() === "3,4", "a repeat is not saved twice but is still acked (lost-ack recovery)");
const reflashed = T.merge(m1.list, [{ id: 3, event: "INTRUDER_ALERT", detail: "", armed: true, timestamp: "2026-12-14T09:00:00Z" }], "HQ", 3000); ok(reflashed.added.length === 1, "an id reused after a device reset is a new event (timestamp is part of the key)");
const big = T.merge([], Array.from({ length: 300 }, (_, i) => ({ id: i + 1, event: "E", detail: "", armed: true, timestamp: "t" + i })), "HQ", 1); ok(big.list.length === T.MAX_SAVED && big.list[big.list.length - 1].id === 300, "saved list is capped, newest kept");

(async () => {
  ok(!(await T.sync()).ok && /no device/.test(T.status().reason), "no device set: does nothing");
  ok(T.setUrl("192.168.1.50 ") === true && T.getUrl() === "", "a bad address is not saved"); T.setUrl("http://192.168.1.50/"); ok(T.getUrl() === "http://192.168.1.50", "address is cleaned and saved");
  let calls = []; const reply = { device: "MIDNIGHT-HQ-TRIPWIRE", events: [{ id: 1, event: "INTRUDER_ALERT", detail: "AM312_PIR_LIVE", armed: true, timestamp: "2026-12-13T02:10:00Z" }] };
  global.fetch = (u, init) => { calls.push({ u, init }); if (/ack$/.test(u)) return Promise.resolve({ ok: true, json: async () => ({ ok: true }) }); return Promise.resolve({ ok: true, status: 200, json: async () => reply }); };
  let r = await T.sync({ force: true }); ok(r.ok && r.added === 1 && T.events().length === 1, "new event is saved");
  const ack = calls.find(c => /ack$/.test(c.u)); ok(ack && ack.init.method === "POST" && JSON.parse(ack.init.body).ids.join() === "1", "and acked by id");
  r = await T.sync({ force: true }); ok(r.ok && r.added === 0 && T.events().length === 1, "second pull adds nothing");
  r = await T.sync(); ok(r.reason === "skipped", "a second pull inside a minute is skipped");
  // ack must not happen when saving fails
  calls = []; const realSet = global.localStorage.setItem; global.localStorage.setItem = () => { throw new Error("quota"); };
  reply.events = [{ id: 9, event: "INTRUDER_ALERT", detail: "", armed: true, timestamp: "2026-12-13T03:00:00Z" }];
  r = await T.sync({ force: true }); ok(!r.ok && !calls.some(c => /ack$/.test(c.u)), "a failed save never acks (the device keeps the event)"); global.localStorage.setItem = realSet;
  // offline / blocked / garbage: silent
  global.fetch = () => Promise.reject(new Error("Failed to fetch")); r = await T.sync({ force: true }); ok(!r.ok && T.events().length === 1, "device offline: resolves quietly, nothing lost");
  global.fetch = () => Promise.resolve({ ok: false, status: 500 }); r = await T.sync({ force: true }); ok(!r.ok, "HTTP error: resolves quietly");
  global.fetch = () => Promise.resolve({ ok: true, status: 200, json: async () => { throw new Error("bad json"); } }); r = await T.sync({ force: true }); ok(!r.ok, "garbage reply: resolves quietly");
  global.location.protocol = "https:"; calls = []; global.fetch = () => { calls.push(1); return Promise.reject(new Error("x")); }; r = await T.sync({ force: true }); ok(!r.ok && /https/.test(r.reason) && calls.length === 0, "https page + http device: skipped without a request");
  console.log("wave23 OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
