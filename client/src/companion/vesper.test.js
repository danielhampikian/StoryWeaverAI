import { QUESTIONS, pickQuestion, echoOf, isQuestionForVesper, replyTo } from './vesper';

const first = () => 0;

test('echoes the most distinctive word of an answer', () => {
  expect(echoOf('the smell of rain on hot tarmac')).toBe('tarmac');
  expect(echoOf('I am the one')).toBe('one');
  expect(echoOf('a an the')).toBeNull();
  expect(echoOf('')).toBeNull();
});

test('tells questions for Vesper apart from answers to weave in', () => {
  expect(isQuestionForVesper('who are you')).toBe(true);
  expect(isQuestionForVesper('Is the lighthouse real? ')).toBe(true);
  expect(isQuestionForVesper('Should I open it')).toBe(true);
  expect(isQuestionForVesper('a key to a burned house')).toBe(false);
  expect(isQuestionForVesper('Howling wind')).toBe(false);
});

test('replies to answers by echoing them and to questions with advice', () => {
  expect(replyTo('a lantern made of glass', { random: first })).toBe('Lantern. I will tuck that into the lining of the next scene.');
  expect(replyTo('Who are you?')).toMatch(/Vesper/);
  expect(replyTo('how do I play the music?')).toMatch(/record/);
  expect(replyTo('what should I choose?', { random: first })).toMatch(/door that scares you/);
  expect(replyTo('   ')).toMatch(/Silence/);
});

test('picks questions it has not asked yet and names the reader\'s characters', () => {
  const asked = QUESTIONS.slice(0, -1).map(q => q.kind);
  expect(pickQuestion({ asked, random: first }).kind).toBe(QUESTIONS[QUESTIONS.length - 1].kind);

  const secretOnly = QUESTIONS.filter(q => q.kind !== 'a secret').map(q => q.kind);
  const question = pickQuestion({ asked: secretOnly, characters: [{ name: 'Mira' }], random: first });
  expect(question.text).toBe('Mira is keeping a secret. What is it?');
  expect(question.placeholder).toBeTruthy();

  // Once everything has been asked it starts over instead of running dry
  expect(pickQuestion({ asked: QUESTIONS.map(q => q.kind), random: first }).kind).toBe(QUESTIONS[0].kind);
});
