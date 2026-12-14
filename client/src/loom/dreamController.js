// The conductor that ties sound, fluid and story together.
//
//   touch / drag  ->  play()  ->  a Loom note  +  a swirl in the fluid  (+ captured into the loop)
//   loop replay   ->  scheduled notes, each rippling the fluid where it was first played
//   fluid energy  ->  shimmer on each note (vibrato, overtone) and the drone's swell
//   music level   ->  the fluid's brightness pulse
//   the loop      ->  a few mood words ("slow, low, dusky") the storyteller can weave in
//
// It is a plain class with a tiny subscribe() store so React components can read its state
// with useSyncExternalStore, and tests can drive it with a fake clock via tick(now).
import { FlowField } from '../dream/flowField';
import { createLoomEngine } from './loomEngine';
import {
  LoopRecorder, THREADS, SCALES, threadAt, midiForThread, describeLoopMood
} from './loom';

const LOOKAHEAD = 0.12; // seconds of loop notes scheduled ahead of time, so timing stays tight
const TICK_MS = 30;

const defaultNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

export class DreamController {
  constructor({
    field = new FlowField(),
    engine = createLoomEngine(),
    recorder = new LoopRecorder(),
    now = defaultNow,
    later = (fn, ms) => setTimeout(fn, ms)
  } = {}) {
    this.field = field;
    this.engine = engine;
    this.recorder = recorder;
    this.now = now;
    this.later = later;
    this.listeners = new Set();
    this.scannedUntil = null;
    this.lastTick = null;
    this.lastStir = 0;
    this.interval = null;
    this.state = {
      audio: engine.supported ? 'asleep' : 'unsupported',
      muted: false,
      volume: 0.7,
      scale: 'tide',
      loop: 'idle',
      notes: 0,
      played: 0,
      plucks: 0,
      lastThread: null,
      scoreStory: true
    };
  }

  // --- tiny store for React ---
  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = () => this.state;

  set(patch) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(listener => listener());
  }

  // --- lifecycle ---
  start() {
    if (this.interval) return;
    this.interval = setInterval(() => this.tick(this.now()), TICK_MS);
  }

  stop() {
    clearInterval(this.interval);
    this.interval = null;
  }

  // Audio may only begin after a user gesture; call this from click/pointerdown handlers
  async wake() {
    if (this.state.audio === 'awake' || !this.engine.supported) return this.state.audio === 'awake';
    try {
      const ok = await this.engine.start();
      this.engine.setVolume(this.state.volume);
      this.engine.setMuted(this.state.muted);
      this.set({ audio: ok ? 'awake' : 'asleep' });
      return ok;
    } catch {
      this.set({ audio: 'unsupported' });
      return false;
    }
  }

  // --- playing ---

  // x, y: 0..1 within the surface being played. fieldX/fieldY: where it lands in the fluid
  // (viewport fractions), defaulting to x, y for full-screen surfaces.
  play({ x, y, fieldX = x, fieldY = y, velocity = 0.8 }) {
    const thread = threadAt(x);
    const brightness = Math.min(1, Math.max(0, 1 - y));
    const shimmer = this.field.energyAt(fieldX, fieldY);
    const midi = midiForThread(thread, this.state.scale);
    this.engine.pluck({ midi, brightness, shimmer, velocity });
    this.ripple({ thread, brightness, fieldX, fieldY, velocity });
    const captured = this.recorder.capture({ thread, brightness, fieldX, fieldY, velocity }, this.now());
    this.set({
      played: this.state.played + 1,
      notes: this.recorder.events.length,
      loop: this.recorder.state
    });
    return { thread, midi, brightness, shimmer, captured };
  }

  ripple({ thread, brightness, fieldX, fieldY, velocity = 0.8 }) {
    this.field.addImpulse({
      x: fieldX,
      y: fieldY,
      hue: thread / (THREADS - 1),
      strength: 0.45 + 0.55 * velocity,
      radius: 0.05 + brightness * 0.06
    });
    this.field.setPulse(0.35 + velocity * 0.4);
    // Lets the pad light up the plucked thread, for live notes and loop replays alike
    this.set({ lastThread: thread, plucks: this.state.plucks + 1 });
  }

  // Hovering (no note): a faint swirl, rate-limited so a moving mouse does not flood the field
  stir(fieldX, fieldY) {
    const now = this.now();
    if (now - this.lastStir < 0.12) return;
    this.lastStir = now;
    this.field.addImpulse({ x: fieldX, y: fieldY, strength: 0.25, radius: 0.05, hue: 0.2 });
  }

  // --- loop controls ---
  toggleRecord() {
    const { recorder } = this;
    if (recorder.state === 'armed') {
      recorder.state = recorder.events.length ? 'playing' : 'idle';
    } else if (recorder.state === 'recording') {
      recorder.recordUntil = this.now();
      recorder.update(this.now());
    } else {
      recorder.arm(this.now());
    }
    this.set({ loop: recorder.state, notes: recorder.events.length });
  }

  clearLoop() {
    this.recorder.clear();
    this.scannedUntil = null;
    this.set({ loop: 'idle', notes: 0 });
  }

  loopProgress() {
    return this.recorder.progress(this.now());
  }

  setScale(scale) {
    if (SCALES[scale]) this.set({ scale });
  }

  setVolume(volume) {
    this.engine.setVolume(volume);
    this.set({ volume });
  }

  setMuted(muted) {
    this.engine.setMuted(muted);
    this.set({ muted });
  }

  setScoreStory(scoreStory) {
    this.set({ scoreStory });
  }

  setMood(mood) {
    this.field.setMood(mood);
  }

  // What the storyteller hears about the music (null when there is no loop or scoring is off)
  storyMusic() {
    if (!this.state.scoreStory || !this.recorder.events.length) return null;
    const mood = describeLoopMood(this.recorder.events, this.state.scale, this.recorder.beats);
    return mood ? { mood } : null;
  }

  // --- the heartbeat: advance the fluid, finish recordings, schedule loop notes ---
  tick(now) {
    const dt = this.lastTick === null ? TICK_MS / 1000 : Math.min(0.1, now - this.lastTick);
    this.lastTick = now;
    this.field.step(dt);

    const before = this.recorder.state;
    if (this.recorder.update(now) !== before) {
      this.set({ loop: this.recorder.state, notes: this.recorder.events.length });
    }

    if (this.recorder.events.length && this.recorder.state !== 'armed') {
      // Never reach back more than a moment, so a throttled background tab does not burst notes
      const from = Math.max(this.scannedUntil ?? now, now - 0.05);
      const to = now + LOOKAHEAD;
      this.recorder.due(from, to).forEach(({ event, time }) => {
        const wait = Math.max(0, time - now);
        this.engine.pluck({
          midi: midiForThread(event.thread, this.state.scale), // re-tuned live if you change the scale
          brightness: event.brightness,
          shimmer: this.field.energyAt(event.fieldX, event.fieldY),
          velocity: event.velocity * 0.85,
          when: this.engine.now + wait
        });
        this.later(() => this.ripple({ ...event, velocity: event.velocity * 0.85 }), wait * 1000);
      });
      this.scannedUntil = to;
    }

    if (this.state.audio === 'awake') {
      this.engine.setDrone(this.field.totalEnergy());
      this.field.setPulse(this.engine.level());
    }
  }
}
