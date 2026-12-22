// Writes assets/treasures/index.json and assets/cities/index.json listing the image files present, so the game only requests photos that exist.
//   node scripts/build-asset-index.mjs      (build-sw-manifest.mjs runs this for you)
import fs from "node:fs";
for (const dir of ["assets/treasures", "assets/cities"]) {
  fs.mkdirSync(dir, { recursive: true });
  const files = fs.readdirSync(dir).filter(f => /\.(webp|jpe?g|png)$/i.test(f)).sort();
  fs.writeFileSync(dir + "/index.json", JSON.stringify({ files }) + "\n"); console.log(dir + "/index.json:", files.length, "images");
}
