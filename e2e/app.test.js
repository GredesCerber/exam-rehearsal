// The main paths in a real browser with a pretend microphone and a pretend Gemini.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { createApp } from '../scripts/serve.mjs';
import { parseDeck, PROMPT } from '../src/sdk.js';

const realFetch = globalThis.fetch;
let app, site, browser, speechWorks = true;
const json = body => new Response(JSON.stringify(body));

before(async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, options);
    if (!speechWorks) return new Response('{}', { status: 401 });
    if (String(url).endsWith('/interactions')) return json({ status: 'completed', steps: [{ content: [{ text: 'The DNS server finds the address' }] }] });
    return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ grade: 2, verdict: 'A good start.', mistakes: ['No request'], better: 'First the browser asks DNS.' }) }] } }] });
  };
  app = createApp();
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  site = `http://127.0.0.1:${app.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
});
after(async () => { await browser?.close(); globalThis.fetch = realFetch; app.closeAllConnections(); app.close(); });

/** A clean browser profile per test. Any page error or CSP violation fails the test. */
async function open(hash, run, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, permissions: ['microphone'], ...options });
  const page = await context.newPage(), problems = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
  try {
    await page.goto(site + hash);
    await page.locator('h1').waitFor();
    await run(page, context, problems);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(extra <= 0, `the page is ${extra}px wider than a phone`);
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const { deck } = parseDeck(readFileSync(new URL('../decks/web-basics.txt', import.meta.url), 'utf8'));
const rightAnswer = question => { const q = deck.quiz.find(x => question.startsWith(x.question)); return q.options[q.answer]; };

test('quiz: a mistake is shown, counted and offered again', () => open('#/web-basics/quiz/1', async page => {
  for (let i = 0; i < 10; i++) {
    const right = rightAnswer(await page.locator('h1.question').textContent());
    const options = await page.locator('.option span').allTextContents();
    await page.keyboard.press(String(options.findIndex(o => (o === right) === (i > 0)) + 1)); // the first one wrong, the rest right
    await page.locator('.verdict').filter({ hasText: i ? 'Correct' : 'Not this time' }).waitFor();
    await page.keyboard.press('Enter');
  }
  await page.getByRole('heading', { name: '9 of 10 correct' }).waitFor();
  await button(page, 'Repeat the 1 wrong').click();
  await page.getByText('Question 1 of 1').waitFor();
  await page.goto(site + '#/web-basics');
  await page.getByText('1 question answered wrong last time').waitFor();
  await page.getByText('best 90%').waitFor();
}));

test('two open tabs add to the same progress', () => open('#/web-basics/quiz/all', async (first, context) => {
  // The browser passes stored data between tabs with a small delay, so this waits.
  const answersSeenBy = (page, total) => page.waitForFunction(n => Object.values(JSON.parse(localStorage.getItem('exam-rehearsal:progress'))?.answers ?? {}).reduce((sum, a) => sum + a.right + a.wrong, 0) === n, total, { polling: 50 });
  const second = await context.newPage();
  await second.goto(site + '#/web-basics/quiz/all'); // both tabs are open before the first answer
  await second.locator('.option').first().waitFor();
  for (let i = 1; i <= 3; i++) {
    await first.locator('.option').first().click();
    await button(first, 'Next').click();
    await first.getByText(`Question ${i + 1} of 14`).waitFor();
  }
  await answersSeenBy(second, 3);
  await second.locator('.option').first().click();
  await answersSeenBy(second, 4);
  await answersSeenBy(first, 4);
}));

test('mock exam: survives a reload, warns about skipped questions, shows the result', () => open('#/web-basics/mock', async page => {
  await button(page, 'All 14 questions').click();
  const cards = page.locator('fieldset');
  assert.equal(await cards.count(), 14);
  for (let i = 0; i < 13; i++) await cards.nth(i).getByText(rightAnswer(await cards.nth(i).locator('.question').textContent()), { exact: true }).click();
  await page.reload();
  await page.getByText('Answered 13 of 14').waitFor();
  await button(page, 'Finish').click();
  await page.getByRole('heading', { name: '1 question left' }).waitFor();
  await button(page, 'Finish anyway').click();
  await page.getByRole('heading', { name: '13 of 14 correct, 93%' }).waitFor();
  assert.equal(await page.locator('article.card').count(), 1);
}));

test('mock exam: two open tabs go on with the same exam', () => open('#/web-basics/mock', async (first, context) => {
  const second = await context.newPage();
  await second.goto(site + '#/web-basics/mock');
  await button(second, 'All 14 questions').waitFor();
  await button(first, 'All 14 questions').click();
  await second.getByText('Answered 0 of 14').waitFor();
  for (let i = 0; i < 3; i++) await second.locator('fieldset').nth(i).locator('input').first().check();
  await first.getByText('Answered 3 of 14').waitFor();
  await first.locator('fieldset').nth(3).locator('input').first().check();
  await second.getByText('Answered 4 of 14').waitFor();
  await button(first, 'Finish').click();
  await first.getByRole('heading', { name: '10 questions left' }).waitFor();
  await second.locator('fieldset').nth(4).locator('input').first().check();
  await first.getByText('Answered 5 of 14').waitFor();
  assert.equal(await first.getByRole('dialog').count(), 0);
  await button(first, 'Finish').click();
  await button(first, 'Finish anyway').click();
  await first.getByRole('heading', { name: /of 14 correct/ }).waitFor();
  await button(second, 'All 14 questions').waitFor(); // nothing is left to continue
}));

test('mock exam: an answer stays with its option when the deck is edited', () => open('#/+', async page => {
  const editor = page.getByLabel('Deck text');
  await editor.fill('# Rivers\n? Longest river in Europe?\n- Danube\n+ Volga\n- Rhine');
  await button(page, 'Save the deck').click();
  await page.getByRole('link', { name: /Mock exam/ }).click();
  await button(page, 'All 1 question').click();
  await page.getByLabel('Volga').check();
  await page.goto(site + '#/+/rivers');
  await page.waitForFunction(() => document.querySelector('.code')?.value.includes('- Danube\n+ Volga'));
  await editor.fill((await editor.inputValue()).replace('- Danube\n+ Volga', '+ Volga\n- Danube'));
  await button(page, 'Save the deck').click();
  await page.getByRole('link', { name: /Continue the mock exam/ }).click();
  await page.getByText('Answered 1 of 1').waitFor();
  assert.ok(await page.getByLabel('Volga').isChecked());
}));

test('review: the filter and covered answers', () => open('#/web-basics/review', async page => {
  await page.getByRole('searchbox').fill('tcp layers');
  await page.getByText('1 question', { exact: true }).waitFor();
  await page.getByText('5: could also be right').waitFor();
  await page.getByLabel('cover the answers').check();
  assert.equal(await page.locator('ul.options:visible').count(), 0);
}));

test('cards: a typed answer ticks its key points and suggests a grade', () => open('#/web-basics/cards/all', async page => {
  await page.getByLabel('Your answer').fill('DNS gives the IP address, the browser connects, sends a request and renders. Nobody can read or change it, the certificate proves the identity.');
  await button(page, 'Compare with the key points').click();
  await page.locator('.points input').first().waitFor();
  assert.equal(await page.locator('.points input:not(:checked)').count(), 0);
  await page.locator('button.primary', { hasText: 'Know it' }).click();
  await page.getByText('1 left').waitFor();
}));

test('ticket: a recorded answer becomes text, gets feedback and a grade', () => open('#/web-basics/ticket', async page => {
  await page.getByLabel('Questions').selectOption('1');
  await page.getByLabel('Time to prepare').selectOption('0');
  await button(page, 'Draw').click();
  await button(page, 'Record my answer').click();
  await button(page, 'Stop recording').waitFor();
  await page.waitForTimeout(2500); // the pretend microphone beeps once a second
  await button(page, 'I have finished').click();
  await page.getByRole('heading', { name: 'Key points' }).waitFor();
  await button(page, 'Ask AI for feedback').click();
  await page.getByText('A good start.').waitFor();
  await button(page, 'See the result').click();
  await page.locator('.tag', { hasText: 'Almost' }).waitFor();
}));

test('a failed recognition keeps the recording and does not block the student', async () => {
  speechWorks = false;
  try {
    await open('#/web-basics/cards/all', async (page, context, problems) => {
      await button(page, 'Record my answer').click();
      await button(page, 'Stop recording').waitFor();
      await page.waitForTimeout(1500);
      await button(page, 'Compare with the key points').click();
      await page.getByText('The speech was not recognised').waitFor();
      assert.equal(await page.locator('audio').count(), 1);
      await button(page, 'Go on without the recording').click();
      await page.getByRole('heading', { name: 'Key points' }).waitFor();
      problems.splice(0, problems.length, ...problems.filter(p => !p.includes('502'))); // the browser reports the failed request itself
    });
  } finally { speechWorks = true; }
});

test('the microphone never stays on: next card, slow permission, leaving the page', () => open('#/web-basics/cards/all', async page => {
  await page.evaluate(() => {
    window.tracks = [];
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async options => { await new Promise(r => setTimeout(r, window.delay ?? 0)); const s = await real(options); window.tracks.push(...s.getTracks()); return s; };
  });
  const allOff = n => page.waitForFunction(count => window.tracks.length === count && window.tracks.every(t => t.readyState === 'ended'), n);

  await page.evaluate(() => { window.delay = 700; });
  await button(page, 'Record my answer').click();
  await button(page, 'Compare with the key points').click(); // while the browser is still asking
  await page.getByRole('heading', { name: 'Key points' }).waitFor();
  assert.equal(await button(page, 'Record my answer').count(), 0);
  await allOff(1);

  await button(page, 'Not yet').click();
  await page.evaluate(() => { window.delay = 0; });
  await button(page, 'Record my answer').click();
  await button(page, 'Stop recording').waitFor();
  await page.evaluate(() => { location.hash = '#/web-basics'; });
  await allOff(2);
}));

test('a dialog closes together with its page', () => open('#/web-basics', async page => {
  await page.getByRole('link', { name: /Mock exam/ }).click();
  await button(page, 'All 14 questions').click();
  await button(page, 'Finish').click();
  await page.getByRole('dialog').waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'How the web works' }).waitFor();
  assert.equal(await page.getByRole('dialog').count(), 0);
  await page.goto(site + '#/web-basics/constructor');
  await page.getByRole('heading', { name: 'How the web works' }).waitFor();
}));

test('make a deck: an AI reply is pasted, a mistake is explained, the draft survives', () => open('#/+', async page => {
  await page.evaluate(() => { navigator.clipboard.writeText = async text => { window.copied = text; }; }); // the real clipboard belongs to the person at the computer
  await button(page, 'Copy the instruction').click();
  await page.getByText('Copied.').waitFor();
  assert.equal(await page.evaluate(() => window.copied), PROMPT);
  const editor = page.getByLabel('Deck text');
  await editor.fill('Here is your deck:\n```\n# Rivers\n? Longest river in Europe?\n- Danube\n- Volga\n```\n');
  await page.getByText('line 4: the question needs exactly one correct option (+), it has 0').waitFor();
  assert.ok(await button(page, 'Save the deck').isDisabled());
  await page.reload();
  await editor.fill((await editor.inputValue()).replace('- Volga', '+ Volga'));
  await page.getByText('Ready: 1 quiz question, 0 spoken questions').waitFor();
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Download').click()]);
  assert.equal(file.suggestedFilename(), 'rivers.txt');
  assert.match(readFileSync(await file.path(), 'utf8'), /^# Rivers\nid: rivers\n/);
  await button(page, 'Save the deck').click();
  await page.getByRole('heading', { name: 'Rivers' }).waitFor();
  await page.goto(site + '#/+/rivers');
  await editor.fill('# Old draft'); // left unfinished, then the same deck is made again
  await page.goto(site + '#/+');
  await editor.fill('# Rivers\n? Longest river in Asia?\n+ Yangtze\n- Ob');
  await button(page, 'Save the deck').click();
  await button(page, 'Replace').click();
  await page.getByRole('heading', { name: 'Rivers' }).waitFor();
  await page.goto(site + '#/+/rivers');
  await page.waitForFunction(() => document.querySelector('.code')?.value.includes('Yangtze'));
  await editor.fill((await editor.inputValue()).replace('# Rivers', '# Rivers of Europe'));
  await button(page, 'Save the deck').click();
  await page.getByRole('heading', { name: 'Rivers of Europe' }).waitFor();
  await page.goto(site + '#/');
  await page.waitForFunction(() => document.querySelectorAll('article').length === 3);
  await button(page, 'Make a deck').or(page.getByRole('link', { name: 'Make a deck' })).waitFor(); // no draft is left
}));

