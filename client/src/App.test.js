import React from 'react';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import App, { storyToText } from './App';

jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn() }));

const config = {
  provider: 'mock',
  model: 'mock-storyteller',
  fallbackModels: [],
  configError: null,
  defaultSystemPrompt: 'You are StoryWeaver.',
  formatInstructions: 'End with CHOICES:',
  maxHistoryMessages: 16,
  narrator: { name: 'Vesper', guises: { moth: 'a pale moth', owl: 'a small grey owl', fox: 'a silver fox', lantern: 'a lantern flame' } },
  varieties: ['any', 'different', 'human', 'robot', 'spirit']
};

const turnResponse = (text, choices, userMessage = 'Begin the story.') => ({
  data: {
    characters: [{ name: 'Mara', type: 'Explorer', trait: 'curious' }],
    turn: { text, choices },
    exchange: [{ role: 'user', content: userMessage }, { role: 'assistant', content: text }],
    provider: 'mock',
    model: 'mock-storyteller',
    temperature: 0.9,
    skippedModels: [],
    sentMessages: 2
  }
});

beforeEach(() => {
  axios.get.mockResolvedValue({ data: config });
  axios.post.mockReset();
});

const startStory = async () => {
  axios.post.mockResolvedValueOnce(turnResponse('The tide went out and did not return.', ['Follow the tide', 'Wait on the shore']));
  render(<App />);
  await screen.findByText(/no AI key needed/);
  fireEvent.change(screen.getByLabelText(/Where does it begin/), { target: { value: 'An empty sea' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cross the threshold' }));
  await screen.findByText('The tide went out and did not return.');
};

test('starts a story from the setup and shows the passage and choices', async () => {
  await startStory();
  expect(axios.post).toHaveBeenCalledWith('/api/story/start', {
    setup: { premise: 'An empty sea', numCharacters: 2, creativityLevel: 6, emotionalVariance: 5 },
    settings: { systemPrompt: 'You are StoryWeaver.', model: undefined, temperature: undefined }
  });
  expect(screen.getByRole('heading', { name: 'An empty sea' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('heading', { name: 'An empty sea' })).toHaveFocus());
  expect(screen.getByRole('button', { name: 'Follow the tide' })).toBeInTheDocument();
});

test('continues with a suggested choice and an edited system prompt', async () => {
  await startStory();
  fireEvent.click(screen.getByRole('button', { name: 'Prompt settings' }));
  fireEvent.change(screen.getByLabelText('System prompt'), { target: { value: 'Write like a ghost story.' } });
  axios.post.mockResolvedValueOnce(turnResponse('Mara walked out onto the wet sand.', ['Keep going'], 'Follow the tide'));
  fireEvent.click(screen.getByRole('button', { name: 'Follow the tide' }));
  await screen.findByText('Mara walked out onto the wet sand.');
  const [url, body] = axios.post.mock.calls[1];
  expect(url).toBe('/api/story/continue');
  expect(body.action).toBe('Follow the tide');
  expect(body.history).toHaveLength(2);
  expect(body.settings.systemPrompt).toBe('Write like a ghost story.');
  expect(screen.getByText('Follow the tide', { selector: '.move__text' })).toBeInTheDocument();
});

test('credits each passage in plain words and tucks skipped busy models into a disclosure', async () => {
  await startStory();
  expect(screen.getByText('Written live by the free built-in storyteller')).toBeInTheDocument();
  const reply = turnResponse('Lanterns rose from the seabed.', ['Swim down'], 'Follow the tide');
  Object.assign(reply.data, {
    provider: 'openrouter',
    model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    skippedModels: [{ model: 'google/gemma-4-31b-it:free', status: 429 }]
  });
  axios.post.mockResolvedValueOnce(reply);
  fireEvent.click(screen.getByRole('button', { name: 'Follow the tide' }));
  await screen.findByText('Lanterns rose from the seabed.');
  const credit = screen.getByText(/Written by nemotron-3-ultra-550b-a55b \(free\)/);
  expect(credit).toHaveTextContent('Written by nemotron-3-ultra-550b-a55b (free) \u00b7 via openrouter \u00b7 temperature 0.9');
  expect(credit).toHaveAttribute('title', 'openrouter \u00b7 nvidia/nemotron-3-ultra-550b-a55b:free');
  expect(screen.getByText('1 busy model skipped')).toBeInTheDocument();
  expect(screen.getByText(/google\/gemma-4-31b-it:free/)).toBeInTheDocument();
});

test('shows a server error and lets the reader try again', async () => {
  await startStory();
  axios.post.mockRejectedValueOnce({ response: { status: 429, data: { error: 'The free model is busy.' } } });
  fireEvent.change(screen.getByLabelText(/write your own move/i), { target: { value: 'Mara sings' } });
  fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The free model is busy.');
  axios.post.mockResolvedValueOnce(turnResponse('The sea sang back.', [], 'Mara sings'));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('The sea sang back.');
  expect(axios.post.mock.calls[2][1].action).toBe('Mara sings');
});

test('after a failed move the suggested choices are still there to take instead', async () => {
  await startStory();
  axios.post.mockRejectedValueOnce({ response: { status: 503, data: { error: 'All free models are busy.' } } });
  fireEvent.change(screen.getByLabelText(/write your own move/i), { target: { value: 'Mara sings' } });
  fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
  await screen.findByRole('alert');
  axios.post.mockResolvedValueOnce(turnResponse('She waited, and the shore waited with her.', [], 'Wait on the shore'));
  fireEvent.click(screen.getByRole('button', { name: 'Wait on the shore' }));
  await screen.findByText('She waited, and the shore waited with her.');
  expect(axios.post.mock.calls[2][1].action).toBe('Wait on the shore');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.queryByText('Mara sings', { selector: '.move__text' })).not.toBeInTheDocument();
});

test('answers given to Vesper while crossing are woven into the next scene', async () => {
  let finishStart;
  axios.post.mockReturnValueOnce(new Promise((resolve) => { finishStart = resolve; }));
  render(<App />);
  await screen.findByText(/no AI key needed/);
  fireEvent.change(screen.getByLabelText(/Where does it begin/), { target: { value: 'An empty sea' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cross the threshold' }));

  // The Between screen: Vesper asks something while the first scene is written
  expect(await screen.findByText('Stepping through')).toBeInTheDocument();
  const vesper = screen.getByRole('textbox');
  const question = vesper.labels[0].textContent;
  fireEvent.change(vesper, { target: { value: 'a lighthouse keeper named Odile' } });
  fireEvent.click(screen.getByRole('button', { name: 'Weave it in' }));
  expect(screen.getByText('1 thread waiting for the next scene')).toBeInTheDocument();

  // The reader was talking, so the scene waits behind a door instead of yanking them away
  await act(async () => finishStart(turnResponse('The tide went out and did not return.', ['Follow the tide'])));
  fireEvent.click(await screen.findByRole('button', { name: 'Enter the scene' }));
  await screen.findByText('The tide went out and did not return.');
  expect(screen.getByRole('button', { name: 'Remove thread: a lighthouse keeper named Odile' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'The Loom, a dream instrument' })).toBeInTheDocument();

  const woven = turnResponse('Odile lit the lamp.', [], 'Follow the tide');
  woven.data.threads = [{ kind: 'x', answer: 'a lighthouse keeper named Odile' }];
  axios.post.mockResolvedValueOnce(woven);
  fireEvent.click(screen.getByRole('button', { name: 'Follow the tide' }));
  await screen.findByText('Odile lit the lamp.');
  expect(axios.post.mock.calls[1][1].threads).toEqual([
    expect.objectContaining({ question, answer: 'a lighthouse keeper named Odile' })
  ]);
  expect(screen.getByText(/Woven in:/).parentElement).toHaveTextContent('a lighthouse keeper named Odile');
  expect(screen.queryByRole('button', { name: /Remove thread/ })).not.toBeInTheDocument();
});

test('a queued thread can be removed before it is sent', async () => {
  let finishStart;
  axios.post.mockReturnValueOnce(new Promise((resolve) => { finishStart = resolve; }));
  render(<App />);
  await screen.findByText(/no AI key needed/);
  fireEvent.click(screen.getByRole('button', { name: 'Cross the threshold' }));
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'the smell of oranges' } });
  fireEvent.click(screen.getByRole('button', { name: 'Weave it in' }));
  await act(async () => finishStart(turnResponse('Dawn.', ['Wake'])));
  fireEvent.click(await screen.findByRole('button', { name: 'Enter the scene' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Remove thread: the smell of oranges' }));
  axios.post.mockResolvedValueOnce(turnResponse('Noon.', [], 'Wake'));
  fireEvent.click(screen.getByRole('button', { name: 'Wake' }));
  await screen.findByText('Noon.');
  expect(axios.post.mock.calls[1][1].threads).toBeUndefined();
});

test('a reader who just waits is carried straight into the story', async () => {
  await startStory();
  expect(screen.queryByRole('button', { name: 'Enter the scene' })).not.toBeInTheDocument();
  expect(screen.queryByText('Stepping through')).not.toBeInTheDocument();
});

test('exports the story as plain text', () => {
  const text = storyToText({
    setup: { premise: 'An empty sea' },
    characters: [{ name: 'Mara', type: 'Explorer', trait: 'curious' }],
    entries: [{ kind: 'passage', text: 'One.' }, { kind: 'action', text: 'Go' }, { kind: 'passage', text: 'Two.' }]
  });
  expect(text).toBe('StoryWeaver: An empty sea\n\nCast: Mara (curious Explorer)\n\nOne.\n\n> Go\n\nTwo.\n');
});

test('the roster shows newcomers, and written-out or summoned companions ride along with the next scene', async () => {
  window.localStorage.clear();
  const first = turnResponse('The tide went out and did not return.', ['Follow the tide', 'Wait on the shore']);
  first.data.newCharacters = [{ name: 'The Ferryman', type: 'spirit', trait: 'stern' }];
  axios.post.mockResolvedValueOnce(first);
  render(<App />);
  await screen.findByText(/no AI key needed/);
  fireEvent.click(screen.getByRole('button', { name: 'Cross the threshold' }));
  await screen.findByText('The tide went out and did not return.');

  const roster = screen.getByRole('region', { name: 'Cast and companions' });
  expect(within(roster).getByRole('button', { name: /The Ferryman, stern spirit/ })).toBeInTheDocument();

  // Write Mara out and summon a robot
  fireEvent.click(within(roster).getByRole('button', { name: /^Mara/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Write out' }));
  axios.post.mockResolvedValueOnce({ data: { characters: [{ name: 'Cog', type: 'robot', trait: 'gentle' }] } });
  fireEvent.click(within(roster).getByRole('button', { name: 'Summon' }));
  fireEvent.change(screen.getByLabelText('Variety'), { target: { value: 'different' } });
  fireEvent.click(within(roster).getAllByRole('button', { name: 'Summon' })[1]);
  expect(await within(roster).findByRole('button', { name: /Cog, gentle robot, arrives in the next scene/ })).toBeInTheDocument();
  expect(axios.post.mock.calls[1]).toEqual(['/api/cast/summon', expect.objectContaining({ count: 1, variety: 'different' })]);
  expect(axios.post.mock.calls[1][1].existing.map(c => c.name)).toEqual(['Mara', 'The Ferryman']);

  axios.post.mockResolvedValueOnce(turnResponse('Mara stepped into the fog; Cog clanked ashore.', [], 'Follow the tide'));
  fireEvent.click(screen.getByRole('button', { name: 'Follow the tide' }));
  await screen.findByText('Mara stepped into the fog; Cog clanked ashore.');
  const body = axios.post.mock.calls[2][1];
  expect(body.characters.map(c => c.name)).toEqual(['Mara', 'The Ferryman']);
  expect(body.cast).toEqual({
    arriving: [{ name: 'Cog', type: 'robot', trait: 'gentle' }],
    departing: [{ name: 'Mara', type: 'Explorer', trait: 'curious' }]
  });
  // Settled: Mara has left, Cog has arrived, and nothing is pending any more
  expect(within(roster).getByRole('button', { name: /Mara, .*written out/ })).toBeInTheDocument();
  expect(within(roster).getByRole('button', { name: /^Cog, gentle robot$/ })).toBeInTheDocument();
  expect(screen.queryByText('Cast changes take effect in the next scene.')).not.toBeInTheDocument();
});

test('Vesper can change guise, rest while a scene is written, and be woken', async () => {
  window.localStorage.clear();
  await startStory();
  const roster = screen.getByRole('region', { name: 'Cast and companions' });
  fireEvent.click(within(roster).getByRole('button', { name: /Vesper/ }));
  fireEvent.click(screen.getByRole('radio', { name: 'Fox' }));
  expect(JSON.parse(window.localStorage.getItem('sw.vesper'))).toMatchObject({ guise: 'fox' });
  fireEvent.click(screen.getByRole('button', { name: 'Let Vesper rest' }));

  let finish;
  axios.post.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  fireEvent.click(screen.getByRole('button', { name: 'Follow the tide' }));
  const quiet = await screen.findByText('The storyteller is writing what happens next...');
  expect(within(quiet.parentElement).getByRole('button', { name: 'Wake Vesper' })).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Vesper, your companion' })).not.toBeInTheDocument();
  fireEvent.click(within(quiet.parentElement).getByRole('button', { name: 'Wake Vesper' }));
  expect(screen.getByRole('region', { name: 'Vesper, your companion' })).toBeInTheDocument();
  await act(async () => finish(turnResponse('Morning came.', [], 'Follow the tide')));
  await screen.findByText('Morning came.');
});

test('the portrait style is remembered', async () => {
  window.localStorage.clear();
  await startStory();
  fireEvent.click(screen.getByRole('radio', { name: 'Sigil' }));
  expect(JSON.parse(window.localStorage.getItem('sw.avatarStyle'))).toBe('sigil');
  expect(screen.getByRole('radio', { name: 'Sigil' })).toBeChecked();
});

test('export lists the cast still in the story', () => {
  const story = { setup: { premise: '' }, characters: [], entries: [{ kind: 'passage', text: 'One.' }] };
  const cast = [
    { name: 'Mara', type: 'human', trait: 'brave', status: 'active' },
    { name: 'Pip', type: 'fox', trait: 'witty', status: 'departed' },
    { name: 'Cog', type: 'robot', trait: 'gentle', status: 'arriving' }
  ];
  expect(storyToText(story, cast)).toBe('StoryWeaver\n\nCast: Mara (brave human)\n\nOne.\n');
});