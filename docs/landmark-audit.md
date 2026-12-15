# Landmark audit (nothing baked yet)

Source: github.com/alexwohlbruck/landmarks (CC0 models; placements (c) OpenStreetMap contributors, ODbL). Regenerate with `scripts/audit-landmarks.py`.

| | count |
|---|---|
| Catalog placements read | 3114 |
| Picked, including the baseline keeps | 1081 |
| Game cities with one picked landmark | 59 |
| Game cities with several | 95 |
| Standalone, over 35 km from any game city | 42 |
| Game cities with none | 589 of 743 |
| Left out: buildings in towns the game does not have | 114 |
| Baseline models not in the catalog, kept as they are | 23 of 57 |

**Filter:** drop airports, rides, signs, theme parks, Las Vegas replicas and generic types; keep anything with a Wikidata id that is a monument, tower, religious, civic, heritage, museum, library, station or stadium building, or 150 m and taller. A city's only catalog model is kept whatever it is (9 added that way).

**Baseline kept from the old set** (the catalog has no model): Arc de Triomphe, Château de Gordes, Elizabeth Tower (Big Ben), Fontaine de la Rotonde, Gare Saint-Lazare, Grand Palais, July Column, Louvre Pyramid, Luxor Obelisk, Millau Viaduct, Notre-Dame de Paris, Notre-Dame de la Garde, Oriental Pearl Tower, Panthéon, Petit Palais, Pont du Gard, Royal Chapel of Versailles, Sacré-Cœur, Saint Basil's Cathedral, Saint-Malo Cathedral, Sainte-Chapelle, Stonehenge, Église Saint-Firmin, Gordes.

## Cities with several landmarks

Yaw is the street-grid angle in degrees from north-aligned, measured from the walls of the catalog models turned by their bearing; *agreement* runs 0 to 1. Below 0.35, or with fewer than four models to measure (shown as 0, 0.00), there is no usable grid and yaw is 0. The bearing-only figure is shown for comparison.

