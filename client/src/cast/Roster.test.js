import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import Roster from './Roster';
import { castFromSetup, dismiss } from './cast';

const setup = (overrides = {}) => {
  const handlers = {
    onRespin: jest.fn(), onDismiss: jest.fn(), onKeep: jest.fn(), onRecall: jest.fn(),
    onSummon: jest.fn(), onStyle: jest.fn(), onVesper: jest.fn()
  };
  const cast = castFromSetup([
    { name: 'Mara', type: 'human', trait: 'brave' },
    { name: 'Pip', type: 'fox', trait: 'witty' }
  ]);
  const props = {
    cast, vesper: { guise: 'moth', spin: 0, resting: false }, avatarStyle: 'portrait',
    varieties: ['any', 'different', 'robot', 'spirit'], ...handlers, ...overrides
  };
  const utils = render(<Roster {...props} />);
  return { ...utils, props, cast, handlers };
};

test('draws a labelled portrait button for Vesper and each cast member', () => {
  setup();
  const strip = screen.getByRole('region', { name: 'Cast and companions' });
  expect(within(strip).getByRole('button', { name: /Vesper, your narrator/ })).toBeInTheDocument();
  expect(within(strip).getByRole('button', { name: /Mara, brave human/ })).toBeInTheDocument();
  expect(within(strip).getByRole('button', { name: /Pip, witty fox/ })).toBeInTheDocument();
  expect(strip.querySelectorAll('img.portrait')).toHaveLength(3);
  expect(strip.querySelector('img.portrait').getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
});

test('a member card offers a new look and writing them out', () => {
  const { cast, handlers } = setup();
  const mara = screen.getByRole('button', { name: /Mara/ });
  fireEvent.click(mara);
  expect(mara).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'New look' }));
  expect(handlers.onRespin).toHaveBeenCalledWith(cast[0].id);
  fireEvent.click(screen.getByRole('button', { name: 'Write out' }));
  expect(handlers.onDismiss).toHaveBeenCalledWith(cast[0].id);
});

test('Escape closes the open card and returns focus to its portrait', () => {
  setup();
  const mara = screen.getByRole('button', { name: /Mara/ });
  fireEvent.click(mara);
  fireEvent.keyDown(screen.getByRole('button', { name: 'New look' }), { key: 'Escape' });
  expect(mara).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('button', { name: 'New look' })).not.toBeInTheDocument();
  expect(mara).toHaveFocus();
});

test('pending exits can be kept and the reader is told when changes land', () => {
  const base = castFromSetup([{ name: 'Mara', type: 'human', trait: 'brave' }]);
  const { handlers } = setup({ cast: dismiss(base, base[0].id) });
  expect(screen.getByRole('status')).toHaveTextContent('Cast changes take effect in the next scene.');
  fireEvent.click(screen.getByRole('button', { name: /Mara/ }));
  expect(screen.getByText('Leaves in the next scene')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Keep in story' }));
  expect(handlers.onKeep).toHaveBeenCalledWith(base[0].id);
});

test('departed members can be called back', () => {
  const base = castFromSetup([{ name: 'Mara', type: 'human', trait: 'brave' }]);
  const { handlers } = setup({ cast: [{ ...base[0], status: 'departed' }] });
  fireEvent.click(screen.getByRole('button', { name: /Mara/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Call back' }));
  expect(handlers.onRecall).toHaveBeenCalledWith(base[0].id);
});

test('summoning asks for a count and a variety', () => {
  const { handlers } = setup();
  fireEvent.click(screen.getByRole('button', { name: 'Summon' }));
  fireEvent.change(screen.getByLabelText('How many'), { target: { value: '3' } });
  fireEvent.change(screen.getByLabelText('Variety'), { target: { value: 'robot' } });
  expect(screen.getByRole('option', { name: 'Unlike the current cast' })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Summon' })[1]);
  expect(handlers.onSummon).toHaveBeenCalledWith({ count: 3, variety: 'robot' });
});

test('summon errors are announced', () => {
  setup({ summonError: 'Too many requests.' });
  fireEvent.click(screen.getByRole('button', { name: 'Summon' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Too many requests.');
});

test("Vesper's card changes guise, look and rest", () => {
  const { handlers } = setup();
  fireEvent.click(screen.getByRole('button', { name: /Vesper/ }));
  fireEvent.click(screen.getByRole('radio', { name: 'Owl' }));
  expect(handlers.onVesper).toHaveBeenCalledWith({ guise: 'owl', spin: 0 });
  fireEvent.click(screen.getByRole('button', { name: 'New look' }));
  expect(handlers.onVesper).toHaveBeenCalledWith({ spin: 1 });
  fireEvent.click(screen.getByRole('button', { name: 'Let Vesper rest' }));
  expect(handlers.onVesper).toHaveBeenCalledWith({ resting: true });
});

test("Vesper's guises can come from the server config's description map", () => {
  setup({ guises: { heron: 'a tall heron', moth: 'a pale moth' } });
  fireEvent.click(screen.getByRole('button', { name: /Vesper/ }));
  expect(screen.getAllByRole('radio', { name: /Heron|Moth/ })).toHaveLength(2);
});

test('switching the portrait style redraws everyone', () => {
  const { handlers, rerender, props } = setup();
  const before = document.querySelector('img.portrait').getAttribute('src');
  fireEvent.click(screen.getByRole('radio', { name: 'Ink' }));
  expect(handlers.onStyle).toHaveBeenCalledWith('ink');
  rerender(<Roster {...props} avatarStyle="ink" />);
  expect(document.querySelector('img.portrait').getAttribute('src')).not.toBe(before);
});

test('the card closes when its member disappears', () => {
  const { props, rerender } = setup();
  fireEvent.click(screen.getByRole('button', { name: /Pip/ }));
  expect(screen.getByText('Pip', { selector: '.card__name' })).toBeInTheDocument();
  rerender(<Roster {...props} cast={props.cast.slice(0, 1)} />);
  expect(screen.queryByText('Pip', { selector: '.card__name' })).not.toBeInTheDocument();
});
