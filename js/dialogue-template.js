/* Wave 53: the small language the Script Editor understands.
 *   {city}                                  a variable ({City} gives it a capital letter)
 *   [if firstVisit] ... [else] ... [end]    also [if not firstVisit], [if firstVisit = no], [else if daytime]
 *   one wording [or] another wording        the game picks one
 * Pure and Node-testable; js/dialogue-data.js supplies the values. */
(function (global) {
  "use strict";
  var TAG = /\[\s*(if\b[^\]]*|else\s+if\b[^\]]*|else|end|or)\s*\]/gi;

  function condition(src, errors) {
    var m = String(src).trim().match(/^(not\s+)?([A-Za-z]+)(?:\s*(?:=|==|is)\s*(yes|no|true|false))?$/i);
    if (!m) { errors.push("I cannot read the condition [if " + src + "]"); return { name: "?", want: true }; }
    var want = !m[1]; if (m[3] && /^(no|false)$/i.test(m[3])) want = !want;
    return { name: m[2], want: want };
  }
  // -> { options: [ [node] ], errors: [] } ; a node is a string or { branches: [{ cond, body }], other }
  function parse(text) {
    var bits = [], last = 0, errors = [], at = 0;
    String(text).replace(TAG, function (all, tag, i) { bits.push({ text: text.slice(last, i) }); bits.push({ tag: tag.replace(/\s+/g, " ") }); last = i + all.length; return all; });
    bits.push({ text: String(text).slice(last) });
    function block(depth) {
      var options = [[]];
      while (at < bits.length) {
        var b = bits[at], cur = options[options.length - 1];
        if (b.text !== undefined) { if (b.text) cur.push(b.text); at++; continue; }
        var low = b.tag.toLowerCase();
        if (low === "or") { options.push([]); at++; continue; }
        if (low === "end" || low === "else" || low.indexOf("else if ") === 0) { if (depth) return options; errors.push("[" + b.tag + "] has no [if] before it"); at++; continue; }
        var node = { branches: [], other: null }, cond = condition(b.tag.slice(3), errors); at++;
        for (;;) {
          var body = block(depth + 1);
          if (cond) node.branches.push({ cond: cond, body: body }); else node.other = body;
          var next = bits[at];
          if (!next) { errors.push("an [if] is missing its [end]"); break; }
          var t = next.tag.toLowerCase(); at++;
          if (t === "end") break;
          if (!cond) errors.push("nothing can follow [else] except [end]");
          cond = t === "else" ? null : condition(next.tag.slice(8), errors);
        }
        cur.push(node);
      }
      return options;
    }
    return { options: block(0), errors: errors };
  }
  function run(options, truth, pick) {
    return pick(options).map(function (n) {
      if (typeof n === "string") return n;
      for (var i = 0; i < n.branches.length; i++) { var c = n.branches[i].cond; if (!!truth[c.name] === c.want) return run(n.branches[i].body, truth, pick); }
      return n.other ? run(n.other, truth, pick) : "";
    }).join("");
  }
  function tidy(s) { return s.replace(/\s+/g, " ").replace(/ ([.,!?;:])/g, "$1").trim(); }
  // null when the text is broken, so the game can fall back to the built-in wording
  function render(text, truth, choose) {
    var p = parse(text); if (p.errors.length) return null;
    var n = 0; return tidy(run(p.options, truth || {}, function (o) { return o.length === 1 ? o[0] : o[choose ? choose(o.length, n++) : 0]; }));
  }
  // every sentence this text can turn into under one set of conditions
  function outcomes(text, truth) {
    var p = parse(text); if (p.errors.length) return [];
    function all(options) {
      var out = [];
      options.forEach(function (nodes) {
        var acc = [""];
        nodes.forEach(function (n) {
          var parts;
          if (typeof n === "string") parts = [n];
          else { var hit = n.branches.filter(function (b) { return !!(truth || {})[b.cond.name] === b.cond.want; })[0]; parts = hit ? all(hit.body) : n.other ? all(n.other) : [""]; }
          var next = []; acc.forEach(function (a) { parts.forEach(function (s) { if (next.length < 64) next.push(a + s); }); }); acc = next;
        });
        out = out.concat(acc);
      });
      return out.slice(0, 64);
    }
    return all(p.options).map(tidy);
  }
  function conditionsIn(text) {
    var out = []; String(text).replace(TAG, function (all, tag) { if (/^(else\s+)?if\b/i.test(tag)) { var c = condition(tag.replace(/^(else\s+)?if/i, ""), []); if (out.indexOf(c.name) < 0) out.push(c.name); } return all; });
    return out;
  }
  function plain(text) { return String(text).replace(TAG, " "); }
  global.DialogueTemplate = { parse: parse, render: render, outcomes: outcomes, conditionsIn: conditionsIn, plain: plain };
  if (typeof module !== "undefined" && module.exports) module.exports = global.DialogueTemplate;
})(typeof window !== "undefined" ? window : globalThis);
