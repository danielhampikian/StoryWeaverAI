// Little portraits for everyone in the story, drawn on the fly and for free.
//
// Every avatar is plain SVG built from a seeded random number generator, so:
//   - the same character always gets the same face (seed = name | type | trait | spin)
//   - "New look" just bumps `spin`, which reseeds and redraws
//   - nothing is fetched: no image API, no quota, works offline
// What a character *is* (type) picks the anatomy, their trait picks the expression and accent
// colour, and the story's mood (creativity and emotional variance) tints the sky behind them.
// Each portrait sits in the same arched doorway as the portal on the home screen.
//
// The SVG is returned as a string and shown through an <img src="data:..."> so each avatar is its
// own tiny document: gradient ids can't collide, and no story text is ever injected into markup.

export const AVATAR_STYLES = [
  { id: 'portrait', label: 'Portrait', hint: 'Painted faces' },
  { id: 'ink', label: 'Ink', hint: 'Line drawings on paper' },
  { id: 'sigil', label: 'Sigil', hint: 'Abstract star charts' },
  { id: 'bloom', label: 'Bloom', hint: 'Petal mandalas' }
];
export const DEFAULT_STYLE = 'portrait';

// --- Seeded randomness ---

// FNV-1a: a fast, well-spread 32-bit string hash
export function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

// mulberry32: tiny PRNG with a good distribution for art (not for security)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seeded = (key) => {
  const next = mulberry32(hashString(key));
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => lo + Math.floor((hi - lo + 1) * next()),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p
  };
};

const n = (value) => Math.round(value * 10) / 10;
const hsl = (h, s, l) => `hsl(${n(((h % 360) + 360) % 360)}, ${n(s)}%, ${n(l)}%)`;

// --- What kind of being is this? ---
// The model invents free-form types ("candle spirit", "clockwork heron"), so match on words.

const KIND_WORDS = [
  ['robot', /robot|android|automaton|machine|clockwork|golem|droid|construct|\bmech/],
  ['alien', /alien|martian|starborn|star-born|extraterrestrial/],
  ['spirit', /spirit|ghost|wisp|shade|phantom|spect(er|re)|flame|lantern|candle|wraith/],
  ['fae', /\bfae\b|fairy|faerie|sprite|pixie|\belf\b|elven|nymph|dryad/],
  ['mutant', /mutant|chimera|hybrid|mutated/]
];

const SPECIES_WORDS = [
  ['fox', /fox|vixen|kitsune/],
  ['cat', /\bcat\b|kitten|lynx|tiger|lion|panther|leopard/],
  ['wolf', /wolf|\bdog\b|hound|jackal|coyote|\bpup/],
  ['owl', /\bowl/],
  ['bird', /raven|crow|bird|sparrow|magpie|heron|hawk|finch|wren|rook|gull|robin|swallow|starling/],
  ['moth', /moth|butterfly/],
  ['hare', /\bhare\b|rabbit|bunny/],
  ['bear', /bear|badger|mouse|\brat\b|otter|raccoon|hedgehog/],
  ['frog', /frog|toad|newt|salamander/],
  ['tortoise', /tortoise|turtle/]
];
const SPECIES = SPECIES_WORDS.map(([species]) => species);

export function classify({ name = '', type = '' } = {}) {
  const kindText = String(type).toLowerCase();
  const allText = `${type} ${name}`.toLowerCase();
  const kind = (KIND_WORDS.find(([, re]) => re.test(kindText)) || [])[0];
  if (kind === 'spirit' && /lantern|candle|flame/.test(kindText)) return { kind: 'spirit', species: 'lantern' };
  if (kind) return { kind, species: null };
  const species = (SPECIES_WORDS.find(([, re]) => re.test(kindText)) || SPECIES_WORDS.find(([, re]) => re.test(allText)) || [])[0];
  if (species) return { kind: 'animal', species };
  if (/animal|beast|creature|critter/.test(kindText)) {
    return { kind: 'animal', species: SPECIES[hashString(String(name)) % SPECIES.length] };
  }
  return { kind: 'human', species: null };
}

// --- Colour ---

const TRAIT_ACCENTS = {
  brave: '#ff7a1a',
  curious: '#2fd3b7',
  witty: '#ffd23f',
  mysterious: '#a98bff',
  sarcastic: '#ff5d8f',
  gentle: '#8fe3a0',
  reckless: '#ff4436',
  wise: '#7fc8ff',
  stern: '#c7cbe0',
  nervous: '#f6e27a'
};

export const accentFor = (trait = '') => TRAIT_ACCENTS[String(trait).toLowerCase()] ||
  hsl(hashString(String(trait).toLowerCase()) % 360, 85, 64);

