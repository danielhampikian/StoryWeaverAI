// The living cast: who is in the story right now, who is about to arrive, who is leaving.
//
// The reader can change the cast at any time, but the storyteller only hears about it with the
// next scene. So changes are *pending* until a request carries them:
//   active   -> in the story
//   arriving -> summoned by the reader; the next scene writes their entrance
//   leaving  -> written out by the reader; the next scene gives them a graceful exit
//   departed -> gone from the story (can be called back, which makes them arriving again)
// applyTurn() settles only the changes that request actually carried, so anything the reader
// changes while a scene is being written waits for the one after.
//
// Everything here is pure (returns new arrays) so it's easy to test and to use with useState.

let counter = 0;
const nextId = (name) => `c${Date.now().toString(36)}${(counter++).toString(36)}-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

const clean = (value, max = 60) => String(value || '').trim().slice(0, max);

// Same rule as the server (prompts.js sameCharacter): "Pip" and "Pip the fox" are one character
const nameWords = (name) => clean(name).toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').split(/\s+/).filter(Boolean);
export function sameCharacter(a, b) {
  const x = nameWords(a);
  const y = nameWords(b);
  if (!x.length || !y.length) return false;
  if (x.join(' ') === y.join(' ')) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length === 1 && short[0].length > 2 && long.includes(short[0]);
}

export const makeMember = (character, { origin = 'story', status = 'active' } = {}) => ({
  id: nextId(character.name),
  name: clean(character.name),
  type: clean(character.type) || 'stranger',
  trait: clean(character.trait, 30) || 'curious',
  spin: 0,
  status,
  origin
});

export const castFromSetup = (characters = []) => characters.map(c => makeMember(c, { origin: 'setup' }));

const plain = ({ name, type, trait }) => ({ name, type, trait });

export const onStage = (cast) => cast.filter(m => m.status !== 'departed');
export const departed = (cast) => cast.filter(m => m.status === 'departed');

// What the next /continue request needs: everyone currently in the story (including those about
// to leave, so the storyteller knows who to write out) plus the pending arrivals and departures.
export function castForRequest(cast) {
  return {
    characters: cast.filter(m => m.status === 'active' || m.status === 'leaving').map(plain),
    changes: {
      arriving: cast.filter(m => m.status === 'arriving').map(plain),
      departing: cast.filter(m => m.status === 'leaving').map(plain)
    },
    sentIds: {
      arriving: cast.filter(m => m.status === 'arriving').map(m => m.id),
      departing: cast.filter(m => m.status === 'leaving').map(m => m.id)
    }
  };
}

export const hasPendingChanges = (cast) => cast.some(m => m.status === 'arriving' || m.status === 'leaving');

const update = (cast, id, change) => cast.map(m => (m.id === id ? { ...m, ...change(m) } : m));

// "Write out": an arrival that never made it into the story simply vanishes
export function dismiss(cast, id) {
  const member = cast.find(m => m.id === id);
  if (!member) return cast;
  if (member.status === 'arriving') return cast.filter(m => m.id !== id);
  if (member.status === 'active') return update(cast, id, () => ({ status: 'leaving' }));
  return cast;
}

export const keep = (cast, id) => update(cast, id, m => ({ status: m.status === 'leaving' ? 'active' : m.status }));

export const recall = (cast, id) => update(cast, id, m => ({ status: m.status === 'departed' ? 'arriving' : m.status }));

export const respin = (cast, id) => update(cast, id, m => ({ spin: m.spin + 1 }));

export const knows = (cast, name) => cast.some(m => sameCharacter(m.name, name));

export function summon(cast, characters = []) {
  const fresh = characters.filter(c => c?.name && !knows(cast, c.name));
  return [...cast, ...fresh.map(c => makeMember(c, { origin: 'summoned', status: 'arriving' }))];
}

// After a scene comes back: settle the changes that request carried, and meet anyone new the
// storyteller introduced on its own.
export function applyTurn(cast, { sentIds = { arriving: [], departing: [] }, newCharacters = [] } = {}) {
  const settled = cast.map(m => {
    if (m.status === 'arriving' && sentIds.arriving.includes(m.id)) return { ...m, status: 'active' };
    if (m.status === 'leaving' && sentIds.departing.includes(m.id)) return { ...m, status: 'departed' };
    return m;
  });
  const met = [];
  newCharacters.forEach(c => {
    if (c?.name && !knows(settled, c.name) && !met.some(m => sameCharacter(m.name, c.name))) {
      met.push(makeMember(c, { origin: 'story' }));
    }
  });
  return [...settled, ...met];
}

export const describe = (member) => [member.trait, member.type].filter(Boolean).join(' ');
