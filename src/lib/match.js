// Finds which key points of a sample answer were mentioned in what the student said or typed.

// Only letters and digits count. An apostrophe separates words like any other sign, so "Bloom's", "'Bloom'" and "l’ADN" are found by "bloom" and "adn".
// The two apostrophes that Unicode counts as letters (Ukrainian and Uzbek use them) are named here.
const normalize = s => s.toLowerCase().normalize('NFKC').replace(/(?:[^\p{L}\p{N}]|[\u02BB\u02BC])+/gu, ' ').trim();
// Chinese, Japanese and Thai are written without spaces, so there a keyword may sit anywhere in the text.
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

export function mentions(answer, keyword) {
  const a = normalize(answer), k = normalize(keyword);
  if (!k) return false;
  if (NO_SPACES.test(k)) return a.replaceAll(' ', '').includes(k.replaceAll(' ', ''));
  // From the start of a word; endings may differ ("test" finds "testing"), except for short words ("ip" is not "ipsum").
  return k.length <= 3 ? ` ${a} `.includes(` ${k} `) : ` ${a}`.includes(` ${k}`);
}

export const mentionedPoints = (points, answer) => points.map(p => p.keywords.some(k => mentions(answer, k)));

/** Every word of the query must be somewhere in the text; the order does not matter. */
export const matchesQuery = (text, query) => { const t = normalize(text); return normalize(query).split(' ').every(w => t.includes(w)); };
