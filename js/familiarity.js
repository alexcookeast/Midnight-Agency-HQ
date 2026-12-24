/* How familiar a country is to a young player: 1 = well known, 2 = wider mix, 3 (anything not listed) = obscure.
 * Edit these lists freely. Rank decides which levels a case may use (see command-desk.js ctx()). */
(function (global) {
  "use strict";
  var ONE = "US CA MX BR AR PE CU JM GB IE FR ES PT IT DE NL CH GR NO SE RU CN JP KR IN TH AU NZ EG MA ZA KE TR".split(" ");
  var TWO = "CL CO CR PA DO BS GT EC VE BO UY BE AT PL CZ HU DK FI IS UA HR RO VN PH ID MY SG NP PK IL JO SA AE IR IQ MN FJ NG GH ET TZ TN DZ SN MG".split(" ");
  global.Familiarity = { level: function (iso2) { return ONE.indexOf(iso2) >= 0 ? 1 : TWO.indexOf(iso2) >= 0 ? 2 : 3; } };
})(typeof window !== "undefined" ? window : globalThis);
