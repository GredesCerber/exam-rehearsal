// Everything the app remembers lives in this browser: progress, the student's own decks, unfinished mock exams.
import { emptyState } from './progress.js';
import { readDeck } from './deck.js';

const read = key => { try { return JSON.parse(localStorage.getItem('exam-rehearsal:' + key)); } catch { return null; } };
/** Returns false when the browser refuses (private mode, no space left); the app keeps working until the tab is closed. */
const write = (key, value) => {
  try { value === null ? localStorage.removeItem('exam-rehearsal:' + key) : localStorage.setItem('exam-rehearsal:' + key, JSON.stringify(value)); return true; } catch { return false; }
};

export const state = emptyState();
let unsaved = []; // changes the browser refused to store: kept here and applied again to what is stored

/** Reads the progress again: another open tab may have changed it. */
export function refreshProgress() {
  Object.assign(state, emptyState(), read('progress'));
  for (const change of unsaved) change(state);
}
refreshProgress();

/** Makes a change to the latest stored progress, not to this tab's older copy, so open tabs do not overwrite each other. */
export function saveProgress(change) {
  unsaved.push(change);
  refreshProgress();
  const saved = write('progress', state);
  if (saved) unsaved = [];
  return saved;
}

/** Own decks are checked again on every start: the storage could have been edited by hand. */
export const loadOwnDecks = () => (read('decks') ?? []).map(raw => readDeck(raw).deck).filter(Boolean);
export const saveOwnDecks = decks => write('decks', decks);

const drafts = new Map();
/** Unfinished work: kind is 'mock' (an exam) or 'make' (a deck being written). Also kept in memory, in case the browser stores nothing. */
export const loadDraft = (kind, id) => drafts.get(`${kind}:${id}`) ?? read(`${kind}:${id}`);
export const saveDraft = (kind, id, draft) => { draft ? drafts.set(`${kind}:${id}`, draft) : drafts.delete(`${kind}:${id}`); write(`${kind}:${id}`, draft); };

/**
 * The unfinished mock exam of a deck, { list: [[question id, order of the options]], answers: { question id: option } }, or null.
 * An own deck may have been edited meanwhile: only the questions and answers that still fit are kept.
 */
export function loadExam(deck) {
  const draft = loadDraft('mock', deck.id), byId = new Map(deck.quiz.map(q => [q.id, q]));
  const list = draft?.list.filter(([id, order]) => byId.get(id)?.options.length === order.length) ?? [];
  if (!list.length) return null;
  // An answer is stored as the text of the option, so it survives a new order of the options. Earlier versions stored the position.
  const position = (id, answer) => (typeof answer === 'number' ? answer : byId.get(id).options.indexOf(answer));
  const answers = list.filter(([id]) => Object.hasOwn(draft.answers, id)).map(([id]) => [id, position(id, draft.answers[id])]);
  return { list, answers: Object.fromEntries(answers.filter(([, k]) => k >= 0)) };
}
export function saveExam(deck, { list, answers }) {
  const texts = deck.quiz.filter(q => Object.hasOwn(answers, q.id)).map(q => [q.id, q.options[answers[q.id]]]);
  saveDraft('mock', deck.id, { list, answers: Object.fromEntries(texts) });
}
