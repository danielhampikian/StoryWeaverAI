import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import LoomDock from './LoomDock';
import { DreamController } from './dreamController';
import { DreamContext } from '../dream/DreamContext';
import { FlowField } from '../dream/flowField';
import { LoopRecorder, SCALES } from './loom';

const setup = (props = {}) => {
  const engine = {
    supported: true, now: 0, start: jest.fn(async () => true), setVolume: jest.fn(), setMuted: jest.fn(),
    pluck: jest.fn(), setDrone: jest.fn(), level: () => 0
  };
  const controller = new DreamController({
    field: new FlowField({ now: () => 1, random: () => 0.5 }), engine, recorder: new LoopRecorder(), now: () => 1, later: fn => fn()
  });
  const onToggleCollapsed = jest.fn();
  render(
    <DreamContext.Provider value={controller}>
      <LoomDock collapsed={false} onToggleCollapsed={onToggleCollapsed} {...props} />
    </DreamContext.Provider>
  );
  return { controller, engine, onToggleCollapsed };
};

test('home-row keys play the threads and wake the sound', async () => {
  const { engine } = setup();
  const pad = screen.getByRole('group', { name: /Loom threads/ });
  await act(async () => { fireEvent.keyDown(pad, { key: 'a' }); });
  await act(async () => { fireEvent.keyDown(pad, { key: ';' }); });
  fireEvent.keyDown(pad, { key: 'z' }); // not a thread
  expect(engine.start).toHaveBeenCalled();
  expect(engine.pluck).toHaveBeenCalledTimes(2);
  expect(engine.pluck.mock.calls[1][0].midi).toBeGreaterThan(engine.pluck.mock.calls[0][0].midi);
  expect(screen.queryByRole('button', { name: 'Wake the sound' })).not.toBeInTheDocument();
});

test('records a loop, offers to score the story with it, and clears it', async () => {
  const { controller } = setup();
  expect(screen.getByRole('button', { name: 'Clear loop' })).toBeDisabled();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record a loop' })); });
  expect(screen.getByRole('button', { name: /Listening/ })).toHaveAttribute('aria-pressed', 'true');
  await act(async () => { fireEvent.keyDown(screen.getByRole('group'), { key: 'd' }); });
  expect(screen.getByRole('button', { name: /Recording/ })).toBeInTheDocument();
  const score = screen.getByRole('checkbox', { name: /score the story/ });
  expect(score).toBeChecked();
  fireEvent.click(score);
  expect(controller.storyMusic()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Clear loop' }));
  expect(screen.getByRole('button', { name: 'Record a loop' })).toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});

test('scale, mute, volume and hide reach the controller', () => {
  const { controller, engine, onToggleCollapsed } = setup();
  fireEvent.change(screen.getByLabelText('Scale'), { target: { value: 'dusk' } });
  expect(controller.getState().scale).toBe('dusk');
  expect(screen.getByRole('option', { name: SCALES.dusk.label }).selected).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Mute' }));
  expect(engine.setMuted).toHaveBeenCalledWith(true);
  expect(screen.getByRole('button', { name: 'Unmute' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.change(screen.getByLabelText('Volume'), { target: { value: '0.25' } });
  expect(engine.setVolume).toHaveBeenCalledWith(0.25);
  fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
  expect(onToggleCollapsed).toHaveBeenCalled();
});

test('collapses to a small tab', () => {
  setup({ collapsed: true });
  expect(screen.getByRole('button', { name: 'The Loom' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('group')).not.toBeInTheDocument();
});

test('reserves page space for itself and folds extras behind More', () => {
  const rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 100 });
  setup();
  expect(document.documentElement.style.getPropertyValue('--loom-space')).toBe('112px');
  const more = screen.getByRole('button', { name: 'More' });
  expect(more).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(more);
  expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('region', { name: /The Loom/ })).toHaveClass('is-more');
  rect.mockRestore();
});
