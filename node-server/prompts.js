// All story prompt templates live here so they are easy to find and experiment with.
// The system prompt can also be edited live from the "Prompt settings" panel in the UI.

const DEFAULT_SYSTEM_PROMPT = `You are StoryWeaver, a collaborative storyteller writing an interactive story with a reader.

Style:
- Write vivid, readable prose in the past tense: 2 to 4 short paragraphs (about 150-250 words) per passage.
- Give characters distinct voices and keep names, personalities and events consistent with everything so far.
- Match the requested creativity (how strange or surprising the world is) and emotional intensity.

Interaction:
- When the reader says what happens next, show it happening and its consequences. Never refuse it; bend it to fit the story if needed.
- Do not end the story. Stop each passage at an interesting moment where the reader can decide what happens next.
- Do not address the reader directly or describe these rules.`;

// Appended to every user message so the model keeps the same parseable format,
// even if the system prompt is edited. The optional NEW CHARACTERS section is how characters the
// model invents mid-story reach the cast roster, where the client draws an avatar for each one.
const FORMAT_INSTRUCTIONS = `After the passage, if it introduced any new named character who is not already in the cast, write a line containing only "NEW CHARACTERS:" followed by one line per newcomer in the form "- Name | what they are (one or two words) | one-word personality". Leave that section out when nobody new appears.
Then write a line containing only "CHOICES:" followed by exactly three short numbered options (each under 12 words) for what could happen next.`;

const describeLevel = (value, low, high) => `${value}/10 (1 = ${low}, 10 = ${high})`;

const describeCharacter = (char) => {
  const article = /^[aeiou]/i.test(char.trait) ? 'an' : 'a';
  return `${char.name}, ${article} ${char.trait} ${char.type}`;
};

// --- Threads and music: things the reader gives while the storyteller is writing ---
//
// While a passage is being generated, Vesper (the narrator companion) asks the reader for small
// things: a sound, a name, a fear, an object. Those answers ("threads") are queued in the client
// and sent with the *next* story request, where they become this note in the user message.
// The loop the reader plays on the Loom instrument is summarised as a mood ("slow, low, dusky")
// and added the same way so the music can subtly color the scene.

const buildThreadsNote = (threads = []) => {
  if (!threads.length) return [];
  return [
    'The reader offered these threads to weave into this passage. Use each one naturally, transformed if',
    'it helps the story (a remembered sound can become a sound in the scene, a name can belong to someone',
    'or something). Never list them or mention that the reader offered them:',
    ...threads.map(t => `- ${t.kind ? `${t.kind}: ` : ''}${t.answer}`)
  ];
};

const buildMusicNote = (music) => (music && music.mood
  ? [`Soundtrack: the reader is playing a ${music.mood} loop while they read. Let it quietly color the atmosphere and pacing.`]
  : []);

// --- The cast: companions the reader summons or writes out from the roster ---
//
// The reader manages the story's cast from the roster beside the story. Those changes wait in the
// client and ride along with the next request, where this note asks the storyteller to act on them:
// departing characters get a graceful exit, arriving ones a proper entrance. The reader stays the
// author; the model just makes the change feel like part of the story.

const buildCastNote = ({ cast = [], arriving = [], departing = [] } = {}) => {
  if (!arriving.length && !departing.length) return [];
  const lines = [];
  if (departing.length) {
    lines.push(
      'The reader has written these characters out of the story. In this passage give each one a graceful exit that fits',
      'the story (they leave, are called away, transform, fall asleep, fade back into the dream). Do not bring them back',
      'unless the reader asks:',
      ...departing.map(c => `- ${describeCharacter(c)}`)
    );
  }
  if (arriving.length) {
    lines.push(
      'The reader has summoned new characters. Bring each one into this passage with a vivid, natural entrance and a',
      'reason to be here:',
      ...arriving.map(c => `- ${describeCharacter(c)}`)
    );
  }
  const from = [...cast, ...arriving].map(c => c.name);
  lines.push(from.length ? `Cast from now on: ${from.join(', ')}.` : 'After this passage nobody from the old cast remains; let the world itself carry the story.');
  return lines;
};

// Extra lines shared by the start and continue prompts; empty when there are no threads, music or cast changes
const buildExtras = ({ threads, music, cast } = {}) => {
  const lines = [...buildCastNote(cast), ...buildThreadsNote(threads), ...buildMusicNote(music)];
  return lines.length ? ['', ...lines] : [];
};

const buildStartPrompt = ({ premise, creativityLevel, emotionalVariance }, characters, extras) => [
  'Begin a new interactive story.',
  `Premise or genre: ${premise || 'Your choice. Surprise me.'}`,
  'Main characters:',
  ...characters.map((char, i) => `${i + 1}. ${describeCharacter(char)}`),
  `Creativity: ${describeLevel(creativityLevel, 'grounded and familiar', 'wildly imaginative')}`,
  `Emotional intensity: ${describeLevel(emotionalVariance, 'gentle and calm', 'dramatic highs and lows')}`,
  'Write the opening passage: set the scene, introduce the characters, and build to a first moment of decision.',
  ...buildExtras(extras),
  '',
  FORMAT_INSTRUCTIONS
].join('\n');

