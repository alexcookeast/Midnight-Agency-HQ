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

## Not editable yet

Witness clues, the mission briefing, the Case File and notices are still written by the code.
