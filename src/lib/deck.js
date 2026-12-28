// A deck is one subject: multiple-choice questions, spoken questions, or both.
// Decks can come from strangers, so nothing passes through unchecked: only the known fields are copied, with limits.

export const LIMITS = { source: 2_000_000, items: 1000, text: 4000, short: 300, options: 8, points: 12, keywords: 12 };
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const STATUS = ['possible', 'rejected'];

/** Returns { deck, errors }. The deck is usable only when errors is empty. */
export function readDeck(raw) {
  const errors = [];
  const fail = (where, what) => { if (errors.length < 20) errors.push(`${where}: ${what}`); };
  const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  const text = (v, where, max, required = true) => {
    if (v === undefined && !required) return '';
    if (typeof v !== 'string' || (required && !v.trim())) { fail(where, 'must be a non-empty text'); return ''; }
    if (v.length > max) { fail(where, `is longer than ${max} characters`); return ''; }
    return v.replace(/\s+/g, ' ').trim();
  };
  /** The text format uses the bar and the comma as separators, so these texts must not contain them. */
  const without = (signs, v, where, max) => {
    const t = text(v, where, max);
    if ([...signs].some(s => t.includes(s))) fail(where, `must not contain ${[...signs].join(' or ')}`);
    return t;
  };
  const list = (v, where, min, max) => {
    if (!Array.isArray(v)) { fail(where, 'must be a list'); return []; }
    if (v.length < min || v.length > max) { fail(where, `needs ${min} to ${max} entries, has ${v.length}`); return []; }
    return v;
  };
  const id = (v, where, seen) => {
    if (typeof v !== 'string' || !ID.test(v)) { fail(where, 'must be lowercase letters, digits and dashes, up to 40 characters'); return ''; }
    if (seen.has(v)) fail(where, `"${v}" is used twice`);
    seen.add(v);
    return v;
  };

  if (!isObject(raw)) return { deck: null, errors: ['deck: must be a JSON object'] };

  const deck = {
    id: id(raw.id, 'id', new Set()),
    title: text(raw.title, 'title', LIMITS.short),
    about: text(raw.about, 'about', LIMITS.short, false),
    language: text(raw.language ?? 'en-US', 'language', 20),
    quiz: [],
    oral: []
  };

  const quizIds = new Set();
  deck.quiz = list(raw.quiz ?? [], 'quiz', 0, LIMITS.items).map((q, i) => {
    const at = `quiz[${i}]`;
    if (!isObject(q)) { fail(at, 'must be an object'); return null; }
    const options = list(q.options, `${at}.options`, 2, LIMITS.options).map((o, k) => text(o, `${at}.options[${k}]`, LIMITS.text));
    const isOption = n => Number.isInteger(n) && n >= 0 && n < options.length;
    if (new Set(options).size !== options.length) fail(`${at}.options`, 'two options are the same');
    if (!isOption(q.answer)) fail(`${at}.answer`, 'must be the position of an option, counted from 0');
    const marked = new Set([q.answer]);
    const disputed = list(q.disputed ?? [], `${at}.disputed`, 0, LIMITS.options).map((d, k) => {
      const here = `${at}.disputed[${k}]`;
      if (!isObject(d)) { fail(here, 'must be an object'); return null; }
      if (!isOption(d.option) || marked.has(d.option)) fail(`${here}.option`, 'must be another option, named once');
      marked.add(d.option);
      if (!STATUS.includes(d.status)) fail(`${here}.status`, `must be ${STATUS.join(' or ')}`);
      return { option: d.option, status: d.status, reason: without('|', d.reason, `${here}.reason`, LIMITS.text) };
    });
    return { id: id(q.id, `${at}.id`, quizIds), question: text(q.question, `${at}.question`, LIMITS.text), options, answer: q.answer, why: text(q.why, `${at}.why`, LIMITS.text, false), disputed };
  });

  const oralIds = new Set();
  deck.oral = list(raw.oral ?? [], 'oral', 0, LIMITS.items).map((q, i) => {
    const at = `oral[${i}]`;
    if (!isObject(q)) { fail(at, 'must be an object'); return null; }
    const points = list(q.points, `${at}.points`, 1, LIMITS.points).map((p, k) => {
      const here = `${at}.points[${k}]`;
      if (!isObject(p)) { fail(here, 'must be an object'); return null; }
      return { text: text(p.text, `${here}.text`, LIMITS.short), keywords: list(p.keywords, `${here}.keywords`, 1, LIMITS.keywords).map((w, j) => without('|,', w, `${here}.keywords[${j}]`, LIMITS.short)) };
    });
    return { id: id(q.id, `${at}.id`, oralIds), question: text(q.question, `${at}.question`, LIMITS.text), points, sample: text(q.sample, `${at}.sample`, LIMITS.text) };
  });

  if (!errors.length && !deck.quiz.length && !deck.oral.length) fail('deck', 'has no questions');
  return { deck: errors.length ? null : deck, errors };
}
