// Midnight Agency HQ tripwire. Power: 5V USB wall charger (stays awake).
// Events: INTRUDER_ALERT (motion), MOTION_ARMED / MOTION_DISARMED, DEVICE_CHECKIN. Plain USB power-up is only a check-in.
// TAMPER_ALERT is reserved for an unauthorized host: nothing sends it until "authorized" is defined.
// A badge reader, when added, should call setArmedState(true or false, "BADGE").
// Set the relay over serial: ENDPOINT https://script.google.com/macros/s/.../exec?key=...
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <time.h>

// -------- Hardware & Build Config --------
static const char* FW_VERSION   = "1.2.0";
static const char* DEVICE_ID    = "MIDNIGHT-HQ-TRIPWIRE";
static const int   PIR_PIN      = 14;   // RTC-capable GPIO for AM312 OUT
static const int   SETUP_BTN    = 0;    // Boot/Setup button (active LOW); or send "SETUP" in Serial
static const int   LED_PIN      = 2;    // Onboard/status LED (set DISABLE_LED_ON_BATTERY true for 2x AA)

// USB wall power: stay awake. Set true only for a battery build.
static const bool          ALLOW_DEEP_SLEEP       = false;
static const unsigned long CHECKIN_EVERY_MS       = 30000UL;  // hear orders from the game, resend unsent events

static const bool          DISABLE_LED_ON_BATTERY = false; // wall powered: blink on motion
static const unsigned long DEFAULT_COOLDOWN_MS    = 30000UL;  // short while testing and playing; the relay can change it
static const unsigned long MIN_COOLDOWN_MS        = 5000UL;
static const unsigned long MAX_COOLDOWN_MS        = 3600000UL;
static const unsigned long DEEP_SLEEP_CHECK_SEC   = 900ULL;   // 15-min check-in when sleeping on battery
static const size_t        MAX_BUFFERED_EVENTS    = 64;

struct BufferedEvent {
  uint32_t id;
  bool     active;
  bool     armed;
  char     event[24];
  char     detail[24];
  char     timestamp[28];
};

// -------- RTC Persisted State --------
RTC_DATA_ATTR bool          rtcArmed              = true;
RTC_DATA_ATTR bool          rtcInitialized        = false;
RTC_DATA_ATTR unsigned long rtcLastAlertMs        = 0;
RTC_DATA_ATTR unsigned long rtcCooldownMs         = DEFAULT_COOLDOWN_MS;
RTC_DATA_ATTR uint32_t      rtcNextEventId        = 1;
RTC_DATA_ATTR size_t        rtcBufferedCount      = 0;
RTC_DATA_ATTR BufferedEvent rtcEventBuffer[MAX_BUFFERED_EVENTS];

Preferences prefs;
WebServer   server(80);
DNSServer   dnsServer;

String cfgSsid         = "";
String cfgPass         = "";
String cfgEndpoint     = "https://www.theeastmag.com/tripwire/relay.php";
String cfgToken        = "";
String cfgAccountId    = "";
bool   portalActive    = false;
bool   apiActive       = false;
unsigned long lastCheckinMs = 0;
bool          routesAdded   = false;

// Latched by an interrupt, so motion is not missed while a slow HTTPS request is running.
volatile bool pirRose = false;
void IRAM_ATTR onPirRise() { pirRose = true; }

String jsonEscape(const String& input) {
  String out;
  out.reserve(input.length() + 8);
  for (size_t i = 0; i < input.length(); i++) {
    char c = input[i];
    if (c == '\\') out += "\\\\";
    else if (c == '"') out += "\\\"";
    else if (c == '\n') out += "\\n";
    else if (c == '\r') out += "\\r";
    else out += c;
  }
  return out;
}

void blinkPattern(int count, int onMs = 120, int offMs = 120) {
  if (DISABLE_LED_ON_BATTERY && WiFi.getMode() != WIFI_AP_STA) {
    return;
  }
  for (int i = 0; i < count; i++) {
    digitalWrite(LED_PIN, HIGH);
    delay(onMs);
    digitalWrite(LED_PIN, LOW);
    if (i < count - 1) delay(offMs);
  }
}

