import {
  THREADS, SCALES, threadAt, midiForThread, midiToHz, scaleForSetup, LoopRecorder, describeLoopMood
} from './loom';

test('threads split the surface evenly and clamp at the edges', () => {
  expect(threadAt(0)).toBe(0);
  expect(threadAt(0.05)).toBe(0);
  expect(threadAt(0.15)).toBe(1);
  expect(threadAt(0.999)).toBe(THREADS - 1);
  expect(threadAt(-1)).toBe(0);
  expect(threadAt(2)).toBe(THREADS - 1);
});

test('every thread is a note of the chosen scale, rising across two octaves', () => {
  Object.keys(SCALES).forEach((scale) => {
    const notes = Array.from({ length: THREADS }, (_, t) => midiForThread(t, scale));
    notes.slice(1).forEach((note, i) => expect(note).toBeGreaterThan(notes[i]));
    expect(notes[5] - notes[0]).toBe(12);
  });
  expect(midiForThread(1, 'dawn')).not.toBe(midiForThread(1, 'dusk'));
  expect(midiToHz(69)).toBe(440);
});

test('the story setup suggests a fitting scale', () => {
  expect(scaleForSetup({ creativityLevel: 9, emotionalVariance: 2 })).toBe('strange');
  expect(scaleForSetup({ creativityLevel: 5, emotionalVariance: 8 })).toBe('dusk');
  expect(scaleForSetup({ creativityLevel: 2, emotionalVariance: 3 })).toBe('dawn');
  expect(scaleForSetup({ creativityLevel: 6, emotionalVariance: 5 })).toBe('tide');
});

describe('LoopRecorder', () => {
  const note = (thread) => ({ thread, brightness: 0.5, fieldX: 0.5, fieldY: 0.5, velocity: 0.8 });

  test('arms, starts on the first note, and snaps notes to the eighth-note grid', () => {
    const loop = new LoopRecorder();
    expect(loop.capture(note(1), 1)).toBe(false); // not recording yet
    loop.arm(5);
    expect(loop.state).toBe('armed');
    expect(loop.capture(note(2), 10)).toBe(true);
    expect(loop.state).toBe('recording');
    loop.capture(note(3), 10.4);
    expect(loop.events.map(e => e.pos)).toEqual([0, loop.step]);
  });

  test('a note at the very end of the loop wraps to the start', () => {
    const loop = new LoopRecorder();
    loop.arm(0);
    loop.capture(note(0), 10);
    loop.capture(note(1), 10 + loop.length - 0.05);
    const pos = loop.events[1].pos;
    expect(Math.min(pos, loop.length - pos)).toBeLessThan(1e-6);
  });

  test('finishes after one pass and replays notes on later passes without doubling the live one', () => {
    const loop = new LoopRecorder();
    loop.arm(0);
    loop.capture(note(4), 10);
    loop.capture(note(6), 10.4);
    expect(loop.due(10, 10.1)).toEqual([]); // the note just played live is not repeated instantly
    expect(loop.update(10 + loop.length - 0.1)).toBe('recording');
    expect(loop.update(10 + loop.length + 0.01)).toBe('playing');

    const second = 10 + loop.length;
    const hits = loop.due(second - 0.01, second + loop.step + 0.01);
    expect(hits.map(h => h.event.thread)).toEqual([4, 6]);
    expect(hits[0].time).toBeCloseTo(second);
    expect(hits[1].time).toBeCloseTo(second + loop.step);
    // and again on the third pass
    expect(loop.due(second + loop.length - 0.01, second + loop.length + 0.01)).toHaveLength(1);
  });

  test('layering records over a playing loop and clear empties it', () => {
    const loop = new LoopRecorder();
    loop.arm(0);
    loop.capture(note(1), 0);
    loop.update(loop.length + 1);
    loop.arm(loop.length + 1);
    expect(loop.state).toBe('recording');
    loop.capture(note(8), loop.length + 1.2);
    expect(loop.events).toHaveLength(2);
    expect(loop.progress(loop.length * 2.5)).toBeCloseTo(0.5);
    loop.clear();
    expect(loop.events).toEqual([]);
    expect(loop.state).toBe('idle');
    expect(loop.progress(3)).toBe(0);
  });
});

test('describes a loop as a few mood words for the storyteller', () => {
  const low = Array.from({ length: 4 }, () => ({ thread: 1, brightness: 0.2 }));
  expect(describeLoopMood(low, 'dusk', 8)).toBe('slow, low, muffled, dusky');
  const busy = Array.from({ length: 16 }, () => ({ thread: 9, brightness: 0.9 }));
  expect(describeLoopMood(busy, 'dawn', 8)).toBe('quick, high, shimmering, bright');
  expect(describeLoopMood([], 'dawn')).toBeNull();
});
