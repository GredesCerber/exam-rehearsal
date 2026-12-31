// Progress when the app is open in more than one tab, and when the browser refuses to store it.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { forgetDeck, isKnown, isMistake, recordAnswer, recordBest, setGrade } from '../src/lib/progress.js';

const KEY = 'exam-rehearsal:progress';
let stored, full, tabs = 0;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => stored.get(key) ?? null,
  setItem: (key, value) => { if (full) throw new Error('QuotaExceededError'); stored.set(key, value); },
  removeItem: key => stored.delete(key)
} });
beforeEach(() => { stored = new Map(); full = false; });

/** Every tab loads its own copy of the module, as in a browser. */
const openTab = () => import(`../src/lib/storage.js?tab=${++tabs}`);
const saved = () => JSON.parse(stored.get(KEY));
const answer = (tab, key, right) => tab.saveProgress(s => recordAnswer(s, key, right));

test('two tabs: answers to different questions are all kept', async () => {
  const a = await openTab(), b = await openTab();
  for (let i = 0; i < 20; i++) answer(a, `d/quiz/q${i}`, true);
  a.saveProgress(s => { recordBest(s, 'd/all', 90); setGrade(s, 'd/oral/o', 3); });
  answer(b, 'other/quiz/q', false);
  assert.equal(Object.keys(saved().answers).length, 21);
  assert.deepEqual([saved().best, saved().grades], [{ 'd/all': 90 }, { 'd/oral/o': 3 }]);
  assert.deepEqual((await openTab()).state, saved(), 'and are there after a reload');
});

test('two tabs: the same question counts both answers, and the latest one decides', async () => {
  const a = await openTab(), b = await openTab();
  answer(a, 'd/quiz/q', true);
  answer(b, 'd/quiz/q', false);
  assert.deepEqual(saved().answers['d/quiz/q'], { right: 1, wrong: 1, last: false });
  a.saveProgress(s => setGrade(s, 'd/oral/o', 3));
  b.saveProgress(s => setGrade(s, 'd/oral/o', 1));
  assert.equal(saved().grades['d/oral/o'], 1);
  a.saveProgress(s => recordBest(s, 'd/all', 90));
  b.saveProgress(s => recordBest(s, 'd/all', 40));
  assert.equal(saved().best['d/all'], 90);
});

test('two tabs: progress deleted in one tab does not come back from the other', async () => {
  const a = await openTab();
  for (const key of ['d/quiz/q', 'other/quiz/q']) answer(a, key, true);
  const b = await openTab();
  a.saveProgress(s => forgetDeck(s, 'd'));
  answer(b, 'other/quiz/q', true);
  assert.deepEqual(saved().answers, { 'other/quiz/q': { right: 2, wrong: 0, last: true } });
});

test('a tab left open for days starts from the latest progress', async () => {
  answer(await openTab(), 'd/quiz/q', false);
  const old = await openTab();
  for (let day = 0; day < 5; day++) { const tab = await openTab(); answer(tab, 'd/quiz/q', true); tab.saveProgress(s => setGrade(s, 'd/oral/o', 3)); }
  old.refreshProgress(); // what opening a page in the old tab does
  assert.equal(isMistake(old.state, 'd/quiz/q'), false);
  assert.ok(isKnown(old.state, 'd/oral/o'));
  answer(old, 'd/quiz/q', false);
  assert.deepEqual(saved().answers['d/quiz/q'], { right: 5, wrong: 2, last: false });
});

test('a full storage: the tab remembers its answers and stores them when there is space, next to those of another tab', async () => {
  const a = await openTab(), b = await openTab();
  answer(a, 'd/quiz/1', true);
  full = true;
  assert.equal(answer(b, 'd/quiz/2', true), false);
  assert.equal(answer(b, 'd/quiz/2', true), false);
  b.refreshProgress();
  assert.deepEqual(b.state.answers['d/quiz/2'], { right: 2, wrong: 0, last: true });
  full = false;
  answer(a, 'd/quiz/1', true);
  assert.equal(answer(b, 'd/quiz/3', true), true);
  answer(b, 'd/quiz/3', true);
  assert.deepEqual(Object.values(saved().answers), Array(3).fill({ right: 2, wrong: 0, last: true }));
});

test('progress saved by an earlier version is read as it is', async () => {
  const before = { answers: { 'd/quiz/q': { right: 1, wrong: 0, last: true } }, best: { 'd/1': 80 }, grades: { 'd/oral/o': 2 } };
  stored.set(KEY, JSON.stringify(before));
  const tab = await openTab();
  assert.deepEqual(tab.state, before);
  answer(tab, 'd/quiz/q', true);
  assert.deepEqual(saved(), { ...before, answers: { 'd/quiz/q': { right: 2, wrong: 0, last: true } } });
});
