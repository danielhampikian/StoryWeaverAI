import { OPENINGS, nextOpening, markOpening, storyFromOpening, authoredStep } from './openings';

const memory = () => {
  const data = {};
  return { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
};
const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };

test('every opening is a complete dilemma with three answered choices', () => {
  expect(OPENINGS.length).toBeGreaterThanOrEqual(3);
  OPENINGS.forEach((o) => {
    expect(o.choices).toHaveLength(3);
    expect(o.consequences).toHaveLength(3);
    o.consequences.forEach(c => expect(c.choices).toHaveLength(3));
    // A named character faces the dilemma
    expect(o.text).toContain(o.characters[0].name.split(' ')[0]);
  });
});

test('a returning reader is offered a different dilemma, and blocked storage is harmless', () => {
  const storage = memory();
  const first = nextOpening(storage);
  expect(nextOpening(storage)).toBe(first); // looking does not use it up
  markOpening(storage, first);
  expect(nextOpening(storage)).not.toBe(first);
  expect(nextOpening(broken)).toBe(OPENINGS[0]);
  expect(() => markOpening(broken, first)).not.toThrow();
});

test('the first choice is answered instantly by hand, and anything else goes to the live storyteller', () => {
  const opening = OPENINGS[0];
  const story = storyFromOpening(opening);
  expect(story.entries).toHaveLength(1);
  expect(story.history.map(m => m.role)).toEqual(['user', 'assistant']);
  expect(story.history[1].content).toContain('CHOICES:');

  expect(authoredStep(story, 'Something I typed myself')).toBeNull();
  const next = authoredStep(story, opening.choices[1]);
  expect(next.entries.map(e => e.kind)).toEqual(['passage', 'action', 'passage']);
  expect(next.entries[2]).toMatchObject({ text: opening.consequences[1].text, choices: opening.consequences[1].choices, authored: true });
  expect(next.history).toHaveLength(4);
  expect(next.opening.step).toBe(1);
  // After the dilemma, every move is live
  expect(authoredStep(next, opening.consequences[1].choices[0])).toBeNull();
});

test('each branch plants motifs, and a hand-written choice hands its own motifs to the live storyteller', () => {
  for (const opening of OPENINGS) {
    expect(opening.motifs.length).toBeGreaterThanOrEqual(2);
    opening.consequences.forEach(c => expect(c.motifs.length).toBeGreaterThanOrEqual(2));
  }
  const [lamplighter] = OPENINGS;
  const story = storyFromOpening(lamplighter);
  expect(story.setup.motifs).toEqual(lamplighter.motifs);
  const next = authoredStep(story, lamplighter.choices[1]);
  expect(next.setup.motifs).toEqual(lamplighter.consequences[1].motifs);
  expect(next.setup.premise).toBe(story.setup.premise);
});
