# Deck format

A deck is one file with one subject. Write it as plain text: every line starts with a mark. An empty line between questions is optional.

```text
# Biology 101
about: Cells and genetics
language: en-US

? Where does a cell make most of its ATP? {#atp}
- In the nucleus
+ In the mitochondria
-! In the ribosomes | Ribosomes make proteins.
! Cellular respiration takes place there.

?? What does the cell membrane do? {#membrane}
* Controls what goes in and out | in and out, controls, barrier
= The membrane is a barrier that controls what goes in and out of the cell.
```

| Mark | Meaning |
|---|---|
| `#` | Title of the deck |
| `about:` | One line about it. Optional |
| `language:` | Language of the answers, for speech recognition: `en-US`, `de-DE`, `cmn-Hans-CN`. The default is `en-US` |
| `id:` | Short name of the deck: lowercase letters, digits and dashes. Made from the title if missing |
| `?` | Quiz question with 2 to 8 options |
| `+` | The correct option, exactly one |
| `-` | A wrong option |
| `-?` | An option that could also be right, then a bar and the reason. For questions where sources disagree |
| `-!` | A popular answer that is wrong, then a bar and the reason |
| `!` | Explanation, shown after the answer. Optional |
| `??` | Spoken question |
| `*` | Key point, then a bar and its keywords, separated by commas |
| `=` | Sample answer |

- **Keywords.** If the answer contains one of them, the point is ticked. A keyword matches from the start of a word: `retriev` finds "retrieval" and "retrieve". Keywords of up to 3 letters must match the whole word. Punctuation is ignored, apostrophes too: `dns` finds "DNS's". So write `1 000`, not `1,000`: a comma starts the next keyword.
- **A space after the mark** is required: `- wrong`, not `-wrong`.
- **Long lines** may continue on the next line. If that line has to start with something that looks like a mark, put a backslash before it: `\- like this`.
- **Question ids.** `{#atp}` is optional. Progress is stored under the id. Without one it is made from the question, so progress for a question starts again when you change its text. Decks saved in the app get ids by themselves.

## Check it

The "Make a deck" page checks while you type. The command line does the same and exits with an error code if something is wrong:

```
npx exam-rehearsal check my-deck.txt
```

Up to 20 problems are listed at a time, with line numbers where they apply to one line.

## JSON

Programs can use JSON instead. This is the same deck:

```json
{
  "id": "biology-101",
  "title": "Biology 101",
  "about": "Cells and genetics",
  "language": "en-US",
  "quiz": [
    {
      "id": "atp",
      "question": "Where does a cell make most of its ATP?",
      "options": ["In the nucleus", "In the mitochondria", "In the ribosomes"],
      "answer": 1,
      "why": "Cellular respiration takes place there.",
      "disputed": [{ "option": 2, "status": "rejected", "reason": "Ribosomes make proteins." }]
    }
  ],
  "oral": [
    {
      "id": "membrane",
      "question": "What does the cell membrane do?",
      "points": [{ "text": "Controls what goes in and out", "keywords": ["in and out", "controls", "barrier"] }],
      "sample": "The membrane is a barrier that controls what goes in and out of the cell."
    }
  ]
}
```

`answer` and `disputed[].option` are positions of options, counted from 0. The full list of types is in [src/sdk.d.ts](../src/sdk.d.ts).
