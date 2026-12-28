#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { EXAMPLE, formatDeck, PROMPT, readAny } from '../src/sdk.js';

const HELP = `Exam Rehearsal

  exam-rehearsal new <file.txt>       write an example deck to start from
  exam-rehearsal check <file...>      find mistakes in decks (.txt or .json)
  exam-rehearsal convert <from> <to>  .txt to .json or back
  exam-rehearsal prompt               print the instruction for an AI chat
  exam-rehearsal start                open the app on http://localhost:4173
`;
const stop = message => { console.error(message); process.exit(1); };
const load = file => { try { return readAny(readFileSync(file, 'utf8')); } catch (e) { return { deck: null, errors: [e.code === 'ENOENT' ? 'no such file' : e.message] }; } };
const fresh = file => { if (existsSync(file)) stop(`${file} already exists, nothing was written`); return file; };

const [command, ...args] = process.argv.slice(2);
if (command === 'new' && args.length === 1) {
  writeFileSync(fresh(args[0]), EXAMPLE);
  console.log(`${args[0]} is ready. Edit it, then run: exam-rehearsal check ${args[0]}`);
} else if (command === 'check' && args.length) {
  for (const file of args) {
    const { deck, errors } = load(file);
    if (deck) console.log(`${file}: ok, ${deck.quiz.length} quiz and ${deck.oral.length} spoken questions`);
    else { process.exitCode = 1; console.error(`${file}: not ready\n  ${errors.join('\n  ')}`); }
  }
} else if (command === 'convert' && args.length === 2) {
  const { deck, errors } = load(args[0]);
  if (!deck) stop(`${args[0]}: not ready\n  ${errors.join('\n  ')}`);
  writeFileSync(fresh(args[1]), args[1].endsWith('.json') ? JSON.stringify(deck, null, 2) + '\n' : formatDeck(deck));
  console.log(`${args[1]} is ready`);
} else if (command === 'prompt') process.stdout.write(PROMPT);
else if (command === 'start') await import('../scripts/serve.mjs').then(m => m.start());
else if (!command || command === 'help' || command === '--help') console.log(HELP);
else stop(HELP);
