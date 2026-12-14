// Cast management (summon, write out, newcomers from the model), Vesper's guise, and production
// hardening (security headers, rate limits, friendly JSON errors).
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

process.env.RATE_LIMIT_PER_MINUTE = '0';
const { createApp } = require('../server');
const { parseTurn, buildCastNote, narratorPersonaFor, NARRATOR_PERSONA, sameCharacter } = require('../prompts');
const { summonCharacters, CHARACTER_TYPES } = require('../characters');
const { buildMockTurn } = require('../providers/mock');
const { inlineScriptHashes } = require('../security');
const { resetModelCooldowns } = require('../providers/openaiCompatible');

const ENV_VARS = ['AI_PROVIDER', 'MOCK_DELAY_MS', 'OPENROUTER_API_KEY', 'OPENROUTER_MODEL', 'OPENROUTER_BASE_URL',
  'OPENROUTER_FALLBACK_MODELS', 'OPENROUTER_SITE_URL'];

let server;
let upstream;
let upstreamUrl;
let requests;
let reply;

before(() => {
  server = createApp().listen(0);
  upstream = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      requests.push({ body: JSON.parse(body) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ model: 'test/model:free', choices: [{ message: { content: reply } }] }));
    });
  }).listen(0);
  upstreamUrl = `http://localhost:${upstream.address().port}`;
});

after(() => {
  server.close();
  upstream.close();
});

beforeEach(() => {
  resetModelCooldowns();
  ENV_VARS.forEach(name => delete process.env[name]);
  process.env.MOCK_DELAY_MS = '0';
  requests = [];
  reply = 'Night fell.\n\nCHOICES:\n1. Hide\n2. Run\n3. Fight';
});

const useOpenRouter = () => {
  process.env.OPENROUTER_API_KEY = 'or-test';
  process.env.OPENROUTER_BASE_URL = `${upstreamUrl}/api/v1`;
};

const call = async (target, urlPath, payload, init = {}) => {
  const response = await fetch(`http://localhost:${target.address().port}${urlPath}`, {
    method: payload === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : (typeof payload === 'string' ? payload : JSON.stringify(payload)),
    ...init
  });
  const text = await response.text();
  let body = text;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, headers: response.headers, body };
};
const post = (urlPath, payload) => call(server, `/api${urlPath}`, payload);

const setup = { creativityLevel: 5, numCharacters: 1, emotionalVariance: 5, premise: 'A night market' };
const history = [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }];
const mara = { name: 'Mara', type: 'human', trait: 'brave' };
const bolt = { name: 'Bolt', type: 'robot', trait: 'witty' };
const ixa = { name: 'Ixa', type: 'alien', trait: 'curious' };

// A seeded random so mock output is repeatable
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

// --- Parsing characters the model introduces ---

test('parseTurn lifts a NEW CHARACTERS section out of the passage', () => {
  const turn = parseTurn([
    'The gate opened. A tall woman named Captain Ora stepped through, with a moth on her shoulder.',
    '',
    '**NEW CHARACTERS:**',
    '- Captain Ora | human | stern',
    '- Vesper | spirit | wise',
    '- Dot, a nervous moth',
    '',
    'CHOICES:',
    '1. Greet her',
    '2. Hide',
    '3. Run'
  ].join('\n'));
  assert.strictEqual(turn.text, 'The gate opened. A tall woman named Captain Ora stepped through, with a moth on her shoulder.');
  assert.deepStrictEqual(turn.choices, ['Greet her', 'Hide', 'Run']);
  // Vesper is the narrator companion, never a story character
  assert.deepStrictEqual(turn.newCharacters, [
    { name: 'Captain Ora', type: 'human', trait: 'stern' },
    { name: 'Dot', type: 'moth', trait: 'nervous' }
  ]);
});

test('parseTurn handles "none", inline entries, and the section after the choices', () => {
  assert.deepStrictEqual(parseTurn('Quiet.\n\nNEW CHARACTERS: none\n\nCHOICES:\n1. Wait\n2. Go').newCharacters, []);
  const after = parseTurn('Quiet.\n\nCHOICES:\n1. Wait\n2. Go\n\nNEW CHARACTERS:\n- Sol | fae | reckless');
  assert.deepStrictEqual(after.choices, ['Wait', 'Go']);
  assert.deepStrictEqual(after.newCharacters, [{ name: 'Sol', type: 'fae', trait: 'reckless' }]);
  assert.strictEqual(after.text, 'Quiet.');
  const inline = parseTurn('Quiet.\n\nNew character: Wick | candle spirit | gentle\n\nCHOICES:\n1. Wait');
  assert.deepStrictEqual(inline.newCharacters, [{ name: 'Wick', type: 'candle spirit', trait: 'gentle' }]);
});

