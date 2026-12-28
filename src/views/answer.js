// The spoken-answer panel: record or type, then compare with the key points. Used by the cards and by the exam ticket.
import { h } from '../lib/dom.js';
import { mentionedPoints } from '../lib/match.js';
import { gradeOf } from '../lib/progress.js';
import { aiAvailable, canRecord, checkAnswer, startRecording, transcribe } from '../lib/recorder.js';

const GRADE = { 1: 'Not yet', 2: 'Almost', 3: 'Know it' };

/**
 * Returns { el, finish(), dispose() }.
 * finish() stops the recording, waits for the text and resolves with { text, spoken }. If the speech could not be
 * recognised it resolves with null once, so the student can try again or go on without it.
 * dispose() must be called when the question changes: it switches the microphone off and stops the upload.
 */
export function answerBox(page, deck, question) {
  const text = h('textarea', { rows: 6, placeholder: 'Your words. Type here, or record yourself.', 'aria-label': 'Your answer', lang: deck.language });
  const note = h('p.muted', { role: 'status' });
  const players = h('div');
  const button = h('button.record', { onclick: toggle, hidden: !canRecord() }, 'Record my answer');
  const urls = [], leaving = new AbortController(), gone = leaving.signal;
  let recording = null, starting = false, cancelled = false, spoken = false, failed = false;
  let busy = Promise.resolve(); // one recording at a time: the button is off until its text has arrived

  const label = () => { button.textContent = recording ? 'Stop recording' : 'Record my answer'; button.classList.toggle('on', !!recording); };
  const work = async job => { button.disabled = true; try { await job(); } finally { button.disabled = false; label(); } };

  function toggle() { recording ? recording.stop() : busy = work(record); }

  async function record() {
    starting = true;
    cancelled = false;
    try { recording = await startRecording(); } catch (e) {
      note.textContent = e.name === 'NotAllowedError' ? 'The browser has no access to the microphone. You can type the answer instead.' : 'The microphone did not start. You can type the answer instead.';
      return;
    } finally { starting = false; }
    if (gone.aborted || cancelled) { recording.stop(); recording = null; return; }
    note.textContent = 'Recording. Pauses are fine.';
    button.disabled = false;
    label();
    const blob = await recording.done;
    recording = null;
    button.disabled = true;
    label();
    if (gone.aborted) return;
    const url = URL.createObjectURL(blob);
    urls.push(url);
    players.append(h('audio', { controls: true, src: url }));
    if (await aiAvailable()) await recognise(blob);
    else note.textContent = 'Recorded. Listen to yourself and tick the points you covered.';
  }

  async function recognise(blob) {
    failed = false;
    note.textContent = 'Turning speech into text…';
    try {
      const heard = await transcribe(blob, { language: deck.language, question: question.question }, gone);
      if (heard) { text.value = [text.value.trim(), heard].filter(Boolean).join(' '); spoken = true; }
      note.textContent = heard ? 'Done. Fix the text if a word was misheard.' : 'No speech was heard in this recording.';
    } catch (e) {
      if (gone.aborted) return;
      failed = true;
      note.replaceChildren(`The speech was not recognised: ${e.message}. The recording is kept. `,
        h('button.small', { onclick: () => { busy = work(() => recognise(blob)); } }, 'Try again'));
    }
  }

  function dispose() { leaving.abort(); recording?.stop(); urls.forEach(u => URL.revokeObjectURL(u)); }
  page.onLeave(dispose);
  return {
    dispose,
    el: h('div.answer', button, text, note, players),
    async finish() {
      if (starting) cancelled = true; // the browser is still asking about the microphone: do not wait for that
      else { recording?.stop(); await busy; }
      if (failed) { failed = false; return null; }
      button.hidden = true;
      return { text: text.value.trim(), spoken };
    }
  };
}

/** Key points with ticks, the sample answer and, when the server has a key, AI feedback. onGrade gets 1 to 3 on every change. */
export function comparison(deck, question, answer, onGrade) {
  const hits = mentionedPoints(question.points, answer.text);
  const ticks = question.points.map((p, i) => h('input', { type: 'checkbox', checked: hits[i], onchange: () => onGrade(grade()) }));
  const grade = () => gradeOf(ticks.filter(t => t.checked).length / ticks.length);
  const ai = h('div', { role: 'status' });
  const ask = h('button', { hidden: true, onclick: async () => {
    ask.disabled = true;
    ai.replaceChildren(h('p.muted', 'Reading your answer…'));
    try {
      const f = await checkAnswer({ question: question.question, sample: question.sample, answer: answer.text, spoken: answer.spoken });
      ai.replaceChildren(h('div.why', h('p', h('b', `${GRADE[f.grade]}. `), f.verdict), f.mistakes.length > 0 && h('ul', f.mistakes.map(m => h('li', m))), h('p', h('b', 'A better version. '), f.better), h('p.muted', 'AI makes mistakes. Trust your course materials first.')));
      onGrade(f.grade);
    } catch (e) { ai.replaceChildren(h('p.muted', `No feedback this time: ${e.message}.`)); }
    ask.disabled = false;
  } }, 'Ask AI for feedback');
  if (answer.text) aiAvailable().then(yes => { ask.hidden = !yes; });

  onGrade(grade());
  return h('div', h('h3', 'Key points'), h('p.muted', answer.text ? 'Ticked: found in your words. Correct the ticks if needed.' : 'Tick what you said.'),
    h('ul.points', question.points.map((p, i) => h('li', h('label', ticks[i], h('span', p.text))))),
    ask, ai, h('details', h('summary', 'Sample answer'), h('p', { lang: deck.language }, question.sample)));
}

export { GRADE };
