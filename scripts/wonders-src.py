#!/usr/bin/env python3
"""Authored facts for the live-map natural wonders. Output: scripts/wonders-src.json (read by scripts/bake-wonders.js).
id: (lat, lon, iso2, setting, region, note, hook)   setting: i inland, c coast, r river, l lake, m open sea or archipelago"""
import json, os
W = {
 "fuji": (35.3606, 138.7274, "JP", "i", "Honshu", "A near-perfect snow-capped cone of about 3,776 m, a dormant volcano that rises alone above lakes and forest.", "Look for a lone, symmetrical, snow-capped cone with lakes at its foot."),
 "kilimanjaro": (-3.0674, 37.3556, "TZ", "i", "Northern Tanzania", "Africa's tallest mountain, about 5,895 m: a flat-topped volcano with glaciers sitting on a hot, dry plain.", "A witness saw snow on a mountain that stands in the middle of a hot savanna."),
 "eyjafjallajokull": (63.63, -19.62, "IS", "i", "Southern Iceland", "A small ice-capped volcano of about 1,650 m whose ash once grounded flights across a continent.", "A steaming, ice-capped crater above green farmland and a cold black-sand coast."),
 "thera": (36.404, 25.396, "GR", "m", "Aegean Sea", "A ring of cliffs left when a volcano collapsed into the sea, with whitewashed villages along the rim.", "White villages cling to a curved cliff that circles a deep blue bay."),
 "crater-lake": (42.94, -122.11, "US", "i", "Oregon, Cascade Range", "A lake about 594 m deep that fills the crater of a collapsed volcano, with no river flowing in.", "A round, very deep blue lake sits inside a mountain's broken top."),
 "barringer": (35.0275, -111.0225, "US", "i", "Arizona high desert", "A bowl about 1.2 km wide and 170 m deep, dug by a meteorite roughly 50,000 years ago.", "A perfectly round bowl in flat, dry plains, wider than a few city blocks."),
 "everest": (27.9881, 86.925, "NP", "i", "Himalaya", "The highest point on Earth at about 8,849 m, a pyramid of rock and ice on a border ridge.", "The tallest peak anywhere, wrapped in wind-blown snow and thin air."),
 "matterhorn": (45.9763, 7.6586, "CH", "i", "The Alps", "A steep four-sided pyramid of rock, about 4,478 m, that stands apart from the peaks around it.", "A sharp, leaning rock pyramid above alpine meadows and glaciers."),
 "torres-del-paine": (-50.9423, -73.4068, "CL", "i", "Patagonia", "Three granite towers of about 2,500 m beside turquoise lakes and wind-bent grasslands.", "Three dark granite spires above blue-green glacier lakes in a very windy land."),
 "machapuchare": (28.4958, 83.9483, "NP", "i", "Annapurna Himalaya", "A twin-tailed 'fishtail' peak of about 6,993 m that climbers treat as sacred and have not summited.", "A peak with a split, fish-tail summit that no one is allowed to climb."),
 "vihren": (41.7677, 23.3984, "BG", "i", "Pirin Mountains", "A marble peak of about 2,914 m, the highest of its range, with glacier-cut lakes below.", "A pale marble summit above small mountain lakes and dark pine forest."),
 "zhangjiajie": (29.3167, 110.4333, "CN", "i", "Hunan", "Thousands of slim sandstone pillars, some over 200 m tall, rising out of misty forest.", "Hundreds of tall, thin stone pillars poking up through morning mist."),
 "chocolate-hills": (9.8333, 124.1667, "PH", "i", "Bohol", "More than a thousand grass-covered limestone mounds of nearly equal shape that turn brown in the dry season.", "Rows of smooth, round hills that look like upside-down bowls, brown in dry months."),
 "yosemite": (37.7456, -119.5936, "US", "i", "Sierra Nevada", "A glacier-carved valley with sheer granite walls about 1 km high and tall waterfalls.", "A flat valley floor between enormous smooth granite walls and thin waterfalls."),
 "grand-canyon": (36.1069, -112.1129, "US", "r", "Arizona", "A gorge up to 1.8 km deep and about 450 km long, cut by a river through layers of red rock.", "Layered red cliffs drop away to a thin river far below in a dry plateau."),
 "delicate-arch": (38.7436, -109.4993, "US", "i", "Utah red-rock desert", "A freestanding sandstone arch about 14 m high, standing on the edge of a bowl of red rock.", "A lone red arch framed against distant snowy mountains."),
 "table-mountain": (-33.9628, 18.4098, "ZA", "c", "Cape Peninsula", "A flat-topped sandstone mountain of about 1,085 m above a city and harbour, often covered by a cloud 'tablecloth'.", "A long, flat-topped mountain above a harbour city, with cloud pouring over the edge."),
 "vinicunca": (-13.8697, -71.3033, "PE", "i", "Andes", "A ridge near 5,000 m with stripes of red, gold and green caused by different minerals.", "A high, cold mountain painted in bands of red, yellow and turquoise."),
 "uluru": (-25.3444, 131.0369, "AU", "i", "Central Australia", "A single sandstone monolith about 348 m tall and 9 km around, rising from flat red desert.", "One huge red rock standing alone on a perfectly flat desert."),
 "iguazu": (-25.6953, -54.4367, "AR", "r", "Border of two countries", "About 275 waterfalls spread over almost 3 km, with a throat called the Devil's Throat.", "A wide curved wall of waterfalls in rainforest, thick with spray and rainbows."),
 "gullfoss": (64.3271, -20.1199, "IS", "r", "Southwest Iceland", "A two-step waterfall that drops into a narrow canyon, fed by a glacier river.", "A glacier river drops in two steps into a narrow, steaming canyon."),
 "nachi": (33.6683, 135.8903, "JP", "i", "Kii Peninsula", "A waterfall about 133 m tall, the highest single drop in its country, beside an old shrine.", "A tall, thin waterfall in cedar forest beside a red pagoda."),
 "lysefjord": (59.0333, 6.2, "NO", "c", "Southwest Norway", "A 42 km fjord with sheer walls rising about 1 km straight out of the water.", "A long, narrow sea inlet between smooth cliffs, with a flat rock ledge high above."),
 "milford-sound": (-44.6414, 167.897, "NZ", "c", "Fiordland", "A fjord with a pointed peak, rising straight from the sea, in one of the rainiest places on Earth.", "A pointed peak rising from still water, with waterfalls pouring down after rain."),
 "dover": (51.1279, 1.3134, "GB", "c", "English Channel coast", "A wall of white chalk about 110 m high that faces the narrowest part of a busy strait.", "A tall white cliff on a busy strait, with another coast visible on a clear day."),
 "giants-causeway": (55.2408, -6.5116, "GB", "c", "Northern coast", "About 40,000 six-sided basalt columns, packed together like paving stones, running into the sea.", "A staircase of six-sided stone columns stepping down into the waves."),
 "barrier-reef": (-18.2871, 147.6992, "AU", "m", "Coral Sea", "The largest reef system on Earth: about 2,300 km of coral and sand islands, visible from space.", "A chain of pale coral reefs and small sandy islands in bright warm shallows."),
 "galapagos": (-0.6667, -90.55, "EC", "m", "Pacific Ocean", "A group of volcanic islands on the equator with animals found almost nowhere else.", "Dark, young volcanic islands on the equator, home to giant tortoises."),
 "blue-hole": (17.3156, -87.5347, "BZ", "m", "Caribbean Sea", "A round marine sinkhole about 300 m across and 125 m deep, ringed by a pale reef.", "A dark round circle of deep blue inside a pale ring of shallow reef."),
 "blowholes": (-21.2, -175.37, "TO", "c", "Southern Pacific", "A line of sea caves where waves shoot water high into the air through holes in the rock.", "Plumes of seawater jet out of holes in a low coral-rock coast."),
 "bermuda": (32.3078, -64.7505, "BM", "m", "North Atlantic", "A small island chain at the edge of a famous stretch of ocean where ships and planes are said to vanish.", "A small hook of islands in a huge, empty ocean with a stormy reputation."),
 "dead-sea": (31.5, 35.5, "IL", "l", "Jordan Rift Valley", "A salt lake about 430 m below sea level, the lowest dry land on Earth, so salty that people float.", "A very salty lake in a deep, dry valley where swimmers float without trying."),
 "ha-long": (20.9101, 107.1839, "VN", "c", "Gulf of Tonkin", "About 1,600 limestone islands and pillars rising from calm green water.", "Hundreds of steep green islets standing in calm, sheltered water."),
 "redwoods": (41.2132, -124.0046, "US", "i", "Northern California coast", "The tallest trees on Earth, some over 115 m, growing in fog from the cold Pacific.", "Enormous, straight trees in thick coastal fog, taller than any building around."),
 "pantanal": (-17.65, -57.45, "BR", "r", "Central South America", "The largest tropical wetland on Earth, flooding each wet season and full of caimans and jaguars.", "A vast flat wetland where floodwater comes and goes with the seasons."),
 "valley-of-flowers": (30.728, 79.6053, "IN", "i", "Western Himalaya", "A high meadow at about 3,500 m that blooms with hundreds of wildflower species in the monsoon.", "A high mountain meadow covered in blossoms during the rainy season."),
 "eye-of-sahara": (21.1244, -11.4003, "MR", "i", "Sahara Desert", "A ring of rock rings, about 40 km wide, that shows up clearly from space in the middle of a desert.", "A huge set of circles in rock, seen best from far above the desert."),
 "pamukkale": (37.9203, 29.1187, "TR", "i", "Western Anatolia", "White stone terraces made of calcium left by hot springs, holding shallow pools on the hillside.", "A hillside of bright white terraces holding pools of warm, milky-blue water."),
}
if __name__ == "__main__":
    out = {k: dict(zip(("lat", "lon", "cc", "s", "region", "note", "hook"), v)) for k, v in W.items()}
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wonders-src.json")
    json.dump(out, open(p, "w"), indent=1, ensure_ascii=False); print(len(out), "wonders ->", p)
