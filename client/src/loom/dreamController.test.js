import { DreamController } from './dreamController';
import { FlowField } from '../dream/flowField';
import { LoopRecorder, midiForThread } from './loom';

const fakeEngine = (supported = true) => ({
  supported,
  now: 50,
  start: jest.fn(async () => true),
  setVolume: jest.fn(),
  setMuted: jest.fn(),
  pluck: jest.fn(),
  setDrone: jest.fn(),
  level: jest.fn(() => 0.4)
});

const setup = (options = {}) => {
  let t = 0;
  const clock = () => t;
  const later = jest.fn((fn) => fn());
  const engine = fakeEngine(options.supported);
  const field = new FlowField({ now: clock, random: () => 0.5 });
  const recorder = new LoopRecorder();
  const controller = new DreamController({ field, engine, recorder, now: clock, later });
  return { controller, engine, field, recorder, later, setTime: (value) => { t = value; } };
};

test('starts asleep and only wakes audio when asked (after a user gesture)', async () => {
  const { controller, engine } = setup();
  expect(controller.getState().audio).toBe('asleep');
  expect(engine.start).not.toHaveBeenCalled();
  await controller.wake();
  expect(controller.getState().audio).toBe('awake');
  expect(engine.setVolume).toHaveBeenCalledWith(0.7);
  const { controller: silent } = setup({ supported: false });
  expect(silent.getState().audio).toBe('unsupported');
});

test('playing a note sounds it, swirls the fluid where it was touched, and notifies listeners', () => {
  const { controller, engine, field } = setup();
  const listener = jest.fn();
  controller.subscribe(listener);
  const result = controller.play({ x: 0.95, y: 0.1, fieldX: 0.3, fieldY: 0.6 });
  expect(result.thread).toBe(9);
  expect(engine.pluck).toHaveBeenCalledWith(expect.objectContaining({ midi: midiForThread(9, 'tide'), brightness: 0.9 }));
  expect(field.impulses).toHaveLength(1);
  expect(field.impulses[0]).toEqual(expect.objectContaining({ x: 0.3, y: 0.6, hue: 1 }));
  expect(field.pulse).toBeGreaterThan(0);
  expect(controller.getState()).toEqual(expect.objectContaining({ played: 1, lastThread: 9 }));
  expect(listener).toHaveBeenCalled();
});

test('notes played into swirling water shimmer more (fluid -> sound)', () => {
  const { controller, engine, field } = setup();
  controller.play({ x: 0.5, y: 0.5, fieldX: 0.9, fieldY: 0.9 });
  const still = engine.pluck.mock.calls[0][0].shimmer;
  field.addImpulse({ x: 0.2, y: 0.2, strength: 1, swirl: 1 });
  controller.play({ x: 0.5, y: 0.5, fieldX: 0.2, fieldY: 0.2 });
  expect(engine.pluck.mock.calls[1][0].shimmer).toBeGreaterThan(still);
});

test('a recorded loop replays its notes and ripples the fluid on each pass (sound -> fluid)', () => {
  const { controller, engine, field, recorder, later, setTime } = setup();
  controller.toggleRecord();
  expect(controller.getState().loop).toBe('armed');
  setTime(1);
  controller.play({ x: 0.15, y: 0.5 });
  expect(controller.getState()).toEqual(expect.objectContaining({ loop: 'recording', notes: 1 }));

  // Walk the clock through one full loop: the recording closes and the note comes back once
  engine.pluck.mockClear();
  field.impulses = [];
  for (let t = 1.03; t <= 1 + recorder.length + 0.2; t += 0.03) {
    setTime(t);
    controller.tick(t);
  }
  expect(controller.getState().loop).toBe('playing');
  expect(engine.pluck).toHaveBeenCalledTimes(1);
  expect(engine.pluck.mock.calls[0][0].midi).toBe(midiForThread(1, 'tide'));
  expect(later).toHaveBeenCalled();
  expect(field.impulses.length).toBeGreaterThan(0);

  // Changing the scale re-tunes the loop on its next pass
  controller.setScale('dusk');
  engine.pluck.mockClear();
  for (let t = 1 + recorder.length + 0.23; t <= 1 + recorder.length * 2 + 0.2; t += 0.03) controller.tick(t);
  expect(engine.pluck).toHaveBeenCalledTimes(1);
  expect(engine.pluck.mock.calls[0][0].midi).toBe(midiForThread(1, 'dusk'));
});

test('the loop gives the storyteller a mood, unless scoring is switched off or the loop cleared', () => {
  const { controller } = setup();
  expect(controller.storyMusic()).toBeNull();
  controller.toggleRecord();
  controller.play({ x: 0.05, y: 0.9 });
  expect(controller.storyMusic()).toEqual({ mood: expect.stringContaining('drifting') });
  controller.setScoreStory(false);
  expect(controller.storyMusic()).toBeNull();
  controller.setScoreStory(true);
  controller.clearLoop();
  expect(controller.storyMusic()).toBeNull();
  expect(controller.getState()).toEqual(expect.objectContaining({ loop: 'idle', notes: 0 }));
});

test('when awake, the fluid swells the drone and the music pulses the fluid', async () => {
  const { controller, engine, field } = setup();
  controller.tick(0.1);
  expect(engine.setDrone).not.toHaveBeenCalled();
  await controller.wake();
  controller.tick(0.2);
  expect(engine.setDrone).toHaveBeenCalledWith(field.totalEnergy());
  expect(field.pulse).toBeCloseTo(0.4, 1);
});

test('mute, volume, mood and hover stirring pass through', () => {
  const { controller, engine, field, setTime } = setup();
  controller.setMuted(true);
  controller.setVolume(0.3);
  expect(engine.setMuted).toHaveBeenCalledWith(true);
  expect(engine.setVolume).toHaveBeenCalledWith(0.3);
  expect(controller.getState()).toEqual(expect.objectContaining({ muted: true, volume: 0.3 }));
  controller.setMood('dream');
  expect(field.targetIntensity).toBe(1);
  setTime(1);
  controller.stir(0.5, 0.5);
  controller.stir(0.6, 0.5); // too soon: rate limited
  expect(field.impulses).toHaveLength(1);
});
