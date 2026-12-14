import { FlowField, MAX_IMPULSES, MOODS } from './flowField';

const makeField = () => {
  let t = 100;
  const field = new FlowField({ now: () => t, random: () => 0.25 });
  return { field, advance: (dt) => { t += dt; field.step(dt); } };
};

test('touches leave swirls that fade away', () => {
  const { field, advance } = makeField();
  field.addImpulse({ x: 0.2, y: 0.3, strength: 1 });
  expect(field.impulses).toHaveLength(1);
  expect(field.impulses[0].swirl).toBeLessThan(0); // random 0.25 picks the counter-clockwise spin
  advance(1);
  expect(field.impulses[0].strength).toBeLessThan(1);
  advance(10);
  expect(field.impulses).toHaveLength(0);
});

test('keeps only the newest swirls the shader can hold, and clamps positions', () => {
  const { field } = makeField();
  for (let i = 0; i < MAX_IMPULSES + 3; i++) field.addImpulse({ x: i / 20, y: 2 });
  expect(field.impulses).toHaveLength(MAX_IMPULSES);
  expect(field.impulses[0].x).toBeCloseTo(3 / 20);
  expect(field.impulses[0].y).toBe(1);
});

test('the mood eases intensity like weather instead of jumping', () => {
  const { field, advance } = makeField();
  field.setMood('dream');
  advance(0.1);
  expect(field.intensity).toBeGreaterThan(MOODS.calm);
  expect(field.intensity).toBeLessThan(0.5);
  for (let i = 0; i < 40; i++) advance(0.1);
  expect(field.intensity).toBeCloseTo(MOODS.dream, 2);
  field.setMood('nonsense');
  expect(field.targetIntensity).toBe(MOODS.calm);
});

test('energy is highest under a fresh swirl, which is what makes Loom notes shimmer', () => {
  const { field, advance } = makeField();
  const calm = field.energyAt(0.5, 0.5);
  field.addImpulse({ x: 0.5, y: 0.5, strength: 1, swirl: 1 });
  expect(field.energyAt(0.5, 0.5)).toBeGreaterThan(calm + 0.5);
  expect(field.energyAt(0.95, 0.05)).toBeCloseTo(calm, 2);
  expect(field.totalEnergy()).toBeGreaterThan(0);
  field.setPulse(0.8);
  advance(0.5);
  expect(field.pulse).toBeLessThan(0.8);
});

test('embers drift inside the frame on their own', () => {
  const { field } = makeField();
  const before = field.embers(0);
  const after = field.embers(30);
  expect(after).toHaveLength(3);
  after.forEach((ember, i) => {
    expect(ember.x).toBeGreaterThan(0);
    expect(ember.x).toBeLessThan(1);
    expect(ember.x === before[i].x && ember.y === before[i].y).toBe(false);
  });
});
