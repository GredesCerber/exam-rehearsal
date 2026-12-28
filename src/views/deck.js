import { bar, h, plural } from '../lib/dom.js';
import { chunks } from '../lib/pick.js';
import { isKnown, isLearned, isMistake, keyOf } from '../lib/progress.js';
import { loadDraft, state } from '../lib/storage.js';

export const SET = 10;

export function deckPage(page, deck) {
  const key = q => keyOf(deck, 'quiz', q.id);
  const learned = list => list.filter(q => isLearned(state, key(q))).length;
  const best = mode => { const b = state.best[`${deck.id}/${mode}`]; return b === undefined ? '' : `, best ${b}%`; };
  const link = (hash, title, about) => h('a.card.link', { href: `#/${deck.id}/${hash}` }, h('b', title), h('span.muted', about));

  const mistakes = deck.quiz.filter(q => isMistake(state, key(q))).length;
  const known = deck.oral.filter(q => isKnown(state, keyOf(deck, 'oral', q.id))).length;
  const draft = loadDraft('mock', deck.id);

  page.show(h('h1', deck.title), deck.about && h('p', deck.about),
    deck.quiz.length > 0 && h('section', h('h2', 'Quiz'),
      bar(learned(deck.quiz) / deck.quiz.length, 'Learned quiz questions'),
      h('p.muted', `Learned ${learned(deck.quiz)} of ${deck.quiz.length}. A question is learned after two correct answers, the latest one included.`),
      h('div.grid', chunks(deck.quiz, SET).map((set, i) => link(`quiz/${i + 1}`, `Questions ${i * SET + 1} to ${i * SET + set.length}`, `learned ${learned(set)} of ${set.length}${best(i + 1)}`))),
      h('div.grid',
        mistakes ? link('quiz/mistakes', 'My mistakes', `${plural(mistakes, 'question')} answered wrong last time`) : h('div.card.link.off', h('b', 'My mistakes'), h('span.muted', 'none right now')),
        link('quiz/all', 'Whole quiz', `${plural(deck.quiz.length, 'question')}${best('all')}`),
        link('mock', draft ? 'Continue the mock exam' : 'Mock exam', draft ? `answered ${Object.keys(draft.answers).length} of ${draft.list.length}` : 'one page, no hints, result at the end'),
        link('review', 'Read all answers', 'with explanations and a filter'))),
    deck.oral.length > 0 && h('section', h('h2', 'Spoken answers'),
      bar(known / deck.oral.length, 'Known spoken questions'), h('p.muted', `You know ${known} of ${deck.oral.length}.`),
      h('div.grid', link('cards/all', 'Cards', 'answer aloud, then compare with the key points'),
        known > 0 && known < deck.oral.length && link('cards/weak', 'Weak cards', plural(deck.oral.length - known, 'question')),
        link('ticket', 'Draw a ticket', 'random questions, time to prepare, time to answer'))));
}