String isoTimestamp() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo, 1500)) {
    return "1970-01-01T00:00:00Z";
  }
  char buf[32];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &timeinfo);
  return String(buf);
}

void compactEventBuffer() {
  size_t writeIdx = 0;
  for (size_t readIdx = 0; readIdx < rtcBufferedCount; readIdx++) {
    if (rtcEventBuffer[readIdx].active) {
      if (writeIdx != readIdx) {
        rtcEventBuffer[writeIdx] = rtcEventBuffer[readIdx];
      }
      writeIdx++;
    }
  }
  for (size_t i = writeIdx; i < MAX_BUFFERED_EVENTS; i++) {
    rtcEventBuffer[i].active = false;
    rtcEventBuffer[i].id = 0;
  }
  rtcBufferedCount = writeIdx;
}

bool armChangePending() {
  for (size_t i = 0; i < rtcBufferedCount; i++) {
    if (rtcEventBuffer[i].active && (strcmp(rtcEventBuffer[i].event, "MOTION_ARMED") == 0 ||
                                     strcmp(rtcEventBuffer[i].event, "MOTION_DISARMED") == 0)) return true;
  }
  return false;
}

void removeEvent(uint32_t id) {
  for (size_t i = 0; i < rtcBufferedCount; i++) {
    if (rtcEventBuffer[i].id == id) rtcEventBuffer[i].active = false;
  }
  compactEventBuffer();
}

uint32_t enqueueEvent(const char* eventName, const char* detail, bool armedState, const String& ts) {
  compactEventBuffer();
  if (rtcBufferedCount >= MAX_BUFFERED_EVENTS) {
    for (size_t i = 1; i < MAX_BUFFERED_EVENTS; i++) {
      rtcEventBuffer[i - 1] = rtcEventBuffer[i];
    }
    rtcBufferedCount = MAX_BUFFERED_EVENTS - 1;
  }

  size_t idx = rtcBufferedCount++;
  BufferedEvent& entry = rtcEventBuffer[idx];
  entry.id = rtcNextEventId++;
  entry.active = true;
  entry.armed = armedState;
  snprintf(entry.event, sizeof(entry.event), "%s", eventName);
  snprintf(entry.detail, sizeof(entry.detail), "%s", detail);
  snprintf(entry.timestamp, sizeof(entry.timestamp), "%s", ts.c_str());

  Serial.printf("[BUFFER] Queued event id=%lu (%s) | pending=%u\n",
                (unsigned long)entry.id, entry.event, (unsigned)rtcBufferedCount);
  Serial.flush();
  return entry.id;
}

size_t ackEventIds(const String& body) {
  bool ackAll = (body.indexOf("\"all\"") != -1 && body.indexOf("true") != -1);
  size_t acked = 0;

  for (size_t i = 0; i < rtcBufferedCount; i++) {
    if (!rtcEventBuffer[i].active) continue;
    bool match = ackAll;
    if (!match) {
      String token = String(rtcEventBuffer[i].id);
      int pos = body.indexOf(token);
      while (pos != -1) {
        char before = (pos > 0) ? body[pos - 1] : ' ';
        char after  = (pos + (int)token.length() < (int)body.length()) ? body[pos + token.length()] : ' ';
        bool beforeOk = !isDigit(before);
        bool afterOk  = !isDigit(after);
        if (beforeOk && afterOk) {
          match = true;
          break;
        }
        pos = body.indexOf(token, pos + 1);
      }
    }
    if (match) {
      rtcEventBuffer[i].active = false;
      acked++;
    }
  }

  compactEventBuffer();
  Serial.printf("[BUFFER] Acked %u event(s) | remaining=%u\n",
                (unsigned)acked, (unsigned)rtcBufferedCount);
  Serial.flush();
  return acked;
}

