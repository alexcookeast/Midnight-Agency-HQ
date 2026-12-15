# Landmark audit

Source: github.com/alexwohlbruck/landmarks (CC0 models; placements (c) OpenStreetMap contributors, ODbL). Regenerate with `scripts/audit-landmarks.py`.

| | count |
|---|---|
| Catalog placements read | 3114 |
| Picked, including the baseline keeps | 1080 |
| Game cities with one picked landmark | 60 |
| Game cities with several | 94 |
| Standalone, over 35 km from any game city | 40 |
| Game cities with none | 589 of 743 |
| Left out: buildings in towns the game does not have | 116 |
| Baseline models not in the catalog, kept as they are | 23 of 57 |

**Filter:** drop airports, rides, signs, theme parks, Las Vegas replicas and generic types; keep anything with a Wikidata id that is a monument, tower, religious, civic, heritage, museum, library, station or stadium building, or 150 m and taller. A city's only catalog model is kept whatever it is (9 added that way).

**Baseline kept from the old set** (the catalog has no model): Arc de Triomphe, Château de Gordes, Elizabeth Tower (Big Ben), Fontaine de la Rotonde, Gare Saint-Lazare, Grand Palais, July Column, Louvre Pyramid, Luxor Obelisk, Millau Viaduct, Notre-Dame de Paris, Notre-Dame de la Garde, Oriental Pearl Tower, Panthéon, Petit Palais, Pont du Gard, Royal Chapel of Versailles, Sacré-Cœur, Saint Basil's Cathedral, Saint-Malo Cathedral, Sainte-Chapelle, Stonehenge, Église Saint-Firmin, Gordes.

## Cities with several landmarks

Yaw is the street-grid angle in degrees from north-aligned, measured from the walls of the catalog models turned by their bearing; *agreement* runs 0 to 1. Below 0.35, or with fewer than four models to measure (shown as 0, 0.00), there is no usable grid and yaw is 0. The bearing-only figure is shown for comparison.

