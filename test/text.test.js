// The text format, the command line tool and the documentation.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { EXAMPLE, formatDeck, parseDeck, PROMPT, readAny } from '../src/sdk.js';

const errorsOf = text => parseDeck(text).errors.join('\n');

test('every mark is understood', () => {
  const { deck, errors } = parseDeck('\uFEFF# T\r\nabout: A\r\n\r\n? Q1\r\n- a\r\n+ b | c\r\n-? d | why d\r\n-! e | x | why e\r\n! because\r\nof this\r\n\r\n?? Q2\r\n* point | one, two words\r\n= sample\r\n');
  assert.deepEqual(errors, []);
  assert.deepEqual(deck.quiz[0], { id: 'q-' + deck.quiz[0].id.slice(2), question: 'Q1', options: ['a', 'b | c', 'd', 'e | x'], answer: 1, why: 'because of this', disputed: [{ option: 2, status: 'possible', reason: 'why d' }, { option: 3, status: 'rejected', reason: 'why e' }] });
  assert.deepEqual(deck.oral[0].points, [{ text: 'point', keywords: ['one', 'two words'] }]);
});

test('mistakes are reported with the line they are on', () => {
  assert.match(errorsOf('# T\n\n? Q\n- a\n- b'), /line 3: .*exactly one correct option \(\+\), it has 0/);
  assert.match(errorsOf('# T\n? Q\n+ a\n+ b'), /it has 2/);
  assert.match(errorsOf('# T\n? Q\n+ a\n* b'), /line 4: "\*" belongs under a spoken question/);
  assert.match(errorsOf('# T\n\nhello'), /line 3: "hello" has no mark/);
  assert.match(errorsOf('# T\n? Q\n+ a\n-? b'), /line 4: "-\?" needs a reason/);
  assert.match(errorsOf('# T\n?? Q\n* b\n= s'), /line 3: a key point needs keywords/);
  assert.match(errorsOf('# T\n? Q\n+ a\n- a'), /line 2, quiz\[0\]\.options: two options are the same/);
  assert.match(errorsOf('? Q\n+ a\n- b'), /needs a title/);
  assert.match(errorsOf(''), /needs a title/);
});

test('a mark without a space is a mistake, not a part of the line above', () => {
  assert.match(errorsOf('# T\n? Q\n+ a\n- b\n-c'), /line 5: put a space after "-"/);
  assert.equal(parseDeck('# T\n? Q\n+\ta\n-\tb').deck.quiz[0].options[1], 'b');
});

test('an id written by hand is kept even when an earlier question would get the same one', () => {
  assert.deepEqual(parseDeck('# T\n? Foo\n+ a\n- b\n? x {#foo}\n+ a\n- b').deck.quiz.map(q => q.id), ['foo-2', 'foo']);
});

test('separators inside keywords and reasons are refused instead of changing the deck', () => {
  const { deck } = parseDeck(EXAMPLE);
  for (const change of [d => { d.oral[0].points[0].keywords = ['1,000']; }, d => { d.oral[0].points[0].keywords = ['a | b']; }, d => { d.quiz[0].disputed[0].reason = '| z'; }]) {
    const copy = structuredClone(deck);
    change(copy);
    assert.match(readAny(JSON.stringify(copy)).errors[0], /must not contain/);
  }
});

test('hostile and huge input is answered quickly', () => {
  const start = performance.now(), size = 1_900_000;
  for (const text of ['# T\n? ' + ' '.repeat(size) + 'x', '# T\n' + '? a\n+ b\n- c\n'.repeat(size / 13), '# T\n? ' + '{#'.repeat(size / 2), '```x\n'.repeat(size / 5), '-'.repeat(size), 'x'.repeat(5_000_000)]) readAny(text);
  assert.ok(performance.now() - start < 10_000, `took ${Math.round(performance.now() - start)} ms`);
});

test('a deck with a code block of its own is not cut', () => {
  assert.match(readAny('# T\n? What does it print?\n```\nx\n```\n+ a\n- b').deck.quiz[0].question, /What does it print\? ``` x ```/);
});

test('a backslash protects a line that only looks marked', () => {
  assert.equal(parseDeck('# T\n? Is this\n\\- a dash\n+ a\n- b').deck.quiz[0].question, 'Is this - a dash');
});

test('question ids are stable, unique and work for any language', () => {
  const { deck } = parseDeck('# T\n? Same question\n+ a\n- b\n? Same question\n+ a\n- b\n? 什么是记忆\n+ a\n- b\n? 什么是睡眠\n+ a\n- b\n? Own {#mine}\n+ a\n- b');
  const ids = deck.quiz.map(q => q.id);
  assert.deepEqual([ids[0], ids[1], ids[4]], ['same-question', 'same-question-2', 'mine']);
  assert.match(ids[2], /^q-\w+$/);
  assert.equal(new Set(ids).size, 5);
});

