// The story server, in the browser. Mirrors node-server/storyRoutes.js (config, start, continue,
// summon, narrator) using the same prompts and the same free template storyteller (synced from
// node-server by scripts/sync-engine.js), so responses have exactly the shapes the server sends.
//
// Used by the static edition (REACT_APP_EDITION=static: no server, no AI key, nothing leaves the
// device) and as the offline fallback when the story server cannot be reached. It never makes a
// network request.
import {
  DEFAULT_SYSTEM_PROMPT, FORMAT_INSTRUCTIONS, buildStartPrompt, buildContinuePrompt, parseTurn, onlyNewcomers,
  NARRATOR_NAME, NARRATOR_PERSONA, VESPER_GUISES
} from './shared/prompts';
import { VARIETIES, createCharacterProfiles, summonCharacters } from './shared/characters';
import { buildMockTurn, buildMockNarratorReply } from './shared/mock';

const MAX_TEXT = 500;
const clamp = (value, min, max, fallback) => {
  const num = Number(value);
  return Number.isFinite(num) ? Math.min(max, Math.max(min, Math.round(num))) : fallback;
};
const text = (value, max = MAX_TEXT) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const creativityToTemperature = (level) => Number((0.3 + ((level - 1) / 9) * 0.9).toFixed(2));

// Same error shape as an axios failure from the server, so App's errorMessage() reads it unchanged
const fail = (status, error) => Object.assign(new Error(error), { response: { status, data: { error } } });

const readSetup = (setup = {}) => ({
  premise: text(setup.premise),
  numCharacters: clamp(setup.numCharacters, 1, 10, 2),
  creativityLevel: clamp(setup.creativityLevel, 1, 10, 6),
  emotionalVariance: clamp(setup.emotionalVariance, 1, 10, 5),
  motifs: (Array.isArray(setup.motifs) ? setup.motifs : []).map(m => text(m, 60)).filter(Boolean).slice(0, 6)
});
const readCharacters = (list, max = 10) => (Array.isArray(list) ? list : [])
  .slice(0, max)
  .filter(c => c && typeof c.name === 'string' && c.name.trim())
  .map(c => ({ name: c.name.trim().slice(0, 60), type: String(c.type || '').slice(0, 30), trait: String(c.trait || '').slice(0, 30) }));
const readThreads = (threads) => (Array.isArray(threads) ? threads : [])
  .slice(0, 6)
  .map(t => ({ kind: text(t?.kind, 40), answer: text(t?.answer, 200) }))
  .filter(t => t.answer);
const readMusic = (music) => (music && text(music.mood, 120) ? { mood: text(music.mood, 120) } : null);

export const LOCAL_PROVIDER = 'local';

export const createLocalEngine = ({ delayMs = 900, random = Math.random } = {}) => {
  const wait = () => (delayMs > 0 ? new Promise(resolve => setTimeout(resolve, delayMs)) : Promise.resolve());

  const turn = ({ userContent, context, extra, known, settings }) => {
    const raw = buildMockTurn(context, random);
    const parsed = parseTurn(raw);
    return {
      ...extra,
      turn: { text: parsed.text, choices: parsed.choices },
      newCharacters: onlyNewcomers(parsed.newCharacters, known),
      exchange: [{ role: 'user', content: userContent }, { role: 'assistant', content: raw }],
      provider: LOCAL_PROVIDER,
      model: 'template',
      temperature: settings.temperature,
      skippedModels: [],
      sentMessages: 0
    };
  };

  const settingsFor = (body, setup) => ({
    temperature: body.settings?.temperature === undefined ? creativityToTemperature(setup.creativityLevel) : Number(body.settings.temperature)
  });

  const routes = {
    'GET /config': () => ({
      provider: LOCAL_PROVIDER,
      model: 'template',
      fallbackModels: [],
      configError: null,
      defaultSystemPrompt: DEFAULT_SYSTEM_PROMPT,
      formatInstructions: FORMAT_INSTRUCTIONS,
      maxHistoryMessages: 16,
      narrator: { name: NARRATOR_NAME, persona: NARRATOR_PERSONA, guises: VESPER_GUISES },
      varieties: VARIETIES,
      local: true
    }),
    'POST /story/start': async (body) => {
      const setup = readSetup(body.setup);
      const characters = createCharacterProfiles(setup.numCharacters, random);
      const threads = readThreads(body.threads);
      const music = readMusic(body.music);
      await wait();
      return turn({
        userContent: buildStartPrompt(setup, characters, { threads, music }),
        context: { kind: 'start', setup, characters, threads, music },
        extra: { characters, threads },
        known: characters,
        settings: settingsFor(body, setup)
      });
    },
    'POST /story/continue': async (body) => {
      const setup = readSetup(body.setup);
      const action = text(body.action);
      if (!action) throw fail(400, 'Say what happens next (action is required).');
      const characters = readCharacters(body.characters);
      const arriving = readCharacters(body.cast?.arriving, 6);
      const departing = readCharacters(body.cast?.departing);
      const staying = characters.filter(c => !departing.some(d => d.name === c.name));
      const threads = readThreads(body.threads);
      const music = readMusic(body.music);
      await wait();
      return turn({
        userContent: buildContinuePrompt(action, { threads, music, cast: { cast: staying, arriving, departing } }),
        context: { kind: 'continue', setup, characters: staying, action, threads, music, arriving, departing },
        extra: { threads, cast: { arriving, departing } },
        known: [...characters, ...arriving, ...departing],
        settings: settingsFor(body, setup)
      });
    },
    'POST /cast/summon': (body) => {
      const variety = body.variety === undefined ? 'any' : body.variety;
      if (!VARIETIES.includes(variety)) throw fail(400, `variety must be one of: ${VARIETIES.join(', ')}.`);
      return { characters: summonCharacters({ count: clamp(body.count ?? 1, 1, 3, 1), variety, existing: readCharacters(body.existing, 40) }, random) };
    },
    'POST /narrator': async (body) => {
      const message = text(body.message);
      if (!message) throw fail(400, 'Say something to Vesper (message is required).');
      await wait();
      return { reply: buildMockNarratorReply(message, random), provider: LOCAL_PROVIDER, model: 'template' };
    }
  };

  // Same calling convention as axios: resolves { data }, rejects with { response: { status, data } }
  const handle = async (method, path, body = {}) => {
    const route = routes[`${method} ${path.replace(/^\/api/, '')}`];
    if (!route) throw fail(404, `No route for ${method} ${path}`);
    return { data: await route(body || {}) };
  };

  return {
    get: path => handle('GET', path),
    post: (path, body) => handle('POST', path, body)
  };
};
