// The Loom's voice, built only from Web Audio oscillators (no sound files).
//
// Signal path:
//   each note: sine + slightly detuned triangle + soft octave shimmer
//              -> lowpass filter (brightness) -> pluck envelope
//   -> dry mix + echo (feedback delay) + hall (a reverb whose impulse response is generated noise)
//   -> master volume/mute -> gentle compressor -> analyser -> speakers
//   plus a quiet two-note drone that swells as the fluid gets more turbulent.
//
// Browsers only allow audio after a user gesture, so nothing is created until start() is
// called from a click or touch. If Web Audio is missing, every method is a harmless no-op and
// the Loom still ripples the fluid silently.
import { midiToHz } from './loom';

const reverbImpulse = (ctx, seconds = 2.6) => {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      // White noise that decays: the simplest convincing room
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.6;
    }
  }
  return buffer;
};

export const createLoomEngine = ({ AudioContextClass } = {}) => {
  const Ctor = AudioContextClass || (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
  let ctx = null;
  let master = null;
  let bus = null;
  let analyser = null;
  let samples = null;
  let drone = null;
  let volume = 0.7;
  let muted = false;

  const masterLevel = () => (muted ? 0 : volume);

  const build = () => {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = masterLevel();
    const compressor = ctx.createDynamicsCompressor();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    samples = new Uint8Array(analyser.fftSize);
    master.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);

    // Every note goes into `bus`; the bus feeds the dry signal, the echo and the hall
    bus = ctx.createGain();
    bus.connect(master);

    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.357; // a dotted eighth at 84 bpm, so echoes land between beats
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 2200;
    const echoLevel = ctx.createGain();
    echoLevel.gain.value = 0.32;
    bus.connect(delay);
    delay.connect(echoTone);
    echoTone.connect(feedback);
    feedback.connect(delay);
    echoTone.connect(echoLevel);
    echoLevel.connect(master);

    const hall = ctx.createConvolver();
    hall.buffer = reverbImpulse(ctx);
    const hallLevel = ctx.createGain();
    hallLevel.gain.value = 0.45;
    bus.connect(hall);
    hall.connect(hallLevel);
    hallLevel.connect(master);

    // The drone: root and fifth an octave down, silent until the fluid stirs
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    const droneTone = ctx.createBiquadFilter();
    droneTone.type = 'lowpass';
    droneTone.frequency.value = 420;
    droneGain.connect(droneTone);
    droneTone.connect(hall);
    droneTone.connect(master);
    const oscillators = [0, 7].map((interval) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = midiToHz(45 + interval);
      osc.connect(droneGain);
      osc.start();
      return osc;
    });
    drone = { gain: droneGain, tone: droneTone, oscillators };
  };

  return {
    get supported() {
      return Boolean(Ctor);
    },
    get running() {
      return Boolean(ctx) && ctx.state === 'running';
    },
    get now() {
      return ctx ? ctx.currentTime : 0;
    },

    // Must be called from a user gesture (click / pointerdown / keydown)
    async start() {
      if (!Ctor) return false;
      if (!ctx) build();
      if (ctx.state === 'suspended') await ctx.resume();
      return ctx.state === 'running';
    },

    setVolume(value) {
      volume = Math.min(1, Math.max(0, value));
      if (master) master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.05);
    },

    setMuted(value) {
      muted = Boolean(value);
      if (master) master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.05);
    },

    // brightness 0..1 opens the filter; shimmer 0..1 (from the fluid's turbulence) adds vibrato
    // and the octave overtone. `when` is an AudioContext time (defaults to now).
    pluck({ midi, brightness = 0.5, shimmer = 0, velocity = 0.8, when }) {
      if (!ctx || ctx.state !== 'running') return;
      const t = Math.max(ctx.currentTime, when ?? ctx.currentTime);
      const freq = midiToHz(midi);
      const amp = 0.22 * velocity;
      const voice = ctx.createGain();
      voice.gain.setValueAtTime(0.0001, t);
      voice.gain.exponentialRampToValueAtTime(amp, t + 0.012);
      voice.gain.exponentialRampToValueAtTime(amp * 0.35, t + 0.25);
      voice.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(500 + brightness * 4200, t);
      filter.frequency.exponentialRampToValueAtTime(300 + brightness * 900, t + 1.6);
      filter.Q.value = 2 + shimmer * 6;
      filter.connect(voice);
      voice.connect(bus);

      const vibrato = ctx.createOscillator();
      vibrato.frequency.value = 4 + shimmer * 3;
      const vibratoDepth = ctx.createGain();
      vibratoDepth.gain.value = 4 + shimmer * 22; // cents
      vibrato.connect(vibratoDepth);

      const partials = [
        { type: 'sine', ratio: 1, level: 1, detune: 0 },
        { type: 'triangle', ratio: 1, level: 0.45, detune: 6 },
        { type: 'sine', ratio: 2, level: 0.12 + shimmer * 0.25, detune: -4 }
      ];
      const stop = t + 2.3;
      partials.forEach((partial) => {
        const osc = ctx.createOscillator();
        osc.type = partial.type;
        osc.frequency.value = freq * partial.ratio;
        osc.detune.value = partial.detune;
        vibratoDepth.connect(osc.detune);
        const level = ctx.createGain();
        level.gain.value = partial.level;
        osc.connect(level);
        level.connect(filter);
        osc.start(t);
        osc.stop(stop);
      });
      vibrato.start(t);
      vibrato.stop(stop);
    },

    // Fluid -> sound: the drone follows the field's total energy (0..1)
    setDrone(level) {
      if (!drone) return;
      const t = ctx.currentTime;
      drone.gain.gain.setTargetAtTime(0.012 + level * 0.07, t, 0.6);
      drone.tone.frequency.setTargetAtTime(260 + level * 700, t, 0.6);
    },

    // Current loudness 0..1, used to pulse the fluid's brightness with the music
    level() {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) {
        const v = (samples[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / samples.length) * 4);
    },

    async close() {
      if (ctx) await ctx.close();
      ctx = null;
      drone = null;
    }
  };
};
