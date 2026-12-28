// How one multiple-choice question looks after it has been answered. Shared by the quiz, the mock exam and the review list.
import { h } from '../lib/dom.js';

const LABEL = { possible: 'could also be right', rejected: 'often chosen, but marked wrong' };

export function explanation(question) {
  if (!question.why && !question.disputed.length) return null;
  return h('div.why', question.why && h('p', question.why),
    question.disputed.map(d => h('p.' + d.status, h('b', `${question.options[d.option]}: ${LABEL[d.status]}. `), d.reason)));
}

export const disputedTag = question => question.disputed.length > 0 && h('span.tag', 'disputed');

export function answered(question, picked, order = question.options.map((_, i) => i)) {
  return h('ul.options', order.map(k => h('li' + (k === question.answer ? '.right' : k === picked ? '.wrong' : ''), question.options[k],
    k === question.answer ? h('em', picked === k ? 'your answer, correct' : 'correct') : k === picked && h('em', 'your answer'))));
}