| City | Picked | In core | Yaw | Agreement | Bearing only | Skyline | Median building m | 150 m+ | Tallest pick |
|---|---|---|---|---|---|---|---|---|---|
| New York City (US) | 69 | 42 | 26 | 0.53 | 27 | high-rise | 56 | 34% | One World Trade Center, 541 m |
| Istanbul (TR) | 38 | 30 | -45 | 0.36 | -45 | low-rise | 42 | 0% | Çamlıca Tower, 369 m |
| London (GB) | 35 | 29 | -3 | 0.24 | -6 | low-rise (spec) | 67 | 19% | The Shard, 310 m |
| Moscow (RU) | 33 | 33 | -14 | 0.14 | -15 | low-rise | 30 | 0% | Trinity Tower, 81 m |
| Mexico City (MX) | 31 | 23 | 8 | 0.49 | 7 | high-rise | 41 | 21% | Torre Mítikah, 267 m |
| Boston (US) | 24 | 23 | -5 | 0.04 | -34 | high-rise | 52 | 22% | Prudential Tower, 270 m |
| Barcelona (ES) | 23 | 21 | -42 | 0.37 | -43 | mixed | 50 | 18% | Torre de Collserola, 288 m |
| Honolulu (US) | 23 | 19 | -33 | 0.61 | -34 | low-rise | 25 | 2% | Aloha Tower, 67 m |
| Chicago (US) | 22 | 21 | -1 | 0.79 | -1 | high-rise | 144 | 48% | Willis Tower, 527 m |
| Houston (US) | 22 | 19 | 33 | 0.43 | 35 | high-rise | 39 | 24% | Wells Fargo Plaza, 303 m |
| Pittsburgh (US) | 22 | 22 | 31 | 0.13 | 30 | high-rise | 70 | 21% | U.S. Steel Tower, 256 m |
| São Paulo (BR) | 22 | 20 | 32 | 0.16 | 34 | mixed | 44 | 13% | Edifício Itália, 184 m |
| Tokyo (JP) | 22 | 5 | -12 | 0.58 | -10 | high-rise | 204 | 57% | Tokyo Skytree, 634 m |
| Philadelphia (US) | 21 | 20 | 10 | 0.72 | 10 | high-rise | 56 | 25% | Comcast Center, 297 m |
| Amsterdam (NL) | 20 | 19 | -16 | 0.17 | -8 | low-rise | 38 | 0% | Rembrandttoren, 150 m |
| Berlin (DE) | 20 | 17 | -11 | 0.21 | -19 | low-rise | 47 | 0% | Berliner Fernsehturm, 368 m |
| Seoul (KR) | 19 | 11 | 1 | 0.40 | 2 | low-rise | 26 | 0% | Lotte World Tower, 554 m |
| Denver (US) | 17 | 16 | -4 | 0.18 | -43 | mixed | 43 | 15% | Republic Plaza, 218 m |
| Detroit (US) | 17 | 14 | -26 | 0.71 | -27 | mixed | 67 | 15% | Renaissance Center, 228 m |
| Frankfurt (DE) | 17 | 17 | -7 | 0.20 | -2 | high-rise | 115 | 48% | Europaturm, 338 m |
| Havana (CU) | 17 | 16 | -13 | 0.10 | 2 | low-rise | 44 | 3% | Gran Torre K23, 154 m |
| Paris (FR) | 17 | 12 | 0 | 0.00 | 44 | low-rise (spec) | 50 | 8% | Eiffel Tower, 330 m |
| Dallas (US) | 16 | 16 | -21 | 0.35 | -22 | high-rise | 54 | 28% | Bank of America Plaza, 281 m |
| Dubai (AE) | 16 | 11 | 38 | 0.26 | 29 | high-rise | 296 | 64% | Burj Khalifa, 828 m |
| Las Vegas (US) | 16 | 10 | 27 | 0.47 | 27 | high-rise | 112 | 44% | The STRAT Tower, 350 m |
| Miami (US) | 16 | 11 | -3 | 0.31 | -8 | high-rise | 62 | 29% | Panorama Tower, 258 m |
| Minneapolis (US) | 16 | 12 | 26 | 0.38 | 33 | high-rise | 74 | 27% | Capella Tower, 237 m |
| Munich (DE) | 15 | 13 | 20 | 0.46 | 21 | mixed | 62 | 0% | Frauenkirche, 99 m |
| Nashville (US) | 15 | 14 | -28 | 0.66 | -28 | low-rise | 42 | 5% | AT&T Building, 197 m |
| Atlanta (US) | 14 | 11 | 2 | 0.24 | 42 | high-rise | 70 | 27% | Bank of America Plaza, 313 m |
| Kansas City (US) | 13 | 10 | 0 | 0.78 | -1 | mixed | 71 | 11% | One Kansas City Place, 190 m |
| New Orleans (US) | 13 | 13 | 32 | 0.51 | 33 | mixed | 31 | 9% | Hancock Whitney Center, 212 m |
| Washington D.C. (US) | 13 | 13 | 25 | 0.29 | 32 | low-rise | 24 | 0% | Washington Monument, 169 m |
| San Francisco (US) | 12 | 10 | -25 | 0.20 | -29 | high-rise | 50 | 21% | Salesforce Tower, 327 m |
| Cairo (EG) | 10 | 5 | 35 | 0.35 | 33 | mixed | 67 | 0% | Cairo Tower, 187 m |
| Los Angeles (US) | 10 | 5 | 34 | 0.53 | 36 | high-rise | 74 | 29% | Wilshire Grand Center, 335 m |
| Osaka (JP) | 10 | 6 | 0 | 0.66 | 0 | mixed | 53 | 15% | Abeno Harukas, 300 m |
| Salt Lake City (US) | 10 | 9 | 0 | 0.81 | -26 | low-rise | 33 | 0% | Utah State Capitol, 78 m |
| Cape Town (ZA) | 9 | 9 | 43 | 0.54 | 38 | low-rise | 29 | 0% | Zeitz MOCAA, 57 m |
| Madrid (ES) | 9 | 5 | 4 | 0.65 | 5 | mixed | 66 | 0% | Torre de Cristal, 249 m |
| San Diego (US) | 9 | 5 | 2 | 0.46 | 34 | mixed | 62 | 10% | One America Plaza, 152 m |
| Toronto (CA) | 9 | 9 | -18 | 0.72 | -17 | high-rise | 73 | 21% | CN Tower, 553 m |
| Seattle (US) | 8 | 8 | -18 | 0.38 | -30 | high-rise | 71 | 27% | Columbia Center, 286 m |
| Hong Kong (CN) | 7 | 2 | 0 | 0.00 | 37 | mixed | 448 | 100% | Ping An Finance Centre, 599 m |
| Montreal (CA) | 7 | 6 | 25 | 0.57 | 28 | high-rise | 74 | 22% | 1000 de La Gauchetière, 209 m |
| Phoenix (US) | 7 | 4 | 0 | 0.90 | 0 | low-rise | 34 | 5% | Chase Tower, 154 m |
| Sydney (AU) | 7 | 6 | 10 | 0.50 | 9 | mixed | 63 | 14% | Sydney Tower Eye, 309 m |
| Tbilisi (GE) | 7 | 6 | -5 | 0.41 | -2 | low-rise | 32 | 0% | Tbilisi TV Broadcasting Tower, 274 m |
| Doha (QA) | 6 | 3 | 0 | 0.00 | -22 | mixed | 50 | 33% | Aspire Tower, 301 m |
| Ottawa (CA) | 6 | 6 | -32 | 0.84 | -33 | low-rise | 57 | 0% | Centre Block, Parliament of Canada, 98 m |
| Vancouver (CA) | 6 | 6 | 41 | 0.63 | 44 | mixed | 97 | 12% | Harbour Centre, 177 m |
| Baku (AZ) | 5 | 2 | -29 | 0.20 | -28 | mixed | 52 | 25% | Baku TV Tower, 310 m |
| Quito (EC) | 5 | 1 | 0 | 0.00 | 38 | mixed | 79 | 0% | Basílica del Voto Nacional, 79 m |
| St. Louis (US) | 5 | 3 | 16 | 0.76 | 16 | mixed | 54 | 8% | Gateway Arch, 192 m |
| Yerevan (AM) | 5 | 5 | 7 | 0.12 | 17 | low-rise | 40 | 0% | The Cascade, 69 m |
| Calgary (CA) | 4 | 4 | 0 | 0.00 | 15 | mixed | 140 | 50% | Brookfield Place, 247 m |
| Prague (CZ) | 4 | 4 | -8 | 0.37 | -12 | low-rise | 56 | 0% | Žižkov Television Tower, 216 m |
| Rome (IT) | 4 | 4 | 0 | 0.00 | 13 | low-rise (spec) | 44 | 0% | Colosseum, 48 m |
| Shanghai (CN) | 4 | 4 | 0 | 0.00 | -5 | mixed | 492 | 100% | Shanghai Tower, 632 m |
| Abu Dhabi (AE) | 3 | 0 | 0 | 0.00 | 0 | mixed | 306 | 100% | Sheikh Zayed Grand Mosque, 107 m |
| Auckland (NZ) | 3 | 3 | 0 | 0.00 | 16 | low-rise | 33 | 0% | Sky Tower, 328 m |
| Bangkok (TH) | 3 | 3 | 0 | 0.00 | -8 | low-rise | 56 | 0% | Wat Arun, 81 m |
| Guangzhou (CN) | 3 | 3 | 0 | 0.00 | 1 | mixed | 439 | 100% | Guangzhou CTF Finance Centre, 530 m |
| Hamburg (DE) | 3 | 3 | 0 | 0.00 | -41 | mixed | 109 | 0% | Heinrich-Hertz-Turm, 276 m |
| Kuala Lumpur (MY) | 3 | 3 | 0 | 0.00 | -27 | mixed | 454 | 100% | Merdeka 118, 679 m |
| Melbourne (AU) | 3 | 3 | -19 | 0.50 | -15 | mixed | 73 | 17% | St Paul's Cathedral, 95 m |
| Samarkand (UZ) | 3 | 3 | 0 | 0.00 | 0 | low-rise | 32 | 0% | Ulugh Beg Madrasa, 33 m |
| Santiago de Cuba (CU) | 3 | 1 | 0 | 0.00 | 3 | low-rise | 40 | 0% | Castillo de San Pedro de la Roca (El Morro), 43 m |
| Vatican City (VA) | 3 | 3 | 0 | 0.00 | -5 | low-rise | 55 | 0% | St. Peter's Basilica, 137 m |
| Venice (IT) | 3 | 3 | 0 | 0.00 | -17 | low-rise | 41 | 0% | St Mark's Campanile, 99 m |
| Alexandria (EG) | 2 | 2 | 0 | 0.00 | -13 | low-rise | 28 | 0% | Bibliotheca Alexandrina, 34 m |
| Algiers (DZ) | 2 | 1 | 0 | 0.00 | 0 | mixed | 115 | 0% | Djamaa el Djazaïr, 265 m |
| Amman (JO) | 2 | 2 | 0 | 0.00 | 0 | low-rise | 46 | 0% | King Abdullah I Mosque, 46 m |
| Athens (GR) | 2 | 2 | 0 | 0.00 | -31 | low-rise (spec) | 37 | 0% | Acropolis of Athens, 53 m |
| Beijing (CN) | 2 | 1 | 0 | 0.00 | 0 | mixed | 528 | 100% | CITIC Tower (China Zun), 528 m |
| Brasília (BR) | 2 | 2 | 0 | 0.00 | 18 | mixed | 72 | 0% | National Congress of Brazil, 104 m |
| Buenos Aires (AR) | 2 | 1 | 0 | 0.00 | -27 | low-rise | 45 | 0% | La Bombonera, 45 m |
| Canberra (AU) | 2 | 2 | 0 | 0.00 | 37 | mixed | 107 | 0% | Parliament House, 107 m |
| Florence (IT) | 2 | 2 | 0 | 0.00 | 1 | mixed | 114 | 0% | Florence Cathedral, 114 m |
| Halifax (CA) | 2 | 2 | 0 | 0.00 | -21 | low-rise | 30 | 0% | Halifax Central Library, 30 m |
| Johannesburg (ZA) | 2 | 1 | 0 | 0.00 | 0 | mixed | 177 | 100% | Hillbrow Tower, 269 m |
| Manama (BH) | 2 | 2 | 0 | 0.00 | -27 | mixed | 155 | 50% | Bahrain World Trade Center, 240 m |
| Marseille (FR) | 2 | 1 | 0 | 0.00 | 0 | mixed | 60 | 0% | Notre-Dame de la Garde, 60 m |
| Mecca (SA) | 2 | 2 | 0 | 0.00 | 0 | mixed | 368 | 50% | Abraj Al Bait (Makkah Royal Clock Tower), 601 m |
| Portland (US) | 2 | 2 | 22 | 0.40 | 24 | mixed | 46 | 18% | Oregon Museum of Science and Industry, 45 m |
| Pyongyang (KP) | 2 | 2 | 0 | 0.00 | 0 | mixed | 196 | 50% | Ryugyong Hotel, 330 m |
| Rabat (MA) | 2 | 2 | 0 | 0.00 | -24 | low-rise | 39 | 0% | Hassan Tower, 45 m |
| Rio de Janeiro (BR) | 2 | 1 | 0 | 0.00 | 31 | low-rise | 40 | 0% | Maracanã, 40 m |
| Saint Petersburg (RU) | 2 | 0 | 0 | 0.00 | 0 | mixed | 285 | 50% | Lakhta Center, 462 m |
| Singapore (SG) | 2 | 0 | 0 | 0.00 | 0 | mixed | 29 | 14% | Marina Bay Sands, 204 m |
| Vienna (AT) | 2 | 2 | 0 | 0.00 | 28 | mixed | 83 | 0% | St. Stephen's Cathedral, 136 m |
| Wellington (NZ) | 2 | 2 | 0 | 0.00 | 3 | low-rise | 42 | 0% | The Beehive, 59 m |
| Winnipeg (CA) | 2 | 2 | 0 | 0.00 | -19 | mixed | 88 | 0% | Canadian Museum for Human Rights, 100 m |
| Wuhan (CN) | 2 | 1 | 0 | 0.00 | 0 | mixed | 476 | 100% | Wuhan Greenland Center, 476 m |

