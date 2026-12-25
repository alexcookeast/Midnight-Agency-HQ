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
