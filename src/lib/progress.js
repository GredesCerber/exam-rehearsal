// What the student got right and wrong. Pure functions over a plain state object; storage.js keeps it in the browser.
// Keys look like "deck-id/quiz/question-id", so a question id can never collide with a built-in object property.

export const emptyState = () => ({ answers: {}, best: {}, grades: {} });
export const keyOf = (deck, kind, id) => `${deck.id}/${kind}/${id}`;

export function recordAnswer(state, key, right) {
  const a = (state.answers[key] ??= { right: 0, wrong: 0, last: null });
  a[right ? 'right' : 'wrong']++;
  a.last = right;
}

/** Learned = answered correctly at least twice, and the latest answer was correct too. One lucky guess is not enough. */
export const isLearned = (state, key) => { const a = state.answers[key]; return !!a && a.last === true && a.right >= 2; };
export const isMistake = (state, key) => state.answers[key]?.last === false;

export function recordBest(state, key, percent) {
  state.best[key] = Math.max(state.best[key] ?? 0, percent);
}

/** Spoken questions are graded 1 (again), 2 (almost) or 3 (know it). */
export const setGrade = (state, key, grade) => { state.grades[key] = grade; };
export const isKnown = (state, key) => state.grades[key] === 3;
export const gradeOf = share => (share >= 0.8 ? 3 : share >= 0.5 ? 2 : 1);

/** Forget everything about one deck and nothing else. */
export function forgetDeck(state, deckId) {
  for (const part of Object.values(state)) for (const key of Object.keys(part)) if (key.startsWith(deckId + '/')) delete part[key];
}