test('a deck from a file: markup stays text, built-in decks are safe, removal cleans up', () => open('#/+', async page => {
  const file = body => ({ name: 'deck.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  const input = page.locator('input[type=file]'), evil = '<img src=x onerror=alert(1)>';
  const body = { id: 'web-basics', title: evil, quiz: [{ id: 'a', question: '<b>Q</b>', options: ['<i>1</i>', '2'], answer: 0 }] };
  await input.setInputFiles(file(JSON.stringify(body)));
  await page.getByText('Ready: 1 quiz question').waitFor();
  await button(page, 'Save the deck').click();
  await page.getByText('"web-basics" is a built-in deck').waitFor();
  await input.setInputFiles(file(JSON.stringify({ ...body, id: 'mine' })));
  await button(page, 'Replace').click();
  await page.waitForFunction(() => document.querySelector('.code').value.includes('id: mine'));
  await button(page, 'Save the deck').click();
  await page.getByRole('link', { name: /Whole quiz/ }).click();
  await page.locator('h1.question', { hasText: '<b>Q</b>' }).waitFor();
  assert.equal(await page.locator('main img, main b, main i:not(.bar i)').count(), 0);
  await page.keyboard.press('1');
  await page.goto(site + '#/');
  await button(page, 'Remove ' + evil).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await page.waitForFunction(() => document.querySelectorAll('article').length === 2);
  assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('mine'));
}));

test('a built-in deck that does not load is reported, the others stay', () => open('', async (page, context, problems) => {
  await page.route('**/decks/web-basics.txt', route => route.fulfill({ status: 404 }));
  await page.reload();
  await page.getByText('Some built-in decks could not be loaded.').waitFor();
  assert.equal(await page.locator('article.card').count(), 1);
  await page.route('**/decks/index.json', route => route.fulfill({ status: 404 }));
  await page.reload();
  await page.getByText('The built-in decks could not be loaded.').waitFor();
  problems.splice(0, problems.length, ...problems.filter(p => !p.includes('404'))); // the failed requests are reported in the console
}, { serviceWorkers: 'block' })); // the offline copy would hide the missing file

test('no page is wider than a phone', () => open('', async page => {
  for (const hash of ['#/', '#/+', '#/web-basics', '#/web-basics/quiz/1', '#/web-basics/review', '#/web-basics/mock', '#/web-basics/cards/all', '#/web-basics/ticket']) {
    await page.goto(site + hash);
    await page.locator('h1').first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), hash);
  }
}, { viewport: { width: 320, height: 640 } }));

test('works offline after the first visit', () => open('', async (page, context) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto(site + '#/web-basics/review');
  await page.reload();
  await page.getByRole('heading', { name: 'All answers' }).waitFor();
  await context.setOffline(false);
}));
