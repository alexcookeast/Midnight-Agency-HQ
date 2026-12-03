# City photos
One image per city, named after the city id in `data/map-cities.json`: `c-fr-paris.jpg`, `c-ca-quebec-city.webp` ...
(jpg, webp or png, about 640x300, under 120 KB). Public-domain / CC0 or your own photos. Then run `node scripts/build-sw-manifest.mjs`.
Until a photo exists the city card shows the city name and its flag.
