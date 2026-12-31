import { choose, h, plural } from '../lib/dom.js';
import { range, shuffle } from '../lib/pick.js';
import { keyOf, recordAnswer, recordBest } from '../lib/progress.js';
import { loadExam, onExamChange, saveDraft, saveExam, saveProgress } from '../lib/storage.js';
import { answered, disputedTag, explanation } from './question.js';

/** The whole exam on one page: no hints, answers can be changed, the result comes at the end. Survives a reload. */
export function mock(page, deck) {
  const byId = new Map(deck.quiz.map(q => [q.id, q]));
  // Another tab went on with this exam: open it again, so the next answer here is added to the ones given there and does not replace them.
  const unfollow = onExamChange(deck, () => {
    const y = window.scrollY;
    document.querySelector('dialog')?.close(); // it asks about the older answers
    page.go(location.hash);
    window.scrollTo(0, y);
  });
  page.onLeave(unfollow);
  const unfinished = loadExam(deck);
  if (unfinished) return exam(unfinished);

  const sizes = [10, 20, 40].filter(n => n < deck.quiz.length).concat(deck.quiz.length);
  page.show(h('h1', 'Mock exam'), h('p', 'All questions are on one page. There are no hints, you can change an answer, and the result comes at the end. You can close the tab and continue later.'),
    h('div.stack', sizes.map(n => h('button', { onclick: () => begin(n) }, n === deck.quiz.length ? `All ${plural(n, 'question')}` : `${n} random questions`))));

  function begin(n) {
    const fresh = { list: shuffle(deck.quiz).slice(0, n).map(q => [q.id, shuffle(range(q.options.length))]), answers: {} };
    saveExam(deck, fresh);
    exam(fresh);
  }

  function exam({ list, answers }) {
    const total = list.length, count = () => list.filter(([id]) => Object.hasOwn(answers, id)).length;
    const counter = h('b.grow', { role: 'status' });
    const update = () => { counter.textContent = `Answered ${count()} of ${total}`; };
    const questions = list.map(([id, order], i) => {
      const q = byId.get(id);
      return h('fieldset.card', h('legend', `Question ${i + 1}`), h('p.question', q.question),
        order.map(k => h('label.choice', h('input', { type: 'radio', name: id, checked: answers[id] === k, onchange: () => { answers[id] = k; saveExam(deck, { list, answers }); update(); } }), h('span', q.options[k]))));
    });
    async function end() {
      const missing = total - count();
      const decision = missing
        ? await choose(`${plural(missing, 'question')} left`, 'Questions without an answer count as wrong.', [['Show me the first one', 'show'], ['Finish anyway', 'finish']])
        : await choose('Finish the exam?', 'You will not be able to change the answers.', [['Finish', 'finish'], ['Go back', null]]);
      if (decision === 'finish') finish({ list, answers });
      if (decision === 'show') { const first = questions[list.findIndex(([id]) => !Object.hasOwn(answers, id))]; first.scrollIntoView({ block: 'center' }); first.querySelector('input').focus({ preventScroll: true }); }
    }
    update();
    page.show(h('h1', 'Mock exam'), questions, h('div.dock', counter, h('button.primary', { onclick: end }, 'Finish')));
  }

  function finish({ list, answers }) {
    unfollow(); // the result stays on the page
    saveDraft('mock', deck.id, null);
    const rows = list.map(([id, order], i) => ({ q: byId.get(id), order, picked: answers[id], number: i + 1 }));
    const wrong = rows.filter(r => r.picked !== r.q.answer), right = rows.length - wrong.length, percent = Math.round(right / rows.length * 100);
    // A skipped question lowers the score but says nothing about what the student knows, so progress is not touched.
    saveProgress(s => {
      for (const r of rows) if (r.picked !== undefined) recordAnswer(s, keyOf(deck, 'quiz', r.q.id), r.picked === r.q.answer);
      if (rows.length === deck.quiz.length) recordBest(s, `${deck.id}/all`, percent);
    });
    page.show(h('h1', `${right} of ${rows.length} correct, ${percent}%`),
      h('p', wrong.length ? 'Below are the questions to work on. They are also waiting under "My mistakes", except the skipped ones.' : 'Every answer is correct.'),
      h('div.row', h('button.primary', { onclick: () => page.go(`#/${deck.id}/mock`) }, 'Another exam'), h('a.button', { href: `#/${deck.id}` }, 'Back to the deck')),
      wrong.map(r => h('article.card', h('p.muted', `Question ${r.number}${r.picked === undefined ? ', skipped' : ''}`), h('h2.question', r.q.question, ' ', disputedTag(r.q)), answered(r.q, r.picked, r.order), explanation(r.q))));
  }
}
