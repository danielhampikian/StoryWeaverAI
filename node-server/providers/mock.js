// Free, offline story generator: builds a story from templates using the chosen
// characters, creativity level and emotional variance. No network, no API key.

const { NAMES, summonCharacters } = require('../characters');

const TRAIT_ACTIONS = {
  brave: 'stepped forward without hesitation',
  curious: "couldn't stop asking questions and poking at every clue",
  witty: 'cracked a joke that broke the tension',
  mysterious: 'said little, but seemed to know far more than they let on',
  sarcastic: 'rolled their eyes and muttered something cutting, yet stayed to help',
  gentle: 'spoke softly and steadied everyone around them',
  reckless: 'was already halfway into trouble before anyone could stop them'
};

// Settings and problems grow stranger as creativity rises (tiers: 1-3, 4-7, 8-10)
const SETTINGS = [
  ['a quiet seaside village', 'a busy city library', 'a small farm at the edge of the woods'],
  ['an abandoned space station', 'a floating market above the clouds', 'a forest where the trees whisper at night'],
  ['a city built on the back of a sleeping whale', 'a library where every book rewrites itself at midnight', 'a desert of glass that sings when the wind blows']
];

const PROBLEMS = [
  ['the old lighthouse lamp went dark', 'a valuable map went missing', 'a storm cut the town off from the world'],
  ['a distress signal began repeating from somewhere below', 'the stars in the sky started rearranging themselves', 'every clock in the land stopped at the same moment'],
  ['gravity began to flow sideways like a river', 'the moon sent a polite letter asking to come down for a visit', 'all of yesterday leaked into today and refused to leave']
];

// Emotional tone grows more intense as variance rises (tiers: 1-3, 4-7, 8-10)
const MOODS = [
  {
    middle: 'There was no great drama, just a steady, quiet worry that grew a little each day.',
    ending: 'In the end they fixed what was broken and went home content, the way you feel after a good cup of tea.'
  },
  {
    middle: 'Hope and doubt took turns: one moment they were laughing, the next they were arguing about whether to give up.',
    ending: 'When it was over, they were tired and a little bruised, but closer friends than when they started.'
  },
  {
    middle: 'Joy turned to terror in a heartbeat. Friendships cracked, tears fell, and for one awful moment it seemed everything was lost.',
    ending: 'Against all odds they triumphed, laughing and sobbing at once, forever changed by what they had survived together.'
  }
];

const tier = (level) => (level <= 3 ? 0 : level <= 7 ? 1 : 2);
const pick = (array, random) => array[Math.floor(random() * array.length)];
const withArticle = (word) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

const listToSentence = (items) => {
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
};

const buildMockStory = ({ characters, creativityLevel, emotionalVariance }, random = Math.random) => {
  const usedNames = new Set();
  const cast = characters.map((char) => {
    const options = NAMES[char.type] || ['Someone'];
    let name = pick(options, random);
    for (let i = 0; usedNames.has(name) && i < options.length; i++) {
      name = options[(options.indexOf(name) + 1) % options.length];
    }
    usedNames.add(name);
    return { ...char, name };
  });

  const creativity = tier(creativityLevel);
  const mood = MOODS[tier(emotionalVariance)];
  const setting = pick(SETTINGS[creativity], random);
  const problem = pick(PROBLEMS[creativity], random);

  const intro = `In ${setting} lived ${listToSentence(cast.map(c => `${c.name}, ${withArticle(c.trait)} ${c.type}`))}. ` +
    `One day, ${problem}.`;
  const actions = cast.map(c => `${c.name} ${TRAIT_ACTIONS[c.trait] || 'did their best'}.`).join(' ');
  const middle = `${actions} ${mood.middle}`;

  return [intro, middle, mood.ending, '(Written by the free mock story generator. Set AI_PROVIDER to use a real AI model.)']
    .join('\n\n');
};

// --- Interactive (turn-by-turn) mock ---

