// Things that are easy to forget when a file is added.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { formatDeck, parseDeck } from '../src/sdk.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = path => readFileSync(root + path, 'utf8');
const inside = dir => readdirSync(root + dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').slice(root.length));

test('the offline copy contains every file of the site', () => {
  const listed = new Function('self', read('sw.js') + '\nreturn FILES;')({ addEventListener() {} });
  assert.deepEqual(listed.toSorted(), ['./', 'index.html', 'styles.css', ...inside('src').filter(f => !f.startsWith('src/sdk')), ...inside('decks')].toSorted());
});

test('the page gets the fresh file even when there is no space for the offline copy', async () => {
  const handlers = {}, fresh = new Response('fresh'), saved = new Response('saved');
  const cache = { put: async () => { throw new Error('QuotaExceededError'); }, match: async () => saved };
  let online = true, answer;
  new Function('self', 'caches', 'fetch', 'location', read('sw.js'))({ addEventListener: (name, fn) => { handlers[name] = fn; } }, { open: async () => cache },
    async () => { if (!online) throw new TypeError('offline'); return fresh; }, { origin: 'http://localhost' });
  const ask = () => { handlers.fetch({ request: { method: 'GET', url: 'http://localhost/src/main.js' }, respondWith: r => { answer = r; } }); return answer; };
  assert.equal(await ask(), fresh);
  online = false;
  assert.equal(await ask(), saved);
});

test('every built-in deck is listed and valid', () => {
  const names = JSON.parse(read('decks/index.json'));
  assert.deepEqual(names.toSorted(), readdirSync(root + 'decks').filter(f => f !== 'index.json').map(f => f.slice(0, -4)).toSorted());
  for (const name of names) {
    const text = read(`decks/${name}.txt`), { deck, errors } = parseDeck(text);
    assert.equal(formatDeck(deck), text, 'the file is written the way formatDeck writes it');
    assert.deepEqual(errors, []);
    assert.equal(deck.id, name);
  }
});

test('pages are built from text nodes only', () => {
  for (const file of inside('src')) assert.doesNotMatch(read(file).replace(/^\s*\/\/.*$/gm, ''), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, file);
});

test('the repository is in English', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter(f => /\.(js|mjs|ts|txt|json|md|html|css|yml|sh|ps1)$/.test(f) && existsSync(root + f));
  assert.ok(files.length > 20);
  for (const f of files) assert.doesNotMatch(read(f), /\p{Script=Cyrillic}/u, f);
});
