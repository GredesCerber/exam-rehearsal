// An unfinished mock exam whose deck was edited meanwhile, with a pretend page.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

class Node {
  constructor(tag) { this.tag = tag; this.children = []; this.style = {}; this.name = ''; this.checked = false; this.textContent = ''; this.onclick = this.onchange = null; }
  setAttribute() {}
  append(...children) { this.children.push(...children); if (children.every(c => typeof c === 'string')) this.textContent = children.join(''); }
}
const define = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, value });
define('Node', Node);
define('document', { createElement: tag => new Node(tag) });
let stored;
define('localStorage', { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key) });

const { deckPage } = await import('../src/views/deck.js');
const { mock } = await import('../src/views/mock.js');
const { saveDraft } = await import('../src/lib/storage.js');

const KEY = 'exam-rehearsal:mock:d';
const deckWith = (...options) => ({ id: 'd', title: 'Rivers', quiz: [
  { id: 'river', question: 'Longest river in Europe?', options, answer: options.indexOf('Volga'), why: '', disputed: [] },
  { id: 'lake', question: 'Deepest lake?', options: ['Baikal', 'Ladoga'], answer: 0, why: '', disputed: [] }
], oral: [] });
const before = deckWith('Danube', 'Volga', 'Rhine');

const all = (el, match) => [...(match(el) ? [el] : []), ...(el.children ?? []).flatMap(c => all(c, match))];
let shown;
const page = { show: (...parts) => { shown = { children: parts.flat(Infinity).filter(Boolean) }; }, onLeave() {}, go() {} };
const texts = () => all(shown, el => el.textContent).map(el => el.textContent);
/** Every option on the page as { text, input }. */
const choices = () => all(shown, el => el.tag === 'label').map(({ children: [input, text] }) => ({ text: text.textContent, input }));
const chosen = () => choices().filter(c => c.input.checked).map(c => c.text);
const pick = text => choices().find(c => c.text === text).input.onchange();
const begin = deck => { mock(page, deck); all(shown, el => el.tag === 'button').at(-1).onclick(); };
beforeEach(() => { stored = new Map(); saveDraft('mock', 'd', null); });

test('a saved answer stays with its option when the options are reordered', () => {
  begin(before);
  pick('Volga');
  pick('Ladoga');
  mock(page, before);
  assert.deepEqual(chosen().toSorted(), ['Ladoga', 'Volga']);
  mock(page, deckWith('Volga', 'Rhine', 'Danube'));
  assert.deepEqual(chosen().toSorted(), ['Ladoga', 'Volga']);
  assert.deepEqual(choices().map(c => c.text).toSorted(), ['Baikal', 'Danube', 'Ladoga', 'Rhine', 'Volga']);
  pick('Danube'); // and is saved again with the new order
  mock(page, before);
  assert.deepEqual(chosen().toSorted(), ['Danube', 'Ladoga']);
});

test('an answer is cleared when its option is gone, the question stays', () => {
  begin(before);
  pick('Rhine');
  pick('Baikal');
  const edited = deckWith('Danube', 'Volga', 'Ural');
  deckPage(page, edited);
  assert.ok(texts().includes('answered 1 of 2'));
  mock(page, edited);
  assert.deepEqual(chosen(), ['Baikal']);
  assert.ok(texts().includes('Answered 1 of 2'));
});

test('a question with another number of options leaves the exam', () => {
  begin(before);
  pick('Volga');
  pick('Baikal');
  const edited = deckWith('Danube', 'Volga');
  deckPage(page, edited);
  assert.ok(texts().includes('answered 1 of 1'));
  mock(page, edited);
  assert.deepEqual(chosen(), ['Baikal']);
});

test('an unfinished exam saved by an earlier version opens with its answers and goes on', () => {
  // Earlier versions stored the position of the option, not its text.
  stored.set(KEY, JSON.stringify({ list: [['river', [2, 0, 1]], ['lake', [1, 0]]], answers: { river: 1 } }));
  deckPage(page, before);
  assert.ok(texts().includes('answered 1 of 2'));
  mock(page, before);
  assert.deepEqual(choices().map(c => c.text), ['Rhine', 'Danube', 'Volga', 'Ladoga', 'Baikal']);
  assert.deepEqual(chosen(), ['Volga']);
  pick('Baikal');
  mock(page, deckWith('Volga', 'Danube', 'Rhine'));
  assert.deepEqual(chosen().toSorted(), ['Baikal', 'Volga']);
});
