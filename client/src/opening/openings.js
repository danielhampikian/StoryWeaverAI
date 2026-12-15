// Hand-written openings: the instant way in.
//
// Play-testing showed that a first-time reader had to read a manifesto, find a form and set three
// sliders before anything happened, and on a phone the button sat below the fold. These openings
// skip all of that. One tap shows a named character facing a dilemma; the reader's first choice
// gets an authored, surprising consequence instantly (no AI request, no wait). From the second
// choice on, the live storyteller takes over with the full history, so the story stays coherent.
//
// The structure is deliberately simple so new openings are easy to write:
//   { id, title, setup, characters, text, motifs, choices: [3], consequences: [3 x { text, choices: [3], motifs }] }
// motifs are short noun phrases ("the ringing bell") the free storyteller keeps returning to later.
// consequences[i] answers choices[i].

export const OPENINGS = [
  {
    id: 'lamplighter',
    title: "The lamplighter's last match",
    hook: 'Ilse has one match left, and two lights that need it.',
    setup: { numCharacters: 2, creativityLevel: 6, emotionalVariance: 6 },
    characters: [
      { name: 'Ilse', type: 'human', trait: 'brave' },
      { name: 'Juniper the raven', type: 'animal', trait: 'witty' }
    ],
    text: `The fog came in at dusk and swallowed the harbour whole. Out past the breakwater, a small boat's bell is ringing, slow and lost, and the lighthouse lamp has gone dark.

Ilse, the lamplighter, has exactly one match left. Juniper the raven sits on the rail and clicks her beak. "One match," the raven says. "The lamp, or the signal flare for the boat? You cannot light both, and the wind is rising."

Ilse closes her hand around the match. Whatever she lights, the other stays dark.`,
    motifs: ['the ringing bell', 'the dark lamp', 'the fog'],
    choices: ['Ilse lights the great lamp', 'Ilse fires the flare toward the bell', 'Ask Juniper what she is not saying'],
    consequences: [
      {
        text: `The match catches on the first strike. Ilse cups it to the wick and the great lamp blooms gold, sweeping a long arm of light across the water.

The bell stops ringing. For a terrible moment there is only wind. Then the light finds the boat, much closer than anyone thought, and it is not the fishing skiff Ilse expected. It is her own little rowing boat, the one that sank three winters ago, and someone at the oars is waving with her grandmother's red scarf.

Juniper goes very still. "Ah," the raven says. "So that is who has been ringing."`,
        choices: ['Ilse rows out to meet the boat', 'Ilse signals the boat away from the rocks', 'Juniper flies out alone to look'],
        motifs: ["the rowing boat from three winters ago", "the red scarf", "the great lamp"]
      },
      {
        text: `The flare screams up into the fog and bursts red, lighting the underside of the clouds like the inside of a lantern.

The bell answers at once, closer and frantic, and a voice calls Ilse's name. Not "lamplighter". Her name. Then the fog tears open and Ilse sees there is no boat at all: the bell hangs from the neck of an enormous grey seal, its eyes huge in the red light, and it is swimming straight for the lighthouse door.

Behind her, in the dark tower, something on the stairs begins to climb.`,
        choices: ['Ilse opens the door for the seal', 'Ilse turns to face the stairs', 'Juniper bargains with the seal'],
        motifs: ["the grey seal with the bell", "the thing climbing the stairs", "the lighthouse door"]
      },
      {
        text: `Juniper ruffles every feather and refuses to look at her. "Fine," the raven says at last. "The boat is not lost. It is coming for you. Three times a year the fog sends a boat for the lamplighter, and three times a year the lamplighter lights the lamp so it cannot find the steps."

She taps the match with her beak. "Your grandmother lit it forty years in a row. Nobody ever asked her where the boat would have taken her."

The bell rings again, patient now, as if it has all the time in the world.`,
        choices: ['Ilse blows out the match on purpose', 'Ilse asks where the boat goes', 'Ilse lights the lamp, as her grandmother did'],
        motifs: ["the last match", "the boat the fog sends", "her grandmother's forty years"]
      }
    ]
  },
  {
    id: 'stolen-hour',
    title: "The clockmaker's stolen hour",
    hook: 'A gentle robot is holding a stolen hour in a jam jar.',
    setup: { numCharacters: 2, creativityLevel: 7, emotionalVariance: 5 },
    characters: [
      { name: 'Unit K-7', type: 'robot', trait: 'gentle' },
      { name: 'Odile', type: 'human', trait: 'sarcastic' }
    ],
    text: `Every clock in the city stopped at 3:00 this morning, and every one of them now skips straight from two to four. Somebody has stolen an hour.

Unit K-7, the clockmaker's gentle repair robot, has found it. The missing hour is inside a jam jar on the workbench, glowing faintly, ticking like a trapped insect. Odile, the clockmaker's apprentice, leans in the doorway with her arms folded.

"If you open that jar," Odile says, "everyone gets their hour back. Including the man who was about to be arrested at half past three." K-7's fingers hover over the lid.`,
    motifs: ['the stolen hour', 'the jam jar', 'the man due at half past three'],
    choices: ['K-7 opens the jar', 'K-7 hides the jar from Odile', 'Odile tells K-7 who stole it'],
    consequences: [
      {
        text: `The lid comes off with a soft pop and the hour pours out like warm honey. Every clock in the workshop gasps and starts again: 3:01, 3:02.

And K-7 starts too. Its chest panel clicks open by itself, revealing a little brass dial it has never seen before, set to 3:00 exactly. The stolen hour was not stored in the jar at all. It was stored in K-7, and the jar was only a door.

Odile's sarcasm drains out of her face. "Oh no," she whispers. "He built you to keep it."`,
        choices: ['K-7 closes its own chest panel', 'Odile winds the brass dial forward', 'K-7 goes looking for the clockmaker'],
        motifs: ["the brass dial set to 3:00", "the missing clockmaker", "the empty jam jar"]
      },
      {
        text: `K-7 sweeps the jar into a drawer, gently, the way it does everything. Odile laughs, a short and surprised sound. "You? Hiding evidence?"

But the hour does not like the dark. The drawer begins to tick louder and louder, and in the street outside every clock jumps forward to four and then, horribly, to five. Hours are being lost now, not just one. People stop mid-step on the pavement, confused.

"You have to choose fast," Odile says, no longer smiling. "It is eating time to stay hidden."`,
        choices: ['K-7 feeds the hour its own memories', 'Odile smashes the drawer open', 'K-7 takes the jar to the city clock tower'],
        motifs: ["the ticking drawer", "the lost hours", "the city clock tower"]
      },
      {
        text: `Odile sighs and peels herself off the doorframe. "Fine. I stole it." She taps the jar. "Not for me. For the man at half past three. He is my brother, and he did not do it, and nobody would listen. So I took the hour they were going to arrest him in."

She holds out her hand. Her palm is ticking, faintly, where the hour touched her. "If you open the jar, they get him. If you do not, the city stays broken. I wanted someone else to choose for once."

K-7 has never been asked to choose anything before.`,
        choices: ['K-7 helps Odile prove her brother innocent', 'K-7 opens the jar anyway', 'K-7 offers to hold the hour itself'],
        motifs: ["Odile's brother", "the ticking in Odile's palm", "the jar on the workbench"]
      }
    ]
  },
  {
    id: 'borrowed-name',
    title: 'The borrowed name',
    hook: 'Wren lent her name to a fae merchant. Now she needs it back.',
    setup: { numCharacters: 2, creativityLevel: 8, emotionalVariance: 7 },
    characters: [
      { name: 'Thistle', type: 'fae', trait: 'mysterious' },
      { name: 'Wren', type: 'human', trait: 'curious' }
    ],
    text: `At the edge of the hedge-market, where the stalls sell bottled weather and second-hand dreams, Wren made a mistake: she lent her name to a stranger who asked politely.

The stranger was Thistle, a fae merchant with moth-wing eyelashes, and now Thistle answers to "Wren" and Wren cannot remember what she used to be called. Thistle smiles over a stall of jars. "You may have it back," Thistle says, "if you can tell me one true thing about yourself that does not need a name."

Behind Wren, the market crowd is starting to forget her face.`,
    motifs: ['her lost name', 'the hedge-market', 'the crowd forgetting her face'],
    choices: ['Wren tells Thistle a true secret', "Wren steals Thistle's name in return", 'Wren walks away nameless'],
    consequences: [
      {
        text: `Wren says the first true thing that comes: "I am afraid I only like who I am when someone is watching."

The market goes silent. Thistle's smile falters, and the jars on the stall begin to glow, one by one, until a single jar near the back shines brightest. Inside it is a tiny, sleeping version of Wren at seven years old, and on the label, in Wren's own handwriting, is a name she has never been called.

"That is not the name you lent me," Thistle says slowly. "That is the one you were going to grow into."`,
        choices: ['Wren opens the jar', 'Wren asks Thistle to keep it safe', 'Wren reads the name aloud'],
        motifs: ["the glowing jar", "the name she was going to grow into", "the hedge-market"]
      },
      {
        text: `Wren lunges and catches the hem of Thistle's coat, and with it the faint silver thread of a name: Thistle was only ever a borrowed name too.

The real one hits Wren like cold water. It is enormous, older than the hedge, and it does not want to be carried by anyone so small. Every stall in the market turns to stare. Thistle, nameless now, looks suddenly young and frightened.

"Please," the fae whispers. "I have not been called that in nine hundred years. Do not say it out loud."`,
        choices: ['Wren gives the name back gently', 'Wren whispers the name anyway', 'Wren trades names with Thistle for good'],
        motifs: ["the nine-hundred-year-old name", "the staring market", "the silver thread"]
      },
      {
        text: `Wren turns her back on the stall and walks into the crowd with no name at all. It is the strangest feeling: nobody expects anything of her. A baker hands her bread without asking who she is. A child takes her hand and calls her "the lady with no story yet".

Behind her, Thistle is calling "Wren! Wren!" and nobody turns, because now the name belongs to the fae, and it does not fit. The stall's jars rattle. The borrowed name is coming loose without her.

Wren has never felt so light, or so easy to lose.`,
        choices: ['Wren invents a brand new name', 'Wren goes back for her old name', 'Wren follows the child home'],
        motifs: ["the child who took her hand", "the borrowed name", "the rattling jars"]
      }
    ]
  }
];

