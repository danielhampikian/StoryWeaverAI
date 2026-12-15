import { createLocalEngine, LOCAL_PROVIDER } from './localEngine';
import { toEsm } from '../../scripts/sync-engine';

// A seeded random so runs are repeatable
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const engine = () => createLocalEngine({ delayMs: 0, random: seeded() });

test('config says the storyteller is local and carries the editable prompts', async () => {
  const { data } = await engine().get('/api/config');
  expect(data).toMatchObject({ provider: LOCAL_PROVIDER, local: true, configError: null, narrator: { name: 'Vesper' } });
  expect(data.defaultSystemPrompt).toMatch(/\S/);
  expect(data.varieties).toContain('any');
});

test('starting and continuing return the same shapes as the story server', async () => {
  const local = engine();
  const { data: start } = await local.post('/api/story/start', {
    setup: { premise: 'A drowned bell tower', numCharacters: 2, creativityLevel: 6, emotionalVariance: 5 },
    threads: [{ kind: 'object', answer: 'a brass compass' }]
  });
  expect(start.characters).toHaveLength(2);
  expect(start.turn.text.length).toBeGreaterThan(40);
  expect(start.turn.choices.length).toBeGreaterThan(0);
  expect(start.exchange.map(m => m.role)).toEqual(['user', 'assistant']);
  expect(start.exchange[0].content).toContain('a brass compass');
  expect(start).toMatchObject({ provider: 'local', model: 'template', skippedModels: [] });

  const { data: next } = await local.post('/api/story/continue', {
    setup: { premise: 'A drowned bell tower' },
    characters: start.characters,
    history: start.exchange,
    action: `${start.characters[0].name} climbs the stairs`
  });
  expect(next.turn.text).toMatch(/\S/);
  expect(next.exchange[0].content).toContain('climbs the stairs');
  expect(next.cast).toEqual({ arriving: [], departing: [] });
});

test('bad requests fail the way the server fails', async () => {
  const local = engine();
  await expect(local.post('/api/story/continue', { action: '  ' })).rejects.toMatchObject({ response: { status: 400 } });
  await expect(local.post('/api/cast/summon', { variety: 'dragons' })).rejects.toMatchObject({ response: { status: 400 } });
  await expect(local.get('/api/nothing')).rejects.toMatchObject({ response: { status: 404 } });
});

test('summoning and talking to Vesper work without a server', async () => {
  const local = engine();
  const { data: summoned } = await local.post('/api/cast/summon', { count: 2, variety: 'robot', existing: [] });
  expect(summoned.characters).toHaveLength(2);
  const { data: vesper } = await local.post('/api/narrator', { message: 'I am scared of the dark' });
  expect(vesper.reply).toMatch(/\S/);
});

test('the engine sync turns the server modules into browser modules', () => {
  const source = "const { NAMES } = require('../characters');\nconst x = 1;\nmodule.exports = { x, NAMES };\n";
  const out = toEsm(source, 'mock.js');
  expect(out).toContain("import { NAMES } from './characters';");
  expect(out).toContain('export { x, NAMES }');
  expect(out).not.toMatch(/require\(|module\.exports/);
  expect(() => toEsm("const fs = require('fs');\nmodule.exports = {};", 'x.js')).toThrow(/could not convert/);
});

test('a story that carries motifs keeps returning to them', async () => {
  const local = engine();
  const characters = [{ name: 'Ilse', type: 'human', trait: 'brave' }];
  const { data } = await local.post('/api/story/continue', {
    setup: { premise: 'The lamplighter', motifs: ['the ringing bell'] },
    characters,
    history: [{ role: 'user', content: 'Begin.' }, { role: 'assistant', content: 'Fog.' }],
    action: 'Ilse waits'
  });
  expect(data.turn.choices[0]).toMatch(/the ringing bell/);
  expect(data.turn.text).toMatch(/the ringing bell/);
});
