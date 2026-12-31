// The local server and the AI functions, with a pretend Gemini.
import assert from 'node:assert/strict';
import { request as rawRequest } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from '../scripts/serve.mjs';
import { encodeWav } from '../src/lib/pauses.js';

const realFetch = globalThis.fetch;
let app, site, calls, replies, visitor = 0;

before(async () => {
  app = createApp();
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  site = `http://127.0.0.1:${app.address().port}`;
});
after(() => { globalThis.fetch = realFetch; app.closeAllConnections(); return new Promise(r => app.close(r)); });
beforeEach(() => {
  calls = []; replies = [];
  process.env.GEMINI_API_KEY = 'test-key';
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, options);
    calls.push({ url: String(url), headers: options.headers, body: JSON.parse(options.body) });
    const [status, body] = replies.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status });
  };
});

const text = value => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });
const feedback = { grade: 3, verdict: 'Good', mistakes: ['a', 'b', 'c', 'd'], better: 'Better' };
const post = (path, body, headers = {}) => realFetch(site + path, { method: 'POST', body, headers: { Origin: site, 'X-Forwarded-For': `v${++visitor}`, ...headers } });
const check = (body, headers) => post('/api/check', JSON.stringify(body), headers);
const wav = () => encodeWav(new Float32Array(1600));

/** fetch() tidies up addresses, so attacks are sent raw. */
const raw = (path, headers = {}) => new Promise((resolve, reject) => rawRequest(site, { path, headers }, r => { r.resume(); resolve(r.statusCode); }).on('error', reject).end());

test('serves the site and nothing else from the folder', async () => {
  assert.match(await (await realFetch(site + '/')).text(), /Exam Rehearsal/);
  assert.equal((await realFetch(site + '/src/lib/deck.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
  for (const path of ['/package.json', '/.env', '/.git/config', '/api/_shared.js', '/scripts/serve.mjs', '/src/../package.json', '/src/%2e%2e/package.json', '/src/..%2fpackage.json', '/decks/none.txt', '/bin/exam-rehearsal.mjs', '/skills/make-deck/SKILL.md', '//']) assert.equal(await raw(path), 404, path);
});

test('refuses other host names, so a foreign domain cannot point here', async () => assert.equal(await raw('/', { Host: 'evil.example' }), 403));

test('says whether AI is available', async () => {
  assert.deepEqual(await (await realFetch(site + '/api/status')).json(), { ai: true });
  delete process.env.GEMINI_API_KEY;
  assert.deepEqual(await (await realFetch(site + '/api/status')).json(), { ai: false });
  assert.equal((await check({ answer: 'x' })).status, 503);
});

test('other sites cannot spend the key', async () => {
  for (const Origin of ['https://evil.example', 'null']) assert.equal((await check({ answer: 'x' }, { Origin })).status, 403);
  assert.equal((await realFetch(site + '/api/check', { method: 'POST', body: '{}' })).status, 403, 'no Origin at all');
  assert.equal(calls.length, 0);
});

test('feedback: the key goes in a header, at most three mistakes come back', async () => {
  replies = [[200, text(feedback)]];
  const r = await check({ question: 'Q', sample: 'S', answer: 'A' });
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).mistakes, ['a', 'b', 'c']);
  assert.equal(calls[0].headers['x-goog-api-key'], 'test-key');
  assert.ok(!calls[0].url.includes('test-key'));
});

test('feedback: an overloaded model is asked again, a refused key is not', async () => {
  replies = [[503, {}], [200, text(feedback)]];
  assert.equal((await check({ answer: 'A' })).status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, calls[1].url);
  calls = []; replies = [[403, {}]];
  assert.equal((await check({ answer: 'A' })).status, 502);
  assert.equal(calls.length, 1);
});

test('feedback: another error goes to the reserve model', async () => {
  replies = [[404, {}], [200, text(feedback)]];
  assert.equal((await check({ answer: 'A' })).status, 200);
  assert.notEqual(calls[0].url, calls[1].url);
});

test('feedback: empty and broken requests do not reach the AI', async () => {
  assert.equal((await check({ answer: '  ' })).status, 400);
  assert.equal((await post('/api/check', 'not json')).status, 400);
  assert.equal((await post('/api/check', 'null')).status, 400);
  assert.equal(calls.length, 0);
});

test('too many requests from one address are refused', async () => {
  replies = Array.from({ length: 8 }, () => [200, text(feedback)]);
  const codes = [];
  for (let i = 0; i < 9; i++) codes.push((await check({ answer: 'A' }, { 'X-Forwarded-For': 'busy' })).status);
  assert.deepEqual(codes, [...Array(8).fill(200), 429]);
});

test('speech: the speech model is asked first, in the language of the deck', async () => {
  replies = [[200, { status: 'completed', steps: [{ content: [{ text: 'hello' }, { text: 'there' }] }] }]];
  const r = await post('/api/transcribe', wav(), { 'X-Meta': encodeURIComponent('{"language":"de-DE"}') });
  assert.deepEqual(await r.json(), { text: 'hello there' });
  assert.deepEqual(calls[0].body.generation_config.transcription_config.language_codes, ['de-DE']);
});

test('speech: a language code may contain digits, anything else becomes the default', async () => {
  for (const [language, sent] of [['es-419', 'es-419'], ['cmn-Hans-CN', 'cmn-Hans-CN'], ['es 419', 'en-US'], ['', 'en-US']]) {
    calls = []; replies = [[200, { status: 'completed', steps: [] }]];
    await post('/api/transcribe', wav(), { 'X-Meta': encodeURIComponent(JSON.stringify({ language })) });
    assert.deepEqual(calls[0].body.generation_config.transcription_config.language_codes, [sent]);
  }
});

test('speech: the general model is the reserve, and invented text for silence is dropped', async () => {
  replies = [[500, {}], [200, text({ speech: false, text: 'Thank you for watching' })]];
  assert.deepEqual(await (await post('/api/transcribe', wav())).json(), { text: '' });
  assert.equal(calls.length, 2);
});

test('speech: only WAV of a reasonable size is accepted', async () => {
  assert.equal((await post('/api/transcribe', 'hello')).status, 415);
  assert.equal((await post('/api/transcribe', new Uint8Array(4.5 * 1024 * 1024))).status, 413);
  assert.equal((await post('/api/transcribe', new Uint8Array(6 * 1024 * 1024))).status, 413);
  assert.equal(calls.length, 0);
});
