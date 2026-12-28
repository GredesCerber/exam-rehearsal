import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutPauses, encodeWav, RATE } from '../src/lib/pauses.js';

/** [[seconds, loudness], ...] -> samples: a 200 Hz tone over quiet noise. */
function sound(...pieces) {
  const out = [];
  let seed = 1;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (const [seconds, volume] of pieces) for (let i = 0; i < seconds * RATE; i++) out.push(volume * Math.sin(2 * Math.PI * 200 * i / RATE) + 0.002 * noise());
  return Float32Array.from(out);
}
const seconds = parts => parts.map(p => p.length / RATE);

test('a long pause disappears, the speech around it stays', () => {
  const [length, ...rest] = seconds(cutPauses(sound([1, 0], [3, 0.3], [6, 0], [4, 0.3], [1, 0])));
  assert.equal(rest.length, 0);
  assert.ok(length >= 7 && length <= 8.2, `7 s of speech plus short edges, got ${length}`);
});

test('a short breath is kept', () => {
  const [length] = seconds(cutPauses(sound([2, 0.3], [0.3, 0], [2, 0.3])));
  assert.ok(Math.abs(length - 4.3) < 0.1, `got ${length}`);
});

test('a quiet voice is not taken for silence', () => {
  const [length] = seconds(cutPauses(sound([1, 0], [3, 0.01], [2, 0])));
  assert.ok(length >= 3, `got ${length}`);
});

test('a short answer in a long recording is found', () => {
  const [length] = seconds(cutPauses(sound([100, 0], [5, 0.3], [75, 0])));
  assert.ok(length >= 5 && length < 6, `got ${length}`);
});

test('silence gives nothing to send', () => {
  assert.deepEqual(cutPauses(new Float32Array(RATE * 5)), []);
  assert.deepEqual(cutPauses(new Float32Array(0)), []);
});

test('long speech is split into parts of up to 40 s, and nothing is lost', () => {
  const parts = seconds(cutPauses(sound([100, 0.3])));
  assert.ok(parts.every(s => s <= 40), String(parts));
  assert.ok(Math.abs(parts.reduce((a, b) => a + b) - 100) < 0.1);
});

test('without a pause the cut falls on the quietest moment', () => {
  const parts = seconds(cutPauses(sound([34, 0.3], [0.2, 0.08], [30, 0.3])));
  assert.ok(Math.abs(parts[0] - 34.1) < 0.2, `got ${parts[0]}`);
});

test('the WAV file has a correct header and clipped samples', () => {
  const b = Buffer.from(encodeWav(Float32Array.from([0, 2, -2])));
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16), 'RIFFWAVEfmt ');
  assert.equal(b.readUInt32LE(4), b.length - 8);
  assert.equal(b.readUInt32LE(24), RATE);
  assert.equal(b.readUInt32LE(40), 6);
  assert.deepEqual([44, 46, 48].map(at => b.readInt16LE(at)), [0, 32767, -32767]);
});
