const PROP_KEY = "MIDNIGHT_TRIPWIRE_EVENTS_V1";
const SHARED_SECRET = "PUT-YOUR-SECRET-HERE"; // keep your real one only in Apps Script: this repo is public
const MAX_EVENTS = 100;
const MAX_CHARS = 8500; // a Script Property value is capped at 9 KB

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAuthorized(e, body) {
  if (!SHARED_SECRET) return true;
  const qKey = (e && e.parameter && e.parameter.key) ? String(e.parameter.key) : "";
  const bKey = (body && body.key) ? String(body.key) : "";
  return qKey === SHARED_SECRET || bKey === SHARED_SECRET;
}

function loadEvents() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

// Oldest events are dropped until both the count and the size fit.
function saveEvents(events) {
  let trimmed = events.slice(-MAX_EVENTS);
  while (trimmed.length && JSON.stringify(trimmed).length > MAX_CHARS) trimmed = trimmed.slice(1);
  PropertiesService.getScriptProperties().setProperty(PROP_KEY, JSON.stringify(trimmed));
  return trimmed.length;
}

// One writer at a time, so an ack and a new alert cannot overwrite each other.
function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function doGet(e) {
  if (!isAuthorized(e, null)) {
    return jsonResponse({ ok: false, error: "unauthorized" });
  }
  return jsonResponse({
    ok: true,
    events: loadEvents()
  });
}

function doPost(e) {
  let body = {};
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    body = JSON.parse(raw) || {};
  } catch (err) {
    return jsonResponse({ ok: false, error: "invalid_json" });
  }

  if (!isAuthorized(e, body)) {
    return jsonResponse({ ok: false, error: "unauthorized" });
  }

  // Guard on/off and cooldown orders from the game (RemoteConfig.gs)
  const order = tripwireOrder_(e);
  if (order) return order;

  // Acknowledge/remove already-saved IDs after browser offload
  if (Array.isArray(body.ackIds)) {
    return withLock(function () {
      const events = loadEvents();
      const ackSet = new Set(body.ackIds.map(String));
      const remaining = events.filter(ev => !ackSet.has(String(ev.id)));
      saveEvents(remaining);
      return jsonResponse({ ok: true, acked: events.length - remaining.length, remaining: remaining.length });
    });
  }

  if (!body.event && !body.device) return jsonResponse({ ok: false, error: "nothing_to_do" });

  // Check-ins only update "last seen": storing them would push real alerts out.
  if (body.event === "DEVICE_CHECKIN") return tripwireReply_(e, { ok: true });

  const device = body.device ? String(body.device) : "MIDNIGHT-HQ-TRIPWIRE";
  const timestamp = body.timestamp ? String(body.timestamp) : new Date().toISOString();
  // The same id each time the device re-sends an event, so a lost reply does not make a duplicate.
  const id = body.id ? String(body.id) : body.eventId ? device + "-" + body.eventId + "-" + timestamp : Utilities.getUuid();
  const entry = {
    id: id,
    device: device,
    accountId: body.accountId ? String(body.accountId) : null,
    event: body.event ? String(body.event) : "INTRUDER_ALERT",
    detail: body.detail ? String(body.detail) : "",
    armed: typeof body.armed === "boolean" ? body.armed : true,
    timestamp: timestamp
  };

  const count = withLock(function () {
    const events = loadEvents();
    if (events.some(ev => String(ev.id) === id)) return events.length;
    events.push(entry);
    return saveEvents(events);
  });

  return tripwireReply_(e, { ok: true, id: id, count: count });
}