String buildEventsJson() {
  compactEventBuffer();
  String accField = (cfgAccountId.length() > 0) ? ("\"" + jsonEscape(cfgAccountId) + "\"") : "null";
  String json = String("{\"device\":\"") + jsonEscape(DEVICE_ID) + "\"" +
                ",\"accountId\":" + accField +
                ",\"armed\":" + (rtcArmed ? "true" : "false") +
                ",\"cooldownSec\":" + String((unsigned long)(rtcCooldownMs / 1000UL)) +
                ",\"version\":\"" + jsonEscape(FW_VERSION) + "\"" +
                ",\"count\":" + String((unsigned)rtcBufferedCount) +
                ",\"events\":[";

  bool first = true;
  for (size_t i = 0; i < rtcBufferedCount; i++) {
    if (!rtcEventBuffer[i].active) continue;
    if (!first) json += ",";
    first = false;
    json += "{\"id\":" + String((unsigned long)rtcEventBuffer[i].id) +
            ",\"event\":\"" + jsonEscape(rtcEventBuffer[i].event) + "\"" +
            ",\"detail\":\"" + jsonEscape(rtcEventBuffer[i].detail) + "\"" +
            ",\"armed\":" + (rtcEventBuffer[i].armed ? "true" : "false") +
            ",\"timestamp\":\"" + jsonEscape(rtcEventBuffer[i].timestamp) + "\"}";
  }

  json += "]}";
  return json;
}

void sendCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Cache-Control", "no-store");
}

void handleApiEventsGet() {
  sendCorsHeaders();
  server.send(200, "application/json", buildEventsJson());
}

void handleApiEventsAckPost() {
  sendCorsHeaders();
  String plain = server.arg("plain");
  size_t acked = ackEventIds(plain);
  String resp = String("{\"ok\":true,\"acked\":") + String((unsigned)acked) +
                ",\"remaining\":" + String((unsigned)rtcBufferedCount) + "}";
  server.send(200, "application/json", resp);
}

void handleApiOptions() {
  sendCorsHeaders();
  server.send(204, "text/plain", "");
}

void startApiServer() {
  if (apiActive) return;
  if (!routesAdded) {
    routesAdded = true;   // reconnecting must not register the handlers again
    server.on("/api/events", HTTP_GET, handleApiEventsGet);
    server.on("/api/events", HTTP_OPTIONS, handleApiOptions);
    server.on("/api/events/ack", HTTP_POST, handleApiEventsAckPost);
    server.on("/api/events/ack", HTTP_OPTIONS, handleApiOptions);
  }
  server.begin();
  apiActive = true;
  Serial.print("[API] Offload server active at http://");
  Serial.println(WiFi.localIP());
  Serial.flush();
}

void saveRuntimeStateToPrefs() {
  prefs.begin("midnight_hq", false);
  prefs.putBool("armed", rtcArmed);
  prefs.putULong("cool_ms", rtcCooldownMs);
  prefs.end();
}

void loadConfig() {
  prefs.begin("midnight_hq", true);
  cfgSsid       = prefs.getString("ssid", "");
  cfgPass       = prefs.getString("pass", "");
  cfgEndpoint   = prefs.getString("endpoint", "https://www.theeastmag.com/tripwire/relay.php");
  cfgToken      = prefs.getString("token", "");
  cfgAccountId  = prefs.getString("accountId", "");
  rtcArmed      = prefs.getBool("armed", rtcArmed);
  rtcCooldownMs = prefs.getULong("cool_ms", rtcCooldownMs);
  if (rtcCooldownMs < MIN_COOLDOWN_MS || rtcCooldownMs > MAX_COOLDOWN_MS) {
    rtcCooldownMs = DEFAULT_COOLDOWN_MS;
  }
  prefs.end();
}

void saveConfig(const String& ssid, const String& pass, const String& endpoint,
                const String& token, const String& accountId) {
  prefs.begin("midnight_hq", false);
  prefs.putString("ssid", ssid);
  if (pass.length() > 0) {
    prefs.putString("pass", pass);
  }
  if (endpoint.length() > 0) {
    String cleanUrl = endpoint;
    cleanUrl.replace("\r", "");
    cleanUrl.replace("\n", "");
    cleanUrl.trim();
    prefs.putString("endpoint", cleanUrl);
  }
  if (token.length() > 0) {
    prefs.putString("token", token);
  }
  prefs.putString("accountId", accountId);
  prefs.putBool("armed", rtcArmed);
  prefs.putULong("cool_ms", rtcCooldownMs);
  prefs.end();
  loadConfig();
}