const HOOKS = [
  'Somewhere close by, a door that had been locked for years clicked open.',
  'Then a voice none of them recognised called their names from the dark.',
  'At that exact moment, the ground beneath them gave a long, low shudder.',
  'A folded note slid out from under a stone, addressed to all of them.'
];

const TWISTS = [
  ['It did not go quite to plan, but nothing was broken that could not be fixed.', 'Halfway through, they found an old set of footprints leading somewhere new.'],
  ['The moment they did, every lantern in sight flickered and turned a deep shade of blue.', 'It worked, and it also woke something that had been sleeping a very long time.'],
  ['Reality hiccupped: for three heartbeats everyone spoke only in birdsong.', 'The sky folded in half like paper and a staircase unrolled down to meet them.']
];

// Motifs are noun phrases from an authored opening ("the ringing bell"); each line keeps them mid-sentence.
const MOTIF_ECHOES = [
  m => `And all the while, ${m} was still there, unfinished, waiting to be dealt with.`,
  m => `Nobody had forgotten ${m}. If anything, it seemed to lean closer, listening.`,
  m => `Out of the corner of an eye, they saw that ${m} had changed while no one was looking.`
];

const MOTIF_CHOICES = [
  m => `Go back to ${m}`,
  m => `Find out what ${m} really means`,
  m => `Deal with ${m}, once and for all`
];

const MOOD_BEATS = [
  ['They traded a calm look and carried on.', 'Nobody panicked; there was even time for a small joke.'],
  ['Hope flickered, then doubt, and for a moment they argued about what it meant.', 'Their hearts were pounding now, though nobody wanted to admit it.'],
  ['Someone screamed; someone else laughed far too loudly. Nothing would ever be the same.', 'Tears stung, tempers flared, and a promise was made that could not be taken back.']
];

// With motifs the story has a world worth staying in, so the option to flee it is swapped for one
// that leans into the scene (play-testing found it offered in a quarter of harbour turns).
const choicePool = (cast, grounded = false) => {
  const a = cast[0]?.name || 'the hero';
  const b = (cast[1] || cast[0])?.name || 'a stranger';
  return [
    `${a} investigates the strange sound`,
    `Ask ${b} what they are really hiding`,
    grounded ? `${a} stands their ground and asks what this place wants` : 'Run for the nearest exit before it is too late',
    `${b} tries something reckless`,
    'Follow the trail deeper into the unknown',
    'Stop, listen, and wait to see what happens'
  ];
};