## Single-landmark cities

| City | Landmark | Position | Height m |
|---|---|---|---|
| Abuja (NG) | Abuja National Mosque (only model there) | edge 10 km | 95 |
| Accra (GH) | Independence Arch | edge 6 km | 21 |
| Astana (KZ) | Bayterek | core | 105 |
| Bilbao (ES) | Guggenheim Museum Bilbao | core | 67 |
| Brisbane (AU) | Brisbane City Hall | core | 90 |
| Brussels (BE) | Atomium | core | 105 |
| Bucharest (RO) | Palace of the Parliament | core | 99 |
| Budapest (HU) | Hungarian Parliament Building | core | 135 |
| Busan (KR) | Haeundae LCT The Sharp | edge 9 km | 411 |
| Casablanca (MA) | Hassan II Mosque | core | 219 |
| Chongqing (CN) | International Land-Sea Center | core | 458 |
| Christchurch (NZ) | Transitional Cathedral (Cardboard Cathedral) | core | 22 |
| Cologne (DE) | Cologne Cathedral | core | 157 |
| Dakar (SN) | African Renaissance Monument | core | 51 |
| Dublin (IE) | Croke Park | core | 47 |
| Durban (ZA) | Moses Mabhida Stadium | core | 109 |
| Edinburgh (GB) | Edinburgh Castle | core | 58 |
| Edmonton (CA) | Muttart Conservatory | core | 27 |
| Haifa (IL) | Shrine of the Báb | core | 45 |
| Helsinki (FI) | Helsinki Cathedral | core | 67 |
| Hiroshima (JP) | Atomic Bomb Dome | core | 25 |
| Ho Chi Minh City (VN) | Landmark 81 | edge 10 km | 461 |
| Isfahan (IR) | Shah Mosque (Imam Mosque) | core | 57 |
| Islamabad (PK) | Faisal Mosque | core | 90 |
| Jeddah (SA) | Al-Rahma Mosque | edge 14 km | 36 |
| Jerusalem (IL) | Dome of the Rock and Western Wall | core | 43 |
| Kigali (RW) | Kigali Convention Centre (only model there) | core | 47 |
| Kuwait City (KW) | Al Hamra Tower | core | 413 |
| Kyoto (JP) | Kinkaku-ji (Golden Pavilion) (only model there) | core | 13 |
| Lahore (PK) | Badshahi Mosque | core | 61 |
| Lisbon (PT) | Estádio da Luz | core | 46 |
| Liverpool (GB) | Anfield | core | 55 |
| Manchester (GB) | Old Trafford | core | 52 |
| Marrakesh (MA) | Koutoubia Mosque | core | 77 |
| Medina (SA) | Al-Masjid an-Nabawi (Prophet's Mosque) | core | 104 |
| Milan (IT) | Stadio Giuseppe Meazza (San Siro) | core | 78 |
| Monaco (MC) | Monte Carlo Casino | core | 45 |
| Montevideo (UY) | Estadio Centenario | core | 100 |
| Muscat (OM) | Al Alam Palace | edge 22 km | 42 |
| Nairobi (KE) | Kenyatta International Convention Centre (only model there) | core | 105 |
| Nanjing (CN) | Zifeng Tower | core | 450 |
| Oslo (NO) | Oslo Opera House | core | 37 |
| Perth (AU) | The Bell Tower | core | 82 |
| Pretoria (ZA) | Voortrekker Monument | core | 48 |
| Quebec City (CA) | Notre-Dame de Québec Basilica-Cathedral | core | 58 |
| Regina (CA) | Saskatchewan Legislative Building (only model there) | core | 53 |
| Reykjavik (IS) | Hallgrímskirkja (only model there) | core | 74 |
| Riyadh (SA) | Masmak Fortress | edge 10 km | 18 |
| Seville (ES) | Seville Cathedral and the Giralda | core | 95 |
| Siem Reap (KH) | Angkor Wat | core | 68 |
| St. John's (CA) | Cabot Tower | core | 24 |
| Stockholm (SE) | Stockholm City Hall (only model there) | core | 106 |
| Strasbourg (FR) | Strasbourg Cathedral | core | 142 |
| Tehran (IR) | Azadi Tower | core | 45 |
| Turin (IT) | Allianz Stadium | core | 92 |
| Valencia (ES) | Mestalla | core | 48 |
| Warsaw (PL) | PGE Narodowy | core | 100 |
| Windhoek (NA) | Christuskirche (only model there) | core | 42 |
| Yamoussoukro (CI) | Basilica of Our Lady of Peace | core | 158 |
| Yangon (MM) | Shwedagon Pagoda (only model there) | edge 9 km | 99 |

## Standalone regional landmarks (no city blocks)

| Landmark | Nearest game city | km |
|---|---|---|
| Ad Deir (The Monastery) | Eilat (IL) | 98 |
| Al-Khazneh (The Treasury) | Eilat (IL) | 97 |
| Alhambra | Málaga (ES) | 90 |
| Amphitheatre of El Jem | Sfax (TN) | 62 |
| Bete Giyorgis (Church of Saint George) | Mek'ele (ET) | 169 |
| Bishop's Palace | Houston (US) | 76 |
| Borobudur | Surabaya (ID) | 285 |
| Bran Castle | Bucharest (RO) | 134 |
| Cape Point Old Lighthouse | Cape Town (ZA) | 48 |
| Changsha IFS Tower T1 | Wuhan (CN) | 295 |
| Château de Chambord | Paris (FR) | 151 |
| Château de Gordes | Marseille (FR) | 70 |
| El Castillo (Temple of Kukulcán) | Mérida (MX) | 114 |
| Fallingwater | Pittsburgh (US) | 74 |
| Grand Canyon Skywalk | Las Vegas (US) | 120 |
| Great Mosque of Djenné | Mopti (ML) | 75 |
| Guangxi China Resources Tower | Haiphong (VN) | 281 |
| Himeji Castle | Osaka (JP) | 75 |
| Iconic Tower | Cairo (EG) | 44 |
| Leaning Tower of Pisa | Florence (IT) | 69 |
| Memphis Pyramid | Nashville (US) | 314 |
| Millau Viaduct | Toulouse (FR) | 138 |
| Minying International Trade Center T2 | Guangzhou (CN) | 52 |
| Mont-Saint-Michel Abbey | Nantes (FR) | 157 |
| Mosque–Cathedral of Córdoba | Seville (ES) | 119 |
| Museum of Glass | Seattle (US) | 41 |
| Neuschwanstein Castle | Innsbruck (AT) | 58 |
| Ohio Statehouse | Pittsburgh (US) | 260 |
| Ostseestadion | Hamburg (DE) | 151 |
| Pont du Gard | Marseille (FR) | 99 |
| Pyramid of the Sun | Mexico City (MX) | 42 |
| Qasr al-Farid | Tabuk (SA) | 224 |
| Saint-Malo Cathedral | Nantes (FR) | 163 |
| Signal Iduna Park | Cologne (DE) | 70 |
| Stonehenge | Bristol (GB) | 61 |
| Suzhou International Finance Square | Shanghai (CN) | 73 |
| Taipei 101 | Xiamen (CN) | 356 |
| Taj Mahal | New Delhi (IN) | 179 |
| Tianjin CTF Finance Centre | Tianjin (CN) | 46 |
| Église Saint-Firmin, Gordes | Marseille (FR) | 70 |

## Satellite landmarks in the picks (6 to 35 km out, true offset, no dense blocks)

| City | Landmarks |
|---|---|
| Abu Dhabi (AE) | Qasr Al Watan (7 km), Louvre Abu Dhabi (9 km), Sheikh Zayed Grand Mosque (11 km) |
| Abuja (NG) | Abuja National Mosque (10 km) |
| Accra (GH) | Independence Arch (6 km) |
| Algiers (DZ) | Djamaa el Djazaïr (8 km) |
| Amsterdam (NL) | Johan Cruijff ArenA (6 km) |
| Atlanta (US) | Cathedral of Christ the King (9 km), Cathedral of St. Philip (9 km), Swan House (10 km) |
| Baku (AZ) | Flame Towers (6 km), Baku TV Tower (7 km), Bibi-Heybat Mosque (12 km) |
| Barcelona (ES) | Torre de Collserola (6 km), Temple Expiatori del Sagrat Cor (6 km) |
| Beijing (CN) | Beijing National Stadium (Bird's Nest) (10 km) |
| Berlin (DE) | Schloss Charlottenburg (7 km), Funkturm Berlin (9 km), Olympiastadion Berlin (11 km) |
| Boston (US) | Gillette Stadium (34 km) |
| Buenos Aires (AR) | Estadio Mâs Monumental (9 km) |
| Busan (KR) | Haeundae LCT The Sharp (9 km) |
| Cairo (EG) | Great Pyramid of Giza (12 km), Great Sphinx of Giza (12 km), Grand Egyptian Museum (13 km), Pyramid of Khafre (13 km), Pyramid of Menkaure (13 km) |
| Chicago (US) | Museum of Science and Industry (10 km) |
| Denver (US) | Red Rocks Amphitheatre (20 km) |
| Detroit (US) | Gordie Howe International Bridge (6 km), Cathedral of the Most Blessed Sacrament (7 km), Henry Ford Museum of American Innovation (15 km) |
| Doha (QA) | Khalifa International Stadium (9 km), Aspire Tower (9 km), Lusail Stadium (16 km) |
| Dubai (AE) | Burj Al Arab (11 km), Atlantis The Royal (16 km), 23 Marina (18 km), Marina 101 (18 km), Princess Tower (18 km) |
| Havana (CU) | Embassy of Russia (7 km) |
| Ho Chi Minh City (VN) | Landmark 81 (10 km) |
| Hong Kong (CN) | KK100 (26 km), Ping An Finance Centre (27 km), Citymark Centre (28 km), China Merchants Bank Global Headquarters (31 km), China Resources Tower (32 km) |
| Honolulu (US) | Diamond Head Lighthouse (8 km), USS Arizona Memorial (11 km), Byodo-In Temple (14 km), Makapuʻu Point Lighthouse (22 km) |
| Houston (US) | Williams Tower (9 km), San Jacinto Monument (28 km), Independence Plaza (35 km) |
| Istanbul (TR) | 15 July Martyrs Bridge (6 km), Beylerbeyi Palace (6 km), Çamlıca Tower (7 km), Büyük Çamlıca Mosque (8 km), Istanbul Sapphire (9 km), Rumeli Hisarı (11 km), Fatih Sultan Mehmet Bridge (12 km), Atatürk Olympic Stadium (19 km) |
| Jeddah (SA) | Al-Rahma Mosque (14 km) |
| Johannesburg (ZA) | FNB Stadium (7 km) |
| Kansas City (US) | Nelson-Atkins Museum of Art (6 km), GEHA Field at Arrowhead Stadium (10 km), Kauffman Stadium (10 km) |
| Las Vegas (US) | Bellagio (7 km), The Cosmopolitan of Las Vegas (7 km), Vdara Hotel & Spa (8 km), Aria Resort & Casino (8 km), New York-New York (8 km), Mandalay Bay (9 km) |
| London (GB) | One Canada Square (8 km), London Stadium (8 km), ArcelorMittal Orbit (9 km), Old Royal Naval College (9 km), Tottenham Hotspur Stadium (12 km), Wembley Stadium (12 km) |
| Los Angeles (US) | Academy Museum of Motion Pictures (11 km), Hollywood Sign (12 km), Century Plaza Towers (16 km), Powell Library (18 km), Fowler Museum (18 km) |
| Madrid (ES) | Torre Moeve (7 km), Torre PwC (7 km), Torre de Cristal (7 km), Torre Emperador Castellana (7 km) |
| Marseille (FR) | Fontaine de la Rotonde (26 km) |
| Mexico City (MX) | World Trade Center Mexico City (6 km), Fuente de Petróleos (7 km), Museo Jumex (7 km), Museo Soumaya (8 km), Torre Mítikah (9 km), Biblioteca Central UNAM (12 km), Estadio Olímpico Universitario (13 km), Torre Arcos Bosques I (13 km) |
| Miami (US) | Holocaust Memorial Miami Beach (7 km), Coral Gables City Hall (7 km), The Bass (7 km), Cape Florida Light (11 km), Porsche Design Tower (22 km) |
| Minneapolis (US) | James J. Hill House (13 km), Minnesota State Capitol (13 km), Landmark Center (14 km), Wells Fargo Place (14 km) |
| Montreal (CA) | Olympic Stadium (Stade olympique) (6 km) |
| Munich (DE) | Schloss Nymphenburg (6 km), Allianz Arena (10 km) |
| Muscat (OM) | Al Alam Palace (22 km) |
| Nashville (US) | Cheekwood (12 km) |
| New York City (US) | 550 Madison Avenue (6 km), 432 Park Avenue (6 km), Steinway Tower (6 km), Hearst Tower (6 km), One57 (6 km), Central Park Tower (6 km), William Tecumseh Sherman Monument (6 km), Deutsche Bank Center (6 km), Columbus Monument (6 km), One Court Square (6 km), Lefferts Historic House (6 km), USS Maine National Monument (6 km), Peristyle (Grecian Shelter) (7 km), Belvedere Castle (8 km), The Metropolitan Museum of Art (8 km), Basilica of Our Lady of Perpetual Help (8 km), Guggenheim Museum (9 km), Gracie Mansion (9 km), Firemen's Memorial (10 km), Low Memorial Library (Columbia University) (11 km), Verrazzano-Narrows Bridge (12 km), Queens Museum (14 km), Unisphere (14 km), Coney Island Light (15 km), Coney Island–Stillwell Avenue station (15 km), Coney Island USA (15 km), George Washington Bridge (16 km) |
| Osaka (JP) | Kaiyukan (8 km), Sakishima Cosmo Tower (10 km), Hanshin Koshien Stadium (13 km), Tōdai-ji Daibutsuden (Great Buddha Hall) (31 km) |
| Paris (FR) | Parc des Princes (7 km), Stade de France (8 km), Court Philippe-Chatrier (8 km), Royal Chapel of Versailles (18 km), Palace of Versailles (18 km) |
| Philadelphia (US) | Walt Whitman Bridge (6 km) |
| Phoenix (US) | Hunt's Tomb (12 km), Mountain America Stadium (13 km), Mesa Arizona Temple (24 km) |
| Quito (EC) | Metropolitan Cathedral of Quito (7 km), Iglesia de la Compañía de Jesús (7 km), Church and Monastery of San Francisco (7 km), Virgen de El Panecillo (8 km) |
| Rio de Janeiro (BR) | Christ the Redeemer (6 km) |
| Riyadh (SA) | Masmak Fortress (10 km) |
| Saint Petersburg (RU) | Krestovsky Stadium (Gazprom Arena) (8 km), Lakhta Center (11 km) |
| Salt Lake City (US) | This Is the Place Monument (6 km) |
| San Diego (US) | Mission Basilica San Diego de Alcalá (9 km), Old Point Loma Lighthouse (9 km), San Diego California Temple (17 km), Geisel Library (19 km) |
| San Francisco (US) | Bay Bridge eastern span tower (7 km), Golden Gate Bridge (7 km) |
| Santiago de Cuba (CU) | Castillo de San Pedro de la Roca (El Morro) (7 km), Basílica del Cobre (13 km) |
| Seoul (KR) | National Assembly Proceeding Hall (7 km), Seoul World Cup Stadium (7 km), FKI Tower (7 km), Trade Tower (10 km), Seoul Olympic Stadium (10 km), Gocheok Sky Dome (12 km), Lotte World Tower (13 km), World Peace Gate (13 km) |
| Singapore (SG) | National Stadium, Singapore (8 km), Marina Bay Sands (9 km) |
| St. Louis (US) | Missouri History Museum (8 km), Saint Louis Art Museum (8 km) |
| Sydney (AU) | Accor Stadium (14 km) |
| São Paulo (BR) | MorumBIS (10 km), Neo Química Arena (16 km) |
| Tbilisi (GE) | Chronicle of Georgia (6 km) |
| Tokyo (JP) | The National Art Center, Tokyo (7 km), Akasaka Palace (7 km), Roppongi Hills Mori Tower (7 km), Tokyo Midtown Tower (7 km), Azabudai Hills Mori JP Tower (8 km), Sunshine 60 (9 km), National Diet Building (9 km), Tokyo Tower (9 km), Toranomon Hills Mori Tower (9 km), Zōjō-ji Daiden (9 km), Fushimi-yagura (9 km), Rainbow Bridge (11 km), National Museum of Western Art (12 km), Tokyo National Museum, Honkan (12 km), Edo-Tokyo Museum (13 km), Sensō-ji (14 km), Tokyo Skytree (15 km) |
| Wuhan (CN) | Wuhan Center (7 km) |
| Yangon (MM) | Shwedagon Pagoda (9 km) |
