/* Midnight Agency - landmark / "famous for" clues (Wave 9). Kid-friendly sights, foods, animals and traditions per country.
 * Replaces blunt continent giveaways: a clue says "looking forward to seeing the Golden Gate Bridge" and the player uses the World Factbook
 * "Famous for" line plus "Need a Hint?" to work out the country.
 * Entry: [iso2, kind, name, predicate?]   kind "L" = landmark/sight ("were looking forward to seeing <name>"), "F" = famous-for (explicit predicate).
 * Landmarks.forCountry(iso2) -> [{ iso2, kind, name, say, ask }];  Landmarks.pick(iso2, rng, city) -> one entry (only entries true of the clue city). */
(function (global) {
  "use strict";
  var DATA = [
    ["US", "L", "the Golden Gate Bridge", null, "San Francisco"], ["US", "L", "the Statue of Liberty", null, "New York City"], ["US", "F", "the Grand Canyon", "wanted a photo at the Grand Canyon"],
    ["CA", "L", "the CN Tower", null, "Toronto"], ["CA", "F", "maple syrup", "were hunting for maple syrup pancakes"], ["CA", "F", "Niagara Falls", "wanted to ride a boat under the roaring waterfalls of Niagara"],
    ["MX", "L", "the pyramid of Chichen Itza"], ["MX", "F", "tacos", "were craving a crunchy taco"],
    ["BR", "L", "the Christ the Redeemer statue", null, "Rio de Janeiro"], ["BR", "F", "carnival parades", "packed a feathered costume for a big carnival parade"],
    ["AR", "F", "the tango", "were practising tango steps"], ["AR", "L", "Iguazu Falls"],
    ["PE", "L", "Machu Picchu"], ["PE", "F", "llamas", "joked about hugging a fuzzy llama"],
    ["CL", "L", "the giant stone moai statues of Easter Island"], ["CO", "F", "coffee farms", "wanted to sip coffee fresh from the farm"],
    ["CU", "F", "colourful vintage cars", "were hoping for a ride in a shiny old-fashioned car"],
    ["FR", "L", "the Eiffel Tower", null, "Paris"], ["FR", "F", "croissants", "were hungry for a buttery croissant"],
    ["GB", "L", "Big Ben", null, "London"], ["GB", "F", "red double-decker buses", "wanted a seat on the top deck of a red double-decker bus"],
    ["IE", "L", "the Cliffs of Moher"], ["IE", "F", "shamrocks", "wore a green shamrock on their jacket"],
    ["ES", "L", "the Sagrada Familia church", null, "Barcelona"], ["ES", "F", "paella", "were hungry for a big pan of paella"],
    ["PT", "F", "custard tarts called pasteis de nata", "were hungry for a custard tart called a pastel de nata"], ["PT", "F", "yellow trams", "wanted a ride on a rattling yellow tram", "Lisbon"],
    ["IT", "L", "the Colosseum", null, "Rome"], ["IT", "F", "gelato", "were dreaming of a scoop of gelato"], ["IT", "L", "the Leaning Tower of Pisa"],
    ["DE", "L", "the Brandenburg Gate", null, "Berlin"], ["DE", "F", "soft pretzels", "were munching a giant soft pretzel"],
    ["NL", "F", "windmills and tulip fields", "wanted to see windmills and fields of tulips"], ["BE", "F", "waffles and chocolate", "were hunting for warm waffles and chocolate"],
    ["CH", "L", "the Matterhorn mountain"], ["CH", "F", "cheese fondue", "were hungry for melted cheese fondue"],
    ["AT", "F", "classical music by Mozart", "hummed a tune by Mozart"], ["GR", "L", "the Parthenon", null, "Athens"],
    ["TR", "L", "the Hagia Sophia", null, "Istanbul"], ["TR", "F", "hot air balloons over Cappadocia", "wanted to float in a hot air balloon over the rocky valleys"],
    ["EG", "L", "the Pyramids of Giza"], ["EG", "F", "camel rides", "were looking forward to a camel ride"],
    ["MA", "F", "busy souk markets", "wanted to wander a maze of spice market stalls"], ["KE", "F", "safaris with lions and zebras", "were packing binoculars for a safari with lions and zebras"],
    ["TZ", "L", "the snowy peak of Mount Kilimanjaro"], ["ZA", "L", "Table Mountain", null, "Cape Town"],
    ["IN", "L", "the Taj Mahal", null, "Agra"], ["IN", "F", "colourful Holi festivals", "were saving a bag of bright powder for a colour festival"],
    ["CN", "L", "the Great Wall"], ["CN", "F", "giant pandas", "begged to visit the giant pandas"],
    ["JP", "L", "Mount Fuji"], ["JP", "F", "sushi", "were hungry for fresh sushi"], ["KR", "F", "spicy kimchi", "were hungry for spicy kimchi"],
    ["TH", "F", "elephants", "wanted to meet the gentle elephants"], ["VN", "L", "Ha Long Bay's rocky islands"], ["VN", "F", "pho noodle soup", "were slurping a bowl of pho noodle soup"],
    ["ID", "F", "Komodo dragons", "hoped to spot a Komodo dragon"], ["PH", "L", "the Chocolate Hills"], ["MY", "L", "the Petronas Twin Towers", null, "Kuala Lumpur"],
    ["SG", "L", "the Merlion statue"], ["AU", "L", "the Sydney Opera House", null, "Sydney"], ["AU", "F", "kangaroos", "hoped to see a kangaroo hop by"],
    ["NZ", "F", "kiwi birds", "wanted to spot a fuzzy kiwi bird"], ["RU", "L", "the colourful domes of Saint Basil's Cathedral", null, "Moscow"], ["RU", "F", "nesting matryoshka dolls", "were collecting wooden nesting dolls"],
    ["PL", "F", "pierogi dumplings", "were hungry for pierogi dumplings"], ["CZ", "L", "Prague Castle", null, "Prague"], ["HU", "F", "goulash soup", "were hungry for a bowl of goulash soup"],
    ["SE", "F", "meatballs and lingonberry jam", "were craving meatballs with lingonberry jam"], ["NO", "F", "deep fjords and the northern lights", "wanted to see the northern lights over a fjord"],
    ["FI", "F", "saunas and Santa Claus", "were hoping to visit Santa Claus after a hot sauna"], ["IS", "F", "geysers and hot springs", "wanted to watch a geyser shoot hot water into the air"],
    ["DK", "F", "LEGO bricks", "wanted to build with LEGO bricks"], ["JO", "L", "the rose-red rock city of Petra"], ["AE", "L", "the Burj Khalifa tower", null, "Dubai"],
    ["IL", "F", "floating in the Dead Sea", "wanted to float in the salty Dead Sea"], ["NP", "L", "Mount Everest, the tallest mountain on Earth"], ["LK", "F", "tea plantations and elephants", "were hunting for fresh tea from the tea hills"],
    ["BD", "F", "Bengal tigers in the mangroves", "hoped to spot a tiger from a boat in the mangroves"], ["IR", "L", "the ancient ruins of Persepolis"], ["PK", "F", "colourful painted trucks", "admired a truck painted with bright patterns"],
    ["GH", "F", "kente cloth", "wanted to buy bright woven kente cloth"], ["SN", "F", "drumming and djembe music", "were tapping out a rhythm on a djembe drum"], ["ET", "F", "coffee ceremonies", "were invited to a traditional coffee ceremony"],
    ["JM", "F", "reggae music", "were humming a reggae tune"], ["CR", "F", "sloths in the rainforest", "hoped to spot a sleepy sloth"], ["EC", "F", "giant tortoises on the Galapagos Islands", "wanted to see giant tortoises"],
    ["HR", "F", "walled seaside towns on the Adriatic", "wanted to walk along old city walls by the sea"], ["MG", "F", "lemurs", "hoped to see a ring-tailed lemur"], ["MN", "F", "nomads who live in round felt tents", "were curious about living in a round felt tent"]
  ];
  // A sight is only a fair clue when the destination is that city, or the usual starting point for it. Foods, animals and
  // customs are country-wide. A sight with no city in this table is never given as a clue (the Factbook still lists it).
  var NEAR = {
    "the Golden Gate Bridge": ["San Francisco"], "the Statue of Liberty": ["New York", "New York City"], "the Grand Canyon": ["Flagstaff", "Phoenix", "Las Vegas"],
    "the CN Tower": ["Toronto"], "Niagara Falls": ["Toronto", "Niagara Falls"], "the pyramid of Chichen Itza": ["Merida", "Cancun"],
    "the Christ the Redeemer statue": ["Rio de Janeiro"], "Iguazu Falls": ["Puerto Iguazu"], "Machu Picchu": ["Cusco"],
    "the giant stone moai statues of Easter Island": ["Hanga Roa"], "the Eiffel Tower": ["Paris"], "Big Ben": ["London"], "the Cliffs of Moher": ["Galway"],
    "the Sagrada Familia church": ["Barcelona"], "yellow trams": ["Lisbon"], "the Colosseum": ["Rome"], "the Leaning Tower of Pisa": ["Pisa"],
    "the Brandenburg Gate": ["Berlin"], "the Matterhorn mountain": ["Zermatt"], "the Parthenon": ["Athens"], "the Hagia Sophia": ["Istanbul"],
    "hot air balloons over Cappadocia": ["Goreme"], "the Pyramids of Giza": ["Cairo", "Giza"], "the snowy peak of Mount Kilimanjaro": ["Arusha", "Moshi"],
    "Table Mountain": ["Cape Town"], "the Taj Mahal": ["Agra"], "the Great Wall": ["Beijing"], "Mount Fuji": ["Tokyo"], "Ha Long Bay's rocky islands": ["Hanoi"],
    "the Chocolate Hills": ["Tagbilaran"], "the Petronas Twin Towers": ["Kuala Lumpur"], "the Merlion statue": ["Singapore"], "the Sydney Opera House": ["Sydney"],
    "the colourful domes of Saint Basil's Cathedral": ["Moscow"], "Prague Castle": ["Prague"], "the rose-red rock city of Petra": ["Wadi Musa", "Petra"],
    "the Burj Khalifa tower": ["Dubai"], "floating in the Dead Sea": ["Jerusalem", "Amman"], "Mount Everest, the tallest mountain on Earth": ["Kathmandu"],
    "the ancient ruins of Persepolis": ["Shiraz"], "giant tortoises on the Galapagos Islands": ["Puerto Ayora"], "walled seaside towns on the Adriatic": ["Dubrovnik", "Split"]
  };
  // Wave 60: Factbook entries for the sights: [where it is, what it is].
  var INFO = {
    "the Golden Gate Bridge": ["San Francisco, on the west coast", "A huge orange-red suspension bridge over the entrance to San Francisco Bay. It opened in 1937."],
    "the Statue of Liberty": ["New York, on an island in the harbour", "A giant copper statue holding a torch. It was a gift from France, and the copper has turned green."],
    "the Grand Canyon": ["Arizona, far from New York", "A very deep, wide canyon carved by the Colorado River, with stripes of red rock."],
    "the CN Tower": ["Toronto", "A very tall concrete tower, about 553 metres high, with a glass floor near the top."],
    "Niagara Falls": ["On the border with the United States, near Toronto", "Three big waterfalls side by side. Tour boats go right up into the spray."],
    "the pyramid of Chichen Itza": ["The Yucatan, near Merida and Cancun", "A stepped stone pyramid built by the Maya people about a thousand years ago."],
    "the Christ the Redeemer statue": ["Rio de Janeiro", "A statue with open arms on top of Corcovado mountain, looking over the city."],
    "Iguazu Falls": ["On the border with Brazil, near Puerto Iguazu", "Hundreds of waterfalls in the rainforest, stretched along nearly three kilometres."],
    "Machu Picchu": ["In the mountains near Cusco", "A stone city built by the Inca people high in the Andes more than 500 years ago."],
    "the giant stone moai statues of Easter Island": ["Easter Island, far out in the Pacific Ocean", "Huge stone figures with big heads, carved by the Rapa Nui people."],
    "the Eiffel Tower": ["Paris", "A tall iron tower built for a world fair in 1889."],
    "Big Ben": ["London", "The great bell inside the clock tower beside the Houses of Parliament."],
    "the Cliffs of Moher": ["The west coast, near Galway", "Very high sea cliffs looking out over the Atlantic Ocean."],
    "the Sagrada Familia church": ["Barcelona", "A church with tall, lumpy-looking towers, designed by Antoni Gaudi. Building started in 1882."],
    "the Colosseum": ["Rome", "A huge oval stone arena where ancient Romans watched shows, almost 2,000 years ago."],
    "the Leaning Tower of Pisa": ["Pisa", "A bell tower that tilts to one side because the ground under it is soft."],
    "the Brandenburg Gate": ["Berlin", "A big stone gate with columns and a statue of a chariot and horses on top."],
    "the Matterhorn mountain": ["The Alps, above the village of Zermatt", "A sharp, pointed mountain peak on the border with Italy."],
    "the Parthenon": ["Athens", "A marble temple on the Acropolis hill, built for the goddess Athena almost 2,500 years ago."],
    "the Hagia Sophia": ["Istanbul", "A very old building with an enormous dome. It was built as a church and is now a mosque."],
    "hot air balloons over Cappadocia": ["Around Goreme, in the middle of the country", "A valley of tall pointed rocks, where many balloons float up at sunrise."],
    "the Pyramids of Giza": ["Giza, next to Cairo", "Giant stone tombs for kings of ancient Egypt, built about 4,500 years ago."],
    "the snowy peak of Mount Kilimanjaro": ["Near Arusha and Moshi", "The highest mountain in Africa. It is an old volcano."],
    "Table Mountain": ["Cape Town", "A mountain with a long flat top, like a table, right beside the city."],
    "the Taj Mahal": ["Agra", "A white marble tomb built by an emperor in memory of his wife."],
    "the Great Wall": ["Near Beijing and across the north", "A very long wall built over many centuries to guard the country."],
    "Mount Fuji": ["West of Tokyo", "The highest mountain in Japan: a volcano with a snowy, cone-shaped top."],
    "Ha Long Bay's rocky islands": ["On the coast east of Hanoi", "Hundreds of steep green rock islands rising out of the sea."],
    "the Chocolate Hills": ["The island of Bohol, near Tagbilaran", "Many rounded hills that turn brown in the dry season, like chocolate drops."],
    "the Petronas Twin Towers": ["Kuala Lumpur", "Two matching skyscrapers joined by a bridge in the middle."],
    "the Merlion statue": ["Singapore", "A statue with a lion's head and a fish's body that spouts water."],
    "the Sydney Opera House": ["Sydney", "A concert hall on the harbour with a roof that looks like white sails."],
    "the colourful domes of Saint Basil's Cathedral": ["Moscow, on Red Square", "A church with bright, swirly, onion-shaped domes, built in the 1500s."],
    "Prague Castle": ["Prague", "A very large castle on a hill, with a cathedral inside its walls."],
    "the rose-red rock city of Petra": ["The desert, near Wadi Musa", "An ancient city with buildings carved straight into pink and red cliffs."],
    "the Burj Khalifa tower": ["Dubai", "The tallest building in the world when it opened in 2010, about 828 metres high."],
    "floating in the Dead Sea": ["Near Amman and Jerusalem", "A lake so salty that people float on it without trying."],
    "Mount Everest, the tallest mountain on Earth": ["The Himalayas, beyond Kathmandu", "The highest mountain above sea level, on the border with China."],
    "the ancient ruins of Persepolis": ["Near Shiraz", "The remains of a grand royal city of ancient Persia, about 2,500 years old."],
    "giant tortoises on the Galapagos Islands": ["Islands far out in the Pacific, near Puerto Ayora", "Some of the biggest tortoises in the world, which can live more than 100 years."],
    "walled seaside towns on the Adriatic": ["Dubrovnik and Split", "Old towns with thick stone walls right beside the blue sea."],
    "yellow trams": ["Lisbon", "Small old trams that rattle up and down the city's steep hills."]
  };
  // the named places of a country, for the Factbook (foods, animals and customs are left to the "Famous for" line)
  function sights(iso2) { return forCountry(iso2).filter(function (e) { return INFO[e.name]; }).map(function (e) { var i = INFO[e.name]; return { name: e.name.charAt(0).toUpperCase() + e.name.slice(1), where: i[0], about: i[1] }; }); }
  var ENTRIES = DATA.map(function (d, i) {
    var kind = d[1], name = d[2];
    var near = NEAR[name] || (kind === "L" ? [] : null);   // null = fits any city in the country
    return { id: "lm" + i, iso2: d[0], kind: kind, name: name, city: near && near[0] || null, near: near,
      say: d[3] || ("looking forward to seeing " + name),
      pred: kind === "L" ? "were looking forward to seeing " + name : d[3],
      ask: kind === "L" ? "Which country is home to " + name + "?" : "Which country is famous for " + name + "?" };
  });
  var BY = {}; ENTRIES.forEach(function (e) { (BY[e.iso2] = BY[e.iso2] || []).push(e); });
  function forCountry(iso2) { return BY[String(iso2 || "").toUpperCase()] || []; }
  // the entries that are true of this destination city
  function forPlace(iso2, city) { return forCountry(iso2).filter(function (e) { return !e.near || e.near.indexOf(city) !== -1; }); }
  function pick(iso2, rng, city) {
    var list = city ? forPlace(iso2, city) : forCountry(iso2); if (!list.length) return null;
    var here = city ? list.filter(function (e) { return e.near; }) : [];   // prefer the city's own sight
    var pool = here.length && (rng ? rng() : Math.random()) < 0.6 ? here : list;
    return pool[Math.floor((rng ? rng() : Math.random()) * pool.length) % pool.length];
  }
  // "Famous for" line on the Fact card: short names only, never a full clue sentence.
  function summary(iso2) { var l = forCountry(iso2); return l.length ? l.map(function (e) { return e.name; }).join("; ") : ""; }
  global.Landmarks = { sights: sights, ENTRIES: ENTRIES, forCountry: forCountry, forPlace: forPlace, pick: pick, summary: summary, countries: function () { return Object.keys(BY); } };
})(typeof window !== "undefined" ? window : globalThis);
