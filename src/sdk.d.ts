export interface Disputed { option: number; status: 'possible' | 'rejected'; reason: string }
export interface QuizQuestion { id: string; question: string; options: string[]; answer: number; why: string; disputed: Disputed[] }
export interface KeyPoint { text: string; keywords: string[] }
export interface SpokenQuestion { id: string; question: string; points: KeyPoint[]; sample: string }
export interface Deck { id: string; title: string; about: string; language: string; quiz: QuizQuestion[]; oral: SpokenQuestion[] }
/** `deck` is null when there are errors. */
export type Result = { deck: Deck; errors: [] } | { deck: null; errors: string[] };

/** Checks a plain object, for example from JSON.parse, and fills in the defaults. */
export function readDeck(raw: unknown): Result;
/** Reads the text format. Errors start with a line number. */
export function parseDeck(source: string): Result;
/** Writes a deck in the text format. */
export function formatDeck(deck: Deck): string;
/** Reads JSON or the text format, also from an AI reply with a code block. */
export function readAny(source: string): Result;
/** For every key point: did the answer mention it? */
export function mentionedPoints(points: KeyPoint[], answer: string): boolean[];
/** Largest allowed sizes. */
export const LIMITS: { source: number; items: number; text: number; short: number; options: number; points: number; keywords: number };
/** A small deck in the text format. */
export const EXAMPLE: string;
/** The instruction for an AI: add the study material after it. */
export const PROMPT: string;
