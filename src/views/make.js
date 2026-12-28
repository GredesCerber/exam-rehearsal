import { choose, h, plural } from '../lib/dom.js';
import { EXAMPLE, PROMPT } from '../lib/prompt.js';
import { loadDraft, loadOwnDecks, saveDraft, saveOwnDecks } from '../lib/storage.js';
import { formatDeck, readAny } from '../lib/text.js';

const MAX_FILE = 2 * 1024 * 1024;
const REPOSITORY = 'https://github.com/GredesCerber/exam-rehearsal/blob/main/';

/** Write a deck by hand, paste one made by an AI, or edit an own deck. The text is checked while typing and kept as a draft. */
export function make(page, { builtIn, own }, id) {
  const editing = own.find(d => d.id === id), draftId = editing?.id ?? '+';
  const original = editing ? formatDeck(editing) : EXAMPLE;
  const editor = h('textarea.code', { rows: 22, spellcheck: false, 'aria-label': 'Deck text', value: loadDraft('make', draftId) ?? original, oninput: changed });
  const status = h('div', { role: 'status' });
  const save = h('button.primary', { onclick: store }, 'Save the deck');
  const download = h('button', { onclick: () => { const deck = check(); if (deck) downloadDeck(deck); } }, 'Download');
  const reset = h('button', { onclick: restore }, editing ? 'Undo all changes' : 'Start over');
  let timer;

  function changed() {
    saveDraft('make', draftId, editor.value === original ? null : editor.value);
    clearTimeout(timer);
    timer = setTimeout(check, 250);
  }
  function check() {
    const { deck, errors } = readAny(editor.value);
    save.disabled = download.disabled = !deck;
    reset.hidden = editor.value === original;
    status.replaceChildren(deck
      ? h('p.verdict.good', `Ready: ${plural(deck.quiz.length, 'quiz question')}, ${plural(deck.oral.length, 'spoken question')}`)
      : h('div.note', h('b', 'Not ready yet'), h('ul', errors.map(e => h('li', e)))));
    return deck;
  }
  async function store() {
    const deck = check();
    if (!deck) return;
    const say = text => status.replaceChildren(h('p.note.bad', text));
    if (builtIn.some(d => d.id === deck.id)) return say(`"${deck.id}" is a built-in deck. Add a line "id: my-${deck.id}" under the title.`);
    const decks = loadOwnDecks(), taken = decks.some(d => d.id === deck.id);
    if (taken && deck.id !== editing?.id && await choose(`Replace "${decks.find(d => d.id === deck.id).title}"?`, 'You already have a deck with this id. Progress stays with the questions whose ids did not change.', [['Replace', 'yes'], ['Cancel', null]]) !== 'yes') return;
    if (!saveOwnDecks([...decks.filter(d => d.id !== deck.id), deck])) return say('The browser has no space left for this deck. Download it instead.');
    saveDraft('make', draftId, null);
    saveDraft('make', deck.id, null); // an older unfinished edit of the same deck must not come back over this one
    page.go('#/' + deck.id);
  }
  async function restore() {
    if (await choose('Drop your changes?', editing ? 'The text goes back to the saved deck.' : 'The text goes back to the example.', [['Keep them', null], ['Drop', 'yes']]) !== 'yes') return;
    replace(original);
  }
  function replace(text) { editor.value = text; saveDraft('make', draftId, text === original ? null : text); check(); }

  async function open(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE) return status.replaceChildren(h('p.note.bad', 'The file is larger than 2 MB.'));
    if (editor.value !== original && await choose('Replace the text?', 'Your unsaved changes will be lost.', [['Keep them', null], ['Replace', 'yes']]) !== 'yes') return;
    const text = await file.text(), { deck } = readAny(text);
    replace(deck ? formatDeck(deck) : text); // JSON is shown in the text format; a broken file as it is, with its mistakes
  }

  const copied = h('p.muted', { role: 'status' });
  async function copyPrompt() {
    try { await navigator.clipboard.writeText(PROMPT); copied.textContent = 'Copied. Paste it into the chat and add your material after it.'; }
    catch { copied.replaceChildren('Copy this text:', h('textarea.code', { rows: 8, readOnly: true, value: PROMPT, 'aria-label': 'Instruction for AI' })); }
  }

  page.onLeave(() => clearTimeout(timer));
  page.show(h('h1', editing ? 'Edit the deck' : 'Make a deck'),
    h('p', 'Start every line with a mark: ', [['?', 'question'], ['+', 'correct'], ['-', 'wrong'], ['!', 'explanation'], ['??', 'spoken question'], ['*', 'key point | keywords'], ['=', 'sample answer']].map(([mark, text]) => h('span.mark', h('kbd', mark), ' ', text)), h('a', { href: REPOSITORY + 'docs/deck-format.md' }, 'All rules')),
    editor, status,
    h('div.row', save, download, h('label.button', 'Open a file', h('input.visually-hidden', { type: 'file', accept: '.txt,.json', onchange: open })), reset),
    h('section.card', h('h2', 'Let an AI write it'),
      h('p', h('b', 'Any AI chat. '), 'Copy the instruction, add your notes, then paste the whole reply into the field above.'),
      h('button', { onclick: copyPrompt }, 'Copy the instruction'), copied,
      h('p', h('b', 'An AI agent (Claude Code, Codex). '), 'Open this project in it and say: "Make a deck from my notes". It follows ', h('a', { href: REPOSITORY + 'skills/make-deck/SKILL.md' }, 'a ready skill'), ' and checks its own work.'),
      h('p.muted', 'AI makes mistakes. Read the questions before you learn from them.')));
  check();
}

export function downloadDeck(deck) {
  const url = URL.createObjectURL(new Blob([formatDeck(deck)], { type: 'text/plain' }));
  h('a', { href: url, download: deck.id + '.txt' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
