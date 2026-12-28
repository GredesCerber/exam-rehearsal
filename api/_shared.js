// Shared by the two AI endpoints. The Gemini key lives only in the server's environment; the page never sees it.

const hits = new Map(); // address -> times of recent calls. In memory, so on serverless hosting it is best effort.

export const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export const clip = (value, max) => String(value ?? '').slice(0, max);

/** Returns an error response, or null when the request may go on. */
export function guard(request, { perMinute, now = Date.now() }) {
  // Browsers always send Origin with POST. Only the site that serves this function may use it.
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host || !URL.canParse(origin) || new URL(origin).host !== host) return json(403, { error: 'this address accepts requests only from its own site' });
  if (!process.env.GEMINI_API_KEY) return json(503, { error: 'AI is not set up on this server' });

  const from = clip(request.headers.get('x-forwarded-for'), 100).split(',')[0].trim() || 'local';
  const key = new URL(request.url).pathname + ' ' + from;
  const recent = (hits.get(key) ?? []).filter(t => now - t < 60000);
  if (recent.length >= perMinute) return json(429, { error: 'too many requests, wait a minute' });
  recent.push(now);
  if (hits.size > 1000) hits.clear();
  hits.set(key, recent);
  return null;
}

const models = () => (process.env.GEMINI_MODELS ?? 'gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map(m => m.trim()).filter(Boolean);

export const callGemini = (path, body, timeout) => fetch('https://generativelanguage.googleapis.com/v1beta/' + path, {
  method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
  headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }
});

/**
 * Asks for JSON that follows a schema. "Overloaded" (503) usually passes in seconds, so the fast model is asked
 * up to three times before the reserve one. Other errors go straight to the reserve; a refused key stops at once.
 */
export async function generate(parts, schema, { waits = [0, 1200, 2500], budget = 50000 } = {}) {
  const [first, ...reserve] = models();
  const plan = waits.map(wait => [first, wait]).concat(reserve.map(model => [model, 0]));
  const end = Date.now() + budget;
  let error = 'no answer from the AI', overloaded = true, previous;
  for (const [model, wait] of plan) {
    if (model === previous && !overloaded) continue;
    previous = model;
    if (wait) await new Promise(r => setTimeout(r, wait));
    const left = end - Date.now();
    if (left < 1000) break;
    overloaded = false;
    try {
      const response = await callGemini(`models/${encodeURIComponent(model)}:generateContent`, {
        contents: [{ parts }],
        // Deep thinking takes over a minute here and does not make the feedback better.
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2, thinkingConfig: { thinkingLevel: model.includes('lite') ? 'minimal' : 'low' } }
      }, Math.min(left, 25000));
      if (!response.ok) {
        overloaded = response.status === 503;
        error = overloaded ? 'the AI is overloaded, try again in a minute' : `the AI answered with error ${response.status}`;
        if (response.status === 401 || response.status === 403) break;
        continue;
      }
      const data = await response.json();
      return { result: JSON.parse(data.candidates[0].content.parts.map(p => p.text ?? '').join('')) };
    } catch (e) {
      error = e.name === 'TimeoutError' ? 'the AI took too long, try again' : 'the AI sent an answer that could not be read';
    }
  }
  return { error };
}
