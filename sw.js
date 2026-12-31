// Offline copy: network first, so updates arrive at once; the saved copy is used only without a connection.
const CACHE = 'exam-rehearsal-v1';

// Saved on the first visit. test/files.test.js fails when a file is missing from this list.
const FILES = ['./', 'index.html', 'styles.css', 'decks/index.json', 'decks/how-memory-works.txt', 'decks/web-basics.txt',
  ...['main', 'lib/deck', 'lib/dom', 'lib/match', 'lib/pauses', 'lib/pick', 'lib/progress', 'lib/prompt', 'lib/recorder', 'lib/storage', 'lib/text',
    'views/answer', 'views/cards', 'views/deck', 'views/home', 'views/make', 'views/mock', 'views/question', 'views/quiz', 'views/review', 'views/ticket'].map(f => `src/${f}.js`)];

self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('exam-rehearsal-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone()).catch(() => {}); // no space for the copy: the page still gets the fresh file
      return response;
    } catch (e) {
      const saved = await cache.match(event.request, { ignoreSearch: true });
      if (saved) return saved;
      throw e;
    }
  })());
});
