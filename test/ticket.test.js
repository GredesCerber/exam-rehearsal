// The exam ticket with a pretend page: just enough elements to press its buttons.
import assert from 'node:assert/strict';
import { test } from 'node:test';

class Node {
  constructor(tag) { this.tag = tag; this.children = []; this.hidden = this.disabled = this.checked = this.selected = false; this.textContent = ''; this.value = ''; this.isConnected = true; this.onclick = this.onchange = null; this.classList = { toggle() {} }; }
  setAttribute() {}
  append(...children) { this.children.push(...children); if (this.tag === 'button') this.textContent = children.join(''); if (this.tag === 'select') this.value = children.find(c => c.selected)?.value ?? ''; }
  replaceChildren(...children) { this.children = children; }
}
const define = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, value });
define('Node', Node);
define('document', { createElement: tag => new Node(tag) });
let full = false, stored = null, reply;
define('localStorage', { getItem: () => stored, setItem: (key, value) => { if (full) throw new Error('QuotaExceededError'); stored = value; }, removeItem() {} });
define('fetch', async url => (url === 'api/status' ? Response.json({ ai: true }) : new Promise(resolve => { reply = grade => resolve(Response.json({ grade, verdict: '', mistakes: [], better: '' })); })));

const { ticket } = await import('../src/views/ticket.js');
const { refreshProgress, state } = await import('../src/lib/storage.js');

test('the saved grade is the one at the click, also when the AI answers later and the browser stores nothing', async t => {
  const leave = [], find = (el, match) => (match(el) ? el : (el.children ?? []).map(c => find(c, match)).find(Boolean));
  let shown;
  const page = { show: (...parts) => { shown = { children: parts.flat(Infinity) }; }, onLeave: stop => leave.push(stop), go() {} };
  t.after(() => leave.forEach(stop => stop()));
  const press = name => { const b = find(shown, el => el.tag === 'button' && el.textContent === name); assert.ok(b, `no button "${name}"`); return b.onclick(); };
  const settled = () => new Promise(resolve => setTimeout(resolve, 20));

  ticket(page, { id: 'd', language: 'en', oral: [{ id: 'o', question: 'Why?', sample: 'Because.', points: [{ text: 'a reason', keywords: ['reason'] }] }] });
  press('Draw');
  press('I am ready');
  find(shown, el => el.tag === 'textarea').value = 'nothing';
  await press('I have finished');
  press('Ask AI for feedback');
  await settled();
  full = true;
  press('See the result');
  assert.equal(state.grades['d/oral/o'], 1);
  reply(3);
  await settled();
  refreshProgress(); // what opening the next page does
  assert.equal(state.grades['d/oral/o'], 1);
});