void applyRemoteConfigFromBody(const String& body) {
  if (body.length() == 0) return;

  bool stateChanged = false;

  // A badge or serial change the relay has not heard yet is newer than whatever order it is holding.
  int armedIdx = armChangePending() ? -1 : body.indexOf("\"armed\"");
  if (armedIdx != -1) {
    int colonIdx = body.indexOf(':', armedIdx);
    if (colonIdx != -1) {
      String tail = body.substring(colonIdx + 1);
      tail.trim();
      if (tail.startsWith("true") && !rtcArmed) {
        rtcArmed = true;
        stateChanged = true;
        Serial.println("[REMOTE] Updated armed -> true");
      } else if (tail.startsWith("false") && rtcArmed) {
        rtcArmed = false;
        stateChanged = true;
        Serial.println("[REMOTE] Updated armed -> false");
      }
    }
  }

  int cdIdx = body.indexOf("\"cooldownSec\"");
  if (cdIdx != -1) {
    int colonIdx = body.indexOf(':', cdIdx);
    if (colonIdx != -1) {
      String tail = body.substring(colonIdx + 1);
      tail.trim();
      long secVal = tail.toInt();
      if (secVal > 0) {
        unsigned long nextMs = static_cast<unsigned long>(secVal) * 1000UL;
        if (nextMs >= MIN_COOLDOWN_MS && nextMs <= MAX_COOLDOWN_MS && nextMs != rtcCooldownMs) {
          rtcCooldownMs = nextMs;
          stateChanged = true;
          Serial.printf("[REMOTE] Updated cooldownSec -> %ld (%lu ms)\n", secVal, rtcCooldownMs);
        }
      }
    }
  }

  if (stateChanged) {
    lastCheckinMs = millis() - CHECKIN_EVERY_MS;   // report the new state straight away
    saveRuntimeStateToPrefs();
    Serial.flush();
  }
}

bool connectWiFi(uint32_t timeoutMs = 10000) {
  if (cfgSsid.length() == 0) return false;
  portalActive = false;
  apiActive = false;
  dnsServer.stop();
  server.stop();
  WiFi.mode(WIFI_STA);
  WiFi.begin(cfgSsid.c_str(), cfgPass.c_str());

  uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < timeoutMs) {
    blinkPattern(1, 70, 130);
    delay(20);
  }
  if (WiFi.status() == WL_CONNECTED) {
    configTime(0, 0, "pool.ntp.org", "time.nist.gov");
    startApiServer();
    return true;
  }
  return false;
}

