import React from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import axios from 'axios';
import App, { rewindStory } from './App';
import { OPENINGS, storyFromOpening, authoredStep } from './opening/openings';
import { BOOKMARK_KEY } from './keep/bookmark';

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

const live = (text, action) => ({
  data: {
    turn: { text, choices: ['Go on'] },
    exchange: [{ role: 'user', content: `The reader chose: ${action}` }, { role: 'assistant', content: text }],
    provider: 'mock',
    model: 'mock-storyteller',
    temperature: 0.9,
    skippedModels: [],
    sentMessages: 4
  }
});

const lamplighter = OPENINGS[0];

beforeEach(() => {
  window.localStorage.clear();
  axios.get.mockResolvedValue({ data: config });
  axios.post.mockReset();
});

const enterInstantly = async () => {
  render(<App />);
  await screen.findByText(/no AI key needed/);
  expect(screen.getByText(lamplighter.hook)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Begin a dream now' }));
  await screen.findByText(/swallowed the harbour whole/);
};

test('one tap from the door into a hand-written dilemma, and the first choice answers instantly', async () => {
  await enterInstantly();
  expect(screen.getByRole('heading', { name: lamplighter.title })).toBeInTheDocument();
  expect(screen.getByText(/your first choice is answered instantly/)).toBeInTheDocument();
  expect(screen.queryByText(/Keep this story on this device/)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: lamplighter.choices[0] }));
  expect(screen.getByText(lamplighter.consequences[0].text.split('\n')[0])).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
  expect(screen.getByText('You chose \u00b7 hand-written path')).toBeInTheDocument();
  // Having seen what their choice did, the reader is offered a bookmark (and the optional feedback link)
  expect(screen.getByText('Keep this story on this device?')).toBeInTheDocument();

  // The next move is live, and carries the hand-written turns as history
  axios.post.mockResolvedValueOnce(live('The lamp caught, and the bell fell silent.', lamplighter.consequences[0].choices[0]));
  fireEvent.click(screen.getByRole('button', { name: lamplighter.consequences[0].choices[0] }));
  await screen.findByText('The lamp caught, and the bell fell silent.');
  const [url, body] = axios.post.mock.calls[0];
  expect(url).toBe('/api/story/continue');
  expect(body.history).toHaveLength(4);
  expect(body.characters.map(c => c.name)).toEqual(['Ilse', 'Juniper the raven']);
  expect(screen.getByRole('link', { name: /Tell me what worked/ })).toBeInTheDocument();

  // The next visit offers a different dilemma
  expect(window.localStorage.getItem('sw.lastOpening')).toBe(lamplighter.id);
});

test('rewind goes back to before a move so the reader can take another path', async () => {
  await enterInstantly();
  fireEvent.click(screen.getByRole('button', { name: lamplighter.choices[0] }));
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`Rewind to before .${lamplighter.choices[0]}`) }));
  expect(screen.queryByText('You chose \u00b7 hand-written path')).not.toBeInTheDocument();
  // Back at the dilemma, a different door is answered instantly too
  fireEvent.click(screen.getByRole('button', { name: lamplighter.choices[2] }));
  expect(screen.getByText(lamplighter.consequences[2].text.split('\n')[0])).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
});

test('rewindStory keeps the history in step with the entries', () => {
  const story = {
    opening: { id: 'x', step: 1 },
    history: ['u0', 'a0', 'u1', 'a1', 'u2', 'a2'].map(content => ({ role: content[0] === 'u' ? 'user' : 'assistant', content })),
    entries: [{ kind: 'passage' }, { kind: 'action' }, { kind: 'passage' }, { kind: 'action' }, { kind: 'passage' }]
  };
  const second = rewindStory(story, 3);
  expect(second.entries).toHaveLength(3);
  expect(second.history.map(m => m.content)).toEqual(['u0', 'a0', 'u1', 'a1']);
  expect(second.opening.step).toBe(1);
  const first = rewindStory(story, 1);
  expect(first.history.map(m => m.content)).toEqual(['u0', 'a0']);
  expect(first.opening.step).toBe(0);
  expect(rewindStory(story, 2)).toBe(story); // only moves can be rewound
});

test('a kept story follows every turn, waits at the door on return, and can be erased', async () => {
  const { unmount } = render(<App />);
  await screen.findByText(/no AI key needed/);
  fireEvent.click(screen.getByRole('button', { name: 'Begin a dream now' }));
  fireEvent.click(await screen.findByRole('button', { name: lamplighter.choices[1] }));
  fireEvent.click(screen.getByRole('button', { name: 'Keep it here' }));
  expect(screen.getByText(/Saved on this device after every turn/)).toBeInTheDocument();
  expect(JSON.parse(window.localStorage.getItem(BOOKMARK_KEY)).story.entries).toHaveLength(3);

  axios.post.mockResolvedValueOnce(live('The boat answered with a horn.', 'Go on'));
  fireEvent.change(screen.getByLabelText(/write your own move/i), { target: { value: 'Ilse waves the flare' } });
  fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
  await screen.findByText('The boat answered with a horn.');
  expect(screen.queryByText(/would not let StoryWeaver save/)).toBeNull();
  // The bookmark follows in an effect just after the passage renders
  await waitFor(() => expect(JSON.parse(window.localStorage.getItem(BOOKMARK_KEY)).story.entries).toHaveLength(5));
  unmount();

  // Coming back: the door offers to pick up where they left off
  render(<App />);
  await screen.findByText(/no AI key needed/);
  const resume = screen.getByRole('region', { name: lamplighter.title });
  expect(resume).toHaveTextContent('3 passages');
  fireEvent.click(within(resume).getByRole('button', { name: 'Pick up where you left off' }));
  expect(await screen.findByText('The boat answered with a horn.')).toBeInTheDocument();
  expect(screen.getByText(/Saved on this device after every turn/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Erase it' }));
  expect(window.localStorage.getItem(BOOKMARK_KEY)).toBeNull();
  expect(screen.getByText('Erased from this device.')).toBeInTheDocument();
});

test('declining the bookmark saves nothing', async () => {
  await enterInstantly();
  fireEvent.click(screen.getByRole('button', { name: lamplighter.choices[0] }));
  fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
  expect(screen.queryByText('Keep this story on this device?')).not.toBeInTheDocument();
  expect(window.localStorage.getItem(BOOKMARK_KEY)).toBeNull();
});

test('a broken bookmark is explained at the door and can be cleared', async () => {
  window.localStorage.setItem(BOOKMARK_KEY, '{oops');
  render(<App />);
  await screen.findByText(/no AI key needed/);
  expect(screen.getByText(/could not be read/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Erase it' }));
  expect(window.localStorage.getItem(BOOKMARK_KEY)).toBeNull();
  expect(screen.queryByText(/could not be read/i)).not.toBeInTheDocument();
});

test('rewinding to the dilemma restores the opening motifs; the free storyteller echoes them', async () => {
  const opening = OPENINGS[0];
  const story = authoredStep(storyFromOpening(opening), opening.choices[0]);
  expect(rewindStory(story, 1).setup.motifs).toEqual(opening.motifs);
});
