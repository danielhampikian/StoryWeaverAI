import { createLoomEngine } from './loomEngine';

// A tiny stand-in for the Web Audio graph that records what gets built
const param = () => ({
  value: 0,
  setValueAtTime: jest.fn(),
  exponentialRampToValueAtTime: jest.fn(),
  setTargetAtTime: jest.fn()
});
const node = (extra = {}) => ({ connect: jest.fn(), ...extra });

class FakeAudioContext {
  constructor() {
    FakeAudioContext.instances.push(this);
    this.state = 'suspended';
    this.currentTime = 2;
    this.sampleRate = 8000;
    this.destination = node();
    this.oscillators = [];
  }

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.state = 'closed';
    return Promise.resolve();
  }

  createGain() { return node({ gain: param() }); }

  createDynamicsCompressor() { return node(); }

  createAnalyser() {
    return node({ fftSize: 0, getByteTimeDomainData: (buf) => buf.fill(192) });
  }

  createDelay() { return node({ delayTime: param() }); }

  createBiquadFilter() { return node({ type: '', frequency: param(), Q: param() }); }

  createConvolver() { return node({ buffer: null }); }

  createBuffer(channels, length) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { getChannelData: (c) => data[c] };
  }

  createOscillator() {
    const osc = node({ type: '', frequency: param(), detune: param(), start: jest.fn(), stop: jest.fn() });
    this.oscillators.push(osc);
    return osc;
  }
}
FakeAudioContext.instances = [];

beforeEach(() => { FakeAudioContext.instances = []; });

test('without Web Audio every call is a harmless no-op', async () => {
  const engine = createLoomEngine({ AudioContextClass: null });
  expect(engine.supported).toBe(false);
  expect(await engine.start()).toBe(false);
  expect(() => {
    engine.pluck({ midi: 60 });
    engine.setDrone(1);
    engine.setVolume(0.5);
  }).not.toThrow();
  expect(engine.level()).toBe(0);
});

test('builds nothing until start() is called from a gesture, then resumes the context', async () => {
  const engine = createLoomEngine({ AudioContextClass: FakeAudioContext });
  expect(engine.supported).toBe(true);
  expect(FakeAudioContext.instances).toHaveLength(0);
  engine.pluck({ midi: 60 }); // ignored while asleep
  expect(await engine.start()).toBe(true);
  expect(FakeAudioContext.instances).toHaveLength(1);
  expect(engine.running).toBe(true);
  expect(engine.now).toBe(2);
  await engine.start();
  expect(FakeAudioContext.instances).toHaveLength(1); // one context, reused
});

test('a pluck schedules a short layered voice at the requested time', async () => {
  const engine = createLoomEngine({ AudioContextClass: FakeAudioContext });
  await engine.start();
  const ctx = FakeAudioContext.instances[0];
  const droneOscillators = ctx.oscillators.length;
  engine.pluck({ midi: 69, brightness: 1, shimmer: 0.5, when: 3 });
  const voice = ctx.oscillators.slice(droneOscillators);
  expect(voice).toHaveLength(4); // vibrato + three partials
  const partials = voice.slice(1);
  expect(partials[0].frequency.value).toBe(440);
  expect(partials[2].frequency.value).toBe(880);
  partials.forEach((osc) => {
    expect(osc.start).toHaveBeenCalledWith(3);
    expect(osc.stop).toHaveBeenCalledWith(expect.any(Number));
  });
});

test('mute and volume ramp the master gain; level reads the analyser', async () => {
  const engine = createLoomEngine({ AudioContextClass: FakeAudioContext });
  await engine.start();
  engine.setVolume(0.4);
  engine.setMuted(true);
  engine.setDrone(0.5);
  expect(engine.level()).toBe(1); // constant offset from the fake analyser: loud
  await engine.close();
  expect(engine.running).toBe(false);
});
