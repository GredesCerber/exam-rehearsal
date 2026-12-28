# Exam Rehearsal

**Turn your notes into an exam and rehearse it: a quiz, a mock test, or answers aloud against the clock. Write the questions yourself or let an AI agent do it.**

![A quiz question after a wrong answer: the correct option is green, the chosen one is red, and an explanation says that some textbooks count differently](docs/images/quiz.png)

It grew out of three small sites I made for a real exam session in December 2026. This is their common engine, rewritten in English with new demo questions. The original question banks are not here: they belong to the university.

## Try it

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install or build.

```
git clone https://github.com/GredesCerber/exam-rehearsal.git
cd exam-rehearsal
npm start
```

Then open http://localhost:4173.

## Make your own exam

An exam is a plain text file. Every line starts with a mark:

```text
# Biology 101

? Where does a cell make most of its ATP?
- In the nucleus
+ In the mitochondria
-! In the ribosomes | Ribosomes make proteins.
! Cellular respiration takes place there.
```

![The deck editor: a deck in the text format, and a line under it that says it is ready](docs/images/make.png)

| How | What to do |
|---|---|
| **By hand** | Press "Make a deck" in the app. It checks the text while you type and points to the line with a mistake. |
| **With any AI chat** | Press "Copy the instruction", send it to the chat with your notes, paste the reply back. |
| **With an AI agent** | Open this folder in Claude Code or Codex and say "Make a deck from my notes". It follows [the skill](skills/make-deck/SKILL.md) and checks its own work. |
| **From your own code** | `import { parseDeck } from 'exam-rehearsal'`, see below. |

All four use the same [format](docs/deck-format.md) and the same checks. Your decks stay in your browser until you download them.

## Rehearse it

- **Quiz.** The correct answer and the reason appear at once. Wrong answers collect in "My mistakes". A question counts as learned only after two correct answers, the latest one included.
- **Mock exam.** All questions on one page, no hints, the result at the end. Close the tab and continue later.
- **Spoken answers.** Record yourself or type. The app ticks the key points you mentioned, and weak cards come back sooner.
- **Exam ticket.** Random questions, time to prepare, time to answer.
- **Disputed questions.** When textbooks disagree, the deck can say so and explain why, instead of hiding it.
- **Works offline** after the first visit.

![A spoken question: the answer, ticked key points and buttons to grade yourself](docs/images/spoken.png)

**AI in the app is optional.** With a [Gemini API key](https://aistudio.google.com/apikey) in the `GEMINI_API_KEY` environment variable, the app also turns recordings into text and gives feedback on answers. Only then do recordings and answers leave your computer, and they go to Google. Without a key you can type, listen to your recording and tick the points yourself.

## Command line and SDK

In the project folder:

```
npx exam-rehearsal new my-exam.txt               an example to start from
npx exam-rehearsal check my-exam.txt             find mistakes, with line numbers
npx exam-rehearsal convert my-exam.txt my.json   text to JSON or back
npx exam-rehearsal prompt                        the instruction for an AI
```

In your own project, after `npm install github:GredesCerber/exam-rehearsal`:

```js
import { readFileSync } from 'node:fs';
import { parseDeck } from 'exam-rehearsal';

const { deck, errors } = parseDeck(readFileSync('my-exam.txt', 'utf8'));
if (deck) console.log(deck.title, deck.quiz.length);
else console.log(errors);
```

The functions and types are listed in [src/sdk.d.ts](src/sdk.d.ts).

## What is interesting inside

- **One set of rules** ([deck.js](src/lib/deck.js), [text.js](src/lib/text.js)). The editor, the command line, the SDK and the AI skill call the same code and follow the same rules.
- **Pauses are cut out before speech recognition** ([pauses.js](src/lib/pauses.js)). In the first version the model stopped listening after a pause of six seconds and lost most of the answer. Now the browser finds the speech, removes long pauses and sends short parts. It is plain arithmetic on samples, so it is tested without a browser.
- **A deck from a stranger is safe to open.** Pages are built from text nodes only, the deck reader copies known fields and nothing else, and a content security policy blocks inline scripts.
- **The key stays on the server** ([_shared.js](api/_shared.js)). The AI functions refuse requests from pages on other sites, limit how often they can be called, and fall back to a second model when the first is overloaded.
- **No framework, no build step, no runtime dependencies.** The browser runs the files as they are in the repository. Playwright is the only development dependency.

## Tests

```
npm test                                          # logic, format, command line, server with a pretend Gemini
npm ci && npx playwright install chromium
npm run test:e2e                                  # the main paths in a real browser with a pretend microphone
```

## Limits

- The AI functions worked with the real Gemini in the original sites. This rewritten version has been tested only with a pretend one.
- An AI can write a wrong question. The checks find mistakes in the format, not in the facts, so read a deck before you learn from it.
- Key points are found by keywords, so an unusual wording can be missed. You can always correct the ticks.
- Progress lives in one browser and is not synchronised between devices.
- The protection of the AI functions is made for your own computer: a script can get around it. Before putting the app on a public address with your key, add sign-in or a real limit.
- Tested in Chromium. Safari, Firefox and real phones have not been checked.

Built with the help of AI coding agents.

## Licence

[MIT](LICENSE)
