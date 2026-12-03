// Wordfall sound — tiny WebAudio synthesizer, no audio files.
//
// Every effect is a few oscillators and a gain envelope. The AudioContext is
// created lazily on the first sound (browsers unlock audio after a user
// gesture; screenshots never call play at all).

let ctx = null;
let muted = false;

export function setMuted(m) {
  muted = m;
}
export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** One enveloped tone: freq Hz, when (sec from now), dur sec, type, peak gain. */
function tone(ac, freq, when, dur, type = 'sine', peak = 0.18) {
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t0 = ac.currentTime + when;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch {
    // a broken or missing audio backend must never break game logic
  }
}

/** Tile picked / UI click — a short bright tick. */
export function playClick() {
  const ac = ensureCtx();
  if (!ac) return;
  tone(ac, 660, 0, 0.05, 'triangle', 0.14);
}

/** A valid word — a quick rising two-note chime. */
export function playSuccess() {
  const ac = ensureCtx();
  if (!ac) return;
  tone(ac, 523.25, 0, 0.09, 'sine', 0.16);
  tone(ac, 783.99, 0.08, 0.14, 'sine', 0.16);
}

/** Rejected word — a low buzz. */
export function playError() {
  const ac = ensureCtx();
  if (!ac) return;
  tone(ac, 130.81, 0, 0.16, 'sawtooth', 0.12);
  tone(ac, 98, 0.05, 0.16, 'sawtooth', 0.1);
}

/** Level up — a rising four-note arpeggio. */
export function playLevel() {
  const ac = ensureCtx();
  if (!ac) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ac, f, i * 0.07, 0.12, 'triangle', 0.14));
}

/** Game over — a slow descending triad. */
export function playOver() {
  const ac = ensureCtx();
  if (!ac) return;
  [392, 311.13, 233.08].forEach((f, i) => tone(ac, f, i * 0.16, 0.22, 'sine', 0.16));
}
