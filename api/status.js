// Lets the page hide the AI buttons when the server has no key.
import { json } from './_shared.js';

export const GET = () => json(200, { ai: !!process.env.GEMINI_API_KEY });
