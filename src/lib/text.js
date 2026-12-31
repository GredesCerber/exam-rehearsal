// The text format of a deck: easy to write by hand and for an AI, one mark at the start of each line.
// parseDeck() and formatDeck() are exact opposites; all checks are in readDeck(), so there is one set of rules.
import { LIMITS, readDeck } from './deck.js';

const MARK = /^(\?\?|-\?|-!|[?+\-!*=#])(\s+|$)?/;
const HEADER = /^(id|about|language):\s*(.*)$/;
const ID = /\{#([^{}\s]*)\}$/;

/** "What is DNS?" -> "what-is-dns". Titles without Latin letters get a short code made from the text. */
export function idFrom(text) {
  const slug = text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 40).replace(/-+$/, '');
  if (slug.length >= 3 && !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text)) return slug;
  let code = 5381;
  for (const c of text) code = (code * 33 + c.codePointAt(0)) >>> 0;
  return 'q-' + code.toString(36);
}

/** "option | reason" -> ["option", "reason"]. The last bar counts, so an option may contain one. */
const split = text => { const at = text.lastIndexOf(' | '); return at < 0 ? [text, undefined] : [text.slice(0, at).trim(), text.slice(at + 3).trim()]; };

/** Returns { deck, errors } like readDeck; the errors start with a line number. */
export function parseDeck(source) {
  if (source.length > LIMITS.source) return { deck: null, errors: ['the text is longer than 2 million characters'] };
  const errors = [], lines = new Map(); // "quiz[2]" -> its line, to translate the messages of readDeck
  const raw = { quiz: [], oral: [] };
  let question = null, last = null, inHeader = true;
  const fail = (n, what) => errors.push(`line ${n}: ${what}`);
  const once = (target, name, value, n, what) => { if (target[name] !== undefined) fail(n, `a second ${what}`); target[name] = value; last = { target, name }; };

  source.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((full, i) => {
    const n = i + 1, line = full.trim();
    if (!line) { last = null; return; }
    const header = inHeader && line.match(HEADER);
    if (header) return once(raw, header[1], header[2], n, `"${header[1]}:"`);
    const [start, mark, space] = line.match(MARK) ?? [];
    if (mark && space === undefined) { last = null; return fail(n, `put a space after "${mark}", or "\\" before it if it is part of the text`); }
    if (!mark) {
      // A line without a mark continues the text above it. A backslash protects a line that only looks marked.
      const text = line.replace(/^\\/, '');
      if (last) last.target[last.name] += ' ' + text; else fail(n, `"${line.slice(0, 30)}" has no mark at the start (? + - ! ?? * =)`);
      return;
    }
    const text = line.slice(start.length);
    if (mark === '#') return once(raw, 'title', text, n, 'title');
    if (mark === '?' || mark === '??') {
      inHeader = false;
      question = mark === '?' ? { kind: 'quiz', options: [] } : { kind: 'oral', points: [] };
      lines.set(`${question.kind}[${raw[question.kind].length}]`, n);
      raw[question.kind].push(question);
      question.question = text;
      last = { target: question, name: 'question' };
      return;
    }
    const kind = mark === '*' || mark === '=' ? 'oral' : 'quiz';
    if (question?.kind !== kind) { last = null; return fail(n, `"${mark}" belongs under a ${kind === 'quiz' ? 'quiz question (?)' : 'spoken question (??)'}`); }
    if (mark === '!') return once(question, 'why', text, n, 'explanation');
    if (mark === '=') return once(question, 'sample', text, n, 'sample answer');
    const entry = { mark, text, n };
    (question.options ?? question.points).push(entry);
    last = { target: entry, name: 'text' };
  });

  for (const [i, q] of raw.quiz.entries()) {
    const right = q.options.filter(o => o.mark === '+');
    if (right.length !== 1) fail(lines.get(`quiz[${i}]`), `the question needs exactly one correct option (+), it has ${right.length}`);
    q.answer = Math.max(0, q.options.indexOf(right[0]));
    q.disputed = [];
    q.options = q.options.map((o, k) => {
      if (o.mark === '+' || o.mark === '-') return o.text;
      const [text, reason] = split(o.text);
      if (!reason) fail(o.n, `"${o.mark}" needs a reason: ${o.mark} option | reason`);
      q.disputed.push({ option: k, status: o.mark === '-?' ? 'possible' : 'rejected', reason: reason || '-' });
      return text;
    });
  }
  for (const q of raw.oral) q.points = q.points.map(p => {
    const [text, keywords] = split(p.text);
    if (!keywords) fail(p.n, 'a key point needs keywords: * point | keyword, keyword');
    return { text, keywords: (keywords ?? '-').split(',').map(k => k.trim()).filter(Boolean) };
  });
  for (const kind of ['quiz', 'oral']) {
    // Ids written by hand come first, so a made-up one never takes their place.
    for (const q of raw[kind]) { const own = q.question.match(ID); if (own) { q.id = own[1]; q.question = q.question.slice(0, own.index).trim(); } }
    const used = new Set(raw[kind].map(q => q.id)), next = new Map();
    for (const q of raw[kind]) {
      if (q.id !== undefined) continue;
      const base = idFrom(q.question);
      let k = next.get(base) ?? 1;
      do { q.id = k === 1 ? base : `${base.slice(0, 33)}-${k}`; k++; } while (used.has(q.id));
      next.set(base, k);
      used.add(q.id);
    }
  }
  if (raw.title && raw.id === undefined) raw.id = idFrom(raw.title);
  if (raw.title === undefined) fail(1, 'the deck needs a title: # My subject');

  if (errors.length) return { deck: null, errors: errors.toSorted((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5))).slice(0, 20) };
  const result = readDeck(raw);
  return { deck: result.deck, errors: result.errors.map(e => e.replace(/^(quiz|oral)\[\d+\]/, at => `line ${lines.get(at)}, ${at}`)) };
}

