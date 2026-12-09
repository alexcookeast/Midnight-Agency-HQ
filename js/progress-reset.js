/* Midnight Agency - Reset Progress / Start Fresh.
 * Clears saved GAME progress (cases, rank/stars/trust/onboarding, character flags, desk sound pref) so a
 * playtest can start over without DevTools. It never touches the parlour passcode, GM settings (time mode,
 * etc.) or GM-authored characters. */
(function (global) {
  "use strict";
  var PROGRESS_KEYS = ["midnight_agency_cases_v1", "midnight_agency_flags_v1", "midnight_agency_wx_v1", "ma_desk_sound"];
  var CONFIG_KEY = "midnight_agency_config_v1";
  var KEEP_KEYS = ["midnight_agency_gate_v1", "midnight_agency_settings_v1", "midnight_agency_characters_v1", "midnight_agency_plots_v1", "midnight_agency_dialogue_v1", "ma_gm_auth_v1", "ma_plot_sync_v1"];
  function reset(storage) {
    var st = storage || global.localStorage, cleared = [];
    PROGRESS_KEYS.forEach(function (k) {
      try { if (st.getItem(k) !== null) { st.removeItem(k); cleared.push(k); } } catch (e) {}
    });
    // The config blob also holds GM settings (travel time...), so only its player-progress block is dropped.
    try {
      var raw = st.getItem(CONFIG_KEY);
      if (raw) { var cfg = JSON.parse(raw); if (cfg && cfg.player) { delete cfg.player; st.setItem(CONFIG_KEY, JSON.stringify(cfg)); cleared.push(CONFIG_KEY + ":player"); } }
    } catch (e) { try { st.removeItem(CONFIG_KEY); cleared.push(CONFIG_KEY); } catch (e2) {} }
    // Wave 19: a new game replays the story plots (the plots and accounts themselves are the GM's and stay)
    try { var pr = st.getItem("midnight_agency_plots_v1"); if (pr) { var po = JSON.parse(pr); if (po && po.fired && Object.keys(po.fired).length) { po.fired = {}; st.setItem("midnight_agency_plots_v1", JSON.stringify(po)); cleared.push("midnight_agency_plots_v1:fired"); } } } catch (e) {}
    return cleared;
  }
  // Two-step confirmation sheet; calls done() after the reset. `el` is the desk's element helper.
  global.ProgressReset = { PROGRESS_KEYS: PROGRESS_KEYS, CONFIG_KEY: CONFIG_KEY, KEEP_KEYS: KEEP_KEYS, reset: reset };
})(typeof window !== "undefined" ? window : this);
