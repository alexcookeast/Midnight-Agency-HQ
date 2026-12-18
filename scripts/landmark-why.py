#!/usr/bin/env python3
"""Adds `why` (a short, factual "why it matters" sentence for the best-known landmarks, keyed by name) to data/landmark-hints.json.
Run:  python3 -I scripts/landmark-why.py   (idempotent). Everything else gets a plain template at runtime (js/landmark-hints.js)."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, "data", "landmark-hints.json")
WHY = {
 "Eiffel Tower": "Built for the 1889 World's Fair, it was the tallest structure in the world for 41 years.",
 "Statue of Liberty": "A gift from France, dedicated in 1886 as a symbol of freedom for ships arriving in New York Harbor.",
 "Colosseum": "The largest amphitheatre of the ancient world, where crowds of up to about 50,000 watched gladiator fights.",
 "CN Tower": "Finished in 1976, it was the tallest free-standing structure in the world for over 30 years.",
 "Golden Gate Bridge": "Opened in 1937, it had the longest suspension span in the world until 1964.",
 "Brooklyn Bridge": "Opened in 1883, it was the first suspension bridge to use steel-wire cables and the longest in the world at the time.",
 "Tower Bridge": "Opened in 1894, its middle sections lift so tall ships can sail up the Thames.",
 "Taj Mahal": "A white marble tomb built in the 1600s by Emperor Shah Jahan for his wife Mumtaz Mahal.",
 "Great Pyramid of Giza": "Built about 4,500 years ago as a tomb for the pharaoh Khufu, it was the tallest human-made structure for thousands of years.",
 "Pyramid of Khafre": "The second-largest pyramid at Giza, built around 2500 BC.",
 "Sydney Opera House": "Opened in 1973, its sail-shaped roofs made it one of the most recognisable buildings in the world.",
 "Fallingwater": "Frank Lloyd Wright designed this 1930s house to sit right over a waterfall.",
 "Stonehenge": "A ring of standing stones raised about 4,500 years ago; no one knows for sure why it was built.",
 "Arc de Triomphe": "Ordered by Napoleon in 1806 to honour France's armies, it stands at the centre of twelve avenues.",
 "Notre-Dame de Paris": "A Gothic cathedral begun in 1163 on an island in the Seine.",
 "Brandenburg Gate": "An 18th-century gate in Berlin that became a symbol of the city's division and reunification.",
 "Hagia Sophia": "Built in 537 as a cathedral, its huge dome helped make it the largest cathedral in the world for nearly a thousand years.",
 "Angkor Wat": "Built in the 1100s in what is now Cambodia, it is the largest religious monument in the world.",
 "Christ the Redeemer": "A 30-metre statue, finished in 1931, that watches over Rio de Janeiro.",
 "Basílica de la Sagrada Família": "Antoni Gaudí's basilica in Barcelona, under construction since 1882.",
 "Himeji Castle": "A castle from the early 1600s whose white walls earned it the nickname White Heron.",
 "Neuschwanstein Castle": "A 19th-century castle built for King Ludwig II of Bavaria that inspired many fairytale castles.",
 "Washington Monument": "A 169-metre stone obelisk honouring George Washington; it was the tallest structure in the world for a few years in the 1880s.",
 "Lincoln Memorial": "Dedicated in 1922 to honour Abraham Lincoln.",
 "Gateway Arch": "At 192 metres, it is the tallest arch in the world.",
 "Atomium": "Built for the 1958 World's Fair in Brussels, it shows an iron crystal magnified about 165 billion times.",
 "Alhambra": "A palace and fortress built by the Nasrid rulers of Granada in the 1200s and 1300s.",
 "Mont-Saint-Michel Abbey": "A medieval abbey on a tidal island off the coast of Normandy.",
 "Panathenaic Stadium": "The only major stadium built entirely of marble; it hosted the first modern Olympics in 1896.",
 "Sheikh Zayed Grand Mosque": "Finished in 2007, it is one of the largest mosques in the world.",
 "Borobudur": "Built in the 800s in Indonesia, it is the largest Buddhist temple in the world.",
 "Edinburgh Castle": "A fortress on an extinct volcano that has towered over Edinburgh for centuries.",
 "Kinkaku-ji (Golden Pavilion)": "A Zen temple in Kyoto whose top two floors are covered in gold leaf.",
 "Acropolis of Athens": "An ancient hilltop citadel above Athens and the home of the Parthenon.",
 "St. Peter's Basilica": "One of the largest churches in the world, completed in 1626.",
 "Louvre Pyramid": "A glass pyramid, opened in 1989, that forms the entrance to the Louvre museum.",
 "Cologne Cathedral": "It took more than 600 years to build, from 1248 to 1880.",
 "Florence Cathedral": "Its dome, finished in 1436, was the largest brick dome ever built.",
}
d = json.load(open(P)); names = {}
for k, v in d["lm"].items(): names.setdefault(v[0], []).append(k)
miss = [n for n in WHY if n not in names]
d["why"] = {k: WHY[n] for n in WHY if n in names for k in names[n]}
json.dump(d, open(P, "w"), separators=(",", ":"), ensure_ascii=False)
print("why:", len(d["why"]), "missing names:", miss)
