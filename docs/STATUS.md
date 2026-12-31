# Status

Updated: 2026-12-31

## Goal
A finished portfolio project: a toolkit for exam preparation that anyone can run and fill with their own questions.

## Done
- 2026-12-28: first version, rewritten from three private sites. Text format, SDK, command line tool, deck editor and a skill for AI agents.
- 2026-12-31, in a draft PR: open tabs no longer overwrite each other's progress (#1). From #2: language codes with digits, the note about built-in decks that did not load, and fresh files when the browser has no space for the offline copy. A ticket keeps the grade of the click when the AI answers later. `npm test` and `npm run validate` were run here; all browser tests passed in CI, before the change to the ticket.

## Decisions
- Plain JavaScript without a build step: the original code was plain JavaScript, and the app starts without installing anything.
- One text format for people, AI and programs; JSON is the second form of the same deck.
- The original question banks stay private: they belong to the university.

## Open
- Changing the order of the options in an own deck during an unfinished mock exam moves the saved answer to another option (#2).
- The AI functions have not been run against the real Gemini since the rewrite.
- Safari, Firefox and real phones have not been checked.
