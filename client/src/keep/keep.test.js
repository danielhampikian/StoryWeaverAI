import React from 'react';
import { render, screen, fireEvent, act, renderHook } from '@testing-library/react';
import { loadBookmark, saveBookmark, eraseBookmark, describeBookmark, BOOKMARK_KEY } from './bookmark';
import { shouldOfferInstall, useInstallHint, INSTALL_DISMISSED_KEY, FEEDBACK_URL } from './install';
import { BookmarkCard, FeedbackLink, InstallCard } from './KeepCards';

const memory = () => {
  const data = {};
  return {
    data,
    getItem: k => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
};
const refusing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
const blocked = { getItem: () => { throw new Error('SecurityError'); } };

const story = {
  setup: { premise: 'The lamplighter' },
  characters: [{ name: 'Ilse', type: 'human', trait: 'brave' }],
  history: [{ role: 'user', content: 'Begin.' }, { role: 'assistant', content: 'Fog.' }],
  entries: [{ kind: 'passage', text: 'Fog.' }, { kind: 'action', text: 'Light it' }, { kind: 'passage', text: 'Light.' }]
};

describe('the device bookmark', () => {
  test('saves, loads and erases one story, with only the cast fields it needs', () => {
    const storage = memory();
    expect(loadBookmark(storage)).toEqual({ status: 'none' });
    const cast = [{ id: 'a', name: 'Ilse', type: 'human', trait: 'brave', status: 'active', spin: 2, junk: 'x' }];
    expect(saveBookmark({ story, cast }, storage, 1700000000000)).toBe(true);
    const loaded = loadBookmark(storage);
    expect(loaded.status).toBe('ok');
    expect(loaded.bookmark.story).toEqual(story);
    expect(loaded.bookmark.cast[0]).not.toHaveProperty('junk');
    expect(describeBookmark(loaded.bookmark)).toMatchObject({ title: 'The lamplighter', passages: 2 });
    expect(eraseBookmark(storage)).toBe(true);
    expect(loadBookmark(storage)).toEqual({ status: 'none' });
  });

  test('corrupt, old or blocked storage comes back as an explainable result, never a crash', () => {
    const storage = memory();
    storage.setItem(BOOKMARK_KEY, '{not json');
    expect(loadBookmark(storage)).toEqual({ status: 'corrupt' });
    storage.setItem(BOOKMARK_KEY, JSON.stringify({ version: 0, story }));
    expect(loadBookmark(storage)).toEqual({ status: 'corrupt' });
    storage.setItem(BOOKMARK_KEY, JSON.stringify({ version: 1, story: { ...story, entries: [] } }));
    expect(loadBookmark(storage)).toEqual({ status: 'corrupt' });
    expect(loadBookmark(blocked)).toEqual({ status: 'unavailable' });
    expect(loadBookmark(null)).toEqual({ status: 'unavailable' });
    expect(saveBookmark({ story, cast: [] }, refusing)).toBe(false);
    expect(saveBookmark({ story: null, cast: [] }, memory())).toBe(false);
  });
});

describe('the home-screen hint', () => {
  const phone = { passages: 3, phone: true, standalone: false, dismissed: false, canPrompt: true, ios: false };

  test('only after a few turns, only on a phone, only when installable and not dismissed', () => {
    expect(shouldOfferInstall(phone)).toBe(true);
    expect(shouldOfferInstall({ ...phone, passages: 2 })).toBe(false);
    expect(shouldOfferInstall({ ...phone, phone: false })).toBe(false);
    expect(shouldOfferInstall({ ...phone, standalone: true })).toBe(false);
    expect(shouldOfferInstall({ ...phone, dismissed: true })).toBe(false);
    expect(shouldOfferInstall({ ...phone, canPrompt: false })).toBe(false);
    expect(shouldOfferInstall({ ...phone, canPrompt: false, ios: true })).toBe(true);
  });

  test('holds the browser install prompt and replays it when the reader asks', async () => {
    const win = new EventTarget();
    win.innerWidth = 390;
    win.matchMedia = query => ({ matches: query === '(pointer: coarse)' });
    win.navigator = { userAgent: 'Android Chrome', platform: 'Linux' };
    win.localStorage = memory();
    const { result, rerender } = renderHook(({ passages }) => useInstallHint(passages, { win }), { initialProps: { passages: 1 } });
    expect(result.current.show).toBe(false);

    const prompt = new Event('beforeinstallprompt', { cancelable: true });
    prompt.prompt = jest.fn();
    prompt.userChoice = Promise.resolve({ outcome: 'accepted' });
    act(() => { win.dispatchEvent(prompt); });
    expect(prompt.defaultPrevented).toBe(true);
    expect(result.current.show).toBe(false); // too early: only one passage read
    rerender({ passages: 3 });
    expect(result.current).toMatchObject({ show: true, canPrompt: true });

    await act(() => result.current.install());
    expect(prompt.prompt).toHaveBeenCalled();
    expect(result.current.show).toBe(false);
    expect(win.localStorage.getItem(INSTALL_DISMISSED_KEY)).toBe('1');
  });
});

describe('the keep cards', () => {
  test('offer, keep and erase', () => {
    const onKeep = jest.fn();
    const onErase = jest.fn();
    const { rerender } = render(<BookmarkCard state="offer" onKeep={onKeep} onDecline={jest.fn()} onErase={onErase} />);
    expect(screen.getByText(/Nothing is uploaded/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep it here' }));
    expect(onKeep).toHaveBeenCalled();
    rerender(<BookmarkCard state="saved" onKeep={onKeep} onDecline={jest.fn()} onErase={onErase} />);
    fireEvent.click(screen.getByRole('button', { name: 'Erase it' }));
    expect(onErase).toHaveBeenCalled();
    rerender(<BookmarkCard state="failed" onKeep={onKeep} onDecline={jest.fn()} onErase={onErase} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/would not let StoryWeaver save/);
    rerender(<BookmarkCard state="declined" onKeep={onKeep} onDecline={jest.fn()} onErase={onErase} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('the feedback link is a plain public link that carries nothing from the story', () => {
    render(<FeedbackLink />);
    const link = screen.getByRole('link', { name: /Tell me what worked/ });
    expect(link).toHaveAttribute('href', FEEDBACK_URL);
    expect(link.getAttribute('href')).not.toMatch(/[?#]/);
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText(/your story is never sent/)).toBeInTheDocument();
  });

  test('iPhone readers get Share then Add to Home Screen instructions', () => {
    render(<InstallCard hint={{ show: true, canPrompt: false, ios: true, install: jest.fn(), dismiss: jest.fn() }} />);
    expect(screen.getByText(/Add to Home Screen/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to home screen' })).not.toBeInTheDocument();
  });
});
