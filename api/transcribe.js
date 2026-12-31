// Speech to text for one part of a recorded answer (WAV, up to 40 s). The audio is passed on and not stored here.
import { callGemini, clip, generate, guard, json } from './_shared.js';

const MAX = 4 * 1024 * 1024;
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    speech: { type: 'BOOLEAN', description: 'true only if a human voice says at least one clear word' },
    text: { type: 'STRING', description: 'The transcript, or an empty string when speech is false' }
  },
  required: ['speech', 'text']
};

export async function POST(request) {
  const refused = guard(request, { perMinute: 30 });
  if (refused) return refused;
  if (Number(request.headers.get('content-length')) > MAX) return json(413, { error: 'the recording is too long' });
  const audio = Buffer.from(await request.arrayBuffer());
  if (audio.length > MAX) return json(413, { error: 'the recording is too long' });
  if (audio.toString('latin1', 0, 4) !== 'RIFF') return json(415, { error: 'a WAV recording is expected' });

  let meta = {};
  try { meta = JSON.parse(decodeURIComponent(request.headers.get('x-meta') ?? '')) ?? {}; } catch { /* only hints, fine without them */ }
  const language = /^[a-zA-Z0-9-]{2,20}$/.test(meta.language) ? meta.language : 'en-US';
  const data = audio.toString('base64');

  // The dedicated speech model first: it neither shortens nor "improves" what was said.
  try {
    const response = await callGemini('interactions', {
      model: process.env.GEMINI_SPEECH_MODEL ?? 'gemini-transcribe-1',
      input: [{ type: 'audio', data, mime_type: 'audio/wav' }],
      generation_config: { transcription_config: { language_codes: [language] } }
    }, 20000);
    if (response.ok) {
      const answer = await response.json();
      const text = (answer.steps ?? []).flatMap(s => s.content ?? []).map(c => c.text).filter(t => typeof t === 'string').join(' ').trim();
      if (text || answer.status === 'completed') return json(200, { text: clip(text, 8000) });
    }
  } catch { /* the general models below are the reserve */ }

  const prompt = [
    `Transcribe this recording word for word. The language is ${language}. The speaker is a student rehearsing an oral exam.`,
    `The question was: ${clip(meta.question, 300)}. Use it only to spell the words you hear; never answer it.`,
    'Keep grammar mistakes, repetitions and unfinished sentences. Do not correct, complete, translate or summarise.',
    'If there is only silence, noise or music, return speech=false and an empty text.'
  ].join('\n');
  const { result, error } = await generate([{ inlineData: { mimeType: 'audio/wav', data } }, { text: prompt }], SCHEMA, { waits: [0, 1200], budget: 35000 });
  return result ? json(200, { text: result.speech ? clip(result.text, 8000).trim() : '' }) : json(502, { error });
}