test('sameCharacter matches short and long forms of a name', () => {
  assert.ok(sameCharacter('Pip', 'Pip the fox'));
  assert.ok(sameCharacter('Captain Ora', 'ora'));
  assert.ok(!sameCharacter('Ora', 'Oran the Bold'));
  assert.ok(!sameCharacter('Al', 'Al the cat')); // too short to be sure
});

test('only characters the story does not already know come back as newCharacters', async () => {
  useOpenRouter();
  reply = 'Bolt waved. Ora smiled.\n\nNEW CHARACTERS:\n- Bolt | robot | witty\n- Ora | human | stern\n\nCHOICES:\n1. Wave back';
  const { status, body } = await post('/story/continue', { setup, characters: [mara, bolt], history, action: 'Look around' });
  assert.strictEqual(status, 200);
  assert.deepStrictEqual(body.newCharacters, [{ name: 'Ora', type: 'human', trait: 'stern' }]);
  assert.deepStrictEqual(body.turn, { text: 'Bolt waved. Ora smiled.', choices: ['Wave back'] });
  // The model is asked for the section in every request
  assert.match(requests[0].body.messages.at(-1).content, /NEW CHARACTERS:/);
});

// --- Summoning and writing out ---

test('buildCastNote asks for graceful exits and vivid entrances', () => {
  assert.deepStrictEqual(buildCastNote({ cast: [mara] }), []);
  const note = buildCastNote({ cast: [mara], arriving: [ixa], departing: [bolt] }).join('\n');
  assert.match(note, /written these characters out of the story/);
  assert.match(note, /- Bolt, a witty robot/);
  assert.match(note, /summoned new characters/);
  assert.match(note, /- Ixa, a curious alien/);
  assert.match(note, /Cast from now on: Mara, Ixa\./);
  assert.match(buildCastNote({ departing: [mara] }).join('\n'), /nobody from the old cast remains/);
});

test('continuing with cast changes puts them in the prompt and echoes them back', async () => {
  useOpenRouter();
  const { status, body } = await post('/story/continue', {
    setup,
    characters: [mara, bolt],
    history,
    action: 'Open the gate',
    cast: { arriving: [ixa], departing: [bolt] }
  });
  assert.strictEqual(status, 200);
  const sent = requests[0].body.messages.at(-1).content;
  assert.match(sent, /- Bolt, a witty robot/);
  assert.match(sent, /- Ixa, a curious alien/);
  assert.match(sent, /Cast from now on: Mara, Ixa\./);
  assert.match(sent, /CHOICES:[^\n]*$/);
  assert.deepStrictEqual(body.cast, { arriving: [ixa], departing: [bolt] });
  // Summoned and departing characters are known, so they are never reported as new
  assert.deepStrictEqual(body.newCharacters, []);
});

test('rejects a malformed cast', async () => {
  const { status, body } = await post('/story/continue', { setup, characters: [mara], history, action: 'Go', cast: ['Ixa'] });
  assert.strictEqual(status, 400);
  assert.match(body.error, /cast must be/);
});

test('the mock storyteller writes entrances and exits for cast changes', () => {
  const text = buildMockTurn({
    kind: 'continue', setup, characters: [mara], arriving: [ixa], departing: [bolt], action: 'Open the gate'
  }, seeded(3));
  assert.match(text, /Ixa/);
  assert.match(text, /Bolt/);
  assert.match(text, /CHOICES:/);
});

test('the mock storyteller sometimes invents a stranger, in the same format as the real model', () => {
  let found;
  for (let seed = 1; seed < 40 && !found; seed++) {
    const turn = parseTurn(buildMockTurn({ kind: 'continue', setup, characters: [mara], action: 'Wait' }, seeded(seed)));
    if (turn.newCharacters.length) found = turn;
  }
  assert.ok(found, 'expected at least one seeded mock turn to introduce a stranger');
  const [stranger] = found.newCharacters;
  assert.ok(CHARACTER_TYPES.includes(stranger.type));
  assert.ok(found.text.includes(stranger.name));
  assert.notStrictEqual(stranger.name, 'Mara');
});

