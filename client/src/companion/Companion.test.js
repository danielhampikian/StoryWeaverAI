import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import axios from 'axios';
import Companion from './Companion';

jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn() }));

const input = () => screen.getByRole('textbox');
const send = (text) => {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Weave it in' }));
};

test('an answer to Vesper\'s question becomes a thread for the story', () => {
  const onThread = jest.fn();
  const onEngage = jest.fn();
  render(<Companion onThread={onThread} onEngage={onEngage} />);
  const asked = input().labels[0].textContent;
  expect(screen.getByRole('status')).toHaveTextContent(/writing what happens next/);

  send('a brass compass that points home');
  expect(onEngage).toHaveBeenCalled();
  expect(onThread).toHaveBeenCalledWith(expect.objectContaining({ question: asked, answer: 'a brass compass that points home' }));
  expect(onThread.mock.calls[0][0].kind).toEqual(expect.any(String));
  expect(screen.getByText('a brass compass that points home')).toBeInTheDocument();
  expect(input()).toHaveValue('');
  expect(input().labels[0].textContent).not.toBe(asked); // moves on to a new question
});

test('a question for Vesper gets a reply but is not woven into the story', () => {
  const onThread = jest.fn();
  render(<Companion onThread={onThread} />);
  send('Who are you?');
  expect(onThread).not.toHaveBeenCalled();
  expect(screen.getByText(/I keep the doorway/)).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled(); // AI replies are opt-in
});

test('the reader can skip a question they do not like', () => {
  render(<Companion />);
  const before = input().labels[0].textContent;
  fireEvent.click(screen.getByRole('button', { name: 'Ask me something else' }));
  expect(input().labels[0].textContent).not.toBe(before);
});

test('keeps the next question in view while the reader is talking, without yanking anyone else', () => {
  const scrollIntoView = jest.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  try {
    render(<Companion />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask me something else' }));
    expect(scrollIntoView).not.toHaveBeenCalled(); // focus is elsewhere

    input().focus();
    send('the hush before snowfall');
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }));
    expect(scrollIntoView.mock.instances[0]).toHaveClass('companion__ask');
  } finally {
    delete Element.prototype.scrollIntoView;
  }
});

test('the Weave button waits for some text', () => {
  render(<Companion />);
  expect(screen.getByRole('button', { name: 'Weave it in' })).toBeDisabled();
});

test('when Vesper dreams aloud, the AI reply replaces a thinking line (one answer, not two)', async () => {
  let resolve;
  axios.post.mockReturnValue(new Promise(r => { resolve = r; }));
  const onToggleAloud = jest.fn();
  render(<Companion aloud onToggleAloud={onToggleAloud} premise="a drowned city" model="some/model:free" />);
  const before = document.querySelectorAll('.companion__line--vesper').length;
  send('a brass compass');
  expect(screen.getByText('Vesper is thinking')).toBeInTheDocument();
  await act(async () => resolve({ data: { reply: 'The compass hums your name.', provider: 'mock', model: 'mock' } }));
  expect(screen.getByText('The compass hums your name.')).toBeInTheDocument();
  expect(screen.queryByText('Vesper is thinking')).not.toBeInTheDocument();
  expect(document.querySelectorAll('.companion__line--vesper')).toHaveLength(before + 1);
  expect(axios.post).toHaveBeenCalledWith('/api/narrator', expect.objectContaining({
    message: 'a brass compass',
    premise: 'a drowned city',
    settings: { model: 'some/model:free' }
  }), expect.objectContaining({ timeout: expect.any(Number) }));
  fireEvent.click(screen.getByRole('checkbox', { name: /dreams aloud/ }));
  expect(onToggleAloud).toHaveBeenCalledWith(false);
});

test('if the AI is unavailable Vesper falls back to the instant local reply', async () => {
  axios.post.mockRejectedValue(new Error('429'));
  const random = jest.spyOn(Math, 'random').mockReturnValue(0);
  render(<Companion aloud />);
  send('a red umbrella');
  expect(await screen.findByText(/umbrella/i, { selector: '.companion__line--vesper' })).toBeInTheDocument();
  expect(screen.queryByText('Vesper is thinking')).not.toBeInTheDocument();
  random.mockRestore();
});

test('says the scene is ready and shows queued threads', () => {
  render(<Companion variant="between" waiting={false} ready queued={2} />);
  expect(screen.getByRole('status')).toHaveTextContent('Your scene is ready.');
  expect(screen.getByText('2 threads waiting for the next scene')).toBeInTheDocument();
});

test('muses on its own while you wait, but only a couple of times', () => {
  jest.useFakeTimers();
  try {
    const { container } = render(<Companion />);
    act(() => { jest.advanceTimersByTime(12000 * 5); });
    // greeting + two musings
    expect(container.querySelectorAll('.companion__line--vesper')).toHaveLength(3);
  } finally {
    jest.useRealTimers();
  }
});
