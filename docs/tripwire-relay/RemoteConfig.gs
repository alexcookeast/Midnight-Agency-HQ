/**
 * Midnight Agency tripwire: remote config add-on for the relay. Add this as a SECOND file in the Apps Script project,
 * next to Code.gs. It does not touch how events are stored, read or removed.
 *
 * 1. Project Settings > Script Properties: add TRIPWIRE_KEY = the same key used in the /exec?key=... link.
 * 2. In Code.gs doPost(e), just after your existing key check, add:
 *        var order = tripwireOrder_(e);
 *        if (order) return order;
 * 3. In doPost(e), where a DEVICE post is answered, wrap your reply object:
 *        return tripwireReply_(e, { ok: true });      // use your own fields in place of { ok: true }
 *    (tripwireReply_ returns the finished JSON output, so do not wrap it in ContentService again.)
 * 4. Deploy > Manage deployments > edit > New version (the /exec link stays the same).
 *
 * Properties written: TW_ARMED, TW_ARMED_AT, TW_COOLDOWN, TW_DEVICE_ARMED, TW_SEEN_AT.
 * To change a setting by hand, edit TW_ARMED (true/false) or TW_COOLDOWN (seconds) and clear TW_ARMED_AT.
 */
var TW_MIN_COOLDOWN = 10, TW_MAX_COOLDOWN = 3600;

function tripwireBody_(e) {
  try { var b = JSON.parse(e.postData.contents); return b && typeof b === 'object' ? b : {}; } catch (err) { return {}; }
}

function tripwireJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// The settings the device (and the game) should follow. Fields are left out until someone has set them.
function tripwireAddConfig_(obj, props) {
  var armed = props.getProperty('TW_ARMED'), cool = Number(props.getProperty('TW_COOLDOWN'));
  if (armed === 'true' || armed === 'false') obj.armed = armed === 'true';
  if (cool >= TW_MIN_COOLDOWN && cool <= TW_MAX_COOLDOWN) obj.cooldownSec = Math.round(cool);
  return obj;
}

// Orders from the game: {"setConfig":{"armed":false,"cooldownSec":180}} or {"getConfig":true}.
// Returns null for every other POST (device events, ackIds), so your own code handles those.
function tripwireOrder_(e) {
  var body = tripwireBody_(e);
  if (!body.setConfig && !body.getConfig) return null;
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('TRIPWIRE_KEY');
  if (!key || !e.parameter || e.parameter.key !== key) return tripwireJson_({ ok: false });
  if (body.setConfig) {
    var lock = LockService.getScriptLock();
    lock.waitLock(5000);
    try {
      var set = body.setConfig, cool = Number(set.cooldownSec);
      if (typeof set.armed === 'boolean') { props.setProperty('TW_ARMED', String(set.armed)); props.setProperty('TW_ARMED_AT', String(Date.now())); }
      if (isFinite(cool) && cool >= TW_MIN_COOLDOWN && cool <= TW_MAX_COOLDOWN) props.setProperty('TW_COOLDOWN', String(Math.round(cool)));
    } finally { lock.releaseLock(); }
  }
  var out = tripwireAddConfig_({ ok: true, orders: true }, props);   // "orders" tells the game this add-on is installed
  var seen = Number(props.getProperty('TW_SEEN_AT')), dev = props.getProperty('TW_DEVICE_ARMED');
  if (seen) out.deviceSeenAt = new Date(seen).toISOString();
  if (dev === 'true' || dev === 'false') out.deviceArmed = dev === 'true';
  return tripwireJson_(out);
}

// Reply to a device post. A badge (or button) arm/disarm on the device is the newest wish, so it replaces the stored order,
// unless it is an old event that was queued before the order was given.
function tripwireReply_(e, reply) {
  var body = tripwireBody_(e), props = PropertiesService.getScriptProperties();
  if (body.device) {
    var lock = LockService.getScriptLock();
    lock.waitLock(5000);
    try {
      props.setProperty('TW_SEEN_AT', String(Date.now()));
      if (typeof body.armed === 'boolean') props.setProperty('TW_DEVICE_ARMED', String(body.armed));
      if (body.event === 'MOTION_ARMED' || body.event === 'MOTION_DISARMED') {
        var at = Date.parse(body.timestamp), orderAt = Number(props.getProperty('TW_ARMED_AT')) || 0;
        var noClock = !(at > 946684800000);          // 1970 = the device never got the time
        if (noClock || at >= orderAt - 5000) {
          props.setProperty('TW_ARMED', String(body.event === 'MOTION_ARMED'));
          props.setProperty('TW_ARMED_AT', String(noClock ? Date.now() : at));
        }
      }
    } finally { lock.releaseLock(); }
    tripwireAddConfig_(reply, props);
  }
  return tripwireJson_(reply);
}
