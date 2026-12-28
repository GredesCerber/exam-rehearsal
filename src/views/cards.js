import { bar, h } from '../lib/dom.js';
import { requeue, shuffle } from '../lib/pick.js';
import { isKnown, keyOf, setGrade } from '../lib/progress.js';
import { saveProgress, state } from '../lib/storage.js';
import { answerBox, comparison, GRADE } from './answer.js';

/** Spoken questions one by one. A weak card comes back a few cards later, until it is known. */
export function cards(page, deck, mode) {
  const weak = deck.oral.filter(q => !isKnown(state, keyOf(deck, 'oral', q.id)));
  let queue = shuffle(mode === 'weak' && weak.length ? weak : deck.oral);
  const total = queue.length;

  function show() {
    if (!queue.length) return page.show(h('h1', 'All cards done'), h('p', 'Come back in a few hours or tomorrow: a repeat after a pause lasts longer than one right away.'), h('a.button', { href: `#/${deck.id}` }, 'Back to the deck'));
    const q = queue[0], box = answerBox(page, deck, q);
    const check = h('button.primary', { onclick: async () => {
      check.disabled = true;
      const answer = await box.finish();
      if (!check.isConnected) return;
      if (!answer) { check.disabled = false; check.textContent = 'Go on without the recording'; return; }
      const grades = [1, 2, 3].map(g => h('button', { onclick: () => { box.dispose(); rate(q, g); } }, GRADE[g]));
      check.replaceWith(comparison(deck, q, answer, g => grades.forEach((b, i) => { b.className = i + 1 === g ? 'primary' : ''; })), h('div.dock', h('span.grow', 'How was it?'), grades));
    } }, 'Compare with the key points');
    page.show(h('p', `${queue.length} left`), bar(1 - queue.length / total, 'Cards done'), h('article.card', h('h1.question', { lang: deck.language }, q.question), box.el, check));
  }
  function rate(q, grade) {
    setGrade(state, keyOf(deck, 'oral', q.id), grade);
    saveProgress();
    queue = requeue(queue, grade);
    show();
  }
  show();
}
