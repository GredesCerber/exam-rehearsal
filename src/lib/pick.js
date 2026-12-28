// Choosing and ordering questions. `random` can be replaced in tests.

export function shuffle(list, random = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const range = n => Array.from({ length: n }, (_, i) => i);

export function chunks(list, size) {
  return range(Math.ceil(list.length / size)).map(i => list.slice(i * size, (i + 1) * size));
}

/** Draws different questions for a ticket. A weak question goes into the hat twice, so it comes up more often. */
export function drawTicket(items, count, isWeak, random = Math.random) {
  return [...new Set(shuffle(items.concat(items.filter(isWeak)), random))].slice(0, count);
}

/** After a card is graded: "again" comes back after 2 cards, "almost" after 5, "know it" leaves the queue. */
export function requeue(queue, grade) {
  const [card, ...rest] = queue;
  if (grade !== 3) rest.splice(grade === 1 ? 2 : 5, 0, card);
  return rest;
}
