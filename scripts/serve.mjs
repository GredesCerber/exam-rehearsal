// Local server: the static files plus the AI functions. No dependencies.
//   npm start                      everything except AI
//   GEMINI_API_KEY=... npm start   with speech recognition and feedback
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as check from '../api/check.js';
import * as status from '../api/status.js';
import * as transcribe from '../api/transcribe.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API = { '/api/check': check, '/api/status': status, '/api/transcribe': transcribe };
// Only what the site needs is served; the rest of the folder stays private.
const PUBLIC = /^\/(index\.html|styles\.css|sw\.js|src\/[\w/-]+\.js|decks\/[\w-]+\.(json|txt))$/;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };
const MAX_BODY = 5 * 1024 * 1024;

async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) return null; chunks.push(chunk); }
  return Buffer.concat(chunks);
}

export function createApp() {
  return createServer(async (req, res) => {
    const send = (code, type, data) => { res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); res.end(data); };
    try {
      // A page on another site must not reach this server through a domain name that points to 127.0.0.1.
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) return send(403, 'text/plain', 'Open http://localhost');
      const pathname = req.url.split('?')[0]; // not decoded: an address with %2e or %2f matches nothing below
      const handler = API[pathname]?.[req.method];
      if (handler) {
        const data = req.method === 'POST' ? await body(req) : undefined;
        if (data === null) return send(413, 'application/json', '{"error":"the request is too large"}');
        const reply = await handler(new Request('http://localhost' + pathname, { method: req.method, headers: req.headers, body: data }));
        return send(reply.status, 'application/json', await reply.text());
      }
      const path = pathname === '/' ? '/index.html' : pathname;
      if (req.method !== 'GET' || !PUBLIC.test(path)) return send(404, 'text/plain', 'Not found');
      send(200, `${TYPES[extname(path)]}; charset=utf-8`, await readFile(join(ROOT, path)));
    } catch (e) {
      if (e.code !== 'ENOENT') console.error(e);
      if (!res.headersSent) send(e.code === 'ENOENT' ? 404 : 500, 'text/plain', e.code === 'ENOENT' ? 'Not found' : 'Server error');
    }
  });
}

export function start() {
  const port = Number(process.env.PORT ?? 4173);
  createApp().listen(port, '127.0.0.1', () => console.log(`Exam Rehearsal: http://localhost:${port}  (AI ${process.env.GEMINI_API_KEY ? 'on' : 'off'})`));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) start();
