// "Keep this story on this device": one opt-in bookmark slot in localStorage.
//
// Nothing is uploaded; the story never leaves the browser. It is opt-in (shared phones exist) and
// can be erased from the story and from the door. Everything here tolerates a storage that throws
// (private mode, full disk, blocked cookies) or data that is corrupt or from an older version:
// those come back as a result the UI can explain, never as a crash.

export const BOOKMARK_KEY = 'sw.bookmark.v1';
const VERSION = 1;
const MAX_ENTRIES = 400;

const defaultStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const isMessage = m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string';
const isEntry = e => e && (e.kind === 'action' || e.kind === 'passage') && typeof e.text === 'string';

// Only the fields the game needs to carry on; anything else in storage is ignored
const validStory = (story) => {
  if (!story || typeof story !== 'object') return null;
  const { setup, characters, history, entries } = story;
  if (!setup || typeof setup !== 'object') return null;
  if (!Array.isArray(characters) || !Array.isArray(history) || !Array.isArray(entries)) return null;
  if (!history.every(isMessage) || !entries.length || !entries.every(isEntry)) return null;
  if (entries.length > MAX_ENTRIES) return null;
  return story;
};

const plainCast = (cast) => (Array.isArray(cast) ? cast : [])
  .filter(m => m && typeof m.name === 'string')
  .map(({ id, name, type, trait, spin, status, origin }) => ({ id, name, type, trait, spin, status, origin }));

// -> { status: 'none' } | { status: 'ok', bookmark } | { status: 'corrupt' } | { status: 'unavailable' }
export const loadBookmark = (storage = defaultStorage()) => {
  if (!storage) return { status: 'unavailable' };
  let raw;
  try {
    raw = storage.getItem(BOOKMARK_KEY);
  } catch {
    return { status: 'unavailable' };
  }
  if (raw === null || raw === undefined) return { status: 'none' };
  try {
    const data = JSON.parse(raw);
    const story = data?.version === VERSION ? validStory(data.story) : null;
    if (!story) return { status: 'corrupt' };
    return {
      status: 'ok',
      bookmark: { story, cast: plainCast(data.cast), savedAt: typeof data.savedAt === 'number' ? data.savedAt : null }
    };
  } catch {
    return { status: 'corrupt' };
  }
};

// -> true when saved; false when storage refused (quota, private mode)
export const saveBookmark = ({ story, cast }, storage = defaultStorage(), now = Date.now()) => {
  if (!storage || !validStory(story)) return false;
  try {
    storage.setItem(BOOKMARK_KEY, JSON.stringify({ version: VERSION, savedAt: now, story, cast: plainCast(cast) }));
    return true;
  } catch {
    return false;
  }
};

export const eraseBookmark = (storage = defaultStorage()) => {
  if (!storage) return false;
  try {
    storage.removeItem(BOOKMARK_KEY);
    return true;
  } catch {
    return false;
  }
};

// For the resume card: "The lamplighter's last match · 4 passages · saved 12 Dec"
export const describeBookmark = (bookmark) => {
  const passages = bookmark.story.entries.filter(e => e.kind === 'passage').length;
  return {
    title: bookmark.story.setup.premise || 'A story of your own',
    passages,
    saved: bookmark.savedAt ? new Date(bookmark.savedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : null
  };
};