bool postEvent(const char* eventName, const char* detail = "", uint32_t eventId = 0, const String& fixedTs = "", int eventArmed = -1) {
  if (WiFi.status() != WL_CONNECTED && !connectWiFi()) {
    Serial.printf("[OFFLINE] Skipped POST for %s (kept in local buffer)\n", eventName);
    Serial.flush();
    return false;
  }

  String cleanUrl = cfgEndpoint;
  cleanUrl.replace("\r", "");
  cleanUrl.replace("\n", "");
  cleanUrl.trim();

  String ts = (fixedTs.length() > 0) ? fixedTs : isoTimestamp();
  String accField = (cfgAccountId.length() > 0) ? ("\"" + jsonEscape(cfgAccountId) + "\"") : "null";
  String idField = (eventId > 0) ? String((unsigned long)eventId) : "null";
  String body = String("{\"device\":\"") + jsonEscape(DEVICE_ID) + "\"" +
                ",\"eventId\":" + idField +
                ",\"accountId\":" + accField +
                ",\"event\":\"" + jsonEscape(eventName) + "\"" +
                ",\"zone\":\"HQ\"" +
                ",\"armed\":" + ((eventArmed < 0 ? rtcArmed : eventArmed == 1) ? "true" : "false") +
                ",\"cooldownSec\":" + String((unsigned long)(rtcCooldownMs / 1000UL)) +
                ",\"detail\":\"" + jsonEscape(detail) + "\"" +
                ",\"timestamp\":\"" + jsonEscape(ts) + "\"" +
                ",\"version\":\"" + jsonEscape(FW_VERSION) + "\"}";

  HTTPClient http;
  WiFiClientSecure tlsClient;
  WiFiClient plainClient;
  bool useHttps = cleanUrl.startsWith("https://");
  bool began = false;

  if (useHttps) {
    tlsClient.setInsecure(); // Swap to setCACert() if pinning root CA
    began = http.begin(tlsClient, cleanUrl);
  } else {
    began = http.begin(plainClient, cleanUrl);
  }

  if (!began) {
    Serial.printf("[POST %s] Failed to begin HTTP(S) client\n", eventName);
    Serial.flush();
    return false;
  }

  http.setTimeout(7000);
  http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  http.addHeader("Content-Type", "application/json");
  if (cfgToken.length() > 0) {
    http.addHeader("X-Tripwire-Key", cfgToken);
    http.addHeader("X-Device-Token", cfgToken);
  }

  int code = http.POST(body);
  String resp = (code > 0) ? http.getString() : "";
  http.end();

  Serial.printf("[POST %s] HTTP %d -> %s\n", eventName, code, resp.c_str());
  Serial.flush();

  // Apps Script answers 200 even when it refuses, so also look for "ok":false.
  if (code >= 200 && code < 300 && resp.indexOf("\"ok\":false") == -1) {
    if (eventId > 0) removeEvent(eventId);
    applyRemoteConfigFromBody(resp);
    return true;
  }
  return false;
}

// Send the oldest unsent event. Returns false when there was nothing to send or it failed.
bool sendOldestBuffered() {
  compactEventBuffer();
  if (rtcBufferedCount == 0) return false;
  BufferedEvent e = rtcEventBuffer[0];
  return postEvent(e.event, e.detail, e.id, String(e.timestamp), e.armed ? 1 : 0);
}

// Every CHECKIN_EVERY_MS: unsent events first (oldest first), then a check-in to collect orders.
void checkIn() {
  lastCheckinMs = millis();
  while (rtcBufferedCount > 0) {
    if (!sendOldestBuffered()) return;   // still offline: try again next time
  }
  postEvent("DEVICE_CHECKIN", "HEARTBEAT");
}

void triggerMotionAlert(const char* detail) {
  unsigned long now = millis();
  if (!rtcArmed) {
    Serial.println("[PIR] Motion detected while DISARMED (ignored)");
    Serial.flush();
    return;
  }
  if (rtcLastAlertMs != 0 && (now - rtcLastAlertMs < rtcCooldownMs)) {
    Serial.println("[PIR] Motion ignored (inside episode cooldown)");
    Serial.flush();
    return;
  }
  rtcLastAlertMs = now;
  String ts = isoTimestamp();
  enqueueEvent("INTRUDER_ALERT", detail, rtcArmed, ts);
  blinkPattern(3, 80, 80);
  checkIn();
}

void setArmedState(bool nextArmed, const char* source) {
  bool changed = (nextArmed != rtcArmed);
  rtcArmed = nextArmed;
  saveRuntimeStateToPrefs();

  if (rtcArmed) {
    blinkPattern(1, 140, 100);
  } else {
    blinkPattern(2, 90, 90);
  }

  Serial.printf("[STATE] Armed = %s (source: %s)\n", rtcArmed ? "ARMED" : "DISARMED", source);
  Serial.flush();
  if (changed) {
    enqueueEvent(rtcArmed ? "MOTION_ARMED" : "MOTION_DISARMED", source, rtcArmed, isoTimestamp());
    checkIn();
  }
}