const SKIN = ['#f6d3b3', '#eab68e', '#d39a6a', '#b07548', '#8a5530', '#5e3a20', '#3f2615'];
const HAIR = ['#14120f', '#3b2416', '#6b3b1f', '#a4582a', '#d8a25a', '#ece0c6', '#9aa0b8', '#2a2f6e', '#b33a3a'];
const CLOTH = ['#1b28d4', '#0b1066', '#3341f2', '#5a2a8a', '#14163a', '#7a2d14', '#0f5c5a'];
const METAL = ['#b8c0d8', '#8e9ac0', '#d9a066', '#9fb7b1', '#c9b8e8'];
const FUR = {
  fox: ['#e2702a', '#c7552a', '#d8d4cc', '#8a8e99'],
  cat: ['#2a2a30', '#e0a35a', '#9a9aa5', '#f0e6d6', '#c46b2d'],
  wolf: ['#8a8f9c', '#5d616c', '#d6d2c8', '#3b3d44'],
  owl: ['#9a7a5c', '#c4ad8f', '#6d6a72', '#e8e2d6'],
  bird: ['#1d1d2a', '#3a4a7a', '#7a3a2a', '#2f5a4a'],
  moth: ['#e9dfc8', '#c8b89a', '#a7a3c4', '#ffd9a8'],
  hare: ['#c9b49a', '#f2ece2', '#8f7d6a', '#5f5348'],
  bear: ['#6b4a32', '#3a3030', '#a88a6a', '#d9d4cb'],
  frog: ['#5bbf6a', '#3d8f6a', '#c9d65a', '#4a9fb0'],
  tortoise: ['#7d8f5a', '#9a8a5a', '#5a6f4a']
};

// The story's mood tints the sky: wilder stories get more stars, more emotional ones run warmer
const skyFor = (mood = {}, rand) => {
  const warmth = Math.min(1, Math.max(0, mood.warmth ?? 0.5));
  const wildness = Math.min(1, Math.max(0, mood.wildness ?? 0.5));
  const hue = 232 - warmth * 40 + rand.range(-12, 12);
  return {
    top: hsl(hue, 72, 30 + wildness * 8),
    bottom: hsl(hue + 18 + warmth * 30, 80, 12 + warmth * 6),
    glow: warmth > 0.55 ? '#ff7a1a' : '#6f7bff',
    stars: Math.round(2 + wildness * 8)
  };
};

// --- Painting: the same shapes render as colour (portrait) or as line art (ink) ---

const INK = '#14163a';
const PAPER = '#f4f1e8';