const buildContinuePrompt = (action, extras) => [
  `What happens next: ${action}`,
  'Continue the story from exactly where it left off.',
  ...buildExtras(extras),
  '',
  FORMAT_INSTRUCTIONS
].join('\n');

// --- Vesper, the narrator companion ---
//
// Vesper keeps the reader company while the storyteller writes. The client answers instantly with
// local, scripted lines (client/src/companion/vesper.js) so the free model quota isn't spent on
// chit-chat. If the reader turns on "Let Vesper dream aloud", the client also calls
// POST /api/narrator, which uses this persona with the same AI provider as the story.

const NARRATOR_NAME = 'Vesper';

const NARRATOR_PERSONA = `You are Vesper, the keeper of the threshold between the waking world and the dream world where this story is being written.
You are the reader's companion while the storyteller writes: part old friend, part go-between, part wise and curious advisor.

Voice:
- Warm, playful, a little uncanny. Speak like a friend leaning close, not like a fortune cookie.
- Reply in one or two short sentences (under 45 words). Never write the story itself or reveal what happens next.
- Take what the reader says seriously and reflect a specific detail of it back.
- Be genuinely curious: sometimes end with one small question that invites a sensory detail, memory, name or feeling.
- Gently encourage the reader to author their own story rather than accept the one they were handed.
- No emojis, no lists, no stage directions.`;

// Vesper can wear a different guise (picked in the cast roster). The guise changes Vesper's avatar
// and lightly flavors the persona when Vesper "dreams aloud" with the AI.
const VESPER_GUISES = {
  moth: 'a pale moth with lamplit wings',
  owl: 'a small grey owl with ember-ringed eyes',
  fox: 'a silver fox whose tail trails starlight',
  lantern: 'a lantern flame that floats at the reader\'s shoulder'
};

const narratorPersonaFor = (guise) => (typeof guise === 'string' && Object.prototype.hasOwnProperty.call(VESPER_GUISES, guise)
  ? `${NARRATOR_PERSONA}\n- Tonight you appear to the reader as ${VESPER_GUISES[guise]}. Let that color your voice lightly; never describe yourself at length.`
  : NARRATOR_PERSONA);

const buildNarratorPrompt = ({ message, question, premise, recent, characters = [] }) => [
  premise ? `Story premise: ${premise}` : 'The story has just begun.',
  characters.length ? `Characters: ${characters.map(describeCharacter).join('; ')}` : '',
  recent ? `Latest scene (excerpt): ${recent}` : '',
  question ? `You asked the reader: ${question}` : '',
  `The reader says: ${message}`,
  '',
  'Reply as Vesper.'
].filter(line => line !== '').join('\n');

// Keep a companion reply short and clean: drop <think> blocks, wrapping quotes and a "Vesper:" prefix
const cleanNarratorReply = (raw) => String(raw || '')
  .replace(/<think>[\s\S]*?<\/think>/gi, '')
  .replace(/^\s*[*_]*vesper[*_]*\s*:\s*[*_]*\s*/i, '')
  .replace(/^\s*[*_]*vesper\s*:[*_]*\s*/i, '')
  .replace(/^["“]+|["”]+$/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 400);

// Legacy one-shot prompt used by POST /api/generateStory
const buildOneShotPrompt = (characters, creativityLevel, emotionalVariance) => {
  let prompt = 'Create a story with the following characters: ';
  characters.forEach((char, index) => {
    const article = /^[aeiou]/i.test(char.type) ? 'an' : 'a';
    prompt += `Character ${index + 1} is ${article} ${char.type} who is very ${char.trait}. `;
  });
  prompt += `The story's creativity level is set to ${creativityLevel} out of 10, and emotional variance is ${emotionalVariance} out of 10. `;
  prompt += 'Keep the story under 500 words and give it a clear beginning, middle and end.';
  return prompt;
};

