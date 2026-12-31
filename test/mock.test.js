// An unfinished mock exam whose deck was edited meanwhile or that is open in two tabs, with a pretend page.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

class Node {
  constructor(tag) { this.tag = tag; this.children = []; this.style = {}; this.name = ''; this.checked = false; this.textContent = ''; this.onclick = this.onchange = null; }
  setAttribute() {}
  append(...children) { this.children.push(...children); if (children.every(c => typeof c === 'string')) this.textContent = children.join(''); }
}
const define = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, value });
define('Node', Node);
let stored, listeners = new Set(), dialog = null, full = false;
define('document', { createElement: tag => new Node(tag), querySelector: () => dialog });
define('window', { scrollY: 0, scrollTo() {}, addEventListener: (name, fn) => listeners.add(fn), removeEventListener: (name, fn) => listeners.delete(fn) });
define('location', { hash: '#/d/mock' });
define('localStorage', { getItem: key => stored.get(key) ?? null, setItem: (key, value) => { if (full) throw new Error('QuotaExceededError'); stored.set(key, value); }, removeItem: key => stored.delete(key) });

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
beforeEach(() => { stored = new Map(); listeners.clear(); dialog = null; full = false; saveDraft('mock', 'd', null); });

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

/** Opens the exam like the router does: the same address again leaves the page first. */
function openTab(deck) {
  let leave = [];
  const tab = { ...page, onLeave: fn => leave.push(fn), go: () => { leave.forEach(fn => fn()); leave = []; mock(tab, deck); } };
  tab.go();
}
/** What the browser does in this tab when another one stores something. */
function otherTab(change) {
  const draft = change(JSON.parse(stored.get(KEY) ?? 'null'));
  draft ? stored.set(KEY, JSON.stringify(draft)) : stored.delete(KEY);
  for (const fn of [...listeners]) fn({ key: KEY });
}
const answers = () => JSON.parse(stored.get(KEY)).answers;

test('two tabs: an answer is added to the answers of the other tab', () => {
  openTab(before);
  all(shown, el => el.tag === 'button').at(-1).onclick();
  otherTab(draft => ({ ...draft, answers: { river: 'Volga' } }));
  assert.deepEqual(chosen(), ['Volga']);
  assert.ok(texts().includes('Answered 1 of 2'));
  pick('Baikal');
  assert.deepEqual(answers(), { river: 'Volga', lake: 'Baikal' });
  assert.equal(listeners.size, 1);
});

test('two tabs: an exam that the other tab ended or began again is not brought back', () => {
  openTab(before);
  all(shown, el => el.tag === 'button').at(-1).onclick();
  pick('Rhine');
  let closed = 0;
  dialog = { close: () => { closed++; } };
  otherTab(() => null);
  assert.equal(closed, 1, 'a question about the older exam is closed');
  assert.ok(texts().includes('All 2 questions'));
  otherTab(() => ({ list: [['lake', [1, 0]]], answers: { lake: 'Ladoga' } }));
  assert.deepEqual(chosen(), ['Ladoga']);
  assert.deepEqual(choices().map(c => c.text), ['Ladoga', 'Baikal']);
});

test('two tabs: an exam continued in the other tab is up to date when this one comes back to it', () => {
  begin(before);
  pick('Rhine');
  listeners.clear(); // this tab shows another page now
  otherTab(draft => ({ ...draft, answers: { river: 'Volga', lake: 'Baikal' } }));
  deckPage(page, before);
  assert.ok(texts().includes('answered 2 of 2'));
  mock(page, before);
  assert.deepEqual(chosen().toSorted(), ['Baikal', 'Volga']);
});

test('a full storage: the exam goes on in this tab', () => {
  full = true;
  begin(before);
  pick('Volga');
  mock(page, before);
  assert.deepEqual(chosen(), ['Volga']);
});