export function formatDeck(deck) {
  const out = [`# ${deck.title}`, `id: ${deck.id}`];
  if (deck.about) out.push(`about: ${deck.about}`);
  out.push(`language: ${deck.language}`);
  for (const q of deck.quiz) {
    out.push('', `? ${q.question} {#${q.id}}`);
    q.options.forEach((o, k) => {
      const d = q.disputed.find(x => x.option === k);
      out.push(k === q.answer ? `+ ${o}` : d ? `${d.status === 'possible' ? '-?' : '-!'} ${o} | ${d.reason}` : `- ${o}`);
    });
    if (q.why) out.push(`! ${q.why}`);
  }
  for (const q of deck.oral) {
    out.push('', `?? ${q.question} {#${q.id}}`);
    for (const p of q.points) out.push(`* ${p.text} | ${p.keywords.join(', ')}`);
    out.push(`= ${q.sample}`);
  }
  return out.join('\n') + '\n';
}

/** Reads a deck from a file or from an AI reply: JSON or the text format, with or without a ``` block and talk around it. */
export function readAny(source) {
  source = source.replace(/^\uFEFF/, ''); // the mark some editors put at the start of a file; browsers drop it, Node.js does not
  if (source.length > LIMITS.source) return parseDeck(source);
  const lines = source.split('\n'), from = lines.findIndex(l => l.startsWith('```'));
  const to = lines.findIndex((l, i) => i > from && l.trim() === '```');
  // A block counts only if it starts like a deck. Otherwise it belongs to the deck itself, for example a question about code.
  const inBlock = from >= 0 && to > from && /^\s*(# |\{)/.test(lines.slice(from + 1, to).find(l => l.trim()) ?? '');
  // Lines outside the block become empty, so line numbers in the errors match what the student sees.
  const text = inBlock ? lines.map((l, i) => (i > from && i < to ? l : '')).join('\n') : source;
  if (!text.trim().startsWith('{')) return parseDeck(text);
  try { return readDeck(JSON.parse(text)); } catch (e) { return { deck: null, errors: [`not valid JSON: ${e.message}`] }; }
}