const LAST_KEY = 'sw.lastOpening';

// The opening to offer on this visit: the one after the last one shown, so a returning reader
// meets a different dilemma. Reading it does not advance the rotation; starting it does (markOpening).
export const nextOpening = (storage, openings = OPENINGS) => {
  let last = null;
  try {
    last = storage?.getItem(LAST_KEY);
  } catch {
    last = null;
  }
  const index = openings.findIndex(o => o.id === last);
  return openings[(index + 1) % openings.length];
};

export const markOpening = (storage, opening) => {
  try {
    storage?.setItem(LAST_KEY, opening.id);
  } catch {
    // storage blocked: every visit offers the first opening, which is fine
  }
};

export const findOpening = (id) => OPENINGS.find(o => o.id === id) || null;

// The model's own reply format (see node-server prompts.js FORMAT_INSTRUCTIONS), so the authored turns
// sit in the history exactly like live ones and the storyteller continues in the same shape.
const rawTurn = ({ text, choices }) => `${text}\n\nCHOICES:\n${choices.map((c, i) => `${i + 1}. ${c}`).join('\n')}`;

const describe = (c) => `${c.name}, a ${c.trait} ${c.type}`;

const authoredPassage = ({ text, choices }) => ({
  kind: 'passage',
  text,
  choices,
  authored: true,
  provider: 'authored',
  model: 'hand-written',
  skippedModels: [],
  threads: [],
  music: null
});

