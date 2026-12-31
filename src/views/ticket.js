import { clock, h, plural } from '../lib/dom.js';
import { drawTicket } from '../lib/pick.js';
import { isKnown, keyOf, setGrade } from '../lib/progress.js';
import { saveProgress, state } from '../lib/storage.js';
import { answerBox, comparison, GRADE } from './answer.js';

/** An oral exam: draw a ticket, prepare, answer against the clock, then see how it went. */
export function ticket(page, deck) {
  const select = (label, options, chosen) => {
    const el = h('select', options.map(([value, name]) => h('option', { value: String(value), selected: value === chosen }, name)));
    return { row: h('label.field', label, el), value: () => Number(el.value) };
  };
  const minutes = m => [m * 60, plural(m, 'minute')];
  const count = select('Questions', [1, 2, 3].filter(n => n <= deck.oral.length).map(n => [n, String(n)]), Math.min(2, deck.oral.length));
  const prepare = select('Time to prepare', [[0, 'none'], minutes(1), minutes(3), minutes(5)], 60);
  const speak = select('Time for an answer', [minutes(1), minutes(2), minutes(3)], 120);
  page.show(h('h1', 'Draw a ticket'), h('p', 'You get random questions, weak ones more often. Prepare, then answer aloud while the clock runs.'),
    h('div.card', count.row, prepare.row, speak.row), h('button.primary', { onclick: () => {
      const questions = drawTicket(deck.oral, count.value(), q => !isKnown(state, keyOf(deck, 'oral', q.id)));
      prepare.value() ? preparation(questions, prepare.value(), speak.value()) : answer(questions, 0, speak.value(), []);
    } }, 'Draw'));

  /** Counts down and goes below zero, like a real examiner's watch. Stops by itself when it leaves the page. */
  function countdown(seconds, onZero) {
    const el = h('span.clock', { role: 'timer' }, clock(seconds)), end = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const left = (end - Date.now()) / 1000;
      el.textContent = clock(left);
      el.classList.toggle('over', left < 0);
      if (left <= 0 && onZero) { stop(); onZero(); }
    }, 250);
    const stop = () => clearInterval(timer);
    page.onLeave(stop);
    return { el, stop };
  }

  function preparation(questions, seconds, limit) {
    const go = () => { timer.stop(); answer(questions, 0, limit, []); };
    const timer = countdown(seconds, go);
    page.show(h('h1', 'Prepare'), h('ol.card', questions.map(q => h('li', { lang: deck.language }, q.question))), h('div.dock', h('span.grow', 'Time left ', timer.el), h('button.primary', { onclick: go }, 'I am ready')));
  }

  function answer(questions, index, limit, results) {
    const q = questions[index], box = answerBox(page, deck, q), timer = countdown(limit);
    const done = h('button.primary', { onclick: async () => {
      done.disabled = true;
      timer.stop();
      const said = await box.finish();
      if (!done.isConnected) return;
      if (!said) { done.disabled = false; done.textContent = 'Go on without the recording'; return; }
      let grade = 1;
      const last = index + 1 === questions.length;
      const result = comparison(deck, q, said, g => { grade = g; });
      page.show(h('article.card', h('h1.question', { lang: deck.language }, q.question), result), h('div.dock', h('button.primary', { onclick: () => {
        box.dispose();
        const given = grade; // an AI reply that comes after this click changes grade, and a change may be applied again later
        saveProgress(s => setGrade(s, keyOf(deck, 'oral', q.id), given));
        const all = [...results, { q, grade: given }];
        last ? summary(all) : answer(questions, index + 1, limit, all);
      } }, last ? 'See the result' : 'Next question')));
    } }, 'I have finished');
    page.show(h('p', `Question ${index + 1} of ${questions.length}`), h('article.card', h('h1.question', { lang: deck.language }, q.question), box.el), h('div.dock', h('span.grow', 'Time left ', timer.el), done));
  }

  function summary(results) {
    page.show(h('h1', 'How it went'), h('ul.card.plain', results.map(r => h('li', h('span.tag.g' + r.grade, GRADE[r.grade]), ' ', r.q.question))),
      h('div.row', h('button.primary', { onclick: () => page.go(`#/${deck.id}/ticket`) }, 'Another ticket'), h('a.button', { href: `#/${deck.id}/cards/weak` }, 'Weak cards'), h('a.button', { href: `#/${deck.id}` }, 'Back to the deck')));
  }
}
