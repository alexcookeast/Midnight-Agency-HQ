/* Midnight Agency - editable dialogue catalog (Wave 17).
 * Sofia's main scripts, the Chief's command lines and Sofia's per-city banter all live here so writers can edit lines without touching UI/audio code.
 * Placeholders: {city} {food} {memory} {sight} {first}. Banter describes the city she is standing in; it never names the suspect's next stop. */
(function (global) {
  "use strict";
  var SOFIA = {
    spotted: ["Suspect spotted. Your warrant matches! Ready to move in?"],
    caught: ["Got them! {name} is under arrest!"],
    arrived: ["I'm in {city}. Where should I look?"]       // short fallback, used only if the banter pool is empty
  };
  var CHIEF = {
    caseOpen: ["Agent, a new case just landed on my desk. Eyes sharp, the trail is already warming up.", "Midnight Agency, listen up. Someone has struck, and you're the one to catch them."],
    warrant: ["Warrant approved! Go and bring them in.", "The warrant is signed and sealed. Make it count, Agent."],
    bust: ["Case closed, Agent. Outstanding work, the Agency is proud!", "Another one behind bars. That's how the Midnight Agency does it."],
    caught: ["CAUGHT! Textbook detective work, Agent."]
  };
  // Wave 18: every longer script the Chief and Sofia speak. One flat map of plain strings so the GM Suite Script Editor can list and edit them.
  // Placeholders: {name} the recruit, {rank} new rank, {first} an agent's first name. Order matters: the Chief's wrap-up reads result, recap, milestone, promotion, crew.
  var SCRIPTS = {
    chiefWelcomeGeneral: "Welcome, recruit. This is the Chief of the Midnight Agency. We are always looking for sharp eyes and curious minds. I would like you to prove yourself as a recruit. Do you accept?",
    chiefWelcomePremade: "Hello, {name}. This is the Chief of the Midnight Agency. I have been watching how you think, and I like what I see. You notice things other people miss. I would like you to prove yourself as a recruit. Do you accept?",
    chiefWelcomeWhat: "You will sit at a command desk and never leave your chair. Agents around the world follow clues for you, and you choose where they go. Ready to try?",
    chiefSendoffGeneral: "Excellent! Welcome to the Midnight Agency. I wish you a long and brilliant career, and every success on your first case. Your partner, Sofia Reyes, will train you at your desk. Good luck, recruit.",
    chiefSendoffPremade: "Excellent, {name}! Welcome to the Midnight Agency. I wish you a long and brilliant career, and every success on your first case. Your partner, Sofia Reyes, will train you at your desk. Good luck.",
    chiefWelcomeLater: "No problem. Call me back whenever you are ready. The desk will be waiting.",
    chiefFirstTrail: "First lead on the board. Good. Keep your agents moving.",
    chiefLucky: "I heard about that break. Lucky, maybe. Sharp agents make their own luck.",
    chiefLocated: "Your agent says the suspect is close. Print the warrant before anyone moves.",
    chiefLocatedWarrant: "Your agent says the suspect is close, and your warrant is ready. Move in.",
    chiefWarrant: "Warrant is on file. Now make the arrest in the right city.",
    chiefRecapFirstTrail: "You had a lead on the board early.",
    chiefRecapLucky: "A lucky break helped, and your orders made the most of it.",
    chiefRecapLocated: "Your agent tracked the suspect down.",
    chiefRecapWarrant: "The warrant was on file before the arrest. That is the right order.",
    chiefClosedClean: "Debrief: no wrong turns on that one. That is how it is done.",
    chiefClosedMessy: "Debrief: a few wrong turns on that one. Tidy it up next time.",
    chiefMilestone1: "That is your first case solved.",
    chiefMilestone3: "Three cases closed. The agency is taking notice.",
    chiefMilestone5: "Five cases closed. That is a real record.",
    chiefMilestone10: "Ten cases closed. Few reach that.",
    chiefMilestone15: "Fifteen cases closed. Legend material.",
    chiefRingExposed: "The ring leader has shown their face. Expect a big case.",
    chiefRingCaught: "The ring leader is behind bars. Outstanding.",
    chiefPromotion: "Promotion approved. You are now {rank}.",
    chiefJoined: "{first} is joining your crew. Show them the ropes.",
    chiefLeveled: "{first} stepped up a level. Your orders did that.",
    sofiaTutorial1: "[if hasName] Hi {playerName}, I'm Sofia, your partner! [else] Hi, I'm Sofia, your partner! [end] There's been a crime in {city}. Tap Go to the crime scene, then press Send.",
    sofiaTutorial2: "When we get there, tell me what to find out. Close the picture when you're done.",
    sofiaTutorial3: "Now open the Case file, the star at the top. Tap Suspect, then tap what we heard. Print the warrant when one is left. Warrant first, then the arrest!",
    sofiaTutorial4: "Warrant printed! Tap Let's travel and follow the clues to catch them. You've got this, partner.",
    sofiaTutorialSkip: "No problem. I'll be right here whenever you want a refresher."
  };
  // Wave 52: the rest of what is said and tapped during a case. [key, label, when it is used, wording]
  var MORE = [["btnAskSuspect","Button: ask about the suspect","At a location","Ask who saw the suspect"],
    ["btnAskTrail","Button: ask where they went","At a location","Find out where they went"],
    ["btnAskPlace","Button: ask about the place","At a location","Tell me about this place"],
    ["btnAskMore","Button: another fact","After the first fact","Tell me something else"],
    ["btnAskAround","Button: ask around","On the map","Ask around in {city}"],
    ["btnCrimeScene","Button: go to the crime scene","Start of a case","Go to the crime scene"],
    ["btnTravel","Button: travel","On the map","Let's travel somewhere new"],
    ["btnOnWay","Button: travelling","While she travels","On the way…"],
    ["btnWarrant","Button: warrant","On the map","Call HQ for a warrant"],
    ["btnTip","Button: tip line","On the map","Call the tip line"],
    ["sofiaArrive","Sofia: arrival","First words at a location. {chat} is a line from the banter lists","I made it to {city}! {chat}"],
    ["sofiaNoChat","Sofia: arrival without banter","Fills {chat} when there is no banter","Let's see what people know."],
    ["sofiaOnWay","Sofia: on the way","While travelling","I'm on my way to {city}. Hang tight!"],
    ["sofiaNobodyHere","Sofia: wrong city (location card)","Nobody has seen the suspect","Nobody here has seen anyone like that. Let's think about the clue again."],
    ["sofiaSendMe","Sofia: waiting","Nothing to do yet","Send me somewhere and I'll ask around."],
    ["sofiaStillHere","Sofia: still here","Last city of a case","Nobody saw them leave. I think they are still here in {city}!"],
    ["sofiaAlreadyToldTrail","Sofia: already told (where they went)","","I already told you everything I heard about where they went."],
    ["sofiaAlreadyTold","Sofia: already told (suspect)","","Nobody else here remembers anything about them."],
    ["sofiaCrimeScene","Sofia: start of a case","On the map","The crime scene is {city}. Let's go and look!"],
    ["sofiaWrongCity","Sofia: wrong city","After arriving in the wrong place","Nobody in {city} has seen anyone like that. Let's think about the clue again."],
    ["sofiaWhatNext","Sofia: what next","On the map","What should we do next?"],
    ["sofiaPick","Sofia: choosing where to go","Over the city pictures. {clue} is written by the game","Here is what we know. Someone who met the suspect says they {clue}. Where do you think they went? Tap a little globe to check the Factbook."],
    ["sofiaNotSure","Sofia: no lead yet","Travel before asking","I don't know where they went yet. Let's ask around first."],
    ["sofiaHaveWarrant","Sofia: warrant already sent","Call HQ","HQ already sent us a warrant for {suspect}."],
    ["sofiaNeedLooks","Sofia: no description yet","Call HQ","HQ will laugh at us! We don't know what the suspect looks like yet. Let's ask some people."],
    ["sofiaTooMany","Sofia: too many suspects","Call HQ","Hmm, {count} people still fit our notes. One more clue would help."],
    ["sofiaTipNeedsClue","Sofia: tip line, too early","Tip line","The tip line needs something to go on. Ask where they were heading first."],
    ["sofiaTipRepeat","Sofia: tip line, repeated","Tip line","The tip line already told us: not {city}."],
    ["sofiaTipNothing","Sofia: tip line, nothing new","Tip line","The tip line has nothing new."],
    ["sofiaTipNew","Sofia: tip line","Tip line","A caller says the suspect did not go to {city}. One less to worry about!"],
    ["sofiaFalseLead","Sofia: false lead","Checking a city that was a decoy","I checked {city}. Nothing there, that one was a false lead. Let's look at the others."],
    ["sofiaLucky","Sofia: lucky break","{news} is written by the game","Lucky break! {news}"]];
  MORE = MORE.concat([["sofiaFishyWitness","Sofia: a tip seemed fishy (witness)","Said after a shaky witness report. [or] gives her choices",
    "Hmm, they paused a long time before answering that. [or] I don't know, partner. They would not look me in the eye. [or] They changed their mind halfway through. Fishy! [or] My nose is twitching. They sounded like they were guessing. [or] They said it was dark out, so they might be mixed up. [or] They kept saying 'I think'. That is not very sure. [or] Something felt off. Let's see if anyone else agrees. [or] They were busy and barely looked. Let's double-check."],
    ["sofiaFishyRumour","Sofia: a tip seemed fishy (rumour)","Said after a second-hand story. [or] gives her choices",
    "That one came from a friend of a friend. Sounds fishy! [or] Two people told me that story two different ways. [or] The story got bigger every time I heard it. [or] Nobody could tell me who saw it first. Hmm. [or] That sounded like market gossip to me, partner. [or] I would not bet my hat on that one yet. [or] They heard it from someone's cousin. Let's check it. [or] Smells like a tall tale. Let's find a better witness."]]);
  MORE = MORE.concat([["sofiaReportTrail","Sofia: where they went (witness)","The clue. {clue} is written by the game","Someone who met the suspect says they {clue}."],
    ["sofiaReportSuspect","Sofia: what the suspect is like (witness)","{detail} and {source} are written by the game","I asked around: the suspect {detail}. {source}"],
    ["sofiaReportLocated","Sofia: suspect is here","Last city of a case","I have a strong feeling the suspect is hiding right here in {city}!"],
    ["sofiaReportLate","Sofia: too late","They already left","I got to {city} too late: the suspect already moved on! HQ is checking for a new sighting."],
    ["sofiaReportNothing","Sofia: nothing new","","I looked around {city} but nothing new yet. Try asking again."],
    ["sofiaHintHold","Sofia: thinking it over","Hints about flagged leads","Let's not rush. I used to cross-reference transit logs like this back at the desk, so give me a second to line up what we know."],
    ["sofiaHintClue","Sofia: hint with a clue","{list} is the flagged cities","Okay, we can figure this out. Someone says the suspect {clue}. Which of the leads HQ has flagged so far fits that? {list}... I'd check the Factbook."],
    ["sofiaHintPlain","Sofia: hint without a clue","","HQ has flagged a few leads so far: {list}. Which one fits what we know? Let's check the Factbook."],
    ["sofiaFinaleStart","Sofia: move in","Arrest finale","Block every exit! Tap the one that glows."],
    ["sofiaFinaleWrong","Sofia: wrong exit","Arrest finale","Not that one! Tap the glowing exit."],
    ["sofiaFinaleNext","Sofia: exit covered","Arrest finale","{exit} covered! Next one!"],
    ["sofiaFinaleDone","Sofia: all blocked","Arrest finale","Every exit is blocked. Move in!"],
    ["btnArrest","Button: arrest","Arrest finale","Make the arrest"],
    ["sofiaCheckin","Sofia: calls in","A call from the field. {clue} may be empty","Hi boss, it's {agent} in {city}. {clue} Where should I look first?"],
    ["sofiaCheckinGood","Sofia: call, good choice","","Good call. I'm on it. I'll message you the moment I spot something."],
    ["sofiaCheckinMeh","Sofia: call, quiet choice","","Okay, I'll look there, but it might be a quiet corner. I'll keep my eyes open."],
    ["sofiaCheckinBye","Sofia: call, goodbye","","Talk soon. Over and out."],
    ["sofiaDecoyIntro","Sofia: fake alert","Surprise interruption (switched off)","Alert! The crew hacked our feed and listed four cities. Which one matches our lead?"],
    ["sofiaDecoyWin","Sofia: fake alert solved","Switched off","That's the one! Their fake alert fooled nobody."],
    ["sofiaDecoyMiss","Sofia: fake alert, wrong pick","Switched off","Not that one. Check the lead again!"],
    ["sofiaScrambleIntro","Sofia: scrambled radio","Switched off","Boss! The suspect scrambled our radio! Turn the dial until a real word shows up."],
    ["sofiaScrambleWin","Sofia: radio fixed","Switched off","You cracked it! Nobody beats you at codes."],
    ["sofiaScrambleMiss","Sofia: radio, not yet","Switched off","Not a real word yet. Keep turning!"],
    ["clueMoneyA","Clue: money (1)","Witness clue; new cases","exchanged cash for {money}"],
    ["clueMoneyB","Clue: money (2)","Witness clue; new cases","paid for a snack with {money}"],
    ["clueLanguage","Clue: language","Witness clue; new cases","chatted with the ticket clerk in {language}"],
    ["clueRegion","Clue: continent","Witness clue; new cases","were overheard saying the next stop is somewhere in {region}"],
    ["coachTorn","Walkthrough: torn code","Where did they go?; {code} is two letters","Torn code! It starts {code}. One letter is missing."],
    ["coachPair","Walkthrough: look-alike codes","{countries} are the choices sharing {code}","Torn code! {code} could be {countries}."],
    ["coachMoney","Walkthrough: check money","","The ticket says money: {value}. Check the Factbook."],
    ["coachLanguage","Walkthrough: check language","","The ticket says language: {value}. Check the Factbook."],
    ["coachCoast","Walkthrough: check coast","{value} is island, no sea or sea coast","Coast clue: {value}. Check the coast in the Factbook."],
    ["coachDrive","Walkthrough: check driving side","","They drive on the {value}. Check that in the Factbook."],
    ["coachPick","Walkthrough: choose","","Your turn! Tap the city that matches every clue."],
    ["coachFlag","Walkthrough: flag ticket","When she taps Ask Sofia","Look closely at the flag, then find it in the Factbook."],
    ["coachCold","Walkthrough: cold trail","Added before the first line","Trail went cold, but pick a city and we catch up."],
    ["coachNoLead","Walkthrough: look-alike city tapped","{city} is a wrong choice with a similar code","No case lead in {city}. Check the ticket again."],
    ["clueCode","Clue: country code","Witness clue; new cases","dropped a torn ticket with a country code starting {code}"],
    ["clueDrive","Clue: driving side","Witness clue; new cases","asked for a map for driving on the {side}"],
    ["clueDeed","Clue: famous thing","{deed} comes from the game's list of sights","were overheard saying they {deed}"],
    ["clueFlag","Clue: flag","Witness clue; new cases","dropped a ticket stub showing the flag in the picture"],
    ["clueDesert","Clue: dry country","","packed a sun hat and extra water bottles for hot, dry country"],
    ["clueTropical","Clue: steamy country","","packed sandals and a rain poncho for warm, steamy weather"],
    ["clueCold","Clue: cold country","","bought a heavy parka and snow boots"],
    ["clueWarm","Clue: sunny country","","packed sunglasses and light clothes for sunny, warm weather"],
    ["clueTemperate","Clue: mild country","","packed a raincoat and a light jacket for four-season weather"],
    ["clueMountain","Clue: mountains","","packed hiking boots and mountain gear"],
    ["clueVolcanic","Clue: volcanoes","","had volcanic ash on their boots"],
    ["clueIsland","Clue: island","","booked a ferry pass for hopping between islands"],
    ["clueLandlocked","Clue: no coast","","packed no beach gear, since the country ahead has no sea coast at all"],
    ["clueInland","Clue: inland city","","heard the country ahead has ocean coasts, but the next stop is far from any sea"],
    ["clueCoast","Clue: coast","","packed a coastal ferry pass, since the country ahead has a long ocean coastline"]]);
  MORE.forEach(function (m) { SCRIPTS[m[0]] = m[3]; });
  var SCRIPT_LABELS = {
    chiefWelcomeGeneral: ["Chief: welcome call", "Opening line for every new recruit"], chiefWelcomePremade: ["Chief: welcome call (named)", "Used when the GM set the recruit's real name. {name}"],
    chiefWelcomeWhat: ["Chief: what would I do?", "Reply to the 'What would I do?' button"], chiefSendoffGeneral: ["Chief: send-off", "After the recruit accepts: wishes them well and hands over to Sofia"],
    chiefSendoffPremade: ["Chief: send-off (named)", "Same, with {name}"], chiefWelcomeLater: ["Chief: not yet", "When the recruit says 'Not yet'"],
    chiefFirstTrail: ["Chief: first lead", "Live call"], chiefLucky: ["Chief: lucky break", "Live call"], chiefLocated: ["Chief: suspect located (no warrant yet)", "Live call: warrant comes first"],
    chiefLocatedWarrant: ["Chief: suspect located (warrant ready)", "Live call"], chiefWarrant: ["Chief: warrant filed", "Live call"],
    chiefRecapFirstTrail: ["Wrap-up: first lead", "Past tense, read after the arrest"], chiefRecapLucky: ["Wrap-up: lucky break", "Past tense"], chiefRecapLocated: ["Wrap-up: suspect located", "Past tense"], chiefRecapWarrant: ["Wrap-up: warrant", "Past tense"],
    chiefClosedClean: ["Wrap-up: result (clean)", "Opens the debrief"], chiefClosedMessy: ["Wrap-up: result (wrong turns)", "Opens the debrief"],
    chiefMilestone1: ["Wrap-up: 1 case solved", ""], chiefMilestone3: ["Wrap-up: 3 cases solved", ""], chiefMilestone5: ["Wrap-up: 5 cases solved", ""], chiefMilestone10: ["Wrap-up: 10 cases solved", ""], chiefMilestone15: ["Wrap-up: 15 cases solved", ""],
    chiefRingExposed: ["Wrap-up: ring leader exposed", ""], chiefRingCaught: ["Wrap-up: ring leader caught", ""], chiefPromotion: ["Wrap-up: promotion", "Read after the milestone. {rank}"], chiefJoined: ["Wrap-up: new agent", "{first}"], chiefLeveled: ["Wrap-up: agent levelled up", "{first}"],
    sofiaTutorial1: ["Sofia tutorial 1: go", "Says hello; done when she sets off. {city} is the crime city"], sofiaTutorial2: ["Sofia tutorial 2: look around", "Done when the location is closed"], sofiaTutorial3: ["Sofia tutorial 3: warrant", "Done when a warrant is printed"], sofiaTutorial4: ["Sofia tutorial 4: finish", "Last line"], sofiaTutorialSkip: ["Sofia tutorial: skipped", "When the recruit skips training"]
  };
  MORE.forEach(function (m) { SCRIPT_LABELS[m[0]] = [m[1], m[2]]; });
  // editable pools (one line per variant) shown beside the scripts in the Script Editor
  var POOL_LABELS = { "BANTER.first": "Sofia: first time in a city", "BANTER.again": "Sofia: back in a city", "BANTER.atmosphere": "Sofia: the sights", "BANTER.delicacy": "Sofia: the food", "BANTER.memory": "Sofia: a memory", "BANTER.nudge": "Sofia: detective nudge", "CHIEF.caseOpen": "Chief: case opens", "CHIEF.warrant": "Chief: warrant printed (toast)", "CHIEF.bust": "Chief: bust", "CHIEF.caught": "Chief: caught", "SOFIA.spotted": "Sofia: suspect spotted", "SOFIA.caught": "Sofia: caught ({name})", "SOFIA.arrived": "Sofia: arrived ({city})" };
  var OVERRIDE_KEY = "midnight_agency_dialogue_v1";
  // per-city flavour used to build varied stop banter
  var CITIES = {
    "winnipeg":     { food: "pierogi", sight: "the glowing river forks", memory: "a bison wearing a scarf" },
    "thunder-bay":  { food: "pink-iced Persians", sight: "the sleeping giant island", memory: "a sled dog snoozing outside" },
    "toronto":      { food: "peameal bacon sandwiches", sight: "that tall needle tower", memory: "a squirrel stealing a pretzel" },
    "new-york":     { food: "warm soft pretzels", sight: "the zooming yellow taxis", memory: "a drummer using buckets" },
    "mexico-city":  { food: "tacos al pastor", sight: "the colourful canal boats", memory: "dancing papier-mâché creatures" },
    "santiago":     { food: "empanadas de pino", sight: "the snowy mountains above", memory: "a dog guiding tourists" },
    "reykjavik":    { food: "underground-baked rye bread", sight: "the steaming hot springs", memory: "a giant puffin poster" },
    "dublin":       { food: "soda bread and butter", sight: "the bright painted doors", memory: "a fiddler playing in rain" },
    "london":       { food: "scones with jam", sight: "the big golden clock", memory: "a guard who never blinked" },
    "oslo":         { food: "cinnamon buns", sight: "the little white sailboats", memory: "a ski jump above town" },
    "gothenburg":   { food: "cardamom buns", sight: "the little harbour ferries", memory: "a seagull stealing lunch" },
    "warsaw":       { food: "warm dumplings", sight: "the sunset old town", memory: "a mermaid holding a sword" },
    "cape-town": { food: "fish and chips", sight: "the cable car ride", memory: "the waddling penguins" },
    "nairobi": { food: "nyama choma", sight: "the city giraffes", memory: "a baby elephant drinking milk" },
    "marrakesh": { food: "warm mint tea", sight: "the market lanterns", memory: "the square drummers" },
    "sydney": { food: "a meat pie", sight: "the Opera House", memory: "the surfers at Bondi" },
    "auckland": { food: "hokey pokey ice cream", sight: "all the sailing boats", memory: "the volcano island ferry" },
    "wellington": { food: "hot chips", sight: "the Beehive building", memory: "my hat blowing away" },
    "dakar":        { food: "thieboudienne rice", sight: "the rainbow fishing boats", memory: "a beach drum band" },
    "lagos":        { food: "jollof rice", sight: "the busy fabric markets", memory: "a bus with a giant smile" },
    "osaka":        { food: "takoyaki octopus balls", sight: "that giant glowing crab", memory: "a vending machine selling soup" },
    "tokyo":        { food: "melon bread", sight: "the candy-bright neon signs", memory: "a conductor saluting perfectly" },
    "mumbai":       { food: "vada pav", sight: "the curve of bay lights", memory: "a speedy lunchbox bike" },
    "beirut":       { food: "warm manakish flatbread", sight: "the sparkling sea rocks", memory: "a cat napping on oranges" },
    "buenos-aires": { food: "caramel alfajores", sight: "the twirling tango dancers", memory: "a theatre bookshop" },
    "duluth":       { food: "fresh smoked fish", sight: "the big lift bridge", memory: "a sleepy-giant foghorn" },
    "anchorage":    { food: "reindeer sausage", sight: "the pink snowy peaks", memory: "a bus-stop moose" }
  };
  var GENERIC = {
    atmosphere: ["{city} feels alive tonight! I love {sight}. Stay sharp!", "Wow, {sight}! {city} is lovely, but stay sharp.", "I could stare at {sight} all day. Let's keep looking, partner!"],
    nudge: ["Every clue is a tiny puzzle piece. Which one should we check first?", "Flags, money, language: any one of those can shrink our list.", "Something feels off here. Let's ask around and see what turns up.", "Detective tip: one weird little detail can crack the whole case!"],
    memory: ["Remember the last time we were here? I saw {memory}!", "Back in {city}! Last time I spotted {memory}."],
    first: ["Wow! {city}! I've never been here before!", "[if hasLandmark]{City}! I've always wanted to see {landmark}.[else]{City}! I've always wanted to visit.[end]", "First time in {city}! I'll take {sight} as a good sign.", "So this is {city}! Everyone says to look out for {sight}.", "{city} at last! New place, fresh eyes. Where should we begin?"],
    again: ["Back in {city} again! I'm starting to know my way around.", "{city} again. I remember the streets now, which helps.", "Familiar faces, familiar streets. Let's find something new in {city}."],
    delicacy: ["{city}! Their {food} is so good, I'd eat it all day!", "Not to be hungry, but {food} in {city} is amazing, right?", "If we solve this fast, we're having {food} here. Deal?"]
  };
  // ---- variables. Each is written {likeThis} in a line and swapped for the real word while the game runs.
  var GLOSSARY = {
    city: ["The city this line is about", "Oslo"], chat: ["One of Sofia's banter lines for the city", "Oslo at last! Where should we begin?"],
    clue: ["What a witness said, written by the game", "paid with euros"], count: ["How many suspects still fit the notes", "3"],
    suspect: ["The suspect on the warrant", "Vera Vale"], news: ["The lucky news, written by the game", "I found their ticket stub."],
    name: ["The recruit's name in the Chief's lines; the suspect's name in 'caught' lines", "Maya"], rank: ["The recruit's new rank", "Detective"],
    first: ["A new or promoted agent's first name", "Sofia"], food: ["A food the city is known for", "cinnamon buns"],
    sight: ["Something to see in the city", "the little white sailboats"], memory: ["Something Sofia saw there before", "a ski jump above town"],
    landmark: ["A famous sight in this city (only some cities have one)", "the Statue of Liberty"], agent: ["The caller's full name", "Sofia Reyes"],
    detail: ["What a witness noticed about the suspect, written by the game", "has a star tattoo"], source: ["How the witness knows, written by the game", "(Seen at the station.)"],
    list: ["The flagged cities, written by the game", "Oslo and Lima"], exit: ["The exit just covered", "Window"], money: ["The money, written by the game", "euros"],
    language: ["The language, written by the game", "French"], region: ["The continent, written by the game", "Europe"], deed: ["What they were doing, written by the game", "wanted to see the pyramids"],
    playerName: ["The player's first name, from their entry code. Use inside [if hasName]", "Maya"],
    partner: ["Your partner's first name. Works in every line", "Sofia"], recruit: ["The player's name. Works in every line", "Maya"]
  };
  var EVERYWHERE = ["partner", "recruit"];
  var CONDITIONS = {
    firstVisit: "She has never been to this city before", returnVisit: "She has been here before",
    hasLandmark: "This city has a famous sight for {landmark}", hasFood: "We know this city's {food}, {sight} and {memory}", daytime: "It is daytime there"
  };
  var PLACE_VARS = ["city", "landmark", "food", "sight", "memory"];
  // lines that must always carry these, or the player loses the clue
  var REQUIRED = { sofiaPick: ["clue"], sofiaReportTrail: ["clue"], sofiaReportSuspect: ["detail"], sofiaHintClue: ["clue", "list"], sofiaHintPlain: ["list"], sofiaArrive: [],
    clueMoneyA: ["money"], clueMoneyB: ["money"], clueLanguage: ["language"], clueRegion: ["region"], clueDeed: ["deed"] };
  var BANTER_KEYS = ["first", "again", "atmosphere", "delicacy", "memory", "nudge"];
  var T = global.DialogueTemplate || (typeof require === "function" ? require("./dialogue-template.js") : null);
  var SALT = String(Math.random()), lookup = null;
  function setPlaceLookup(fn) { lookup = fn; }
  function lower(k) { return k.charAt(0).toLowerCase() + k.slice(1); }
  function varsIn(t) { return (T.plain(t).match(/\{(\w+)\}/g) || []).map(function (x) { return lower(x.slice(1, -1)); }); }
  function hasPlace(key) { var p = String(key).split("."); if (p[0] === "BANTER" || key === "SOFIA.arrived") return true; return p.length === 1 && varsIn(DEFAULT_SCRIPTS[key] || "").indexOf("city") >= 0; }
  // what the entry code tells us about this player
  function playerContext() {
    var out = { vars: {}, truth: {} }, P = global.MAPlayers, me = {};
    try { me = global.MidnightAgencyConfig.read().player || {}; } catch (e) {}
    var rec = P && me.entryCode ? P.find(me.entryCode) : null;
    var name = String((rec && rec.name) || me.realName || "").trim().split(/\s+/)[0] || "";
    out.vars.playerName = name; out.truth.hasName = !!name;
    (P ? P.valueNames() : []).forEach(function (k) { var v = rec && rec.values ? String(rec.values[k] || "") : ""; out.vars[k] = v; out.truth[hasName(k)] = !!v; });
    return out;
  }
  function hasName(k) { return k === "playerName" ? "hasName" : "has" + k.charAt(0).toUpperCase() + k.slice(1); }
  function playerVars() { return ["playerName"].concat(global.MAPlayers ? global.MAPlayers.valueNames() : []); }
  function conditions() {
    var out = {}; Object.keys(CONDITIONS).forEach(function (c) { out[c] = CONDITIONS[c]; });
    playerVars().forEach(function (v) { out[hasName(v)] = v === "playerName" ? "The player's entry code (or account) has a name" : "The player's entry code has a {" + v + "}"; });
    return out;
  }
  // the variables one line or list can use
  function varsFor(key) {
    var p = String(key).split("."), own = p[0] === "FACTS" ? [] : key === "SOFIA.caught" ? ["name"] : p.length > 1 ? [] : varsIn(DEFAULT_SCRIPTS[key] || "");
    var out = []; own.concat(hasPlace(key) ? PLACE_VARS : [], EVERYWHERE, String(key).indexOf("FACTS.") === 0 ? [] : playerVars()).forEach(function (v) { if (out.indexOf(v) < 0) out.push(v); });
    return out;
  }
  function conditionsFor(key) { var mine = playerVars().map(hasName); return hasPlace(key) ? Object.keys(CONDITIONS).concat(mine) : mine; }
  function globals() {
    var v = { partner: "Sofia", recruit: "recruit" };
    try { var p = global.MidnightAgencyConfig && global.MidnightAgencyConfig.read().player; if (p && (p.userName || p.realName)) v.recruit = String(p.userName || p.realName); } catch (e) {}
    return v;
  }
  // everything known about the city a line is about
  function context(vars) {
    var v = {}, truth = {}; Object.keys(globals()).forEach(function (k) { v[k] = globals()[k]; });
    var me = playerContext(); Object.keys(me.vars).forEach(function (k) { v[k] = me.vars[k]; });
    var place = vars && vars.place; if (!place && vars && vars.city && lookup) place = lookup(vars.city);
    if (place) {
      var info = CITIES[place.id], L = global.Landmarks, own = L && L.forPlace ? L.forPlace(place.iso2, place.city).filter(function (e) { return e.near; }) : [];
      v.city = place.city; v.landmark = own.length ? own[0].name : ""; v.food = info ? info.food : ""; v.sight = info ? info.sight : "the glowing skyline"; v.memory = info ? info.memory : "";
      truth = { firstVisit: place.visits === 0, returnVisit: place.visits > 0, hasLandmark: !!own.length, hasFood: !!info, daytime: place.isDay !== false };
    }
    Object.keys(me.truth).forEach(function (k) { truth[k] = me.truth[k]; });
    Object.keys(vars || {}).forEach(function (k) { if (k !== "place") v[k] = vars[k]; });
    return { vars: v, truth: truth };
  }
  function substitute(t, v) { return t.replace(/\{(\w+)\}/g, function (m, k) { var x = v[k], cap = false; if (x == null) { x = v[lower(k)]; cap = true; } x = x == null ? "" : String(x); return cap ? x.charAt(0).toUpperCase() + x.slice(1) : x; }); }
  // text with [if] blocks and {variables} -> what is said. "" when the conditions leave nothing; null when the text is broken.
  function compose(t, vars) {
    var c = context(vars), seed = SALT + t + "|" + (c.vars.city || "") + "|" + ((vars && vars.place && vars.place.visits) || "") + "|" + ((vars && vars.seed) || "");
    var body = T.render(String(t), c.truth, function (n, i) { return hash(seed + "#" + i) % n; });
    return body == null ? null : substitute(body, c.vars).replace(/\s+/g, " ").trim();
  }
  function fill(t, vars) { var out = compose(t, vars); return out == null ? "" : out; }
  // what is wrong with an edit: errors stop it being published
  function check(key, text) {
    var errors = [], parsed = T.parse(String(text)), allowed = varsFor(key), conds = conditionsFor(key);
    parsed.errors.forEach(function (e) { errors.push(e); });
    var extra = varsIn(text).filter(function (v, i, all) { return allowed.indexOf(v) < 0 && all.indexOf(v) === i; });
    if (extra.length) errors.push("this line cannot use " + extra.map(function (v) { return "{" + v + "}"; }).join(", "));
    var plainText = T.plain(text);
    if ((plainText.match(/[{}]/g) || []).length !== 2 * varsIn(text).length || /[\[\]]/.test(plainText)) errors.push("check the brackets");
    T.conditionsIn(text).forEach(function (c) { if (conds.indexOf(c) < 0) errors.push(conditions()[c] ? "this line has no city, so it cannot use [if " + c + "]" : "there is no condition called " + c); });
    if (!errors.length) {
      var names = T.conditionsIn(text).concat(["hasLandmark", "hasFood"]), need = REQUIRED[key] || [];
      for (var bits = 0; bits < (1 << names.length) && !errors.length; bits++) {
        var truth = {}; names.forEach(function (n, i) { truth[n] = !!(bits & (1 << i)); });
        if (truth.returnVisit !== undefined && truth.firstVisit !== undefined && truth.returnVisit === truth.firstVisit) continue;
        if (truth.hasLandmark === undefined) truth.hasLandmark = !!(bits & (1 << names.indexOf("hasLandmark")));
        T.outcomes(text, truth).forEach(function (s) {
          if (errors.length) return;
          var used = varsIn(s);
          if (!s && String(key).indexOf(".") < 0) errors.push("in some cases it would say nothing: add an [else]");
          need.forEach(function (v) { if (used.indexOf(v) < 0 && errors.length === 0) errors.push("every version needs {" + v + "}"); });
          playerVars().forEach(function (v) { if (used.indexOf(v) >= 0 && !truth[hasName(v)] && !errors.length) errors.push("put {" + v + "} inside [if " + hasName(v) + "] ... [end]: not everyone has one"); });
          if (hasPlace(key) && !truth.hasLandmark && used.indexOf("landmark") >= 0) errors.push("put {landmark} inside [if hasLandmark] ... [end]: most cities have none");
        });
      }
    }
    return errors;
  }

  // ---- three layers: built-in wording, then what was published to the site, then unpublished edits in this browser
  function poolSource(key) { var p = key.split("."); return p[0] === "CHIEF" ? CHIEF : p[0] === "BANTER" ? GENERIC : SOFIA; }
  var DEFAULT_SCRIPTS = JSON.parse(JSON.stringify(SCRIPTS)), DEFAULT_POOLS = {};
  Object.keys(POOL_LABELS).forEach(function (k) { DEFAULT_POOLS[k] = poolSource(k)[k.split(".")[1]].slice(); });
  function shape(o) { o = o && typeof o === "object" ? o : {}; return { scripts: o.scripts || {}, pools: o.pools || {}, facts: o.facts || {}, words: o.words || {}, players: o.players || {} }; }
  function readPublished() { return shape(global.MA_PUBLISHED); }
  function readOverrides() { try { return shape(JSON.parse(global.localStorage.getItem(OVERRIDE_KEY) || "null")); } catch (e) { return shape(null); } }
  function effective() {
    var a = readPublished(), b = readOverrides(), o = shape(null);
    ["scripts", "pools", "facts", "words"].forEach(function (part) { [a, b].forEach(function (src) { Object.keys(src[part]).forEach(function (k) { o[part][k] = src[part][k]; }); }); });
    return o;
  }
  var DEFAULT_WORDS = {}; Object.keys(CITIES).forEach(function (id) { DEFAULT_WORDS[id] = [CITIES[id].food, CITIES[id].sight, CITIES[id].memory]; });
  function cleanList(v) { var list = Array.isArray(v) ? v.map(function (t) { return String(t).trim(); }).filter(Boolean) : []; return list.length ? list : null; }
  function applyOverrides() {
    var o = effective();
    Object.keys(DEFAULT_SCRIPTS).forEach(function (k) { SCRIPTS[k] = typeof o.scripts[k] === "string" && o.scripts[k].trim() ? o.scripts[k].trim() : DEFAULT_SCRIPTS[k]; });
    Object.keys(DEFAULT_POOLS).forEach(function (k) { var dst = poolSource(k), n = k.split(".")[1], list = cleanList(o.pools[k]); dst[n] = list || DEFAULT_POOLS[k].slice(); });
    applyWords(o);
  }
  function applyWords(o) { Object.keys(DEFAULT_WORDS).forEach(function (id) { var w = cleanList(o.words[id]); if (!w || w.length !== 3) w = DEFAULT_WORDS[id]; CITIES[id] = { food: w[0], sight: w[1], memory: w[2] }; }); }
  function facts(id) { return cleanList(effective().facts[id]); }
  function saveOverrides(o) { try { global.localStorage.setItem(OVERRIDE_KEY, JSON.stringify(o)); } catch (e) { return false; } applyOverrides(); return true; }
  function line(key, vars) {
    var out = compose(SCRIPTS[key] != null ? SCRIPTS[key] : (DEFAULT_SCRIPTS[key] || ""), vars);
    return out || compose(DEFAULT_SCRIPTS[key] || "", vars) || "";   // a broken edit never silences her
  }
  // one line from a list, skipping those the conditions leave empty
  function oneOf(list, start, vars) { for (var i = 0; i < list.length; i++) { var out = compose(list[(start + i) % list.length], vars); if (out) return out; } return ""; }
  function quick(who, kind, seed, vars) { var pool = (who === "chief" ? CHIEF : SOFIA)[kind] || []; return pool.length ? oneOf(pool, hash(seed) % pool.length, vars) || null : null; }
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  // pick the n-th banter line for a stop. kinds rotate (atmosphere, memory, delicacy, nudge...) so back-to-back stops differ; deterministic per (seed, n)
  var ORDER = ["delicacy", "atmosphere", "memory", "nudge", "delicacy", "memory", "atmosphere", "nudge"];
  // cities outside the catalog (capitals and extra map cities) only get lines that need no local detail
  var ORDER_GENERIC = ["atmosphere", "nudge", "atmosphere", "nudge"];
  // Wave 38: `visits` = how many times she has been here before (0 = first arrival). First arrivals never "remember" the place; returning ones do. Pure flavour, never a clue.
  var ORDER_FIRST = ["first", "atmosphere", "delicacy", "nudge"], ORDER_AGAIN = ["again", "memory", "delicacy", "again", "atmosphere"], ORDER_AGAIN_GENERIC = ["again", "atmosphere", "again", "nudge"];
  function banter(placeId, cityName, seed, n, visits) {
    var known = CITIES[placeId], h = hash(String(seed) + ":" + placeId), order = known ? ORDER : ORDER_GENERIC;
    if (visits != null) order = visits > 0 ? (known ? ORDER_AGAIN : ORDER_AGAIN_GENERIC) : (known ? ORDER_FIRST : ["first", "atmosphere", "nudge"]);
    var kind = order[((h % order.length) + (n || 0)) % order.length], pool = GENERIC[kind];
    var pl = global.WorldFactbook && global.WorldFactbook.PLACES.filter(function (p) { return p.id === placeId; })[0];
    var where = { id: placeId, iso2: pl && pl.iso2, city: cityName, visits: visits || 0, isDay: true };
    return { kind: kind, text: oneOf(pool, (h >>> 3) % pool.length, { city: cityName, place: where }) || cityName + "!" };
  }
  function pick(list, seed) { return list[hash(seed) % list.length]; }
  applyOverrides();
  global.Dialogue = { CONDITIONS: CONDITIONS, conditions: conditions, playerVars: playerVars, conditionsFor: conditionsFor, check: check, quick: quick, setPlaceLookup: setPlaceLookup, DEFAULT_WORDS: DEFAULT_WORDS, GLOSSARY: GLOSSARY, varsFor: varsFor, varsIn: varsIn, fill: fill, facts: facts, readPublished: readPublished, SCRIPTS: SCRIPTS, SCRIPT_LABELS: SCRIPT_LABELS, POOL_LABELS: POOL_LABELS, DEFAULT_SCRIPTS: DEFAULT_SCRIPTS, DEFAULT_POOLS: DEFAULT_POOLS, OVERRIDE_KEY: OVERRIDE_KEY, readOverrides: readOverrides, saveOverrides: saveOverrides, applyOverrides: applyOverrides, line: line, SOFIA: SOFIA, CHIEF: CHIEF, CITIES: CITIES, GENERIC: GENERIC, banter: banter, fill: fill, pick: pick, hash: hash };
  if (typeof module !== "undefined" && module.exports) module.exports = global.Dialogue;
})(typeof window !== "undefined" ? window : globalThis);
