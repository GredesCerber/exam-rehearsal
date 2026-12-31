import { loadOwnDecks, refreshProgress } from './lib/storage.js';
import { parseDeck } from './lib/text.js';
import { cards } from './views/cards.js';
import { deckPage } from './views/deck.js';
import { home } from './views/home.js';
import { make } from './views/make.js';
import { mock } from './views/mock.js';
import { quiz } from './views/quiz.js';
import { review } from './views/review.js';
import { ticket } from './views/ticket.js';

const app = document.getElementById('app');
const VIEWS = { quiz: [quiz, 'quiz'], mock: [mock, 'quiz'], review: [review, 'quiz'], cards: [cards, 'oral'], ticket: [ticket, 'oral'] }; // the page and the part of the deck it needs
let builtIn = [], missing = false, leave = [];

/**
 * What a view gets:
 *   show(...nodes)  replaces the page
 *   onLeave(fn)     runs fn when the student goes to another page (stop the microphone, timers, keys)
 *   go(hash)        opens another page; the same address is opened again from the start
 */
const page = {
  show: (...nodes) => { app.replaceChildren(...nodes.flat(Infinity).filter(Boolean)); window.scrollTo(0, 0); },
  onLeave: fn => leave.push(fn),
  go: hash => { if (location.hash === hash) route(); else location.hash = hash; }
};

function route() {
  leave.forEach(fn => fn());
  leave = [];
  refreshProgress();
  const own = loadOwnDecks();
  const [id, name, option] = location.hash.replace(/^#\/?/, '').split('/');
  const deck = [...builtIn, ...own].find(d => d.id === id);
  document.getElementById('where').textContent = deck ? deck.title : '';
  document.title = (deck ? deck.title + ' · ' : '') + 'Exam Rehearsal';
  if (id === '+') return make(page, { builtIn, own }, name); // a deck id cannot contain a plus
  if (!deck) return home(page, { builtIn, own, missing });
  const [view, needs] = Object.hasOwn(VIEWS, name ?? '') ? VIEWS[name] : [];
  (view && deck[needs].length ? view : deckPage)(page, deck, option);
}

async function start() {
  const failed = e => { console.error(e); missing = true; }; // the home page says so
  try {
    const get = async path => { const r = await fetch(path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.text(); };
    const names = JSON.parse(await get('decks/index.json'));
    builtIn = (await Promise.all(names.map(name => get(`decks/${name}.txt`).then(text => parseDeck(text).deck).catch(failed)))).filter(Boolean);
  } catch (e) { failed(e); }
  window.addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); // offline copy; the app works without it
}
start();