| City | Picked | In core | Yaw | Agreement | Bearing only | Skyline | Median building m | 150 m+ | Tallest pick |
|---|---|---|---|---|---|---|---|---|---|
| New York City (US) | 69 | 30 | 26 | 0.40 | 28 | high-rise | 48 | 30% | One World Trade Center, 541 m |
| Istanbul (TR) | 38 | 28 | 43 | 0.35 | 44 | low-rise | 42 | 0% | Çamlıca Tower, 369 m |
| London (GB) | 35 | 27 | -4 | 0.28 | -6 | low-rise (spec) | 69 | 21% | The Shard, 310 m |
| Moscow (RU) | 33 | 32 | -14 | 0.14 | -13 | low-rise | 30 | 0% | Trinity Tower, 81 m |
| Mexico City (MX) | 31 | 19 | 8 | 0.50 | 8 | high-rise | 40 | 24% | Torre Mítikah, 267 m |
| Boston (US) | 24 | 22 | -7 | 0.05 | -20 | high-rise | 53 | 23% | Prudential Tower, 270 m |
| Barcelona (ES) | 23 | 21 | -42 | 0.37 | -43 | mixed | 50 | 18% | Torre de Collserola, 288 m |
| Honolulu (US) | 23 | 16 | -33 | 0.63 | -34 | low-rise | 26 | 2% | Aloha Tower, 67 m |
| Chicago (US) | 22 | 21 | -1 | 0.79 | -1 | high-rise | 148 | 49% | Willis Tower, 527 m |
| Houston (US) | 22 | 18 | 32 | 0.51 | 34 | high-rise | 40 | 25% | Wells Fargo Plaza, 303 m |
| Pittsburgh (US) | 22 | 22 | 34 | 0.12 | 33 | high-rise | 70 | 22% | U.S. Steel Tower, 256 m |
| São Paulo (BR) | 22 | 18 | 35 | 0.25 | 32 | mixed | 40 | 12% | Edifício Itália, 184 m |
| Tokyo (JP) | 21 | 4 | -8 | 0.56 | -8 | high-rise | 204 | 60% | Tokyo Skytree, 634 m |
| Amsterdam (NL) | 20 | 19 | -16 | 0.17 | -8 | low-rise | 38 | 0% | Rembrandttoren, 150 m |
| Berlin (DE) | 20 | 16 | -13 | 0.22 | -22 | low-rise | 45 | 0% | Berliner Fernsehturm, 368 m |
| Philadelphia (US) | 20 | 19 | 10 | 0.73 | 10 | high-rise | 56 | 26% | Comcast Center, 297 m |
| Seoul (KR) | 19 | 11 | 1 | 0.40 | 2 | low-rise | 26 | 0% | Lotte World Tower, 554 m |
| Denver (US) | 17 | 16 | -4 | 0.18 | -43 | mixed | 43 | 15% | Republic Plaza, 218 m |
| Detroit (US) | 17 | 13 | -27 | 0.71 | -27 | mixed | 68 | 16% | Renaissance Center, 228 m |
| Frankfurt (DE) | 17 | 17 | -7 | 0.20 | -2 | high-rise | 115 | 48% | Europaturm, 338 m |
| Havana (CU) | 17 | 16 | -13 | 0.10 | 2 | low-rise | 44 | 3% | Gran Torre K23, 154 m |
| Paris (FR) | 17 | 12 | 0 | 0.00 | 44 | low-rise (spec) | 50 | 8% | Eiffel Tower, 330 m |
| Dallas (US) | 16 | 16 | -21 | 0.35 | -22 | high-rise | 54 | 28% | Bank of America Plaza, 281 m |
| Dubai (AE) | 16 | 11 | 38 | 0.26 | 29 | high-rise | 296 | 64% | Burj Khalifa, 828 m |
| Las Vegas (US) | 16 | 5 | 29 | 0.71 | 26 | high-rise | 48 | 30% | The STRAT Tower, 350 m |
| Miami (US) | 16 | 10 | -3 | 0.37 | -6 | high-rise | 71 | 30% | Panorama Tower, 258 m |
| Minneapolis (US) | 16 | 12 | 26 | 0.38 | 33 | high-rise | 74 | 27% | Capella Tower, 237 m |
| Munich (DE) | 15 | 13 | 20 | 0.50 | 21 | mixed | 68 | 0% | Frauenkirche, 99 m |
| Nashville (US) | 15 | 14 | -28 | 0.66 | -28 | low-rise | 42 | 5% | AT&T Building, 197 m |
| Atlanta (US) | 14 | 10 | 2 | 0.22 | 42 | high-rise | 70 | 28% | Bank of America Plaza, 313 m |
| Kansas City (US) | 13 | 10 | 0 | 0.78 | -1 | mixed | 71 | 11% | One Kansas City Place, 190 m |
| New Orleans (US) | 13 | 13 | 33 | 0.48 | 34 | mixed | 31 | 10% | Hancock Whitney Center, 212 m |
| San Francisco (US) | 13 | 10 | -23 | 0.24 | -24 | high-rise | 54 | 22% | Salesforce Tower, 327 m |
| Washington D.C. (US) | 12 | 12 | 0 | 0.72 | 0 | low-rise | 39 | 0% | Washington Monument, 169 m |
| Cairo (EG) | 10 | 5 | 35 | 0.35 | 33 | mixed | 67 | 0% | Cairo Tower, 187 m |
| Los Angeles (US) | 10 | 5 | 34 | 0.58 | 36 | high-rise | 77 | 30% | Wilshire Grand Center, 335 m |
| Osaka (JP) | 10 | 5 | -1 | 0.68 | 0 | mixed | 47 | 8% | Abeno Harukas, 300 m |
| Salt Lake City (US) | 10 | 8 | 0 | 0.84 | -22 | low-rise | 34 | 0% | Utah State Capitol, 78 m |
| Cape Town (ZA) | 9 | 9 | 43 | 0.54 | 38 | low-rise | 29 | 0% | Zeitz MOCAA, 57 m |
| Madrid (ES) | 9 | 5 | 0 | 0.60 | -3 | mixed | 65 | 0% | Torre de Cristal, 249 m |
| San Diego (US) | 9 | 5 | 2 | 0.46 | 34 | mixed | 62 | 10% | One America Plaza, 152 m |
| Toronto (CA) | 9 | 9 | -18 | 0.72 | -17 | high-rise | 73 | 21% | CN Tower, 553 m |
| Seattle (US) | 8 | 8 | -19 | 0.45 | -30 | high-rise | 77 | 29% | Columbia Center, 286 m |
| Hong Kong (CN) | 7 | 2 | 0 | 0.00 | 37 | mixed | 448 | 100% | Ping An Finance Centre, 599 m |
| Montreal (CA) | 7 | 6 | 25 | 0.57 | 28 | high-rise | 74 | 22% | 1000 de La Gauchetière, 209 m |
| Phoenix (US) | 7 | 4 | 0 | 0.90 | 0 | low-rise | 34 | 5% | Chase Tower, 154 m |
| Sydney (AU) | 7 | 6 | 10 | 0.50 | 9 | mixed | 63 | 14% | Sydney Tower Eye, 309 m |
| Tbilisi (GE) | 7 | 6 | -5 | 0.41 | -2 | low-rise | 32 | 0% | Tbilisi TV Broadcasting Tower, 274 m |
| Doha (QA) | 6 | 3 | 0 | 0.00 | -22 | mixed | 50 | 33% | Aspire Tower, 301 m |
| Ottawa (CA) | 6 | 6 | -32 | 0.84 | -33 | low-rise | 57 | 0% | Centre Block, Parliament of Canada, 98 m |
| Vancouver (CA) | 6 | 6 | 41 | 0.63 | 44 | mixed | 97 | 12% | Harbour Centre, 177 m |
| Baku (AZ) | 5 | 1 | 0 | 0.00 | -28 | mixed | 58 | 33% | Baku TV Tower, 310 m |
| Quito (EC) | 5 | 0 | 36 | 0.90 | 33 | low-rise | 39 | 0% | Basílica del Voto Nacional, 79 m |
| St. Louis (US) | 5 | 3 | 16 | 0.76 | 16 | mixed | 55 | 9% | Gateway Arch, 192 m |
| Yerevan (AM) | 5 | 5 | 7 | 0.12 | 17 | low-rise | 40 | 0% | The Cascade, 69 m |
| Calgary (CA) | 4 | 4 | 0 | 0.00 | 15 | mixed | 140 | 50% | Brookfield Place, 247 m |
| Prague (CZ) | 4 | 4 | -8 | 0.37 | -12 | low-rise | 56 | 0% | Žižkov Television Tower, 216 m |
| Rome (IT) | 4 | 4 | 0 | 0.00 | 13 | low-rise (spec) | 44 | 0% | Colosseum, 48 m |
| Shanghai (CN) | 4 | 4 | 0 | 0.00 | -5 | mixed | 492 | 100% | Shanghai Tower, 632 m |
| Abu Dhabi (AE) | 3 | 0 | -20 | 0.60 | -16 | high-rise | 114 | 33% | Sheikh Zayed Grand Mosque, 107 m |
| Auckland (NZ) | 3 | 3 | 0 | 0.00 | 16 | low-rise | 33 | 0% | Sky Tower, 328 m |
| Bangkok (TH) | 3 | 3 | 0 | 0.00 | -8 | low-rise | 56 | 0% | Wat Arun, 81 m |
| Guangzhou (CN) | 3 | 0 | 0 | 0.00 | 1 | mixed | 439 | 100% | Guangzhou CTF Finance Centre, 530 m |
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
| Jerusalem (IL) | 2 | 2 | 0 | 0.00 | 0 | low-rise | 43 | 0% | Dome of the Rock and Western Wall, 43 m |
| Johannesburg (ZA) | 2 | 1 | 0 | 0.00 | 0 | mixed | 177 | 100% | Hillbrow Tower, 269 m |
| Manama (BH) | 2 | 2 | 0 | 0.00 | -27 | mixed | 155 | 50% | Bahrain World Trade Center, 240 m |
| Marseille (FR) | 2 | 1 | 0 | 0.00 | 0 | mixed | 60 | 0% | Notre-Dame de la Garde, 60 m |
| Mecca (SA) | 2 | 1 | 0 | 0.00 | 0 | mixed | 601 | 100% | Abraj Al Bait (Makkah Royal Clock Tower), 601 m |
| Portland (US) | 2 | 2 | 22 | 0.40 | 24 | mixed | 46 | 18% | Oregon Museum of Science and Industry, 45 m |
| Pyongyang (KP) | 2 | 2 | 0 | 0.00 | 0 | mixed | 196 | 50% | Ryugyong Hotel, 330 m |
| Rabat (MA) | 2 | 2 | 0 | 0.00 | -24 | low-rise | 39 | 0% | Hassan Tower, 45 m |
| Rio de Janeiro (BR) | 2 | 0 | 0 | 0.00 | 12 | low-rise | 40 | 0% | Maracanã, 40 m |
| Saint Petersburg (RU) | 2 | 0 | 0 | 0.00 | 6 | mixed | 285 | 50% | Lakhta Center, 462 m |
| Singapore (SG) | 2 | 0 | 23 | 0.85 | 28 | mixed | 29 | 14% | Marina Bay Sands, 204 m |
| Vienna (AT) | 2 | 1 | 0 | 0.00 | 35 | mixed | 136 | 0% | St. Stephen's Cathedral, 136 m |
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
| Brussels (BE) | Atomium | edge 5 km | 105 |
| Bucharest (RO) | Palace of the Parliament | core | 99 |
| Budapest (HU) | Hungarian Parliament Building | core | 135 |
| Busan (KR) | Haeundae LCT The Sharp | edge 9 km | 411 |
| Casablanca (MA) | Hassan II Mosque | edge 6 km | 219 |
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
| Islamabad (PK) | Faisal Mosque | edge 5 km | 90 |
| Jeddah (SA) | Al-Rahma Mosque | edge 14 km | 36 |
| Kigali (RW) | Kigali Convention Centre (only model there) | core | 47 |
| Kuwait City (KW) | Al Hamra Tower | core | 413 |
| Kyoto (JP) | Kinkaku-ji (Golden Pavilion) (only model there) | core | 13 |
| Lahore (PK) | Badshahi Mosque | edge 5 km | 61 |
| Lisbon (PT) | Estádio da Luz | edge 5 km | 46 |
| Liverpool (GB) | Anfield | core | 55 |
| Manchester (GB) | Old Trafford | core | 52 |
| Marrakesh (MA) | Koutoubia Mosque | core | 77 |
| Medina (SA) | Al-Masjid an-Nabawi (Prophet's Mosque) | core | 104 |
| Milan (IT) | Stadio Giuseppe Meazza (San Siro) | edge 5 km | 78 |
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
| Siem Reap (KH) | Angkor Wat | edge 6 km | 68 |
| St. John's (CA) | Cabot Tower | core | 24 |
| Stockholm (SE) | Stockholm City Hall (only model there) | core | 106 |
| Strasbourg (FR) | Strasbourg Cathedral | core | 142 |
| Tehran (IR) | Azadi Tower | core | 45 |
| Turin (IT) | Allianz Stadium | edge 6 km | 92 |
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
| McNay Art Museum | Houston (US) | 299 |
| Memphis Pyramid | Nashville (US) | 314 |
| Millau Viaduct | Toulouse (FR) | 138 |
| Minying International Trade Center T2 | Guangzhou (CN) | 52 |
| Mission Espada | Houston (US) | 301 |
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
| Atlanta (US) | Rhodes Hall (5 km), Cathedral of Christ the King (9 km), Cathedral of St. Philip (9 km), Swan House (10 km) |
| Baku (AZ) | Maiden Tower (5 km), Flame Towers (6 km), Baku TV Tower (7 km), Bibi-Heybat Mosque (12 km) |
| Barcelona (ES) | Torre de Collserola (6 km), Temple Expiatori del Sagrat Cor (6 km) |
| Beijing (CN) | Beijing National Stadium (Bird's Nest) (10 km) |
| Berlin (DE) | Kaiser-Wilhelm-Gedächtniskirche (5 km), Schloss Charlottenburg (7 km), Funkturm Berlin (9 km), Olympiastadion Berlin (11 km) |
| Boston (US) | John F. Kennedy Presidential Library and Museum (5 km), Gillette Stadium (34 km) |
| Brussels (BE) | Atomium (5 km) |
| Buenos Aires (AR) | Estadio Mâs Monumental (9 km) |
| Busan (KR) | Haeundae LCT The Sharp (9 km) |
| Cairo (EG) | Great Pyramid of Giza (12 km), Great Sphinx of Giza (12 km), Grand Egyptian Museum (13 km), Pyramid of Khafre (13 km), Pyramid of Menkaure (13 km) |
| Casablanca (MA) | Hassan II Mosque (6 km) |
| Chicago (US) | Museum of Science and Industry (10 km) |
| Denver (US) | Red Rocks Amphitheatre (20 km) |
| Detroit (US) | Belle Isle Aquarium (5 km), Gordie Howe International Bridge (6 km), Cathedral of the Most Blessed Sacrament (7 km), Henry Ford Museum of American Innovation (15 km) |
| Doha (QA) | Khalifa International Stadium (9 km), Aspire Tower (9 km), Lusail Stadium (16 km) |
| Dubai (AE) | Burj Al Arab (11 km), Atlantis The Royal (16 km), 23 Marina (18 km), Marina 101 (18 km), Princess Tower (18 km) |
| Guangzhou (CN) | Guangzhou International Finance Center (6 km), Guangzhou CTF Finance Centre (6 km), CITIC Plaza (6 km) |
| Havana (CU) | Embassy of Russia (7 km) |
| Ho Chi Minh City (VN) | Landmark 81 (10 km) |
| Hong Kong (CN) | KK100 (26 km), Ping An Finance Centre (27 km), Citymark Centre (28 km), China Merchants Bank Global Headquarters (31 km), China Resources Tower (32 km) |
| Honolulu (US) | Waikīkī Aquarium (6 km), Waikīkī Shell (6 km), Waikīkī War Memorial Natatorium (6 km), Diamond Head Lighthouse (8 km), USS Arizona Memorial (11 km), Byodo-In Temple (14 km), Makapuʻu Point Lighthouse (22 km) |
| Houston (US) | Pioneer Memorial (5 km), Williams Tower (9 km), San Jacinto Monument (28 km), Independence Plaza (35 km) |
| Islamabad (PK) | Faisal Mosque (5 km) |
| Istanbul (TR) | Çırağan Palace (5 km), Ortaköy Mosque (Büyük Mecidiye Mosque) (6 km), 15 July Martyrs Bridge (6 km), Beylerbeyi Palace (6 km), Çamlıca Tower (7 km), Büyük Çamlıca Mosque (8 km), Istanbul Sapphire (9 km), Rumeli Hisarı (11 km), Fatih Sultan Mehmet Bridge (12 km), Atatürk Olympic Stadium (19 km) |
| Jeddah (SA) | Al-Rahma Mosque (14 km) |
| Johannesburg (ZA) | FNB Stadium (7 km) |
| Kansas City (US) | Nelson-Atkins Museum of Art (6 km), GEHA Field at Arrowhead Stadium (10 km), Kauffman Stadium (10 km) |
| Lahore (PK) | Badshahi Mosque (5 km) |
| Las Vegas (US) | Encore Las Vegas (5 km), Wynn Las Vegas (5 km), Trump International Hotel Las Vegas (5 km), The Palazzo (6 km), The Venetian (6 km), Bellagio (7 km), The Cosmopolitan of Las Vegas (7 km), Vdara Hotel & Spa (8 km), Aria Resort & Casino (8 km), New York-New York (8 km), Mandalay Bay (9 km) |
| Lisbon (PT) | Estádio da Luz (5 km) |
| London (GB) | Stamford Bridge (5 km), Emirates Stadium (6 km), One Canada Square (8 km), London Stadium (8 km), ArcelorMittal Orbit (9 km), Old Royal Naval College (9 km), Tottenham Hotspur Stadium (12 km), Wembley Stadium (12 km) |
| Los Angeles (US) | Academy Museum of Motion Pictures (11 km), Hollywood Sign (12 km), Century Plaza Towers (16 km), Powell Library (18 km), Fowler Museum (18 km) |
| Madrid (ES) | Torre Moeve (7 km), Torre PwC (7 km), Torre de Cristal (7 km), Torre Emperador Castellana (7 km) |
| Marseille (FR) | Fontaine de la Rotonde (26 km) |
| Mecca (SA) | Masjid al-Haram (5 km) |
| Mexico City (MX) | Monumento a los Niños Héroes (5 km), Chapultepec Castle (5 km), Museo Nacional de Antropología (6 km), Basilica of Our Lady of Guadalupe (6 km), World Trade Center Mexico City (6 km), Fuente de Petróleos (7 km), Museo Jumex (7 km), Museo Soumaya (8 km), Torre Mítikah (9 km), Biblioteca Central UNAM (12 km), Estadio Olímpico Universitario (13 km), Torre Arcos Bosques I (13 km) |
| Miami (US) | Miami City Hall (6 km), Holocaust Memorial Miami Beach (7 km), Coral Gables City Hall (7 km), The Bass (7 km), Cape Florida Light (11 km), Porsche Design Tower (22 km) |
| Milan (IT) | Stadio Giuseppe Meazza (San Siro) (5 km) |
| Minneapolis (US) | James J. Hill House (13 km), Minnesota State Capitol (13 km), Landmark Center (14 km), Wells Fargo Place (14 km) |
| Montreal (CA) | Olympic Stadium (Stade olympique) (6 km) |
| Moscow (RU) | Luzhniki Stadium (6 km) |
| Munich (DE) | Schloss Nymphenburg (6 km), Allianz Arena (10 km) |
| Muscat (OM) | Al Alam Palace (22 km) |
| Nashville (US) | Cheekwood (12 km) |
| New York City (US) | One Vanderbilt (5 km), Bank of America Tower (5 km), United Nations Headquarters (5 km), MetLife Building (5 km), Helmsley Building (5 km), Soldiers' and Sailors' Arch (5 km), 270 Park Avenue (5 km), Central Library, Brooklyn Public Library (6 km), 30 Rockefeller Plaza (6 km), General Electric Building (6 km), Brooklyn Museum (6 km), Citigroup Center (6 km), 550 Madison Avenue (6 km), 432 Park Avenue (6 km), Steinway Tower (6 km), Hearst Tower (6 km), One57 (6 km), Central Park Tower (6 km), William Tecumseh Sherman Monument (6 km), Deutsche Bank Center (6 km), Columbus Monument (6 km), One Court Square (6 km), Lefferts Historic House (6 km), USS Maine National Monument (6 km), Peristyle (Grecian Shelter) (7 km), Belvedere Castle (8 km), The Metropolitan Museum of Art (8 km), Basilica of Our Lady of Perpetual Help (8 km), Guggenheim Museum (9 km), Gracie Mansion (9 km), Firemen's Memorial (10 km), Low Memorial Library (Columbia University) (11 km), Verrazzano-Narrows Bridge (12 km), Queens Museum (14 km), Unisphere (14 km), Coney Island Light (15 km), Coney Island–Stillwell Avenue station (15 km), Coney Island USA (15 km), George Washington Bridge (16 km) |
| Osaka (JP) | Abeno Harukas (5 km), Kaiyukan (8 km), Sakishima Cosmo Tower (10 km), Hanshin Koshien Stadium (13 km), Tōdai-ji Daibutsuden (Great Buddha Hall) (31 km) |
| Paris (FR) | Parc des Princes (7 km), Stade de France (8 km), Court Philippe-Chatrier (8 km), Royal Chapel of Versailles (18 km), Palace of Versailles (18 km) |
| Philadelphia (US) | Walt Whitman Bridge (6 km) |
| Phoenix (US) | Hunt's Tomb (12 km), Mountain America Stadium (13 km), Mesa Arizona Temple (24 km) |
| Quito (EC) | Basílica del Voto Nacional (6 km), Metropolitan Cathedral of Quito (7 km), Iglesia de la Compañía de Jesús (7 km), Church and Monastery of San Francisco (7 km), Virgen de El Panecillo (8 km) |
| Rio de Janeiro (BR) | Maracanã (6 km), Christ the Redeemer (6 km) |
| Riyadh (SA) | Masmak Fortress (10 km) |
| Saint Petersburg (RU) | Krestovsky Stadium (Gazprom Arena) (8 km), Lakhta Center (11 km) |
| Salt Lake City (US) | Natural History Museum of Utah (6 km), This Is the Place Monument (6 km) |
| San Diego (US) | Mission Basilica San Diego de Alcalá (9 km), Old Point Loma Lighthouse (9 km), San Diego California Temple (17 km), Geisel Library (19 km) |
| San Francisco (US) | Alcatraz Water Tower (6 km), Bay Bridge eastern span tower (7 km), Golden Gate Bridge (7 km) |
| Santiago de Cuba (CU) | Castillo de San Pedro de la Roca (El Morro) (7 km), Basílica del Cobre (13 km) |
| Seoul (KR) | National Assembly Proceeding Hall (7 km), Seoul World Cup Stadium (7 km), FKI Tower (7 km), Trade Tower (10 km), Seoul Olympic Stadium (10 km), Gocheok Sky Dome (12 km), Lotte World Tower (13 km), World Peace Gate (13 km) |
| Siem Reap (KH) | Angkor Wat (6 km) |
| Singapore (SG) | National Stadium, Singapore (8 km), Marina Bay Sands (9 km) |
| St. Louis (US) | Missouri History Museum (8 km), Saint Louis Art Museum (8 km) |
| Sydney (AU) | Accor Stadium (14 km) |
| São Paulo (BR) | Allianz Parque (5 km), Platina 220 (6 km), MorumBIS (10 km), Neo Química Arena (16 km) |
| Tbilisi (GE) | Chronicle of Georgia (6 km) |
| Tokyo (JP) | Shibuya Scramble Square (5 km), The National Art Center, Tokyo (7 km), Akasaka Palace (7 km), Roppongi Hills Mori Tower (7 km), Tokyo Midtown Tower (7 km), Azabudai Hills Mori JP Tower (8 km), Sunshine 60 (9 km), National Diet Building (9 km), Tokyo Tower (9 km), Toranomon Hills Mori Tower (9 km), Zōjō-ji Daiden (9 km), Fushimi-yagura (9 km), Rainbow Bridge (11 km), National Museum of Western Art (12 km), Edo-Tokyo Museum (13 km), Sensō-ji (14 km), Tokyo Skytree (15 km) |
| Turin (IT) | Allianz Stadium (6 km) |
| Vienna (AT) | Schönbrunn Palace (5 km) |
| Wuhan (CN) | Wuhan Center (7 km) |
| Yangon (MM) | Shwedagon Pagoda (9 km) |
