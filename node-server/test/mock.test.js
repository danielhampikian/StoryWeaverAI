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
