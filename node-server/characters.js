// Random character profiles (type, trait and a name) used to seed new stories and to summon
// newcomers mid-story. Everything here is local and free: no AI call is spent on a name.

const CHARACTER_TYPES = ['human', 'robot', 'alien', 'animal', 'mutant', 'spirit', 'fae'];
const PERSONALITY_TRAITS = ['brave', 'curious', 'witty', 'mysterious', 'sarcastic', 'gentle', 'reckless'];

// Never "Vesper" anywhere: that's the narrator companion's name.
const NAMES = {
  human: ['Mara', 'Theo', 'Ines', 'Jonah', 'Priya', 'Odile', 'Tomas', 'Wren'],
  robot: ['Unit K-7', 'Bolt', 'Cog-9', 'Lumen', 'Tink', 'Servo Ana', 'Rivet', 'Halcyon-3'],
  alien: ["Zyx'ara", 'Quorl', 'Ixa', 'Nemo-Prime', 'Vrell', 'Oob', "Th'ressa", 'Kael-of-Nine'],
  animal: ['Pip the fox', 'Barnaby the tortoise', 'Juniper the raven', 'Moss the badger', 'Clementine the cat',
    'Fennick the hare', 'Ottoline the owl', 'Dusk the moth'],
  mutant: ['Glimmer', 'Brack', 'Hollow Jane', 'Sev', 'Ember', 'Twofold', 'Lichen', 'Static Sal'],
  spirit: ['Lantern Lou', 'The Grey Widow', 'Whisper', 'Old Hush', 'Candlewick', 'Marrow'],
  fae: ['Thistle', 'Bramblequeen', 'Puck Mallow', 'Nettle', 'Sorrel', 'Hawthorn Jack']
};

// "Variety" the reader can ask for when summoning: any type, one type, or "different", meaning
// types nobody in the current cast has yet.
const VARIETIES = ['any', 'different', ...CHARACTER_TYPES];

const pick = (array, random) => array[Math.floor(random() * array.length)];

// A unique name for this type, skipping names already in the story
const uniqueName = (type, usedNames, random, ordinal) => {
  const options = NAMES[type] || NAMES.human;
  const free = options.filter(name => !usedNames.has(name.toLowerCase()));
  if (free.length) return pick(free, random);
  return `${pick(options, random)} ${['the Second', 'the Elder', 'the Younger', 'Again'][ordinal % 4]}`;
};

const createCharacterProfiles = (numCharacters, random = Math.random) => {
  const usedNames = new Set();
  const characters = [];
  for (let i = 0; i < numCharacters; i++) {
    const type = pick(CHARACTER_TYPES, random);
    const trait = pick(PERSONALITY_TRAITS, random);
    const name = uniqueName(type, usedNames, random, i);
    usedNames.add(name.toLowerCase());
    characters.push({ name, type, trait });
  }
  return characters;
};

// Summon `count` newcomers of a variety, avoiding names (and, for "different", types) already present.
// existing: [{ name, type }]
const summonCharacters = ({ count = 1, variety = 'any', existing = [] } = {}, random = Math.random) => {
  const usedNames = new Set(existing.map(c => String(c.name || '').toLowerCase()));
  usedNames.add('vesper');
  const usedTypes = new Set(existing.map(c => c.type));
  let types = CHARACTER_TYPES;
  if (CHARACTER_TYPES.includes(variety)) {
    types = [variety];
  } else if (variety === 'different') {
    const unseen = CHARACTER_TYPES.filter(type => !usedTypes.has(type));
    types = unseen.length ? unseen : CHARACTER_TYPES;
  }

  const summoned = [];
  for (let i = 0; i < count; i++) {
    // Spread a "different" summon across several unseen types instead of repeating one
    const type = variety === 'different' && types.length > i ? types[(Math.floor(random() * types.length) + i) % types.length] : pick(types, random);
    const name = uniqueName(type, usedNames, random, i);
    usedNames.add(name.toLowerCase());
    summoned.push({ name, type, trait: pick(PERSONALITY_TRAITS, random) });
  }
  return summoned;
};

module.exports = { CHARACTER_TYPES, PERSONALITY_TRAITS, NAMES, VARIETIES, createCharacterProfiles, summonCharacters };