const painter = (style) => (role, color) => {
  if (style !== 'ink') {
    if (role === 'line') return `fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
    return `fill="${color}"`;
  }
  if (role === 'line') return `fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  if (role === 'dark') return `fill="${INK}"`;
  if (role === 'accent') return `fill="${color}" stroke="${INK}" stroke-width="1.6"`;
  if (role === 'glass') return 'fill="none"';
  return `fill="${PAPER}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`;
};

// --- Faces: the trait sets the expression ---

function face(paint, trait, { cx = 50, eyeY = 51, gap = 7, mouthY = 61, eyeR = 2.4, ink = '#1a1420', accent }) {
  const left = cx - gap;
  const right = cx + gap;
  const browY = eyeY - 6;
  const parts = [];
  const eye = (x, r = eyeR) => `<circle cx="${n(x)}" cy="${n(eyeY)}" r="${n(r)}" ${paint('dark', ink)}/>` +
    `<circle cx="${n(x + r * 0.35)}" cy="${n(eyeY - r * 0.4)}" r="${n(r * 0.3)}" fill="#fff"/>`;
  const brow = (x1, y1, x2, y2) => `<path d="M${n(x1)} ${n(y1)} L${n(x2)} ${n(y2)}" ${paint('line', ink)}/>`;
  const mouth = (d) => `<path d="${d}" ${paint('line', ink)}/>`;

  switch (String(trait || '').toLowerCase()) {
    case 'brave':
      parts.push(eye(left), eye(right), brow(left - 4, browY - 1, left + 3, browY + 1), brow(right + 4, browY - 1, right - 3, browY + 1));
      parts.push(mouth(`M${cx - 5} ${mouthY} Q${cx} ${mouthY + 3} ${cx + 5} ${mouthY - 0.5}`));
      break;
    case 'curious':
      parts.push(eye(left, eyeR * 1.15), eye(right, eyeR * 1.15), brow(left - 3, browY, left + 3, browY), brow(right - 3, browY - 2.5, right + 3, browY - 3.5));
      parts.push(`<ellipse cx="${cx}" cy="${mouthY + 0.5}" rx="1.8" ry="2.2" ${paint('dark', ink)}/>`);
      break;
    case 'witty':
      parts.push(eye(left), eye(right), brow(left - 3, browY - 1.5, left + 3, browY - 2.5), brow(right - 3, browY - 2.5, right + 3, browY - 1.5));
      parts.push(mouth(`M${cx - 5} ${mouthY} Q${cx + 1} ${mouthY + 4} ${cx + 6} ${mouthY - 2}`));
      break;
    case 'mysterious':
      parts.push(mouth(`M${left - 2.6} ${eyeY} Q${left} ${eyeY + 1.6} ${left + 2.6} ${eyeY}`), mouth(`M${right - 2.6} ${eyeY} Q${right} ${eyeY + 1.6} ${right + 2.6} ${eyeY}`));
      parts.push(mouth(`M${cx - 2.5} ${mouthY} L${cx + 2.5} ${mouthY}`));
      if (accent) parts.push(`<circle cx="${cx}" cy="${n(browY - 1)}" r="1.4" fill="${accent}"/>`);
      break;
    case 'sarcastic':
      parts.push(`<path d="M${left - 2.6} ${eyeY - 0.6} h5.2" ${paint('line', ink)}/>`, eye(right), brow(left - 3, browY + 1, left + 3, browY + 1), brow(right - 3, browY - 2.5, right + 3, browY - 1));
      parts.push(mouth(`M${cx - 3} ${mouthY} L${cx + 5} ${mouthY - 1.5}`));
      break;
    case 'gentle':
      parts.push(mouth(`M${left - 2.6} ${eyeY + 0.5} Q${left} ${eyeY - 2.2} ${left + 2.6} ${eyeY + 0.5}`), mouth(`M${right - 2.6} ${eyeY + 0.5} Q${right} ${eyeY - 2.2} ${right + 2.6} ${eyeY + 0.5}`));
      parts.push(mouth(`M${cx - 4} ${mouthY - 0.5} Q${cx} ${mouthY + 2.8} ${cx + 4} ${mouthY - 0.5}`));
      parts.push(`<circle cx="${left - 3}" cy="${mouthY - 3}" r="2.2" fill="#ff8fa3" opacity="0.35"/><circle cx="${right + 3}" cy="${mouthY - 3}" r="2.2" fill="#ff8fa3" opacity="0.35"/>`);
      break;
    case 'reckless':
      parts.push(eye(left, eyeR * 1.2), eye(right, eyeR * 0.95), brow(left - 3, browY - 3, left + 3, browY - 1.5), brow(right - 3, browY - 1.5, right + 3, browY - 3.5));
      parts.push(`<path d="M${cx - 6} ${mouthY - 1} Q${cx} ${mouthY + 6} ${cx + 6} ${mouthY - 1} Z" ${paint('light', '#fff')}/>`);
      parts.push(mouth(`M${cx - 6} ${mouthY - 1} Q${cx} ${mouthY + 6} ${cx + 6} ${mouthY - 1} Z`));
      break;
    default:
      parts.push(eye(left), eye(right), mouth(`M${cx - 4} ${mouthY} Q${cx} ${mouthY + 2.5} ${cx + 4} ${mouthY}`));
  }
  return parts.join('');
}

// --- Bodies ---

const shoulders = (paint, color, accent) =>
  `<path d="M16 100 C18 82 33 75 50 75 C67 75 82 82 84 100 Z" ${paint('cloth', color)}/>` +
  `<path d="M42 76 L50 86 L58 76" ${paint('line', accent)}/>`;

function drawHuman(paint, rand, trait, accent, { mutant = false } = {}) {
  const skin = rand.pick(SKIN);
  const hair = rand.pick(HAIR);
  const cloth = rand.pick(CLOTH);
  const hairStyle = rand.pick(['short', 'long', 'bun', 'curls', 'crop', 'swept', 'bald']);
  const out = [];
  if (hairStyle === 'long') out.push(`<path d="M31 48 C29 30 40 26 50 26 C60 26 71 30 69 48 L72 80 L28 80 Z" ${paint('hair', hair)}/>`);
  out.push(shoulders(paint, cloth, accent));
  out.push(`<rect x="45" y="64" width="10" height="13" rx="3" ${paint('skin', skin)}/>`);
  out.push(`<ellipse cx="50" cy="50" rx="16.5" ry="19.5" ${paint('skin', skin)}/>`);
  if (mutant) {
    // A patch of differently coloured skin and a stitched scar
    const patch = rand.pick(['#7fd18f', '#a98bff', '#5ad1e8', '#e86a5a']);
    out.push(`<path d="M${n(rand.range(52, 58))} 36 C66 40 67 52 63 60 C58 56 55 48 54 40 Z" fill="${patch}" opacity="0.75"/>`);
    out.push(`<path d="M37 56 l3 -2 l1 3 l3 -2" ${paint('line', '#6a3a3a')}/>`);
  }
  switch (hairStyle) {
    case 'short': out.push(`<path d="M33 46 C32 30 42 28 50 28 C60 28 69 32 67 46 C62 38 52 36 44 38 C40 39 36 42 33 46 Z" ${paint('hair', hair)}/>`); break;
    case 'long': out.push(`<path d="M33 46 C33 31 42 28 50 28 C59 28 67 31 67 46 C60 36 40 36 33 46 Z" ${paint('hair', hair)}/>`); break;
    case 'bun': out.push(`<circle cx="50" cy="26" r="7" ${paint('hair', hair)}/><path d="M34 45 C33 33 42 30 50 30 C58 30 67 33 66 45 C60 37 40 37 34 45 Z" ${paint('hair', hair)}/>`); break;
    case 'curls': for (let i = 0; i < 7; i++) out.push(`<circle cx="${n(34 + i * 5.3)}" cy="${n(34 - Math.sin(i / 6 * Math.PI) * 6)}" r="${n(rand.range(5, 6.5))}" ${paint('hair', hair)}/>`); break;
    case 'crop': out.push(`<path d="M34 42 C35 32 43 30 50 30 C57 30 65 32 66 42 Z" ${paint('hair', hair)}/>`); break;
    case 'swept': out.push(`<path d="M33 46 C30 30 46 24 58 28 C66 30 70 38 67 44 C60 34 46 34 33 46 Z" ${paint('hair', hair)}/>`); break;
    default: break;
  }
  if (mutant && rand.chance(0.5)) {
    out.push(`<path d="M38 34 L34 22 L42 31 Z" ${paint('accent', '#e8dcc8')}/><path d="M62 34 L66 22 L58 31 Z" ${paint('accent', '#e8dcc8')}/>`);
  }
  out.push(face(paint, trait, { accent }));
  if (mutant) out.push(`<circle cx="50" cy="40" r="2.2" ${paint('dark', '#1a1420')}/><circle cx="50.7" cy="39.3" r="0.7" fill="${accent}"/>`);
  // Small seeded accessories make a respin feel like a new outfit, not just a new colour
  const extra = rand.pick(['none', 'none', 'earring', 'glasses', 'hat', 'scarf']);
  if (extra === 'earring') out.push(`<circle cx="33.5" cy="56" r="1.8" fill="${accent}"/>`);
  if (extra === 'glasses') out.push(`<g ${paint('line', '#1a1420')}><circle cx="43" cy="51" r="4.5"/><circle cx="57" cy="51" r="4.5"/><path d="M47.5 51 h5"/></g>`);
  if (extra === 'hat') out.push(`<path d="M30 34 L70 34 L62 31 L56 14 L44 18 L38 31 Z" ${paint('cloth', rand.pick(CLOTH))}/><path d="M38 31 L62 31" ${paint('line', accent)}/>`);
  if (extra === 'scarf') out.push(`<path d="M36 72 C44 78 56 78 64 72 L66 79 C56 85 44 85 34 79 Z" ${paint('accent', accent)}/>`);
  return out.join('');
}

function drawRobot(paint, rand, trait, accent) {
  const metal = rand.pick(METAL);
  const dark = '#20243f';
  const out = [shoulders(paint, rand.pick(['#4a5070', '#2a2f4e', '#6a5a4a']), accent)];
  out.push(`<rect x="45" y="64" width="10" height="13" ${paint('metal', '#6a7090')}/>`);
  const tall = rand.chance(0.5);
  const top = tall ? 29 : 33;
  out.push(tall
    ? `<rect x="33" y="29" width="34" height="38" rx="5" ${paint('metal', metal)}/>`
    : `<rect x="30" y="33" width="40" height="32" rx="9" ${paint('metal', metal)}/>`);
  out.push(`<path d="M50 ${top} L50 20" ${paint('line', dark)}/><circle cx="50" cy="19" r="2.6" ${paint('accent', accent)}/>`);
  out.push(`<rect x="37" y="44" width="26" height="12" rx="6" ${paint('dark', dark)}/>`);
  const eyeShape = rand.pick(['dots', 'bars', 'single']);
  if (eyeShape === 'dots') out.push(`<circle cx="44" cy="50" r="2.6" fill="${accent}"/><circle cx="56" cy="50" r="2.6" fill="${accent}"/>`);
  if (eyeShape === 'bars') out.push(`<rect x="40" y="48.5" width="7" height="3" rx="1.5" fill="${accent}"/><rect x="53" y="48.5" width="7" height="3" rx="1.5" fill="${accent}"/>`);
  if (eyeShape === 'single') out.push(`<circle cx="50" cy="50" r="3.6" fill="${accent}"/><circle cx="51" cy="49" r="1" fill="#fff"/>`);
  const mood = String(trait || '').toLowerCase();
  const grille = mood === 'gentle' || mood === 'witty' ? 'M43 60 Q50 63.5 57 60' : mood === 'reckless' ? 'M42 59 h16 v3 h-16 Z' : 'M44 61 h12';
  out.push(`<path d="${grille}" ${paint('line', dark)}/>`);
  const boltX = tall ? 36 : 33.5;
  out.push(`<circle cx="${boltX}" cy="${top + 4}" r="1.2" ${paint('dark', dark)}/><circle cx="${100 - boltX}" cy="${top + 4}" r="1.2" ${paint('dark', dark)}/>`);
  if (rand.chance(0.5)) {
    const earX = tall ? 28 : 25;
    out.push(`<rect x="${earX}" y="44" width="5" height="10" rx="2" ${paint('accent', metal)}/><rect x="${95 - earX}" y="44" width="5" height="10" rx="2" ${paint('accent', metal)}/>`);
  }
  return out.join('');
}

function drawAlien(paint, rand, trait, accent) {
  const skin = hsl(rand.pick([140, 165, 190, 265, 290, 320]), rand.int(35, 60), rand.int(58, 72));
  const out = [shoulders(paint, rand.pick(CLOTH), accent)];
  out.push(`<rect x="46" y="64" width="8" height="13" rx="3" ${paint('skin', skin)}/>`);
  if (rand.chance(0.6)) {
    out.push(`<path d="M42 30 Q36 18 30 16" ${paint('line', skin)}/><circle cx="30" cy="16" r="2.6" ${paint('accent', accent)}/>`);
    out.push(`<path d="M58 30 Q64 18 70 16" ${paint('line', skin)}/><circle cx="70" cy="16" r="2.6" ${paint('accent', accent)}/>`);
  }
  out.push(`<path d="M50 26 C66 26 72 38 70 48 C68 60 58 70 50 70 C42 70 32 60 30 48 C28 38 34 26 50 26 Z" ${paint('skin', skin)}/>`);
  const slant = n(rand.range(8, 16));
  out.push(`<ellipse cx="41" cy="50" rx="6" ry="3.8" transform="rotate(${slant} 41 50)" ${paint('dark', '#0d0a1a')}/>`);
  out.push(`<ellipse cx="59" cy="50" rx="6" ry="3.8" transform="rotate(${-slant} 59 50)" ${paint('dark', '#0d0a1a')}/>`);
  out.push(`<circle cx="42.5" cy="48.8" r="1.1" fill="${accent}"/><circle cx="60.5" cy="48.8" r="1.1" fill="${accent}"/>`);
  const mood = String(trait || '').toLowerCase();
  const mouth = mood === 'gentle' || mood === 'witty' ? 'M46 62 Q50 64.5 54 62' : mood === 'curious' ? 'M48.5 62 a1.5 1.8 0 1 0 3 0 a1.5 1.8 0 1 0 -3 0' : 'M47 62 h6';
  out.push(`<path d="${mouth}" ${paint('line', '#1a1420')}/>`);
  if (rand.chance(0.5)) out.push(`<circle cx="50" cy="35" r="2" fill="${accent}" opacity="0.9"/>`);
  return out.join('');
}

function drawSpirit(paint, rand, trait, accent, species) {
  const out = [];
  if (species === 'lantern') {
    // A floating lantern flame (one of Vesper's guises)
    const flame = rand.pick(['#ffb36b', '#ff9a4a', '#ffd27a']);
    out.push(`<path d="M50 18 C62 36 70 46 66 60 C63 70 57 74 50 74 C43 74 37 70 34 60 C30 46 38 36 50 18 Z" ${paint('accent', flame)}/>`);
    out.push(`<path d="M50 34 C57 44 60 52 58 60 C56 66 53 68 50 68 C47 68 44 66 42 60 C40 52 43 44 50 34 Z" ${paint('light', '#fff3d6')}/>`);
    out.push(`<path d="M38 80 h24 l-3 8 h-18 Z" ${paint('metal', '#3a2a1a')}/><path d="M42 76 h16" ${paint('line', '#3a2a1a')}/>`);
    out.push(face(paint, trait, { eyeY: 56, gap: 4.5, mouthY: 62, eyeR: 1.7, ink: '#5a2a00', accent }));
    if (rand.chance(0.6)) out.push(`<circle cx="${n(rand.range(24, 76))}" cy="${n(rand.range(14, 28))}" r="1.4" fill="#ffd27a"/>`);
    return out.join('');
  }
  const body = rand.pick(['#e9ecff', '#dff7f2', '#f3e6ff', '#fff2dc']);
  out.push(`<path d="M50 24 C66 24 72 38 72 52 L72 84 Q67 78 62 86 Q56 78 50 86 Q44 78 38 86 Q33 78 28 84 L28 52 C28 38 34 24 50 24 Z" ${paint('light', body)} opacity="0.92"/>`);
  out.push(`<path d="M30 60 Q22 62 20 54" ${paint('line', body)}/><path d="M70 60 Q78 62 80 54" ${paint('line', body)}/>`);
  out.push(face(paint, trait, { eyeY: 48, gap: 7, mouthY: 58, eyeR: 2.8, ink: '#2a2f6e', accent }));
  if (rand.chance(0.6)) out.push(`<circle cx="${n(rand.range(30, 70))}" cy="${n(rand.range(18, 30))}" r="2" fill="${accent}"/>`);
  return out.join('');
}

function drawFae(paint, rand, trait, accent) {
  const skin = rand.pick(['#f4d9e8', '#d9f2dc', '#e6dcff', '#ffe2c8', '#c8a2a8', '#a37a6a']);
  const hair = rand.pick(['#2f6a4a', '#7a4ab8', '#f0c8e8', '#ffe08a', '#1a2a5a', '#b8e0f0']);
  const wing = rand.pick(['#bff3ff', '#ffd6f5', '#e2ffcf', '#ffe9b0']);
  const wings = 'M44 66 C24 40 10 50 16 64 C20 74 34 74 44 68 Z M56 66 C76 40 90 50 84 64 C80 74 66 74 56 68 Z';
  const out = [];
  // Wings first, behind everything
  out.push(`<path d="${wings}" ${paint('glass', wing)} opacity="0.75"/>`);
  out.push(`<path d="${wings}" ${paint('line', '#ffffff')} opacity="0.7"/>`);
  out.push(shoulders(paint, rand.pick(['#2f6a4a', '#5a2a8a', '#0f5c5a', '#7a2d14']), accent));
  out.push(`<rect x="46" y="64" width="8" height="13" rx="3" ${paint('skin', skin)}/>`);
  // Long pointed ears
  out.push(`<path d="M35 50 L22 40 L34 56 Z" ${paint('skin', skin)}/><path d="M65 50 L78 40 L66 56 Z" ${paint('skin', skin)}/>`);
  out.push(`<ellipse cx="50" cy="51" rx="15.5" ry="18.5" ${paint('skin', skin)}/>`);
  out.push(`<path d="M34 48 C32 32 42 29 50 29 C58 29 68 32 66 48 C62 40 56 38 50 42 C44 38 38 40 34 48 Z" ${paint('hair', hair)}/>`);
  // A crown of leaves or petals
  for (let i = 0; i < 5; i++) {
    const x = 38 + i * 6;
    out.push(`<ellipse cx="${x}" cy="${n(31 - Math.sin(i / 4 * Math.PI) * 3)}" rx="2.4" ry="4.5" transform="rotate(${(i - 2) * 18} ${x} 31)" ${paint('accent', i % 2 ? accent : '#8fe3a0')}/>`);
  }
  out.push(face(paint, trait, { eyeY: 52, gap: 6.5, mouthY: 61.5, eyeR: 2.2, accent }));
  out.push(`<circle cx="${n(rand.range(28, 72))}" cy="${n(rand.range(20, 28))}" r="1.4" fill="#fff"/>`);
  return out.join('');
}

const EARS = {
  fox: (p, fur) => `<path d="M34 44 L32 20 L47 34 Z" ${p('fur', fur)}/><path d="M66 44 L68 20 L53 34 Z" ${p('fur', fur)}/><path d="M36 38 L35 26 L43 34 Z" fill="#2a1a14" opacity="0.55"/><path d="M64 38 L65 26 L57 34 Z" fill="#2a1a14" opacity="0.55"/>`,
  cat: (p, fur) => `<path d="M34 42 L33 22 L46 32 Z" ${p('fur', fur)}/><path d="M66 42 L67 22 L54 32 Z" ${p('fur', fur)}/><path d="M36 36 L36 27 L42 32 Z" fill="#ff9fb0" opacity="0.6"/><path d="M64 36 L64 27 L58 32 Z" fill="#ff9fb0" opacity="0.6"/>`,
  wolf: (p, fur) => `<path d="M33 44 L30 18 L47 32 Z" ${p('fur', fur)}/><path d="M67 44 L70 18 L53 32 Z" ${p('fur', fur)}/>`,
  hare: (p, fur) => `<ellipse cx="41" cy="20" rx="5" ry="16" transform="rotate(-10 41 20)" ${p('fur', fur)}/><ellipse cx="59" cy="20" rx="5" ry="16" transform="rotate(10 59 20)" ${p('fur', fur)}/><ellipse cx="41" cy="21" rx="2.2" ry="11" transform="rotate(-10 41 21)" fill="#ff9fb0" opacity="0.55"/><ellipse cx="59" cy="21" rx="2.2" ry="11" transform="rotate(10 59 21)" fill="#ff9fb0" opacity="0.55"/>`,
  bear: (p, fur) => `<circle cx="35" cy="35" r="7" ${p('fur', fur)}/><circle cx="65" cy="35" r="7" ${p('fur', fur)}/>`,
  owl: (p, fur) => `<path d="M33 38 L30 24 L42 32 Z" ${p('fur', fur)}/><path d="M67 38 L70 24 L58 32 Z" ${p('fur', fur)}/>`,
  moth: (p) => `<path d="M45 34 C41 22 33 17 26 19" ${p('line', '#3a2a1a')}/><path d="M55 34 C59 22 67 17 74 19" ${p('line', '#3a2a1a')}/>`
};

function drawAnimal(paint, rand, trait, accent, species) {
  const fur = rand.pick(FUR[species] || FUR.fox);
  const light = species === 'bird' ? '#e9e4ff' : '#f4efe6';
  const out = [];
  if (species === 'moth') {
    const wing = rand.pick(['#f2e4c4', '#d9c8ff', '#ffd2a8', '#cfe8ff']);
    out.push(`<path d="M46 56 C30 26 6 30 10 52 C12 66 30 70 46 62 Z" ${paint('wing', wing)}/><path d="M54 56 C70 26 94 30 90 52 C88 66 70 70 54 62 Z" ${paint('wing', wing)}/>`);
    out.push(`<path d="M46 64 C34 70 24 84 34 88 C42 90 46 78 48 68 Z" ${paint('wing', wing)}/><path d="M54 64 C66 70 76 84 66 88 C58 90 54 78 52 68 Z" ${paint('wing', wing)}/>`);
    out.push(`<circle cx="24" cy="48" r="5" ${paint('accent', accent)}/><circle cx="76" cy="48" r="5" ${paint('accent', accent)}/>`);
  } else if (species === 'tortoise') {
    out.push(`<path d="M20 100 C20 76 34 68 50 68 C66 68 80 76 80 100 Z" ${paint('cloth', '#5a6a3a')}/><path d="M34 80 l8 -6 l8 6 l8 -6 l8 6 M38 92 l12 -8 l12 8" ${paint('line', '#2f3a1f')}/>`);
  } else {
    out.push(`<path d="M22 100 C24 80 36 72 50 72 C64 72 76 80 78 100 Z" ${paint('fur', fur)}/><path d="M38 100 C40 84 44 78 50 78 C56 78 60 84 62 100 Z" ${paint('light', light)}/>`);
  }
  if (EARS[species]) out.push(EARS[species](paint, fur));
  const headRx = species === 'frog' ? 22 : species === 'owl' ? 20 : 18;
  const headRy = species === 'frog' ? 15 : species === 'owl' ? 21 : 17;
  const headY = species === 'frog' ? 56 : 50;
  out.push(`<ellipse cx="50" cy="${headY}" rx="${headRx}" ry="${headRy}" ${paint('fur', species === 'moth' ? '#efe6d2' : fur)}/>`);
  if (species === 'owl') {
    // Big ringed eyes and a small beak
    out.push(`<circle cx="42" cy="48" r="7.5" ${paint('light', light)}/><circle cx="58" cy="48" r="7.5" ${paint('light', light)}/>`);
    out.push(`<circle cx="42" cy="48" r="4" fill="${accent}"/><circle cx="58" cy="48" r="4" fill="${accent}"/><circle cx="42" cy="48" r="2" ${paint('dark', '#120e0a')}/><circle cx="58" cy="48" r="2" ${paint('dark', '#120e0a')}/>`);
    out.push(`<path d="M47 56 L50 62 L53 56 Z" ${paint('accent', '#e0a030')}/>`);
    return out.join('');
  }
  if (species === 'bird') {
    out.push(`<path d="M48 54 L64 58 L48 61 Z" ${paint('accent', '#e8b040')}/>`);
    out.push(`<circle cx="44" cy="48" r="3" ${paint('dark', '#0a0a12')}/><circle cx="45" cy="47" r="1" fill="#fff"/>`);
    out.push(`<path d="M40 34 Q46 ${n(rand.range(22, 28))} 52 33" ${paint('line', fur)}/>`);
    return out.join('');
  }
  if (species === 'frog') {
    out.push(`<circle cx="38" cy="42" r="7" ${paint('fur', fur)}/><circle cx="62" cy="42" r="7" ${paint('fur', fur)}/>`);
    out.push(face(paint, trait, { eyeY: 42, gap: 12, mouthY: 60, eyeR: 3.2, accent }));
    return out.join('');
  }
  // Muzzle for the mammals, then the trait expression on top
  if (['fox', 'wolf', 'cat'].includes(species)) {
    out.push(`<path d="M36 54 C40 64 46 68 50 68 C54 68 60 64 64 54 C58 58 42 58 36 54 Z" ${paint('light', light)}/>`);
  } else if (species !== 'moth') {
    out.push(`<ellipse cx="50" cy="60" rx="8" ry="6" ${paint('light', light)}/>`);
  }
  if (species !== 'moth') out.push(`<ellipse cx="50" cy="57.5" rx="2.6" ry="1.9" ${paint('dark', '#1a1018')}/>`);
  out.push(face(paint, trait, { eyeY: 49, gap: 7.5, mouthY: 63, eyeR: 2.3, accent }));
  if (species === 'cat' || species === 'fox') out.push(`<path d="M36 58 h-8 M36 61 l-7 2 M64 58 h8 M64 61 l7 2" ${paint('line', '#3a2a2a')} opacity="0.6"/>`);
  if (species === 'bear' && rand.chance(0.4)) out.push(`<path d="M44 36 L46 50 M56 36 L54 50" ${paint('line', '#f4efe6')} opacity="0.8"/>`);
  return out.join('');
}

// --- Frames and backgrounds ---

const ARCH = 'M10 100 V46 A40 40 0 0 1 90 46 V100 Z';

function backdrop(style, rand, mood, accent) {
  if (style === 'ink') {
    const hatch = [];
    for (let i = 0; i < 6; i++) {
      hatch.push(`<path d="M${n(rand.range(12, 30))} ${n(rand.range(14, 92))} h${n(rand.range(8, 22))}" stroke="${INK}" stroke-width="0.8" opacity="0.25"/>`);
    }
    return `<path d="${ARCH}" fill="${PAPER}"/>${hatch.join('')}<circle cx="${n(rand.range(62, 78))}" cy="${n(rand.range(18, 30))}" r="5" fill="${accent}" opacity="0.8"/>`;
  }
  const sky = skyFor(mood, rand);
  const stars = [];
  for (let i = 0; i < sky.stars; i++) {
    stars.push(`<circle cx="${n(rand.range(14, 86))}" cy="${n(rand.range(10, 70))}" r="${n(rand.range(0.5, 1.4))}" fill="#fff" opacity="${n(rand.range(0.4, 0.9))}"/>`);
  }
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.top}"/><stop offset="1" stop-color="${sky.bottom}"/></linearGradient>` +
    `<radialGradient id="glow" cx="0.5" cy="0.62" r="0.5"><stop offset="0" stop-color="${sky.glow}" stop-opacity="0.55"/><stop offset="1" stop-color="${sky.glow}" stop-opacity="0"/></radialGradient></defs>` +
    `<path d="${ARCH}" fill="url(#sky)"/><path d="${ARCH}" fill="url(#glow)"/>${stars.join('')}`;
}

