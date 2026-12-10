// Adds Western Sahara (EH) everywhere a country is looked up: its country file, the factbook index and full factbook, the
// time zones, and a flag. Safe to run twice. (The source dataset had no entry, though Morocco, Algeria and Mauritania already list it as a neighbour.)
import fs from "node:fs";
const rd = f => JSON.parse(fs.readFileSync(f, "utf8")), wr = (f, o) => fs.writeFileSync(f, JSON.stringify(o));
const mr = rd("data/countries/mr.json");
const eh = JSON.parse(JSON.stringify(mr));
Object.assign(eh, {
  iso2: "EH", iso3: "ESH", name: "Western Sahara", officialName: "Sahrawi Arab Democratic Republic (disputed territory)", region: "Africa", subregion: "Northern Africa", callingCode: "+212",
  capital: { name: "Laayoune", lat: 27.15, lng: -13.2 }, majorCities: [{ name: "Laayoune", lat: 27.15, lng: -13.2 }, { name: "Dakhla", lat: 23.68, lng: -15.96 }],
  borders: ["MAR", "DZA", "MRT"], timezones: ["Africa/El_Aaiun"], primaryTimezone: "Africa/El_Aaiun",
  population: { exact: 600000, display: "about 600 thousand", kidComparison: "Home to around 600 thousand people across 266,000 sq km of desert and Atlantic coast." },
  geography: { areaSqKm: 266000, climate: "Hot, dry desert with a cooler foggy Atlantic coast.", terrain: "Flat desert and low rocky plateau, with a long sandy coastline.", isIsland: false, isLandlocked: false },
  culture: { languages: ["Arabic"], currency: { code: "MAD", name: "Moroccan dirham", symbol: "DH" }, drivingSide: "right", flag: { svgPath: "assets/flags/eh.svg", remoteFallbackUrl: "https://flagcdn.com/eh.svg", description: "Flag of Western Sahara." }, anthem: { title: "Anthem of Western Sahara", summary: "The anthem of the Sahrawi people.", audioPath: null } },
  exploration: { landmarks: ["Dakhla lagoon", "Laayoune"], wildlife: ["Desert foxes and Atlantic seabirds"], didYouKnow: "Western Sahara is one of the least crowded places on Earth, and its future is still being decided." },
  gameHooks: { clueTags: ["africa", "northern-africa", "arabic-speaking", "coastal", "dial-212", "desert"] }
});
if (!fs.existsSync("data/countries/eh.json")) wr("data/countries/eh.json", eh);
const sum = c => ({ iso2: c.iso2, name: c.name, region: c.region, subregion: c.subregion, callingCode: c.callingCode, capital: c.capital, flagPath: "assets/flags/eh.svg", clueTags: c.gameHooks.clueTags });
const idx = rd("data/factbook-index.json");
if (!idx.countries.EH) { idx.countries.EH = sum(eh); idx.meta.countryCount = Object.keys(idx.countries).length; wr("data/factbook-index.json", idx); }
const full = rd("data/world-factbook.min.json");
if (!full.countries.EH) { full.countries.EH = eh; full.meta.countryCount = Object.keys(full.countries).length; wr("data/world-factbook.min.json", full); }
const tz = rd("data/timezones.json"); if (!tz.zones.EH) { tz.zones.EH = [["Africa/El_Aaiun", null, null]]; wr("data/timezones.json", tz); }
if (!fs.existsSync("assets/flags/eh.svg")) fs.writeFileSync("assets/flags/eh.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 450"><rect width="900" height="150" fill="#000"/><rect y="150" width="900" height="150" fill="#fff"/><rect y="300" width="900" height="150" fill="#007a3d"/><path d="M0 0l300 225L0 450z" fill="#c1272d"/><circle cx="560" cy="225" r="62" fill="#c1272d"/><circle cx="578" cy="225" r="52" fill="#fff"/><path d="M590 225l22-30-3 37 35 12-35 12 3 37z" fill="#c1272d"/></svg>');
console.log("Western Sahara added");
