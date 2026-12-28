# Exam Rehearsal

Static site in plain JavaScript (ES modules) without a build step, a small SDK with a command line tool, and three server functions. English only.

**Asked to make a test, quiz or deck from study material?** Follow `skills/make-deck/SKILL.md`. Everything below is for changing the project itself.

- `src/lib` is logic without the page, except `dom.js`, `storage.js` and `recorder.js`. `src/views` has one file per page.
- `src/sdk.js` is the public API, with types in `src/sdk.d.ts`. `bin/exam-rehearsal.mjs` is a thin layer over it.
- The deck format lives in `src/lib/text.js` (text) and `src/lib/deck.js` (rules). A change there also needs `docs/deck-format.md`, `src/lib/prompt.js` and `src/sdk.d.ts`.
- `api` holds functions in the web-standard form (`export function POST(request)`). `scripts/serve.mjs` runs them locally.
- `decks` holds the demo decks.

Rules:
- Build pages with `h()` from `src/lib/dom.js`. Never use `innerHTML`: decks come from strangers.
- A new file of the site goes into the list in `sw.js`; a test checks it.
- No runtime dependencies. No real exam questions, names or university materials: the demo questions are written for this project.
- Before a commit: `npm test`; after a change in `src`, also `npm run test:e2e` (`CHROMIUM` can point to an installed browser).
