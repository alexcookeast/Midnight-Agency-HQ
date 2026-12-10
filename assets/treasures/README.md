# Treasure photos
Drop one image per treasure here, named after its id in `js/treasures.js`:
`mona-lisa.jpg`, `crown-jewels.webp`, `liberty-bell.png` ... (jpg, webp or png, about 640x400, under 150 KB for the Fire tablet).
Use public-domain or CC0 images (Wikimedia Commons "Public domain" / "CC0"), or your own photos.
Then run `node scripts/build-sw-manifest.mjs` (it refreshes `index.json` and the offline cache). Until a photo exists the game shows a clean placeholder.
