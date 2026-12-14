// The Loom: an invented instrument that is impossible to play "wrong".
//
// You play it by drawing across threads, on the Loom pad or anywhere in the dream field.
// Left-to-right picks the thread (the pitch); top-to-bottom picks the tone (bright at the top,
// muffled at the bottom). Every thread belongs to a five-note scale, so any gesture sounds
// musical. The loop recorder captures a couple of bars, snaps them to the beat, and replays
// them forever, and each replayed note ripples the fluid where it was first played.
//
// This file is pure logic (no audio, no DOM) so it can be unit-tested. Sound lives in
// loomEngine.js and the wiring between sound, fluid and story lives in dreamController.js.

// Ten threads = two octaves of a five-note scale
export const THREADS = 10;
export const ROOT_MIDI = 57; // A3

// Each "weather" is a pentatonic-style scale with its own feeling, used for the story mood too
export const SCALES = {
  dawn: { label: 'Dawn', mood: 'bright', steps: [0, 2, 4, 7, 9] }, // major pentatonic
  dusk: { label: 'Dusk', mood: 'dusky', steps: [0, 3, 5, 7, 10] }, // minor pentatonic
  tide: { label: 'Tide', mood: 'drifting', steps: [0, 2, 5, 7, 9] }, // suspended, never quite resolves
  strange: { label: 'Strange', mood: 'uncanny', steps: [0, 1, 5, 7, 8] } // Japanese in-sen flavour
};

export const SCALE_IDS = Object.keys(SCALES);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const threadAt = (x) => clamp(Math.floor(x * THREADS), 0, THREADS - 1);

export const midiForThread = (thread, scaleId = 'dawn') => {
  const steps = (SCALES[scaleId] || SCALES.dawn).steps;
  return ROOT_MIDI + 12 * Math.floor(thread / steps.length) + steps[thread % steps.length];
};

export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Pick a scale that suits the story the reader set up: strange worlds sound strange, storms sound dusky
export const scaleForSetup = ({ creativityLevel = 5, emotionalVariance = 5 } = {}) => {
  if (creativityLevel >= 8) return 'strange';
  if (emotionalVariance >= 7) return 'dusk';
  if (creativityLevel <= 3 && emotionalVariance <= 4) return 'dawn';
  return 'tide';
};

// Records note events into a loop of `beats` beats and tells the scheduler when to replay them.
// Times are in seconds on one clock (performance.now() / 1000 in the app).
export class LoopRecorder {
  constructor({ bpm = 84, beats = 8, subdivision = 2 } = {}) {
    this.bpm = bpm;
    this.beats = beats;
    this.step = 60 / bpm / subdivision; // snap grid: eighth notes by default
    this.events = [];
    this.origin = null; // clock time where the loop's first beat sits
    this.state = 'idle'; // idle -> armed -> recording -> playing
    this.recordUntil = null;
  }

  get length() {
    return (this.beats * 60) / this.bpm;
  }

  // Arm recording. Recording starts on the next note, or right away when layering over a loop.
  arm(now) {
    if (this.events.length && this.origin !== null) {
      this.state = 'recording';
      this.recordUntil = now + this.length;
    } else {
      this.state = 'armed';
    }
  }

  // Note played live. Returns true if it was captured into the loop.
  capture(note, now) {
    if (this.state === 'armed') {
      this.origin = now;
      this.state = 'recording';
      this.recordUntil = now + this.length;
    }
    if (this.state !== 'recording') return false;
    const raw = (now - this.origin) % this.length;
    const pos = (Math.round(raw / this.step) * this.step) % this.length;
    this.events.push({ ...note, pos, since: now });
    return true;
  }

  // Call regularly: finishes a recording pass after one full loop
  update(now) {
    if (this.state === 'recording' && now >= this.recordUntil) {
      this.state = this.events.length ? 'playing' : 'idle';
      this.recordUntil = null;
    }
    return this.state;
  }

  // Notes whose replay time falls in (from, to]. A note is not replayed in the same instant it
  // was played live (that would double it), only on later passes.
  due(from, to) {
    if (this.origin === null || to <= from) return [];
    const length = this.length;
    const hits = [];
    this.events.forEach((event) => {
      const base = this.origin + event.pos;
      let time = base + length * Math.ceil((from - base) / length);
      if (time <= from) time += length;
      if (time <= to && time > event.since + this.step * 0.75) {
        hits.push({ event, time });
      }
    });
    return hits.sort((a, b) => a.time - b.time);
  }

  // 0..1 position within the loop, for the progress display
  progress(now) {
    if (this.origin === null) return 0;
    return ((((now - this.origin) % this.length) + this.length) % this.length) / this.length;
  }

  clear() {
    this.events = [];
    this.origin = null;
    this.state = 'idle';
    this.recordUntil = null;
  }
}

// Summarise a loop as a few words for the storyteller, e.g. "slow, low, dusky".
// Density -> pace, average thread -> register, average brightness -> texture, scale -> colour.
export const describeLoopMood = (events, scaleId = 'dawn', beats = 8) => {
  if (!events || !events.length) return null;
  const perBeat = events.length / beats;
  const pace = perBeat < 0.6 ? 'slow' : perBeat < 1.4 ? 'steady' : 'quick';
  const avgThread = events.reduce((sum, e) => sum + e.thread, 0) / events.length;
  const register = avgThread < THREADS * 0.35 ? 'low' : avgThread > THREADS * 0.65 ? 'high' : null;
  const avgBright = events.reduce((sum, e) => sum + (e.brightness ?? 0.5), 0) / events.length;
  const texture = avgBright > 0.66 ? 'shimmering' : avgBright < 0.34 ? 'muffled' : null;
  return [pace, register, texture, (SCALES[scaleId] || SCALES.dawn).mood].filter(Boolean).join(', ');
};
