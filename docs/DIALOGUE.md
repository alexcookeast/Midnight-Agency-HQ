# Editing the dialogue

GM Suite → Chief & Sofia Scripts. Typing saves a draft in that browser. **Publish to the site** commits `js/dialogue-published.js` to `main`, which every player loads (needs a fine-grained GitHub key with Contents read and write on this repository only; it is never stored).

Pull before committing: publishing adds commits to `main`.

## Variables

| Variable | Becomes | Example |
|---|---|---|
| `{city}` | The city this line is about | Oslo |
| `{chat}` | One of Sofia's banter lines for the city | Oslo at last! Where should we begin? |
| `{clue}` | What a witness said, written by the game | paid with euros |
| `{count}` | How many suspects still fit the notes | 3 |
| `{suspect}` | The suspect on the warrant | Vera Vale |
| `{news}` | The lucky news, written by the game | I found their ticket stub. |
| `{name}` | The recruit's name in the Chief's lines; the suspect's name in 'caught' lines | Maya |
| `{rank}` | The recruit's new rank | Detective |
| `{first}` | A new or promoted agent's first name | Sofia |
| `{food}` | A food the city is known for | cinnamon buns |
| `{sight}` | Something to see in the city | the little white sailboats |
| `{memory}` | Something Sofia saw there before | a ski jump above town |
| `{partner}` | Your partner's first name. Works in every line | Sofia |
| `{recruit}` | The player's name. Works in every line | Maya |

`{partner}` and `{recruit}` work in every line. Other variables work only where the editor offers them.

## Saying different things (conditions)

    [if firstVisit] Wow! {city}! I've never been here before! [else] Back in {city}! [end]
    [if hasLandmark] {City}! I've always wanted to see {landmark}. [end]
    Hello, {city}! [or] Here we are in {city}!

* Conditions: `firstVisit`, `returnVisit`, `hasLandmark`, `hasFood`, `daytime`. They work on lines about a city.
* Also `[if not x]`, `[if x = no]`, `[else if x]`. Every `[if]` needs an `[end]`. `[or]` means "pick one".
* `{City}` capitalises the first letter. `{landmark}` must sit inside `[if hasLandmark]`; most cities have none.
* The parser is `js/dialogue-template.js`; `Dialogue.check()` decides what can be published.
* Witness clue wording applies to cases started after the change.

## Still not editable

Sights in the game's landmark list, the mission briefing, Case File labels, reply buttons on phone calls,
pop-up notices, and story-update messages (those come from the story files).

## Names and values by entry code

GM Suite → Script Editor → **Players**. Each 4-digit code can have a first name and extra values (`petName = Biscuit`).

    [if hasName] Hi {playerName}! [else] Hi there! [end]
    [if hasPetName] How is {petName}? [end]

* A player value must sit inside its `[if has…]`, because not everyone has one.
* A listed code opens the game even on a device with a different passcode. Progress is per device, so codes on one device share it.
* Players stay in this browser unless "Also publish these to the site" is ticked. The repository is **public**: first names or nicknames only.
* Code: `js/players.js`. A code with no name falls back to the real name set in the GM Suite, if any.