test('writing a deck and reading it again changes nothing', () => {
  const { deck } = parseDeck(EXAMPLE);
  assert.deepEqual(parseDeck(formatDeck(deck)).deck, deck);
  assert.deepEqual(readAny(JSON.stringify(deck)).deck, deck);
  const odd = { ...deck, title: 'id: x', quiz: [{ ...deck.quiz[0], question: '- a ? b {#c}', options: ['+ one', '# two | x', '= three', '! four'], disputed: [{ option: 2, status: 'rejected', reason: 'a / b' }] }] };
  const back = parseDeck(formatDeck(odd));
  assert.deepEqual(back.errors, []);
  assert.deepEqual(back.deck.quiz[0].options, odd.quiz[0].options);
  assert.equal(back.deck.quiz[0].question, '- a ? b {#c}');
});

test('an AI reply is read with the talk around the code block', () => {
  assert.equal(readAny('Sure!\n```text\n' + EXAMPLE + '```\nGood luck!').deck.title, 'Biology 101');
  assert.match(readAny('Sure!\n```\n# T\n\nhello\n```').errors[0], /^line 5:/);
  assert.match(readAny('{"id": ').errors[0], /not valid JSON/);
});

test('a mark at the start of the file is not a part of the deck', () => {
  const { deck } = parseDeck(EXAMPLE);
  for (const text of [EXAMPLE, '```\n' + EXAMPLE + '```\n', JSON.stringify(deck)]) assert.deepEqual(readAny('\uFEFF' + text), { deck, errors: [] });
});

test('the example inside the AI instruction is a valid deck', () => assert.deepEqual(readAny(PROMPT).errors, []));

test('the examples in the documentation are valid and equal', () => {
  const doc = readFileSync(new URL('../docs/deck-format.md', import.meta.url), 'utf8');
  const [text, json] = [...doc.matchAll(/```(?:text|json)\n([\s\S]+?)```/g)].map(m => readAny(m[1]));
  assert.deepEqual([text.errors, json.errors], [[], []]);
  assert.deepEqual(text.deck, json.deck);
});

const folder = mkdtempSync(join(tmpdir(), 'exam-rehearsal-'));
after(() => rmSync(folder, { recursive: true }));
const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../bin/exam-rehearsal.mjs', import.meta.url)), ...args], { cwd: folder, encoding: 'utf8' });

test('command line: new, check, convert there and back, and never overwrite', () => {
  assert.equal(run('new', 'a.txt').status, 0);
  assert.match(run('check', 'a.txt').stdout, /a\.txt: ok, 1 quiz and 1 spoken questions/);
  assert.equal(run('convert', 'a.txt', 'a.json').status, 0);
  assert.equal(run('convert', 'a.json', 'b.txt').status, 0);
  assert.deepEqual(parseDeck(readFileSync(join(folder, 'b.txt'), 'utf8')).deck, parseDeck(EXAMPLE).deck);
  for (const args of [['new', 'a.txt'], ['convert', 'a.txt', 'b.txt']]) { const r = run(...args); assert.equal(r.status, 1); assert.match(r.stderr, /already exists/); }
  assert.equal(readFileSync(join(folder, 'a.txt'), 'utf8'), EXAMPLE);
});

test('command line: files that start with a byte order mark', () => {
  const { deck } = parseDeck(EXAMPLE);
  writeFileSync(join(folder, 'mark.txt'), '\uFEFF' + EXAMPLE);
  writeFileSync(join(folder, 'mark.json'), '\uFEFF' + JSON.stringify(deck));
  assert.equal(run('check', 'mark.txt', 'mark.json').status, 0);
  assert.equal(run('convert', 'mark.json', 'mark-back.txt').status, 0);
  assert.equal(readFileSync(join(folder, 'mark-back.txt'), 'utf8'), formatDeck(deck));
});

test('command line: a broken deck fails the check, so an agent notices', () => {
  writeFileSync(join(folder, 'bad.txt'), '# T\n? Q\n- a\n- b');
  const r = run('check', 'a.txt', 'bad.txt', 'none.txt');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /bad\.txt: not ready\n {2}line 2[\s\S]*none\.txt: not ready\n {2}no such file/);
  assert.equal(run('nonsense').status, 1);
  assert.equal(run('prompt').stdout, PROMPT);
});