// The story object App uses, starting at the dilemma
export const storyFromOpening = (opening) => ({
  setup: { premise: opening.title, ...opening.setup, motifs: opening.motifs },
  characters: opening.characters,
  opening: { id: opening.id, step: 0 },
  history: [
    {
      role: 'user',
      content: `Begin an interactive story titled "${opening.title}". The cast: ${opening.characters.map(describe).join('; ')}. Open on a dilemma.`
    },
    { role: 'assistant', content: rawTurn(opening) }
  ],
  entries: [authoredPassage(opening)]
});

// The reader picked an authored choice at the dilemma: append the move and its consequence.
// Returns null for anything else (a typed move, or any later turn), which goes to the live storyteller.
export const authoredStep = (story, action) => {
  const opening = story?.opening && story.opening.step === 0 ? findOpening(story.opening.id) : null;
  if (!opening) return null;
  const index = opening.choices.indexOf(action);
  if (index < 0) return null;
  const consequence = opening.consequences[index];
  return {
    ...story,
    opening: { ...story.opening, step: 1 },
    // The free storyteller keeps returning to what this branch planted (see MOTIF_ECHOES in mock.js)
    setup: { ...story.setup, motifs: consequence.motifs || opening.motifs },
    history: [...story.history, { role: 'user', content: `The reader chose: ${action}` }, { role: 'assistant', content: rawTurn(consequence) }],
    entries: [...story.entries, { kind: 'action', text: action, authored: true }, authoredPassage(consequence)]
  };
};
