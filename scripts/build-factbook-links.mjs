// Builds data/factbook-links.json from data/countries/*.json: a small table so the Factbook can link countries that share
// a language, currency or region instantly and offline. Run:  node scripts/build-factbook-links.mjs
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "data", "countries");
const countries = {};
for (const f of (await fs.readdir(dir)).filter((x) => x.endsWith(".json")).sort()) {
  const c = JSON.parse(await fs.readFile(path.join(dir, f), "utf8"));
  const cu = (c.culture && c.culture.currency) || {};
  countries[c.iso2] = {
    n: c.name, r: c.region || "", sr: c.subregion || "",
    l: (c.culture && Array.isArray(c.culture.languages) ? c.culture.languages : []).filter((x) => typeof x === "string" && x.trim()),
    c: cu.code || "", cn: cu.name || "", cs: cu.symbol || ""
  };
}
await fs.writeFile(path.join(root, "data", "factbook-links.json"), JSON.stringify({ version: 1, countries }));
console.log("factbook-links.json:", Object.keys(countries).length, "countries");