void handlePortalRoot() {
  String html =
    "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
    "<title>Midnight HQ Tripwire Setup</title>"
    "<style>body{font-family:sans-serif;background:#12192A;color:#F4EFE2;padding:20px}"
    "input{width:100%;padding:8px;margin:6px 0 14px;border-radius:6px;border:none}"
    "button{background:#2DD4BF;color:#12192A;font-weight:bold;padding:10px 16px;border:none;border-radius:6px}</style></head>"
    "<body><h2>Midnight Agency HQ — Tripwire Wi-Fi Setup</h2>"
    "<form method='POST' action='/save'>"
    "Wi-Fi SSID:<input name='ssid' value='" + cfgSsid + "' required>"
    "Wi-Fi Password (blank keeps existing):<input type='password' name='pass'>"
    "Alert Endpoint URL:<input name='endpoint' value='" + cfgEndpoint + "'>"
    "Device / Relay Key (blank keeps existing):<input type='password' name='token'>"
    "Account ID (optional):<input name='accountId' value='" + cfgAccountId + "'>"
    "<button type='submit'>Save & Reboot</button></form></body></html>";
  server.send(200, "text/html", html);
}

void handlePortalSave() {
  saveConfig(
    server.arg("ssid"),
    server.arg("pass"),
    server.arg("endpoint"),
    server.arg("token"),
    server.arg("accountId")
  );
  server.send(200, "text/plain", "Saved! Rebooting...");
  delay(800);
  ESP.restart();
}

void startSetupPortal() {
  portalActive = true;
  apiActive = false;
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP("Midnight-HQ-Setup");
  dnsServer.start(53, "*", WiFi.softAPIP());

  server.on("/", HTTP_GET, handlePortalRoot);
  server.on("/save", HTTP_POST, handlePortalSave);
  server.onNotFound(handlePortalRoot);
  server.begin();

  Serial.print("[SETUP] AP 'Midnight-HQ-Setup' active at http://");
  Serial.println(WiFi.softAPIP());
  Serial.flush();
}

void enterDeepSleep() {
  Serial.println("[SLEEP] Entering Deep Sleep...");
  Serial.flush();
  digitalWrite(LED_PIN, LOW);
  esp_sleep_enable_ext0_wakeup((gpio_num_t)PIR_PIN, HIGH);
  esp_sleep_enable_timer_wakeup(DEEP_SLEEP_CHECK_SEC * 1000000ULL);
  esp_deep_sleep_start();
}

void handleSerialCommand(String cmd) {
  cmd.trim();
  if (cmd.length() == 0) return;

  if (cmd.equalsIgnoreCase("ARM")) {
    setArmedState(true, "SERIAL");
  } else if (cmd.equalsIgnoreCase("DISARM")) {
    setArmedState(false, "SERIAL");
  } else if (cmd.equalsIgnoreCase("SETUP")) {
    startSetupPortal();
  } else if (cmd.equalsIgnoreCase("SLEEP")) {
    enterDeepSleep();
  } else if (cmd.equalsIgnoreCase("STATUS")) {
    Serial.printf("Armed=%s | CooldownSec=%lu | IP=%s | PIR14=%d | Buffered=%u | Version=%s\n",
                  rtcArmed ? "true" : "false",
                  (unsigned long)(rtcCooldownMs / 1000UL),
                  WiFi.localIP().toString().c_str(),
                  digitalRead(PIR_PIN),
                  (unsigned)rtcBufferedCount,
                  FW_VERSION);
    Serial.flush();
  } else if (cmd.equalsIgnoreCase("CONFIG")) {
    Serial.printf("[CONFIG] SSID='%s' | PASS=%s | Endpoint='%s'\n",
                  cfgSsid.c_str(),
                  cfgPass.length() ? "(set)" : "(not set)",
                  cfgEndpoint.c_str());
    Serial.flush();
  } else if (cmd.startsWith("WIFI ") || cmd.startsWith("wifi ")) {
    String rest = cmd.substring(5);
    rest.trim();
    int sep = rest.indexOf(' ');
    if (sep > 0) {
      String ssid = rest.substring(0, sep);
      String pass = rest.substring(sep + 1);
      ssid.trim();
      pass.trim();
      saveConfig(ssid, pass, cfgEndpoint, cfgToken, cfgAccountId);
      Serial.printf("[WIFI] Saved SSID '%s'. Connecting...\n", cfgSsid.c_str());
      Serial.flush();
      connectWiFi();
      Serial.printf("Armed=%s | IP=%s | PIR14=%d | Buffered=%u | Version=%s\n",
                    rtcArmed ? "true" : "false",
                    WiFi.localIP().toString().c_str(),
                    digitalRead(PIR_PIN),
                    (unsigned)rtcBufferedCount,
                    FW_VERSION);
      Serial.flush();
    } else {
      Serial.println("[WIFI] Usage: WIFI <ssid> <password>");
      Serial.flush();
    }
  } else if (cmd.startsWith("ENDPOINT ") || cmd.startsWith("endpoint ")) {
    String url = cmd.substring(9);
    url.trim();
    saveConfig(cfgSsid, cfgPass, url, cfgToken, cfgAccountId);
    Serial.printf("[ENDPOINT] Saved '%s'\n", cfgEndpoint.c_str());
    Serial.flush();
  } else {
    Serial.println("[READY] Commands: ARM | DISARM | STATUS | CONFIG | WIFI <ssid> <pass> | ENDPOINT <url> | SETUP | SLEEP");
    Serial.flush();
  }
}