const frame = (style, accent) => (style === 'ink'
  ? `<path d="${ARCH}" fill="none" stroke="${INK}" stroke-width="3"/>`
  : `<path d="${ARCH}" fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.9"/><path d="M14 100 V46 A36 36 0 0 1 86 46 V100" fill="none" stroke="#fff" stroke-width="0.8" opacity="0.35"/>`);

// --- Abstract styles ---

const KIND_SIDES = { human: 0, robot: 4, alien: 3, spirit: 0, fae: 5, mutant: 6, animal: 4 };

function drawSigil(rand, accent, kind, trait) {
  const out = [`<path d="${ARCH}" fill="#0b1066"/>`];
  const cx = 50;
  const cy = 56;
  const rings = 2 + (hashString(kind) % 3);
  for (let i = 0; i < rings; i++) {
    const dash = i % 2 ? ' stroke-dasharray="2 3"' : '';
    out.push(`<circle cx="${cx}" cy="${cy}" r="${12 + i * 8}" fill="none" stroke="${i % 2 ? '#c9ccff' : accent}" stroke-width="${i === 0 ? 2 : 1}" opacity="${n(0.9 - i * 0.18)}"${dash}/>`);
  }
  const spokes = 3 + (hashString(String(trait || 'x')) % 6);
  const turn = rand.range(0, Math.PI);
  const reach = 14 + rings * 8;
  for (let i = 0; i < spokes; i++) {
    const a = turn + (i / spokes) * Math.PI * 2;
    out.push(`<path d="M${n(cx + Math.cos(a) * 12)} ${n(cy + Math.sin(a) * 12)} L${n(cx + Math.cos(a) * reach)} ${n(cy + Math.sin(a) * reach)}" stroke="${accent}" stroke-width="1.2" opacity="0.7"/>`);
  }
  // A seeded constellation: this is what changes most on a respin
  const points = [];
  for (let i = 0; i < 5; i++) points.push([n(rand.range(20, 80)), n(rand.range(16, 90))]);
  out.push(`<path d="M${points.map(p => p.join(' ')).join(' L')}" fill="none" stroke="#ffb36b" stroke-width="0.9" opacity="0.75"/>`);
  points.forEach(([x, y]) => out.push(`<circle cx="${x}" cy="${y}" r="${n(rand.range(1, 2.2))}" fill="#fff"/>`));
  const sides = KIND_SIDES[kind] || 0;
  if (sides) {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = -Math.PI / 2 + (i / sides) * Math.PI * 2;
      pts.push(`${n(cx + Math.cos(a) * 7)} ${n(cy + Math.sin(a) * 7)}`);
    }
    out.push(`<path d="M${pts.join(' L')} Z" fill="${accent}"/>`);
  } else if (kind === 'spirit') {
    out.push(`<path d="M${cx + 2} ${cy - 7} A7 7 0 1 0 ${cx + 2} ${cy + 7} A5.5 5.5 0 1 1 ${cx + 2} ${cy - 7} Z" fill="${accent}"/>`);
  } else {
    out.push(`<circle cx="${cx}" cy="${cy}" r="6" fill="${accent}"/>`);
  }
  return out.join('');
}

