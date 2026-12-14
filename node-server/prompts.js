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
// even if the system prompt is edited.
const FORMAT_INSTRUCTIONS = `After the passage, write a line containing only "CHOICES:" followed by exactly three short numbered options (each under 12 words) for what could happen next.`;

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

// Extra lines shared by the start and continue prompts; empty when there are no threads or music
const buildExtras = ({ threads, music } = {}) => {
  const lines = [...buildThreadsNote(threads), ...buildMusicNote(music)];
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

// Split a model reply into the story passage and its suggested choices.
// Tolerates markdown, <think> blocks, and replies that leave out the CHOICES header.
const parseTurn = (raw) => {
  const text = String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\r\n/g, '\n')
    .trim();
  const lines = text.split('\n');

  let headerIndex = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^[\s#*_>]*(choices|options|what (do you do|happens next)\??)[\s*_]*:?[\s*_]*$/i.test(lines[i])) {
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

  return { text: story || text, choices };
};

module.exports = {
  DEFAULT_SYSTEM_PROMPT,
  FORMAT_INSTRUCTIONS,
  buildStartPrompt,
  buildContinuePrompt,
  buildOneShotPrompt,
  buildNarratorPrompt,
  cleanNarratorReply,
  describeCharacter,
  parseTurn,
  NARRATOR_NAME,
  NARRATOR_PERSONA
};
