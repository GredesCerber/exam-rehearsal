import { bar, h } from '../lib/dom.js';
import { chunks, range, shuffle } from '../lib/pick.js';
import { isMistake, keyOf, recordAnswer, recordBest } from '../lib/progress.js';
import { saveProgress, state } from '../lib/storage.js';
import { SET } from './deck.js';
import { answered, disputedTag, explanation } from './question.js';

function pick(deck, mode) {
  if (mode === 'all') return deck.quiz;
  if (mode === 'mistakes') return deck.quiz.filter(q => isMistake(state, keyOf(deck, 'quiz', q.id)));
  return chunks(deck.quiz, SET)[Number(mode) - 1] ?? [];
}

/** One question at a time; the right answer and the explanation are shown at once. */
export function quiz(page, deck, mode, questions = pick(deck, mode)) {
  const home = `#/${deck.id}`;
  if (!questions.length) return page.go(home);
  const list = shuffle(questions), results = [];
  let index = 0, onKey = null;
  const keys = e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) onKey?.(e); };
  document.addEventListener('keydown', keys);
  page.onLeave(() => document.removeEventListener('keydown', keys));

  function ask() {
    const q = list[index], order = shuffle(range(q.options.length)); // options move, so their places cannot be memorised
    const box = h('div', h('div.options', order.map((k, i) => h('button.option', { onclick: () => answer(k) }, h('kbd', String(i + 1)), h('span', q.options[k])))));
    const answer = k => {
      const right = k === q.answer;
      recordAnswer(state, keyOf(deck, 'quiz', q.id), right);
      saveProgress();
      results.push({ q, picked: k, right });
      const next = h('button.primary', { onclick: forward }, index + 1 < list.length ? 'Next' : 'See the result');
      box.replaceChildren(answered(q, k, order), h('p', { role: 'status', className: right ? 'verdict good' : 'verdict bad' }, right ? 'Correct' : 'Not this time'), explanation(q) ?? '', next);
      next.focus();
      onKey = null; // Enter and Space now press the focused button
    };
    onKey = e => { const k = order[Number(e.key) - 1]; if (k !== undefined) answer(k); };
    page.show(h('div.row', h('span.grow', `Question ${index + 1} of ${list.length}`), h('button.small', { onclick: () => (results.length ? finish() : page.go(home)) }, 'Stop here')),
      bar(index / list.length, 'Quiz progress'), h('article.card', h('h1.question', q.question, ' ', disputedTag(q)), box));
  }
  function forward() { index++; index < list.length ? ask() : finish(); }

  function finish() {
    onKey = null;
    const right = results.filter(r => r.right).length, wrong = results.filter(r => !r.right), percent = Math.round(right / results.length * 100);
    if (results.length === list.length && mode !== 'mistakes') { recordBest(state, `${deck.id}/${mode}`, percent); saveProgress(); }
    page.show(h('h1', `${right} of ${results.length} correct`), bar(right / results.length, 'Result'),
      h('div.row', wrong.length > 0 && h('button.primary', { onclick: () => { document.removeEventListener('keydown', keys); quiz(page, deck, 'mistakes', wrong.map(r => r.q)); } }, `Repeat the ${wrong.length} wrong`),
        h('button', { onclick: () => page.go(location.hash) }, 'Once more'), h('a.button', { href: home }, 'Back to the deck')),
      wrong.map(r => h('article.card', h('h2.question', r.q.question), answered(r.q, r.picked), explanation(r.q))));
  }
  ask();
}
