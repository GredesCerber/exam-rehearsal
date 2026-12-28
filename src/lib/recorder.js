// Records a spoken answer and, when the server has an AI key, turns it into text.
import { cutPauses, encodeWav, RATE } from './pauses.js';

const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
const recordingType = () => (navigator.mediaDevices?.getUserMedia && window.MediaRecorder ? TYPES.find(t => MediaRecorder.isTypeSupported(t)) : undefined);
export const canRecord = () => !!recordingType();

let status = null;
/** Asks the server once whether AI is available. On plain static hosting there is no such address, so: no. */
export const aiAvailable = () => (status ??= fetch('api/status').then(r => (r.ok ? r.json() : {})).then(d => d.ai === true).catch(() => false));

async function toSamples(blob) {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * RATE), RATE);
    const source = offline.createBufferSource();
    source.buffer = audio;
    source.connect(offline.destination);
    source.start();
    return (await offline.startRendering()).getChannelData(0);
  } finally { context.close(); }
}

async function post(url, body, headers, signal) {
  const response = await fetch(url, { method: 'POST', body, headers, signal: AbortSignal.any([AbortSignal.timeout(75000), signal].filter(Boolean)) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `server error ${response.status}`);
  return data;
}

export async function transcribe(blob, { language, question }, signal) {
  const parts = cutPauses(await toSamples(blob));
  signal.throwIfAborted(); // the student has left: nothing is sent
  const meta = encodeURIComponent(JSON.stringify({ language, question: question.slice(0, 300) }));
  const texts = await Promise.all(parts.map(p => post('api/transcribe', encodeWav(p), { 'Content-Type': 'audio/wav', 'X-Meta': meta }, signal)));
  return texts.map(t => t.text).filter(Boolean).join(' ');
}

export const checkAnswer = payload => post('api/check', JSON.stringify(payload), { 'Content-Type': 'application/json' });

/** One recording. `done` resolves with the audio when it stops for any reason, a phone call included. */
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const release = () => stream.getTracks().forEach(t => t.stop());
  const chunks = [];
  let recorder;
  try { recorder = new MediaRecorder(stream, { mimeType: recordingType(), audioBitsPerSecond: 32000 }); } catch (e) { release(); throw e; }
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise(resolve => {
    recorder.onstop = () => { release(); resolve(new Blob(chunks, { type: recorder.mimeType })); };
  });
  try { recorder.start(1000); } catch (e) { release(); throw e; }
  return { done, stop: () => { if (recorder.state !== 'inactive') recorder.stop(); } };
}