function drawBloom(rand, accent, kind, mood) {
  const sky = skyFor(mood, rand);
  const out = [`<path d="${ARCH}" fill="${sky.bottom}"/>`];
  const cx = 50;
  const cy = 58;
  const hue = hashString(kind) % 360;
  for (let layer = 0; layer < 3; layer++) {
    const count = rand.int(5, 11);
    const length = 30 - layer * 8;
    const width = n(rand.range(4, 8) - layer);
    const offset = rand.range(0, 360);
    const color = layer === 1 ? accent : hsl(hue + layer * 40 + rand.range(-20, 20), 75, 55 + layer * 10);
    for (let i = 0; i < count; i++) {
      const angle = n(offset + (i * 360) / count);
      out.push(`<ellipse cx="${cx}" cy="${n(cy - length / 2)}" rx="${width}" ry="${n(length / 2)}" transform="rotate(${angle} ${cx} ${cy})" fill="${color}" opacity="${n(0.55 + layer * 0.15)}"/>`);
    }
  }
  out.push(`<circle cx="${cx}" cy="${cy}" r="5" fill="#fff3d6"/><circle cx="${cx}" cy="${cy}" r="2.2" fill="${accent}"/>`);
  return out.join('');
}

// --- Public API ---

export const avatarSeed = ({ name = '', type = '', trait = '' } = {}, spin = 0) =>
  `${String(name).trim().toLowerCase()}|${String(type).trim().toLowerCase()}|${String(trait).trim().toLowerCase()}|${spin}`;

