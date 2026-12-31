# Status

Updated: 2027-01-01

## Goal
A finished portfolio project: a toolkit for exam preparation that anyone can run and fill with their own questions.

## Done
- 2026-12-28: first version, rewritten from three private sites. Text format, SDK, command line tool, deck editor and a skill for AI agents.
- 2026-12-31: open tabs no longer overwrite each other's progress (#1). From #2: language codes with digits, the note about built-in decks that did not load, and fresh files when the browser has no space for the offline copy. A ticket keeps the grade of the click when the AI answers later. All tests, the browser ones included, passed in CI.
- 2026-12-31: an answer in an unfinished mock exam stays with its option when the options are reordered in an own deck (#4, closes #2).
- 2027-01-01: a mock exam open in two tabs goes on from the latest answers instead of an older copy. Keywords are found next to any apostrophe ("DNS's", "l'ADN"). Deck files that start with a byte order mark are read by the command line too, as JSON and with a code block.

## Decisions
- Plain JavaScript without a build step: the original code was plain JavaScript, and the app starts without installing anything.
- One text format for people, AI and programs; JSON is the second form of the same deck.
- An unfinished mock exam stores answers as the text of the option. If that option is reworded or removed, the question counts as not answered. Exams saved earlier, with positions, still open.
- The original question banks stay private: they belong to the university.

## Open
Nothing is planned: from here on only real breakage gets fixed. These checks wait for the owner:
- The AI functions have not been run against the real Gemini since the rewrite.
- Safari, Firefox and real phones have not been checked.