const pickDistinct = (array, count, random) => {
  const pool = [...array];
  const picked = [];
  while (picked.length < count && pool.length) {
    picked.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  return picked;
};

const formatChoices = (choices) => `CHOICES:\n${choices.map((c, i) => `${i + 1}. ${c}`).join('\n')}`;

// Threads the reader gave Vesper while waiting, woven in so the free mock shows the feature working
const THREAD_TEMPLATES = [
  (who, answer) => `${who} noticed it then, plain as anything: ${answer}. It felt like a message meant for them.`,
  (who, answer) => `Out of nowhere, ${who} thought of ${answer}, and the air itself seemed to agree.`,
  (who, answer) => `Somewhere just out of sight there was ${answer}, and ${who} could not stop thinking about it.`
];

const MUSIC_TEMPLATES = [
  (mood) => `A ${mood} music hung in the air, as if the world were humming to itself.`,
  (mood) => `Far off, something played a ${mood} tune, and the scene leaned into its rhythm.`
];

const weaveThreads = (cast, threads = [], music, random) => {
  const lines = threads.map((thread) => {
    const answer = String(thread.answer).trim().replace(/[.!?]+$/, '');
    return pick(THREAD_TEMPLATES, random)(pick(cast, random).name, answer);
  });
  if (music && music.mood) lines.push(pick(MUSIC_TEMPLATES, random)(music.mood));
  return lines.join(' ');
};

// Short in-character replies for Vesper when the narrator is asked to "dream aloud" in mock mode
const NARRATOR_REPLIES = [
  (echo) => `${echo}. I will carry that across the threshold for you; the storyteller listens to me, mostly.`,
  (echo) => `Ah, ${echo}. That has a weight to it. Tell me, does it feel warm or cold in your hands?`,
  (echo) => `${echo}. Hold onto it. Stories bend toward the things we refuse to forget.`,
  (echo) => `I heard you: ${echo}. Funny how the smallest things are the ones that open doors.`
];

const STOPWORDS = new Set('i me my a an the and or but to of in on at it is was are be with that this for you your just like'.split(' '));
const echoOf = (message) => {
  const words = String(message || '').toLowerCase().match(/[a-z'\u00c0-\u024f]+/g) || [];
  const key = words.filter(w => !STOPWORDS.has(w)).sort((a, b) => b.length - a.length)[0];
  return key ? key.charAt(0).toUpperCase() + key.slice(1) : 'That';
};

const buildMockNarratorReply = (message, random = Math.random) => pick(NARRATOR_REPLIES, random)(echoOf(message));

// --- Cast changes: entrances for summoned characters, exits for dismissed ones ---

const ENTRANCES = [
  (c) => `That was when ${c.name}, ${withArticle(c.trait)} ${c.type}, stepped out of the shimmer as if they had always been expected.`,
  (c) => `A new voice joined them: ${c.name}, ${withArticle(c.trait)} ${c.type}, who ${TRAIT_ACTIONS[c.trait] || 'watched them all with interest'}.`,
  (c) => `Nobody saw ${c.name} arrive, but suddenly there they were, ${withArticle(c.trait)} ${c.type} with somewhere urgent to be.`
];

const EXITS = [
  (c) => `${c.name} paused, smiled a small private smile, and walked back into the dream without a word.`,
  (c) => `A far-off bell called ${c.name} away; they promised nothing and were gone between one breath and the next.`,
  (c) => `${c.name} grew quieter and fainter until only the shape of them remained, and then not even that.`
];

// Sometimes the mock invents a stranger on its own, so the free mode shows avatars appearing on the fly
const STRANGER_CHANCE = 0.35;

const castParagraph = ({ arriving = [], departing = [] }, random) => [
  ...departing.map(c => pick(EXITS, random)(c)),
  ...arriving.map(c => pick(ENTRANCES, random)(c))
].join(' ');

// The cast member a move names ("Ask Ilse...", "Juniper the raven tries..."), longest name first
// so "Pip the fox" wins over a shorter name inside it. Matches the first word of a name too ("Unit K-7").
const namedIn = (action, cast) => {
  const text = String(action || '').toLowerCase();
  const names = cast
    .map(c => ({ c, full: c.name.toLowerCase(), first: c.name.toLowerCase().split(/\s+/)[0] }))
    .sort((a, b) => b.full.length - a.full.length);
  const hit = names.find(n => text.includes(n.full)) ||
    names.find(n => n.first.length > 2 && new RegExp(`\\b${n.first.replace(/[^\w]/g, '\\$&')}\\b`).test(text));
  return hit ? hit.c : null;
};

const formatNewCharacters = (newcomers) => (newcomers.length
  ? `NEW CHARACTERS:\n${newcomers.map(c => `- ${c.name} | ${c.type} | ${c.trait}`).join('\n')}`
  : '');

// context: { kind: 'start' | 'continue' | 'narrator', setup: { premise, creativityLevel, emotionalVariance },
//            characters, action, threads, music, message, arriving, departing }
const buildMockTurn = ({ kind, setup = {}, characters = [], action, threads, music, message, arriving = [], departing = [] }, random = Math.random) => {
  if (kind === 'narrator') return buildMockNarratorReply(message, random);
  const present = [...characters, ...arriving];
  const cast = present.length ? present : [{ name: 'Mara', type: 'human', trait: 'brave' }];
  const creativity = tier(setup.creativityLevel || 5);
  const emotion = tier(setup.emotionalVariance || 5);
  let paragraphs;
  let motifChoice = null;

  if (kind === 'start') {
    const premise = (setup.premise || '').trim().replace(/[.!?]+$/, '');
    const opening = `In ${pick(SETTINGS[creativity], random)}, ${pick(PROBLEMS[creativity], random)}.` +
      (premise ? ` Nobody knew it yet, but this was the start of a tale best summed up as: ${premise}.` : '');
    // Two characters with the same trait would otherwise get the very same sentence
    const seenTraits = new Set();
    const introductions = cast
      .map((c) => {
        const repeat = seenTraits.has(c.trait);
        seenTraits.add(c.trait);
        const deed = repeat ? `was every bit as ${c.trait}, in a completely different way` : (TRAIT_ACTIONS[c.trait] || 'watched carefully');
        return `${c.name}, ${withArticle(c.trait)} ${c.type}, ${deed}.`;
      })
      .join(' ');
    paragraphs = [opening, introductions, `${pick(MOOD_BEATS[emotion], random)} ${pick(HOOKS, random)}`];
  } else {
    // The reader's move happens to whoever it names; play-testing caught the mock handing
    // "Bramblequeen investigates" to a different character, which breaks the sense of consequence.
    const actor = namedIn(action, cast) || pick(cast, random);
    const cleanAction = String(action || '').trim().replace(/[.!?]+$/, '');
    paragraphs = [
      `"${cleanAction}." That was the plan, and ${actor.name} saw it through without a second thought.`,
      `${pick(TWISTS[creativity], random)} ${pick(MOOD_BEATS[emotion], random)}`,
      pick(HOOKS, random)
    ];
    // Play-testing: after a hand-written opening, generic template turns forgot the harbour, the bell
    // and the scarf entirely. Returning to one of the opening's motifs keeps the free storyteller in
    // the same world and gives the reader an unfinished thing to choose about.
    const motif = (setup.motifs || []).filter(m => !cleanAction.toLowerCase().includes(m.toLowerCase()));
    if (motif.length) {
      const m = pick(motif, random);
      paragraphs.splice(2, 0, pick(MOTIF_ECHOES, random)(m));
      motifChoice = pick(MOTIF_CHOICES, random)(m);
    }
  }

  const woven = weaveThreads(cast, threads, music, random);
  if (woven) paragraphs.splice(paragraphs.length - 1, 0, woven);

  const changes = castParagraph({ arriving, departing }, random);
  if (changes) paragraphs.splice(1, 0, changes);

  let newcomers = [];
  if (random() < STRANGER_CHANCE) {
    newcomers = summonCharacters({ count: 1, existing: [...cast, ...departing] }, random);
    paragraphs.splice(paragraphs.length - 1, 0, pick(ENTRANCES, random)(newcomers[0]));
  }

  return [...paragraphs, formatNewCharacters(newcomers), formatChoices(motifChoice
    ? [motifChoice, ...pickDistinct(choicePool(cast, true), 2, random)]
    : pickDistinct(choicePool(cast), 3, random))]
    .filter(Boolean)
    .join('\n\n');
};

const createMockProvider = ({ delayMs = 0 } = {}) => {
  const wait = () => (delayMs > 0 ? new Promise(resolve => setTimeout(resolve, delayMs)) : Promise.resolve());
  return {
    name: 'mock',
    model: 'template',
    fallbackModels: [],
    configError: null,
    async complete({ context }) {
      await wait();
      return { text: buildMockTurn(context || {}), model: 'template', attempts: [] };
    },
    async generateStory({ story }) {
      await wait();
      return buildMockStory(story);
    }
  };
};

module.exports = { createMockProvider, buildMockStory, buildMockTurn, buildMockNarratorReply };
