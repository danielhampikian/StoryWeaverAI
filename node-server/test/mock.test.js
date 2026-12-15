const { test } = require('node:test');
const assert = require('node:assert');
const { buildMockTurn } = require('../providers/mock');

// Deterministic "random" so assertions don't depend on luck; 0.99 keeps strangers out.
const fixed = (value) => () => value;
const cast = [
  { name: 'Pip the fox', type: 'fox', trait: 'curious' },
  { name: 'Ilse', type: 'human', trait: 'curious' },
  { name: 'Unit K-7', type: 'robot', trait: 'brave' }
];

test('mock continuation gives the move to the character it names', () => {
  for (const [action, who] of [['Ask Ilse about the key', 'Ilse'], ['Pip the fox digs', 'Pip the fox'], ['Unit scans the door', 'Unit K-7']]) {
    const text = buildMockTurn({ kind: 'continue', characters: cast, action }, fixed(0.99));
    assert.match(text, new RegExp(`${who} saw it through`), action);
  }
});

test('mock opening does not repeat the same sentence for two characters sharing a trait', () => {
  const text = buildMockTurn({ kind: 'start', characters: cast, setup: {} }, fixed(0.99));
  assert.match(text, /Ilse, a curious human, was every bit as curious, in a completely different way\./);
  assert.doesNotMatch(text, /Pip the fox, a curious fox, was every bit as/);
});

test('mock continuation returns to a motif the opening planted, and offers a choice about it', () => {
  const setup = { motifs: ['the ringing bell', 'the red scarf'] };
  const text = buildMockTurn({ kind: 'continue', characters: cast, action: 'Ilse waves back', setup }, fixed(0.99));
  assert.match(text, /the red scarf/);
  const choices = text.split('CHOICES:')[1];
  assert.match(choices, /1\. .*the red scarf/);
  // A motif the reader just acted on is not echoed back at them
  const acted = buildMockTurn({ kind: 'continue', characters: cast, action: 'Ilse picks up the red scarf', setup }, fixed(0.99));
  const actedProse = acted.split('CHOICES:')[0].split('\n\n').slice(1).join('\n\n');
  assert.match(actedProse, /the ringing bell/);
  assert.doesNotMatch(actedProse, /the red scarf/);
  // Without motifs nothing changes: three choices, no echo
  const plain = buildMockTurn({ kind: 'continue', characters: cast, action: 'Ilse waves back' }, fixed(0.99));
  assert.doesNotMatch(plain, /unfinished|lean closer|changed while no one/);
});

test('a story with motifs never offers to run out of its world', () => {
  let seed = 7;
  const lcg = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const setup = { motifs: ['the ringing bell', 'the great lamp'] };
  for (let i = 0; i < 200; i++) {
    const text = buildMockTurn({ kind: 'continue', characters: cast, action: 'Ilse waits', setup }, lcg);
    assert.doesNotMatch(text.split('CHOICES:')[1], /nearest exit/);
  }
});

test('the story route keeps at most six short motifs and hands them to the storyteller', async () => {
  const saved = { AI_PROVIDER: process.env.AI_PROVIDER, MOCK_DELAY_MS: process.env.MOCK_DELAY_MS, RATE_LIMIT_PER_MINUTE: process.env.RATE_LIMIT_PER_MINUTE };
  Object.assign(process.env, { AI_PROVIDER: 'mock', MOCK_DELAY_MS: '0', RATE_LIMIT_PER_MINUTE: '0' });
  const { createApp } = require('../server');
  const server = createApp().listen(0);
  try {
    const motifs = ['the ringing bell', 'x'.repeat(200), 'c', 'd', 'e', 'f', 'g', 42];
    const res = await fetch(`http://localhost:${server.address().port}/api/story/continue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        setup: { creativityLevel: 5, numCharacters: 1, emotionalVariance: 5, motifs },
        characters: [cast[1]],
        history: [{ role: 'user', content: 'Begin.' }, { role: 'assistant', content: 'Once upon a time.' }],
        action: 'Ilse waits'
      })
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    const [, a, b, c] = data.turn.choices[0].match(/^(?:Go back to (.+)|Find out what (.+) really means|Deal with (.+), once and for all)$/) || [];
    assert.ok(['the ringing bell', 'x'.repeat(60), 'c', 'd', 'e', 'f'].includes(a || b || c), data.turn.choices[0]);
  } finally {
    server.close();
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
