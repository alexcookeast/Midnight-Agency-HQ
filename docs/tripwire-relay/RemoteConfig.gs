/**
 * Midnight Agency tripwire: remote config for the relay. Add this as a SECOND file next to Code.gs in the Apps Script
 * project (Code.gs in this folder already calls it), then Deploy > Manage deployments > edit > New version.
 *
 * Properties written: TW_ARMED, TW_ARMED_AT, TW_COOLDOWN, TW_DEVICE_ARMED, TW_SEEN_AT.
 * To change a setting by hand, edit TW_ARMED (true/false) or TW_COOLDOWN (seconds) and clear TW_ARMED_AT.
 */
var TW_MIN_COOLDOWN = 10, TW_MAX_COOLDOWN = 3600, TW_DEFAULT_COOLDOWN = 30;   // short while testing and playing

function tripwireBody_(e) {
  try { var b = JSON.parse(e.postData.contents); return b && typeof b === 'object' ? b : {}; } catch (err) { return {}; }
}

function tripwireJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// The settings the device (and the game) should follow. "armed" is left out until someone has set it.
function tripwireAddConfig_(obj, props) {
  var armed = props.getProperty('TW_ARMED'), cool = Number(props.getProperty('TW_COOLDOWN'));
  if (armed === 'true' || armed === 'false') obj.armed = armed === 'true';
  obj.cooldownSec = cool >= TW_MIN_COOLDOWN && cool <= TW_MAX_COOLDOWN ? Math.round(cool) : TW_DEFAULT_COOLDOWN;
  return obj;
}

// Orders from the game: {"setConfig":{"armed":false,"cooldownSec":180}} or {"getConfig":true}.
// Returns null for every other POST (device events, ackIds), so your own code handles those.
function tripwireOrder_(e) {
  var body = tripwireBody_(e);
  if (!body.setConfig && !body.getConfig) return null;
  if (!isAuthorized(e, body)) return tripwireJson_({ ok: false });
  var props = PropertiesService.getScriptProperties();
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