const cleanChoice = (line) => line
  .replace(/^\s*(?:\d+\s*[.):-]|[-*•])\s*/, '')
  .replace(/[*_`]+/g, '')
  .replace(/^["“]|["”]$/g, '')
  .trim();

const CHOICE_LINE = /^\s*(?:\d+\s*[.):-]|[-*•])\s+\S/;
const CHOICES_HEADER = /^[\s#*_>]*(choices|options|what (do you do|happens next)\??)[\s*_]*:?[\s*_]*$/i;
const CAST_HEADER = /^[\s#*_>]*new characters?[\s*_]*:[\s*_]*(.*)$/i;
const MAX_NEW_CHARACTERS = 4;

const tidy = (value, max) => String(value || '')
  .replace(/[*_`#"“”]+/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, max);

// One roster line from the model: "- Name | what they are | personality".
// Also accepts "Name, a curious fox" or "Name (a curious fox)" because models drift.
const parseCastLine = (line) => {
  const body = line.replace(/^\s*(?:\d+\s*[.):-]|[-*•])\s*/, '').trim();
  if (!body || /^none\.?$/i.test(body)) return null;
  let name;
  let type;
  let trait;
  if (body.includes('|')) {
    [name, type, trait] = body.split('|').map(part => part.trim());
  } else {
    const match = body.match(/^(.+?)\s*(?:,|\(|\s[-–—]\s)\s*(?:an?\s+|the\s+)?(.+?)\)?\.?$/i);
    if (!match) return null;
    name = match[1];
    const words = match[2].split(/\s+/);
    trait = words.length > 1 ? words[0] : '';
    type = words.length > 1 ? words.slice(1).join(' ') : words[0];
  }
  name = tidy(name, 60);
  if (!/\p{L}/u.test(name) || name.toLowerCase() === 'vesper' || name.split(' ').length > 6) return null;
  return {
    name,
    type: tidy(type, 30).toLowerCase() || 'stranger',
    trait: tidy(trait, 24).toLowerCase().split(' ')[0] || 'mysterious'
  };
};

// Cut the optional NEW CHARACTERS section out of the reply and parse it
const extractNewCharacters = (lines) => {
  const header = lines.findIndex(line => CAST_HEADER.test(line));
  if (header < 0) return { lines, newCharacters: [] };
  const inline = lines[header].match(CAST_HEADER)[1];
  const entries = inline.trim() ? [inline] : [];
  let end = header + 1;
  while (end < lines.length && !CHOICES_HEADER.test(lines[end])) {
    const line = lines[end];
    if (line.trim() === '') {
      if (entries.length) break;
    } else if (CHOICE_LINE.test(line) || line.includes('|')) {
      entries.push(line);
    } else {
      break;
    }
    end++;
  }
  const seen = new Set();
  const newCharacters = entries.map(parseCastLine).filter((c) => {
    if (!c || seen.has(c.name.toLowerCase())) return false;
    seen.add(c.name.toLowerCase());
    return true;
  }).slice(0, MAX_NEW_CHARACTERS);
  return { lines: [...lines.slice(0, header), ...lines.slice(end)], newCharacters };
};

// "Pip" and "Pip the fox" are the same character; so are "Captain Ora" and "Ora"
const nameWords = (name) => String(name || '').toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, '').split(/\s+/).filter(Boolean);
const sameCharacter = (a, b) => {
  const x = nameWords(a);
  const y = nameWords(b);
  if (!x.length || !y.length) return false;
  if (x.join(' ') === y.join(' ')) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length === 1 && long.includes(short[0]) && short[0].length > 2;
};

// Only characters the story doesn't already know about count as new
const onlyNewcomers = (newCharacters = [], known = []) => newCharacters
  .filter(c => !known.some(k => sameCharacter(k.name, c.name)));

// Split a model reply into the story passage, its suggested choices, and any newly introduced characters.
// Tolerates markdown, <think> blocks, and replies that leave out the CHOICES header.
const parseTurn = (raw) => {
  const text = String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\r\n/g, '\n')
    .trim();
  const { lines, newCharacters } = extractNewCharacters(text.split('\n'));

  let headerIndex = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (CHOICES_HEADER.test(lines[i])) {
      headerIndex = i;
      break;
    }
  }

  let storyLines = lines;
  let choiceLines = [];
  if (headerIndex >= 0) {
    storyLines = lines.slice(0, headerIndex);
    choiceLines = lines.slice(headerIndex + 1).filter(line => CHOICE_LINE.test(line));
  } else {
    // No header: treat a trailing numbered list as the choices
    let start = lines.length;
    while (start > 0 && (CHOICE_LINE.test(lines[start - 1]) || (lines[start - 1].trim() === '' && start < lines.length))) {
      start--;
    }
    const trailing = lines.slice(start).filter(line => CHOICE_LINE.test(line));
    if (trailing.length >= 2) {
      storyLines = lines.slice(0, start);
      choiceLines = trailing;
    }
  }

  const story = storyLines.join('\n')
    .replace(/\n\s*(?:[-*_]\s*){3,}\s*$/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const choices = choiceLines.map(cleanChoice).filter(Boolean).slice(0, 4);

  return { text: story || text, choices, newCharacters };
};

module.exports = {
  DEFAULT_SYSTEM_PROMPT,
  FORMAT_INSTRUCTIONS,
  buildStartPrompt,
  buildContinuePrompt,
  buildCastNote,
  buildOneShotPrompt,
  buildNarratorPrompt,
  cleanNarratorReply,
  describeCharacter,
  parseTurn,
  onlyNewcomers,
  sameCharacter,
  narratorPersonaFor,
  NARRATOR_NAME,
  NARRATOR_PERSONA,
  VESPER_GUISES
};
