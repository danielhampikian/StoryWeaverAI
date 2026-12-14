import {
  castFromSetup, castForRequest, applyTurn, summon, dismiss, keep, recall, respin, onStage, departed,
  sameCharacter, hasPendingChanges
} from './cast';

const opening = () => castFromSetup([
  { name: 'Mara', type: 'human', trait: 'brave' },
  { name: 'Pip', type: 'fox', trait: 'witty' }
]);

test('names match the way the server matches them', () => {
  expect(sameCharacter('Pip', 'Pip the fox')).toBe(true);
  expect(sameCharacter('pip', 'PIP')).toBe(true);
  expect(sameCharacter('Al', 'Al the elder')).toBe(false);
  expect(sameCharacter('Mara', 'Odile')).toBe(false);
});

test('writing someone out is pending until a scene carries it', () => {
  const [mara, pip] = opening();
  let cast = dismiss([mara, pip], pip.id);
  expect(cast[1].status).toBe('leaving');
  expect(hasPendingChanges(cast)).toBe(true);

  const request = castForRequest(cast);
  expect(request.characters.map(c => c.name)).toEqual(['Mara', 'Pip']);
  expect(request.changes.departing).toEqual([{ name: 'Pip', type: 'fox', trait: 'witty' }]);

  cast = applyTurn(cast, { sentIds: request.sentIds });
  expect(departed(cast).map(m => m.name)).toEqual(['Pip']);
  expect(castForRequest(cast).characters.map(c => c.name)).toEqual(['Mara']);
});

test('keep undoes a pending exit and recall brings someone back as an arrival', () => {
  const [mara, pip] = opening();
  expect(keep(dismiss([mara, pip], pip.id), pip.id)[1].status).toBe('active');
  const gone = [mara, { ...pip, status: 'departed' }];
  const back = recall(gone, pip.id);
  expect(back[1].status).toBe('arriving');
  expect(castForRequest(back).changes.arriving.map(c => c.name)).toEqual(['Pip']);
});

test('summoned companions arrive with the next scene, skipping names already known', () => {
  let cast = summon(opening(), [
    { name: 'Odile', type: 'spirit', trait: 'gentle' },
    { name: 'Pip the fox', type: 'fox', trait: 'witty' }
  ]);
  expect(cast.map(m => m.name)).toEqual(['Mara', 'Pip', 'Odile']);
  expect(cast[2]).toMatchObject({ status: 'arriving', origin: 'summoned' });
  // Cancelling an arrival that never reached the story removes it outright
  expect(dismiss(cast, cast[2].id).map(m => m.name)).toEqual(['Mara', 'Pip']);

  const request = castForRequest(cast);
  expect(request.characters.map(c => c.name)).toEqual(['Mara', 'Pip']);
  cast = applyTurn(cast, { sentIds: request.sentIds });
  expect(cast[2].status).toBe('active');
});

test('changes made while a scene is being written wait for the next one', () => {
  const [mara, pip] = opening();
  const request = castForRequest([mara, pip]); // nothing pending when the request left
  const changedMeanwhile = dismiss([mara, pip], pip.id);
  const after = applyTurn(changedMeanwhile, { sentIds: request.sentIds });
  expect(after[1].status).toBe('leaving');
});

test('characters the storyteller introduces join the cast once', () => {
  const cast = applyTurn(opening(), {
    newCharacters: [
      { name: 'The Ferryman', type: 'spirit', trait: 'stern' },
      { name: 'the ferryman', type: 'spirit', trait: 'stern' },
      { name: 'Mara', type: 'human', trait: 'brave' }
    ]
  });
  expect(onStage(cast).map(m => m.name)).toEqual(['Mara', 'Pip', 'The Ferryman']);
  expect(cast[2]).toMatchObject({ status: 'active', origin: 'story' });
});

test('respin changes only the look', () => {
  const [mara, pip] = opening();
  const cast = respin(respin([mara, pip], mara.id), mara.id);
  expect(cast[0]).toEqual({ ...mara, spin: 2 });
  expect(cast[1]).toBe(pip);
});
