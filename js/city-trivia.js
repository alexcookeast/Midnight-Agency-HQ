/* Wave 51: "Tell me about this place". Short facts for every city a case can visit, told one at a time in Sofia's voice.
 * The 21 starting cities: gathered 24 Dec 2026 from their Wikipedia, Wikivoyage or Kiddle pages. The treasure cities: general knowledge. Keep them about the city she is standing in,
 * so they never read as a clue to somewhere else. */
(function (global) {
  "use strict";
  var FACTS = {
    "winnipeg": [
      "The zoo here has polar bears, red pandas and even a very rare white bison.",
      "In winter people skate on a really long rink at The Forks.",
      "A shiny gold statue called the Golden Boy stands on top of the parliament building.",
      "At the coin museum you can try to lift a bar of real gold.",
      "Skyways and tunnels link 38 buildings, so you can stay warm while you walk.",
      "There is a statue of Winnie the Bear in Assiniboine Park."],
    "thunder-bay": [
      "A pastry with pink icing called the Persian is a special treat you find here.",
      "Kakabeka Falls, a big waterfall, is a short trip away.",
      "Across the water is a park with a great name: Sleeping Giant.",
      "Eagle Canyon has a very long bridge that hangs in the air.",
      "Lots of people here love saunas.",
      "The city is named after a big bay. Old French maps called it the Bay of Thunder."],
    "toronto": [
      "The CN Tower is 553 metres tall.",
      "A castle called Casa Loma has secret passages and its own bowling alley.",
      "The zoo has more than 5,000 animals.",
      "There is a whole world of shops under the ground, called the PATH.",
      "You can take a ferry to the Toronto Islands.",
      "People here speak more than 160 languages."],
    "new-york": [
      "People here speak as many as 800 languages.",
      "The Statue of Liberty stands in the harbour. It was a present from France.",
      "Central Park is a giant green park in the middle of all the tall buildings.",
      "The subway is one of the busiest in the world.",
      "Times Square is full of huge glowing signs.",
      "Lots of people come to see the musicals on Broadway."],
    "mexico-city": [
      "The city sits very high up, more than 2,000 metres above the sea.",
      "At Xochimilco there are floating gardens you can visit by boat.",
      "The zoo in Chapultepec Park has giant pandas and gorillas.",
      "There are about 170 museums here!",
      "A golden angel statue stands high above one of the big avenues.",
      "People nickname it the City of Palaces."],
    "santiago": [
      "You can see the tall Andes mountains from the city.",
      "A huge park sits on top of San Cristóbal Hill.",
      "A white statue on the hill can be seen from all over town.",
      "The underground train network is one of the biggest in Latin America.",
      "There is a theatre festival every January.",
      "O'Higgins Park has big gardens and little lakes."],
    "reykjavik": [
      "The name means Bay of Smoke, because of the steam from hot springs.",
      "Homes are kept warm with hot water from deep under the ground.",
      "There is a beach where the water is warmed up for swimming.",
      "In early summer it never really gets dark.",
      "You can catch salmon in a river right in the city.",
      "On New Year's Eve the sky fills with fireworks."],
    "dublin": [
      "A herd of wild deer lives in Phoenix Park.",
      "Dublin Zoo is inside that same big park.",
      "A little iron bridge over the river is called the Ha'penny Bridge.",
      "A very old, beautifully painted book called the Book of Kells is kept here.",
      "A shiny steel spire points high into the sky.",
      "Lots of famous writers came from this city."],
    "london": [
      "The River Thames flows right through the city.",
      "Big Ben is a famous clock tower.",
      "The London Eye is a giant wheel you can ride to see the whole city.",
      "Tower Bridge crosses the river.",
      "About 2,000 years ago the Romans called this place Londinium.",
      "People who live here are called Londoners."],
    "oslo": [
      "Moose live in the forests around the city.",
      "You can climb up the sloping roof of the Opera House.",
      "A park here has hundreds of statues, and some of them are very funny.",
      "In winter you can sled down a long, winding hill.",
      "There are 40 islands and more than 300 lakes around here.",
      "In summer the sun can shine for 18 hours a day."],
    "gothenburg": [
      "A park here has a free zoo with seals and penguins.",
      "Liseberg is a big amusement park with lots of rides.",
      "Cafés serve giant cinnamon buns called Haga buns.",
      "People keep about 25,000 boats in and around the city.",
      "The botanical garden has thousands of kinds of plants.",
      "Trams rattle all around the city."],
    "warsaw": [
      "The symbol of the city is a mermaid!",
      "Peacocks and squirrels live in Łazienki Park.",
      "In summer, people play piano music outside in the park.",
      "The city has more than 80 parks.",
      "The Palace of Culture and Science is a very tall tower, 237 metres high.",
      "The zoo has about 5,000 animals."],
    "dakar": [
      "Dakar sits at the very western tip of mainland Africa.",
      "People are proud of being welcoming. They call it teranga.",
      "A lake nearby can look bright pink!",
      "A giant copper statue here is the tallest statue in Africa.",
      "You can walk all around Gorée Island in about an hour.",
      "There are sandy beaches with beautiful sunsets."],
    "lagos": [
      "Lots of films are made here. The film world is called Nollywood.",
      "Many famous singers started out in this city.",
      "You can see monkeys and crocodiles at the Lekki Conservation Centre.",
      "There are sandy beaches along the Atlantic Ocean.",
      "A big carnival fills the streets every year.",
      "It is the biggest city in Nigeria."],
    "osaka": [
      "A yummy snack called takoyaki is a favourite here.",
      "The city has more than 800 bridges.",
      "Osaka Castle is a famous place to visit.",
      "The aquarium is full of amazing sea creatures.",
      "One covered shopping street goes on for more than two and a half kilometres.",
      "Every July there is a big festival called Tenjin Matsuri."],
    "tokyo": [
      "Tokyo Skytree is the tallest tower in the world.",
      "Shinjuku is the busiest train station in the world.",
      "Super fast bullet trains leave from Tokyo Station.",
      "Lots of people cross the street all at once at Shibuya Crossing.",
      "There is a statue of a loyal dog called Hachiko.",
      "Toyosu is a gigantic fish market."],
    "mumbai": [
      "Hundreds of films are made here. People call it Bollywood.",
      "A big festival called Ganesh Chaturthi celebrates an elephant-headed god.",
      "There is a huge national park partly inside the city.",
      "Families like to visit Juhu Beach and Chowpatty Beach.",
      "You can ride a boat to see the old Elephanta Caves.",
      "People call it the City of Dreams."],
    "beirut": [
      "Beirut sits right beside the Mediterranean Sea.",
      "People have lived here for more than 5,000 years.",
      "Two big rocks stick up out of the sea. They are called the Raouché Rocks.",
      "You can stroll along the seafront walk, called the Corniche.",
      "One museum has about 2,000 sparkly minerals.",
      "There is a science museum made just for children."],
    "buenos-aires": [
      "This is the home of a dance called the tango.",
      "There are hundreds of bookshops and libraries.",
      "More than 250 parks and green spaces are here.",
      "A tall pointed monument called the Obelisk stands in the middle of town.",
      "The underground train opened in 1913. People call it the subte.",
      "The Teatro Colón is a world-famous opera house."],
    "duluth": [
      "A giant lift bridge rises up to let big ships through.",
      "The city sits beside Lake Superior, a lake so big it looks like the sea.",
      "There is an aquarium full of freshwater creatures.",
      "In winter a light show glows with over five million lights.",
      "A rose garden here has more than 3,000 rose bushes.",
      "You can see old locomotives at the railway museum."],
    "anchorage": [
      "Beluga whales are often spotted near the city.",
      "A famous sled dog race, the Iditarod, has its opening parade downtown.",
      "You can fish for salmon right next to the city centre.",
      "It has the biggest seaplane base in the world.",
      "Every February there is an ice carving competition.",
      "Wild sheep are often seen close to the road."],
    "cape-town": [
      "A cable car takes people to the top of Table Mountain.",
      "Clouds often cover Table Mountain, and people call them the tablecloth.",
      "You can see African penguins at Boulders Beach nearby.",
      "Seals live along the coast here.",
      "Nelson Mandela was once a prisoner on Robben Island, just offshore.",
      "A big garden called Kirstenbosch grows plants from this part of Africa."],
    "nairobi": [
      "Wild lions and giraffes roam a park with city towers behind them.",
      "You can feed giraffes by hand at the Giraffe Centre.",
      "Orphaned baby elephants are looked after here.",
      "The city's name comes from words meaning cool water.",
      "Colourful minibuses called matatus carry people around.",
      "It is high up, well over a kilometre and a half above the sea."],
    "marrakesh": [
      "It is nicknamed the Red City because of its red walls and buildings.",
      "Storytellers, musicians and acrobats perform in the big main square.",
      "There are lots of covered market streets called souks.",
      "A tall mosque tower called the Koutoubia can be seen from far away.",
      "The Atlas Mountains nearby often have snow in winter.",
      "A very long old wall goes around the old part of the city."],
    "sydney": [
      "The Opera House is one of Australia's most famous buildings.",
      "You can climb right up the arch of the Harbour Bridge.",
      "Ferries carry people across the harbour.",
      "Bondi Beach is famous for its waves, and people learn to surf there.",
      "A ferry can take you across the water to Taronga Zoo.",
      "A big botanic garden sits right beside the Opera House."],
    "auckland": [
      "It is often called the City of Sails.",
      "The city is built on a field of about fifty small volcanoes.",
      "It has harbours on two different seas.",
      "Rangitoto, an island nearby, is a volcano.",
      "Ferries take people to islands near the city.",
      "A very tall Sky Tower stands out above the buildings."],
    "wellington": [
      "It is known as the windiest city in the world.",
      "A red cable car climbs up the hill from the city.",
      "A big museum called Te Papa sits by the water.",
      "A round government building here is nicknamed the Beehive.",
      "It is the capital city farthest south in the whole world.",
      "Houses climb up the green hills around the harbour."],
    // Treasure-case cities: a few long-established facts each
    "c-fr-paris": [
      "The Eiffel Tower is made of iron and sparkles with lights at night.",
      "The River Seine flows through the middle of the city.",
      "The Louvre is one of the biggest museums in the world."],
    "c-us-washington-d-c": [
      "The White House is where the President lives.",
      "The Washington Monument is a very tall, pointy white tower.",
      "Many of the big Smithsonian museums are free to visit."],
    "c-us-philadelphia": [
      "The Liberty Bell is here, and it has a big crack in it.",
      "A tasty sandwich called the cheesesteak comes from this city.",
      "Benjamin Franklin, an inventor, lived here."],
    "c-cn-xi-an": [
      "Thousands of clay soldiers were found buried near here.",
      "A big old wall goes all the way around the city centre.",
      "People ride bicycles along the top of that wall."],
    "c-cn-beijing": [
      "The Forbidden City is a huge palace where emperors lived.",
      "Part of the Great Wall is a day trip from here.",
      "You can see giant pandas at the zoo."],
    "c-eg-cairo": [
      "Giant pyramids stand at the edge of the city.",
      "The River Nile flows through Cairo.",
      "The Sphinx has a lion's body and a person's head."],
    "c-nl-amsterdam": [
      "The city has lots of canals with boats on them.",
      "There are bicycles everywhere!",
      "Many of the tall, skinny houses lean a little."],
    "c-it-florence": [
      "A huge red dome sits on top of the cathedral.",
      "An old bridge here has little shops all along it.",
      "Florence is famous for yummy gelato."],
    "c-it-rome": [
      "The Colosseum is a giant arena that is almost 2,000 years old.",
      "People toss coins into the Trevi Fountain, hoping to come back to Rome.",
      "There are old Roman ruins right in the middle of town."],
    "c-gr-athens": [
      "The Parthenon is an ancient temple on top of a rocky hill.",
      "The first modern Olympic Games were held here.",
      "Owls were a symbol of the city long ago."],
    "c-pe-lima": [
      "Lima sits on cliffs above the Pacific Ocean.",
      "A dish called ceviche, made with fresh fish, is a favourite.",
      "In winter it often has grey, misty skies, but it hardly ever rains."],
    "c-es-madrid": [
      "There is a big park with a lake where you can row a boat.",
      "A statue shows a bear reaching up into a strawberry tree.",
      "The Prado museum is full of famous paintings."],
    "c-at-vienna": [
      "Lots of famous composers made music here, including Mozart.",
      "A giant old Ferris wheel turns in the Prater park.",
      "White horses here are trained to dance."],
    "c-cz-prague": [
      "A big castle looks down over the city.",
      "An old clock puts on a little show every hour.",
      "Charles Bridge is lined with statues."],
    "c-hu-budapest": [
      "The River Danube runs through the middle, with Buda on one side and Pest on the other.",
      "People swim in warm baths fed by hot springs.",
      "The parliament building has lots of pointy towers."],
    "c-tr-istanbul": [
      "The city sits on two continents at once!",
      "Ferries carry people across the water all day.",
      "The Grand Bazaar is a giant covered market."],
    "c-ru-moscow": [
      "Saint Basil's Cathedral has colourful domes that look like swirls of ice cream.",
      "The metro stations look like palaces.",
      "A big red-walled fortress called the Kremlin is in the middle."],
    "c-de-berlin": [
      "The Brandenburg Gate is a famous giant gateway.",
      "Painted bear statues stand outside some hotels and buildings.",
      "There are lots of parks, lakes and canals."],
    "c-gb-edinburgh": [
      "A castle sits on top of an old volcano rock.",
      "You might hear someone playing the bagpipes.",
      "A statue remembers a loyal little dog called Bobby."],
    "c-kr-seoul": [
      "Old royal palaces stand among tall modern towers.",
      "A favourite food is kimchi, pickled cabbage that is often spicy.",
      "The Han River flows through the city."],
    "c-th-bangkok": [
      "Boats zip along the canals.",
      "Golden temples sparkle in the sunshine.",
      "Little three-wheeled taxis are called tuk-tuks."],
    "c-il-jerusalem": [
      "The city is thousands of years old.",
      "Many of its buildings are made of pale golden stone.",
      "Its old city has narrow lanes and busy markets."],
    "c-ir-tehran": [
      "In winter, snowy mountains rise behind the city.",
      "A very tall tower called Milad looks over the streets.",
      "Old bazaars are full of carpets and spices."]
  };
  var SAME = { "c-gb-london": "london", "c-no-oslo": "oslo", "c-jp-tokyo": "tokyo", "c-mx-mexico-city": "mexico-city", "c-ie-dublin": "dublin", "c-is-reykjavik": "reykjavik", "c-us-new-york-city": "new-york" };
  global.CityTrivia = { FACTS: FACTS, get: function (id) { var k = SAME[id] || id, D = global.Dialogue; return (D && D.facts && D.facts(k)) || FACTS[k] || []; } };
})(typeof window !== "undefined" ? window : globalThis);
