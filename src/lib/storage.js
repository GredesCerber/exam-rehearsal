// Everything the app remembers lives in this browser: progress, the student's own decks, unfinished mock exams.
import { emptyState } from './progress.js';
import { readDeck } from './deck.js';

const read = key => { try { return JSON.parse(localStorage.getItem('exam-rehearsal:' + key)); } catch { return null; } };
/** Returns false when the browser refuses (private mode, no space left); the app keeps working until the tab is closed. */
const write = (key, value) => {
  try { value === null ? localStorage.removeItem('exam-rehearsal:' + key) : localStorage.setItem('exam-rehearsal:' + key, JSON.stringify(value)); return true; } catch { return false; }
};

export const state = Object.assign(emptyState(), read('progress'));
export const saveProgress = () => write('progress', state);

/** Own decks are checked again on every start: the storage could have been edited by hand. */
export const loadOwnDecks = () => (read('decks') ?? []).map(raw => readDeck(raw).deck).filter(Boolean);
export const saveOwnDecks = decks => write('decks', decks);

const drafts = new Map();
/** Unfinished work: kind is 'mock' (an exam) or 'make' (a deck being written). Also kept in memory, in case the browser stores nothing. */
export const loadDraft = (kind, id) => drafts.get(`${kind}:${id}`) ?? read(`${kind}:${id}`);
export const saveDraft = (kind, id, draft) => { draft ? drafts.set(`${kind}:${id}`, draft) : drafts.delete(`${kind}:${id}`); write(`${kind}:${id}`, draft); };