void setup() {
  Serial.begin(115200);
  delay(200);
  pinMode(PIR_PIN, INPUT);
  pinMode(SETUP_BTN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  if (!rtcInitialized) {
    rtcArmed = true;
    rtcInitialized = true;
    rtcLastAlertMs = 0;
    rtcCooldownMs = DEFAULT_COOLDOWN_MS;
    rtcNextEventId = 1;
    rtcBufferedCount = 0;
  }

  loadConfig();
  rtcLastAlertMs = 0;   // millis() restarts after any sleep or reboot

  esp_sleep_wakeup_cause_t wakeupReason = esp_sleep_get_wakeup_cause();
  bool buttonHeld = (digitalRead(SETUP_BTN) == LOW);

  uint32_t waitStart = millis();
  while (millis() - waitStart < 1500) {
    if (Serial.available()) {
      String line = Serial.readStringUntil('\n');
      line.trim();
      if (line.equalsIgnoreCase("SETUP")) {
        buttonHeld = true;
        break;
      }
    }
  }

  if (buttonHeld || cfgSsid.length() == 0) {
    startSetupPortal();
    return;
  }

  if (cfgSsid.length() > 0) {
    connectWiFi();
  }

  if (wakeupReason == ESP_SLEEP_WAKEUP_EXT0) {
    triggerMotionAlert("AM312_PIR_WAKE");
  } else {
    postEvent("DEVICE_CHECKIN", (wakeupReason == ESP_SLEEP_WAKEUP_TIMER) ? "TIMER_WAKE" : "BOOT");
  }

  lastCheckinMs = millis() - CHECKIN_EVERY_MS;   // the first loop sends anything still waiting

  if (ALLOW_DEEP_SLEEP && !Serial) {
    enterDeepSleep();
  } else {
    attachInterrupt(digitalPinToInterrupt(PIR_PIN), onPirRise, RISING);
    Serial.println("[READY] Commands: ARM | DISARM | STATUS | CONFIG | WIFI <ssid> <pass> | ENDPOINT <url> | SETUP | SLEEP");
    Serial.flush();
  }
}

void loop() {
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    handleSerialCommand(cmd);
  }

  if (portalActive) {
    dnsServer.processNextRequest();
    server.handleClient();
    blinkPattern(1, 50, 450);
    return;
  }

  if (apiActive) {
    server.handleClient();
  }

  if (pirRose) {
    pirRose = false;
    Serial.println("[PIR] GPIO 14 rose HIGH");
    Serial.flush();
    triggerMotionAlert("AM312_PIR_LIVE");
  }

  if (cfgSsid.length() > 0 && millis() - lastCheckinMs >= CHECKIN_EVERY_MS) {
    checkIn();
  }
  delay(20);
}