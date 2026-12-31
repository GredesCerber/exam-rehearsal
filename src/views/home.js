import { bar, choose, h, plural } from '../lib/dom.js';
import { forgetDeck, isKnown, isLearned, keyOf } from '../lib/progress.js';
import { loadDraft, loadOwnDecks, saveDraft, saveOwnDecks, saveProgress, state } from '../lib/storage.js';

const mastered = deck => deck.quiz.filter(q => isLearned(state, keyOf(deck, 'quiz', q.id))).length + deck.oral.filter(q => isKnown(state, keyOf(deck, 'oral', q.id))).length;

export function home(page, { builtIn, own, missing }) {
  const card = (deck, mine) => {
    const total = deck.quiz.length + deck.oral.length, done = mastered(deck);
    return h('article.card', h('h2', h('a', { href: '#/' + deck.id }, deck.title)), deck.about && h('p', deck.about),
      h('p.muted', [deck.quiz.length && plural(deck.quiz.length, 'quiz question'), deck.oral.length && plural(deck.oral.length, 'spoken question')].filter(Boolean).join(', ')),
      bar(done / total, 'Learned'), h('div.row', h('span.muted.grow', `Learned ${done} of ${total}`),
        mine && [h('a.button.small', { href: '#/+/' + deck.id, 'aria-label': `Edit ${deck.title}` }, 'Edit'), h('button.small', { onclick: () => remove(deck), 'aria-label': `Remove ${deck.title}` }, 'Remove')]));
  };

  async function remove(deck) {
    if (await choose(`Remove "${deck.title}"?`, 'The deck and your progress in it will be deleted from this browser.', [['Keep it', null], ['Remove', 'yes']]) !== 'yes') return;
    saveOwnDecks(loadOwnDecks().filter(d => d.id !== deck.id)); // read again: another tab may have added a deck
    saveProgress(s => forgetDeck(s, deck.id));
    saveDraft('mock', deck.id, null);
    saveDraft('make', deck.id, null);
    page.go('#/');
  }

  page.show(h('h1', 'What are you preparing for?'),
    h('p', 'Your progress stays in this browser. No account, no tracking.'),
    missing && h('p.note', builtIn.length ? 'Some built-in decks could not be loaded.' : 'The built-in decks could not be loaded.'),
    builtIn.map(d => card(d, false)), own.map(d => card(d, true)),
    h('section.card.add', h('h2', 'Your own exam'), h('p', 'Write the questions yourself, let an AI make them from your notes, or open a file.'),
      h('a.button', { href: '#/+' }, loadDraft('make', '+') ? 'Continue your deck' : 'Make a deck')));
}
