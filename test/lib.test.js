import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readDeck } from '../src/lib/deck.js';
import { matchesQuery, mentionedPoints, mentions } from '../src/lib/match.js';
import { chunks, drawTicket, range, requeue, shuffle } from '../src/lib/pick.js';
import { emptyState, forgetDeck, gradeOf, isLearned, isMistake, recordAnswer, recordBest, setGrade } from '../src/lib/progress.js';

const good = () => ({ id: 'd', title: 'D', quiz: [{ id: 'a', question: 'Q?', options: ['x', 'y', 'z'], answer: 1 }], oral: [{ id: 'o', question: 'Why?', points: [{ text: 'p', keywords: ['k'] }], sample: 's' }] });

test('a correct deck is read and gets defaults', () => {
  const { deck, errors } = readDeck(good());
  assert.deepEqual(errors, []);
  assert.equal(deck.language, 'en-US');
  assert.deepEqual(deck.quiz[0].disputed, []);
});

test('unknown fields do not get through', () => {
  const { deck } = readDeck({ ...good(), html: '<script>', quiz: [{ ...good().quiz[0], onclick: 'x' }] });
  assert.equal(deck.html, undefined);
  assert.equal(deck.quiz[0].onclick, undefined);
});

const broken = {
  'not an object': [() => [], /JSON object/],
  'no questions': [d => ({ ...d, quiz: [], oral: [] }), /no questions/],
  'bad id': [d => ({ ...d, id: '__proto__' }), /^id:/],
  'answer out of range': [d => { d.quiz[0].answer = 3; return d; }, /quiz\[0\]\.answer/],
  'answer as text': [d => { d.quiz[0].answer = '1'; return d; }, /quiz\[0\]\.answer/],
  'same option twice': [d => { d.quiz[0].options = ['x', 'x ']; return d; }, /the same/],
  'repeated question id': [d => { d.quiz.push(d.quiz[0]); return d; }, /used twice/],
  'the right answer is also disputed': [d => { d.quiz[0].disputed = [{ option: 1, status: 'possible', reason: 'r' }]; return d; }, /another option/],
  'unknown dispute status': [d => { d.quiz[0].disputed = [{ option: 0, status: 'maybe', reason: 'r' }]; return d; }, /possible or rejected/],
  'null inside a list': [d => { d.quiz.push(null); return d; }, /quiz\[1\]: must be an object/],
  'spoken question without points': [d => { d.oral[0].points = []; return d; }, /oral\[0\]\.points/]
};
for (const [name, [change, message]] of Object.entries(broken)) {
  test(`a broken deck is refused: ${name}`, () => {
    const { deck, errors } = readDeck(change(good()));
    assert.equal(deck, null);
    assert.match(errors.join('\n'), message);
  });
}

test('a question is learned after two right answers, the latest one included', () => {
  const s = emptyState(), steps = [[true, false], [true, true], [false, false], [true, true]];
  for (const [right, learned] of steps) { recordAnswer(s, 'd/quiz/a', right); assert.equal(isLearned(s, 'd/quiz/a'), learned); }
  recordAnswer(s, 'd/quiz/a', false);
  assert.equal(isMistake(s, 'd/quiz/a'), true);
  assert.equal(isMistake(s, 'd/quiz/never-asked'), false);
});

test('the best result never goes down', () => {
  const s = emptyState();
  for (const p of [40, 90, 60]) recordBest(s, 'd/all', p);
  assert.equal(s.best['d/all'], 90);
});

test('forgetting a deck leaves a deck with a similar name alone', () => {
  const s = emptyState();
  for (const d of ['bio', 'bio-2']) { recordAnswer(s, d + '/quiz/a', true); setGrade(s, d + '/oral/a', 3); recordBest(s, d + '/all', 50); }
  forgetDeck(s, 'bio');
  assert.deepEqual([s.answers, s.grades, s.best].flatMap(Object.keys), ['bio-2/quiz/a', 'bio-2/oral/a', 'bio-2/all']);
});

test('the share of covered points becomes a grade', () => assert.deepEqual([0, 0.49, 0.5, 0.79, 0.8, 1].map(gradeOf), [1, 1, 2, 2, 3, 3]));

test('shuffle keeps every item and does not change the source', () => {
  const source = range(50), mixed = shuffle(source);
  assert.deepEqual(source, range(50));
  assert.deepEqual(mixed.toSorted((a, b) => a - b), source);
});

test('sets cover the whole quiz', () => assert.deepEqual(chunks(range(23), 10).map(c => c.length), [10, 10, 3]));

test('a ticket has different questions, and weak ones come up more often', () => {
  const items = range(10);
  let weak = 0;
  for (let i = 0; i < 4000; i++) {
    const t = drawTicket(items, 2, n => n === 0);
    assert.equal(new Set(t).size, 2);
    if (t.includes(0)) weak++;
  }
  assert.ok(weak / 4000 > 0.27, `a normal question has a chance of 0.2, the weak one had ${weak / 4000}`);
  assert.equal(drawTicket([1], 3, () => true).length, 1);
});

test('graded cards come back sooner when they are weaker', () => {
  const q = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.deepEqual(requeue(q, 1), ['b', 'c', 'a', 'd', 'e', 'f', 'g']);
  assert.deepEqual(requeue(q, 2), ['b', 'c', 'd', 'e', 'f', 'a', 'g']);
  assert.deepEqual(requeue(q, 3), ['b', 'c', 'd', 'e', 'f', 'g']);
  assert.deepEqual(requeue(['a'], 1), ['a']);
});

test('keywords are found in real sentences', () => {
  assert.ok(mentions('Then you are RETRIEVING it, right?', 'retriev'));
  assert.ok(mentions('It’s the student’s job', "student's job"));
  assert.ok(!mentions('contest', 'test'), 'only from the start of a word');
  assert.ok(mentions('we test it', 'test'));
  assert.ok(!mentions('lorem ipsum', 'ip'), 'short keywords need the whole word');
  assert.ok(mentions('我 每天 学习', '每天学习'), 'languages without spaces');
  assert.deepEqual(mentionedPoints([{ keywords: ['dns'] }, { keywords: ['tls', 'tcp'] }], 'TCP comes first'), [false, true]);
  assert.deepEqual(mentionedPoints([{ keywords: ['dns'] }], ''), [false]);
});

test('an apostrophe next to a word does not hide it', () => {
  for (const sign of ["'", '’', '‘', '`', 'ʼ', '＇']) {
    assert.ok(mentions(`It is ${sign}Bloom${sign} here`, 'bloom'), sign);
    assert.ok(mentions(`Bloom${sign}s taxonomy`, 'bloom') && mentions(`Bloom${sign}s taxonomy`, "Bloom's"), sign);
    assert.ok(mentions(`d${sign}Artagnan`, 'artagnan') && mentions(`d${sign}Artagnan`, 'd’Artagnan') && mentions(`\u0434${sign}\u0410\u0440\u0442`, '\u0430\u0440\u0442'), sign); // the last one is Cyrillic
    assert.ok(mentions(`DNS${sign}s job`, 'dns') && mentions(`l${sign}ADN`, 'ADN'), sign);
    assert.ok(!mentions(`l${sign}ipsum`, 'ip'), 'short keywords still need the whole word');
  }
  assert.ok(!mentions("it's", "'"));
});

test('the filter needs every word, in any order', () => {
  assert.ok(matchesQuery('What does DNS do?', 'do dns'));
  assert.ok(!matchesQuery('What does DNS do?', 'dns tls'));
  assert.ok(matchesQuery('anything', ''));
});