test('summonCharacters respects variety and avoids names already in the story', () => {
  const robots = summonCharacters({ count: 3, variety: 'robot', existing: [bolt] }, seeded(5));
  assert.strictEqual(robots.length, 3);
  robots.forEach(c => assert.strictEqual(c.type, 'robot'));
  assert.ok(!robots.some(c => c.name === 'Bolt'));
  assert.strictEqual(new Set(robots.map(c => c.name)).size, 3);

  const different = summonCharacters({ count: 2, variety: 'different', existing: [mara, bolt] }, seeded(9));
  different.forEach(c => assert.ok(!['human', 'robot'].includes(c.type)));
});

test('POST /api/cast/summon summons free newcomers and validates input', async () => {
  const { status, body } = await post('/cast/summon', { count: 2, variety: 'fae', existing: [mara] });
  assert.strictEqual(status, 200);
  assert.strictEqual(body.characters.length, 2);
  body.characters.forEach(c => {
    assert.strictEqual(c.type, 'fae');
    assert.ok(c.name && c.trait);
  });
  assert.strictEqual((await post('/cast/summon', { variety: 'dragon' })).status, 400);
  assert.strictEqual((await post('/cast/summon', { count: 'lots' })).status, 400);
  // Clamped to 3 at most
  assert.strictEqual((await post('/cast/summon', { count: 9 })).body.characters.length, 3);
  assert.strictEqual(requests.length, 0, 'summoning never calls the AI');
});

// --- Vesper's guise ---

test('Vesper\'s guise flavors the narrator persona; unknown guises are ignored', async () => {
  assert.match(narratorPersonaFor('owl'), /small grey owl/);
  assert.strictEqual(narratorPersonaFor('__proto__'), NARRATOR_PERSONA);
  assert.strictEqual(narratorPersonaFor(undefined), NARRATOR_PERSONA);
  useOpenRouter();
  reply = 'Hoo. I heard you.';
  await post('/narrator', { message: 'hello', guise: 'fox' });
  assert.match(requests[0].body.messages[0].content, /silver fox/);
});

// --- Production hardening ---

test('sends security headers and hides the framework', async () => {
  const { headers } = await call(server, '/api/config');
  assert.match(headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.strictEqual(headers.get('x-content-type-options'), 'nosniff');
  assert.ok(headers.get('strict-transport-security'));
  assert.strictEqual(headers.get('x-powered-by'), null);
});

test('malformed JSON gets a friendly 400', async () => {
  const { status, body } = await call(server, '/api/story/start', '{"setup": ');
  assert.strictEqual(status, 400);
  assert.match(body.error, /not valid JSON/);
});

test('story requests are rate limited per device to protect the free AI quota', async () => {
  const limited = createApp({ aiLimits: { perMinute: 2, perDay: 0 } }).listen(0);
  try {
    const start = () => call(limited, '/api/story/start', { setup });
    assert.strictEqual((await start()).status, 200);
    assert.strictEqual((await start()).status, 200);
    const third = await start();
    assert.strictEqual(third.status, 429);
    assert.match(third.body.error, /Too many story requests/);
    assert.ok(third.headers.get('ratelimit-policy'));
    // Cheap endpoints are not part of the AI budget
    assert.strictEqual((await call(limited, '/api/config')).status, 200);
    assert.strictEqual((await call(limited, '/api/cast/summon', {})).status, 200);
  } finally {
    limited.close();
  }
});

test('serves a client build with hashed inline scripts in the CSP and an SPA fallback', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-build-'));
  fs.mkdirSync(path.join(dir, 'static'));
  fs.writeFileSync(path.join(dir, 'static', 'app.js'), 'console.log(1)');
  fs.writeFileSync(path.join(dir, 'index.html'), '<html><script>window.a=1</script><script src="/static/app.js"></script></html>');
  const [hash] = inlineScriptHashes(path.join(dir, 'index.html'));
  assert.match(hash, /^'sha256-[A-Za-z0-9+/=]+'$/);
  const site = createApp({ clientBuild: dir }).listen(0);
  try {
    const page = await call(site, '/some/deep/route', undefined, { headers: { Accept: 'text/html' } });
    assert.strictEqual(page.status, 200);
    assert.match(page.body, /window\.a=1/);
    assert.ok(page.headers.get('content-security-policy').includes(hash));
    const asset = await call(site, '/static/app.js');
    assert.match(asset.headers.get('cache-control'), /immutable/);
    assert.strictEqual((await call(site, '/api/missing')).status, 404);
  } finally {
    site.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