// Returns a complete standalone <svg> document as a string.
export function avatarSvg(character = {}, { style = DEFAULT_STYLE, spin = 0, mood } = {}) {
  const rand = seeded(`${avatarSeed(character, spin)}|${style}`);
  const accent = accentFor(character.trait);
  const { kind, species } = classify(character);
  let body;
  if (style === 'sigil') {
    body = drawSigil(rand, accent, kind, character.trait);
  } else if (style === 'bloom') {
    body = drawBloom(rand, accent, kind, mood);
  } else {
    const paint = painter(style);
    const figure = {
      human: () => drawHuman(paint, rand, character.trait, accent),
      mutant: () => drawHuman(paint, rand, character.trait, accent, { mutant: true }),
      robot: () => drawRobot(paint, rand, character.trait, accent),
      alien: () => drawAlien(paint, rand, character.trait, accent),
      spirit: () => drawSpirit(paint, rand, character.trait, accent, species),
      fae: () => drawFae(paint, rand, character.trait, accent),
      animal: () => drawAnimal(paint, rand, character.trait, accent, species)
    }[kind];
    body = `${backdrop(style, rand, mood, accent)}${figure()}`;
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">' +
    `<clipPath id="arch"><path d="${ARCH}"/></clipPath><g clip-path="url(#arch)">${body}</g>${frame(style, accent)}</svg>`;
}

export const avatarDataUri = (character, options) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(avatarSvg(character, options))}`;

// The story's mood for the sky behind every portrait, from the setup dials (0-10)
export const moodFromSetup = (setup = {}) => ({
  warmth: (Number(setup.emotionalVariance) || 5) / 10,
  wildness: (Number(setup.creativityLevel) || 5) / 10
});
