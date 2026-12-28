// Cuts the pauses out of a recorded answer and splits the speech into short WAV files.
// Why: a speech model may stop listening at a long pause and drop the rest of the answer, and students do pause.
// Everything here is plain arithmetic on samples (mono, 16 kHz), so it is tested without a browser.

export const RATE = 16000;
const FRAME = 800;            // 50 ms
const KEEP = 5;               // frames kept on both sides of speech, so word edges are not clipped
const MAX_FRAMES = 40 * RATE / FRAME; // up to 40 s of speech in one part
const SEARCH = 10 * RATE / FRAME;     // without a pause, cut at the quietest moment of the last 10 s
const SILENCE = 0.0015;       // a recording that never gets louder than this has no voice in it

export function frameLevels(samples) {
  const levels = [];
  for (let i = 0; i < samples.length; i += FRAME) {
    const end = Math.min(i + FRAME, samples.length);
    let sum = 0;
    for (let j = i; j < end; j++) sum += samples[j] * samples[j];
    levels.push(Math.sqrt(sum / (end - i)));
  }
  return levels;
}

/** [[from, to), ...] in frames: where somebody is speaking. */
export function speechRuns(levels) {
  const sorted = levels.slice().sort((a, b) => a - b);
  // The volume of the voice: the loudest 5% of the recording, but never more than half a second of it, so a short answer in a long recording counts.
  const loud = sorted[sorted.length - 1 - Math.min(9, Math.floor(sorted.length * 0.05))] ?? 0;
  const quiet = sorted[Math.floor(0.1 * (sorted.length - 1))] ?? 0;
  if (loud < SILENCE) return [];
  // The threshold sits between the room noise and the voice, whatever the volume of the microphone.
  const limit = Math.min(Math.max(quiet * 2.5, loud * 0.04), loud * 0.15);
  const runs = [];
  levels.forEach((level, i) => {
    if (level < limit) return;
    const from = Math.max(0, i - KEEP), to = Math.min(levels.length, i + KEEP + 1), last = runs.at(-1);
    if (last && from <= last[1]) last[1] = to; else runs.push([from, to]);
  });
  return runs;
}

/** Groups the runs into parts of at most MAX_FRAMES. */
export function groupRuns(runs, levels) {
  const parts = [];
  let current = [], length = 0;
  const push = () => { if (current.length) parts.push(current); current = []; length = 0; };
  for (let [from, to] of runs) {
    while (to - from > MAX_FRAMES) {
      push();
      let cut = from + MAX_FRAMES - SEARCH;
      for (let i = cut; i < from + MAX_FRAMES; i++) if (levels[i] < levels[cut]) cut = i;
      parts.push([[from, cut]]);
      from = cut;
    }
    if (length + to - from > MAX_FRAMES) push();
    current.push([from, to]);
    length += to - from;
  }
  push();
  return parts;
}

/** Samples in, speech-only parts out. An empty list means nobody spoke. */
export function cutPauses(samples) {
  const levels = frameLevels(samples);
  return groupRuns(speechRuns(levels), levels).map(part => {
    const pieces = part.map(([from, to]) => samples.subarray(from * FRAME, Math.min(to * FRAME, samples.length)));
    const out = new Float32Array(pieces.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const p of pieces) { out.set(p, offset); offset += p.length; }
    return out;
  });
}

/** 16-bit mono WAV file as an ArrayBuffer. */
export function encodeWav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const ascii = (at, s) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
  ascii(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return view.buffer;
}
