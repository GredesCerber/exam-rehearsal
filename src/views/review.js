import { h, plural } from '../lib/dom.js';
import { matchesQuery } from '../lib/match.js';
import { answered, disputedTag, explanation } from './question.js';

/** All questions with answers. Answers can be covered to test oneself. */
export function review(page, deck) {
  const rows = deck.quiz.map(q => ({
    text: [q.question, ...q.options, q.why].join(' '),
    el: h('details.card', { open: true }, h('summary', h('span.question', q.question), ' ', disputedTag(q)), answered(q), explanation(q))
  }));
  const count = h('span.muted', { role: 'status' });
  const filter = h('input.grow', { type: 'search', placeholder: 'Filter by words', 'aria-label': 'Filter by words', oninput: apply });
  function apply() {
    for (const r of rows) r.el.hidden = !matchesQuery(r.text, filter.value);
    count.textContent = plural(rows.filter(r => !r.el.hidden).length, 'question');
  }
  apply();
  page.show(h('h1', 'All answers'), h('div.row', filter, h('label', h('input', { type: 'checkbox', onchange: e => rows.forEach(r => { r.el.open = !e.target.checked; }) }), ' cover the answers')), count, rows.map(r => r.el));
}
