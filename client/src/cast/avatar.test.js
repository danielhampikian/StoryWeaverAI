import {
  AVATAR_STYLES, avatarSvg, avatarDataUri, avatarSeed, classify, hashString, mulberry32, moodFromSetup, accentFor
} from './avatar';

const mara = { name: 'Mara', type: 'human', trait: 'brave' };

const parse = (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml');

test('the same character always gets the same portrait', () => {
  expect(avatarSvg(mara)).toBe(avatarSvg({ ...mara }));
  expect(avatarDataUri(mara, { style: 'ink' })).toBe(avatarDataUri(mara, { style: 'ink' }));
});

test('respinning, renaming or restyling draws someone new', () => {
  const base = avatarSvg(mara);
  const spins = new Set([0, 1, 2, 3, 4].map(spin => avatarSvg(mara, { spin })));
  expect(spins.size).toBe(5);
  expect(avatarSvg({ ...mara, name: 'Odile' })).not.toBe(base);
  expect(avatarSvg(mara, { style: 'sigil' })).not.toBe(base);
  expect(avatarSeed(mara, 1)).not.toBe(avatarSeed(mara, 0));
});

test('every style draws valid SVG for every kind of character', () => {
  const kinds = [
    mara, { name: 'Bolt', type: 'robot' }, { name: 'Zyx', type: 'alien' }, { name: 'Wisp', type: 'spirit' },
    { name: 'Thistle', type: 'fae' }, { name: 'Patch', type: 'mutant' }, { name: 'Pip', type: 'fox' },
    { name: 'Hoot', type: 'owl' }, { name: 'Dusk', type: 'moth' }, { name: 'Vesper', type: 'lantern spirit' },
    { name: '', type: '' }
  ];
  AVATAR_STYLES.forEach(({ id }) => {
    kinds.forEach(character => {
      const doc = parse(avatarSvg(character, { style: id, spin: 3 }));
      expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
      expect(doc.documentElement.getAttribute('viewBox')).toBe('0 0 100 100');
    });
  });
});

test('portraits carry no scripts or external references', () => {
  const svg = avatarSvg({ name: '<script>alert(1)</script>', type: '"><img onerror=x>', trait: 'brave' });
  expect(svg).not.toMatch(/<script|onerror|https?:\/\/(?!www\.w3\.org)/);
  expect(parse(svg).getElementsByTagName('parsererror')).toHaveLength(0);
});

test('classify reads the kind of being from type and name', () => {
  expect(classify({ name: 'Pip', type: 'fox' })).toEqual({ kind: 'animal', species: 'fox' });
  expect(classify({ name: 'Ember', type: 'candle spirit' })).toMatchObject({ kind: 'spirit', species: 'lantern' });
  expect(classify({ name: 'Clockwork Heron', type: 'automaton' }).kind).toBe('robot');
  expect(classify({ name: 'Ida', type: 'cartographer' }).kind).toBe('human');
  expect(classify({}).kind).toBe('human');
});

test('the story mood tints the portraits', () => {
  const calm = avatarSvg(mara, { mood: moodFromSetup({ creativityLevel: 1, emotionalVariance: 1 }) });
  const wild = avatarSvg(mara, { mood: moodFromSetup({ creativityLevel: 10, emotionalVariance: 10 }) });
  expect(calm).not.toBe(wild);
});

test('helpers are deterministic', () => {
  expect(hashString('Mara')).toBe(hashString('Mara'));
  expect(hashString('Mara')).not.toBe(hashString('Mara '));
  const a = mulberry32(42);
  const b = mulberry32(42);
  expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  expect(accentFor('brave')).toBe(accentFor('BRAVE'));
});
