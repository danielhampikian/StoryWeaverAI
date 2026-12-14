// Vesper's local voice: everything here runs instantly in the browser and costs nothing.
//
// Vesper is the keeper of the threshold, a friend, a go-between and an advisor. While the
// storyteller (the AI) writes, Vesper asks the reader small questions. The answers become
// "threads" that are sent with the next story request and woven into the scene (see
// buildThreadsNote in node-server/prompts.js). If the reader turns on "Vesper dreams aloud",
// the AI also answers in Vesper's voice (persona in prompts.js); these lines are the instant
// first reply and the fallback when the AI is busy.

const pick = (list, random = Math.random) => list[Math.floor(random() * list.length) % list.length];

// Each question has a `kind` (how the storyteller sees it) and the words Vesper says.
// Functions receive a character name so questions can be about the reader's companions.
export const QUESTIONS = [
  { kind: 'a sound that feels safe', ask: () => 'Tell me a sound that makes you feel safe. I will hide it somewhere in the next scene.', placeholder: 'rain on a tin roof' },
  { kind: 'an object that matters', ask: () => 'Name an object you would carry through any door.', placeholder: 'my grandmother\'s thimble' },
  { kind: 'a name', ask: () => 'Give me a name, any name, and someone in the story will answer to it.', placeholder: 'Odessa' },
  { kind: 'a fear', ask: () => 'What is something small that frightens you? Dreams are braver with it in them.', placeholder: 'a phone ringing at night' },
  { kind: 'a memory', ask: () => 'Lend me a memory, just a sliver of one.', placeholder: 'the smell of the first snow' },
  { kind: 'a colour', ask: () => 'If this story had a colour you could taste, what would it be?', placeholder: 'burnt orange' },
  { kind: 'a scent', ask: () => 'What does the air smell like where you are right now?', placeholder: 'coffee and cold metal' },
  { kind: 'a wish', ask: () => 'Whisper a wish. I will not say whose it is.', placeholder: 'to be understood without explaining' },
  { kind: 'a rule of this world', ask: () => 'Every dream has one strange law. What is this one\'s?', placeholder: 'shadows arrive a second late' },
  { kind: 'a small kindness', ask: () => 'Tell me a small kindness someone once did for you.', placeholder: 'a stranger held the door in the rain' },
  { kind: 'a secret', ask: (name) => (name ? `${name} is keeping a secret. What is it?` : 'Someone in this story keeps a secret. What is it?'), placeholder: 'they can hear the stars' },
  { kind: 'what a character carries', ask: (name) => (name ? `What is ${name} carrying that no one else has noticed?` : 'What is hidden in someone\'s pocket?'), placeholder: 'a key to a house that burned down' },
  { kind: 'a place', ask: () => 'Name a place you have never been but somehow miss.', placeholder: 'a lighthouse on a frozen lake' },
  { kind: 'a song', ask: () => 'Hum me the title of a song stuck in your head.', placeholder: 'something with a slow piano' }
];

// Questions that mention a character get filled in with one of the reader's cast
export const pickQuestion = ({ asked = [], characters = [], random = Math.random } = {}) => {
  const fresh = QUESTIONS.filter(q => !asked.includes(q.kind));
  const question = pick(fresh.length ? fresh : QUESTIONS, random);
  const name = characters.length ? pick(characters, random).name : null;
  return { kind: question.kind, text: question.ask(name), placeholder: question.placeholder };
};

export const GREETINGS = [
  'You crossed. Good. I am Vesper, I keep this threshold. While the storyteller writes, tell me something and I will slip it into your story.',
  'Ah, a traveller. I am Vesper. The scene is still forming; lend me a detail and I will weave it in.',
  'Welcome to the between-place. I am Vesper, go-between of dreamers and stories. Talk to me while the next part takes shape.'
];

export const WAITING_GREETINGS = [
  'The storyteller is at work again. Shall we add a thread while we wait?',
  'Another scene is forming. Give me something to weave into it.',
  'While the ink dries, tell me something true.'
];

export const READY_LINES = [
  'Your scene has arrived. Step in whenever you are ready.',
  'There. The story is waiting for you on the other side.',
  'It is written. Go and see what your thread became.'
];

// Idle thoughts, half wisdom and half tips for the Loom
export const MUSINGS = [
  'Drag your finger across the threads of light below. Every string is tuned, so no note is wrong.',
  'Press record and play a little phrase. The loop will keep the water moving while you read.',
  'Stories bend toward whoever keeps choosing. That is you now.',
  'Touch the dark water. It remembers you for a breath or two.',
  'The scale you choose colours the music, and the music can colour the story.',
  'Someone else wrote the rooms you grew up in. You get to write the next one.',
  'I like it when readers give odd answers. The storyteller does too.'
];

const STOPWORDS = new Set(('a an and the of to in on at for with my your our their his her its is it was were be been am are ' +
  'i me you we they he she them this that these those but or so just like very really some any from by as into ' +
  'about what when where who why how not no yes do does did have has had').split(' '));

// The most distinctive word in the reader's answer, so the reply feels like Vesper listened
export const echoOf = (text) => {
  const words = (text || '').toLowerCase().match(/[a-z\u00c0-\u024f']+/g) || [];
  const candidates = words.filter(w => w.length > 2 && !STOPWORDS.has(w));
  if (!candidates.length) return null;
  return candidates.reduce((best, word) => (word.length > best.length ? word : best));
};

const capitalise = (word) => word.charAt(0).toUpperCase() + word.slice(1);

const ACKS = [
  (echo) => `${echo}. I will tuck that into the lining of the next scene.`,
  (echo) => `Mm, ${echo.toLowerCase()}. The storyteller will find it waiting.`,
  (echo) => `${echo}. Yes. That belongs in here.`,
  (echo) => `I have threaded ${echo.toLowerCase()} through the needle. Watch for it.`,
  () => 'Noted, and woven. You may not see it right away, but it is there.'
];

// Treats text ending in "?" (or starting with who/what/how...) as talking to Vesper,
// anything else as an answer to Vesper's question that will be woven into the story.
export const isQuestionForVesper = (text) => /\?\s*$/.test(text.trim()) || /^(who|what|why|how|can|do|are|will|should)\b/i.test(text.trim());

export const replyTo = (text, { random = Math.random } = {}) => {
  const clean = (text || '').trim();
  if (!clean) return 'Silence is an answer too. I will keep listening.';
  if (isQuestionForVesper(clean)) {
    if (/who are you|what are you|your name/i.test(clean)) {
      return 'Vesper. I keep the doorway between the story you were handed and the one you are writing.';
    }
    if (/how|help|play|loom|music/i.test(clean)) {
      return 'Draw across the threads at the bottom to play. Press record, play a phrase, and it will loop and stir the water.';
    }
    if (/should|what do i|advice|choose/i.test(clean)) {
      return pick([
        'Choose the door that scares you a little. The other one you already know.',
        'Do the thing your character would regret not doing.',
        'Ask yourself what the version of you who wrote this story on purpose would pick.'
      ], random);
    }
    return pick([
      'A good question. Ask it of the story; it answers better than I do.',
      'Hmm. Some doors only open from the inside. Keep going and see.',
      'I know a little, the storyteller knows a little more, and you know the rest.'
    ], random);
  }
  const echo = echoOf(clean);
  return echo ? pick(ACKS, random)(capitalise(echo)) : pick(ACKS.slice(-1), random)();
};

export { pick };
