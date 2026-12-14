import React from 'react';
import { render } from '@testing-library/react';
import DreamField, { frameUniforms } from './DreamField';
import { FlowField } from './flowField';

const fakeField = () => {
  const field = new FlowField({ now: () => 10, random: () => 0.9 });
  field.addImpulse({ x: 0.5, y: 0.25, strength: 1, radius: 0.1, hue: 0.7, swirl: 1 });
  return field;
};

test('maps screen-space swirls into a smaller window (GL y points up)', () => {
  const field = fakeField();
  // A 200x100 window whose top-left sits at (300, 100) in an 800x400 viewport
  const u = frameUniforms(field, { left: 300, top: 100, width: 200, height: 100 }, { width: 800, height: 400 });
  expect(u.imp[0]).toBeCloseTo(0.5); // x: 400px is the middle of the window
  expect(u.imp[1]).toBeCloseTo(1); // y: 100px is the window's top edge
  expect(u.imp[2]).toBeCloseTo(1); // swirl * strength
  expect(u.imp[3]).toBeCloseTo(0.4); // radius scales with the window height
  expect(u.impB[0]).toBeCloseTo(0.7);
  expect(u.imp[7]).toBe(1); // unused slots stay harmless
  expect(u.impB[5]).toBe(0);
  expect(u.aspect).toBe(2);
  expect(u.emb).toHaveLength(9);
});

test('without any canvas support it renders nothing and leaves the CSS background', () => {
  const { container } = render(<DreamField field={fakeField()} />);
  const canvas = container.querySelector('canvas');
  expect(canvas).toHaveAttribute('aria-hidden', 'true');
  expect(canvas.dataset.mode).toBe('none');
});

describe('2D fallback', () => {
  let ctx;
  beforeEach(() => {
    ctx = {
      canvas: null,
      fillRect: jest.fn(),
      createRadialGradient: jest.fn(() => ({ addColorStop: jest.fn() }))
    };
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function getContext(type) {
      ctx.canvas = this;
      return type === '2d' ? ctx : null;
    });
    jest.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 });
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  test('falls back to soft glows when WebGL is missing', () => {
    const { container, unmount } = render(<DreamField field={fakeField()} />);
    const canvas = container.querySelector('canvas');
    expect(canvas.dataset.mode).toBe('2d');
    expect(canvas.width).toBe(100); // drawn at half resolution
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(ctx.createRadialGradient).toHaveBeenCalled();
    expect(window.requestAnimationFrame).toHaveBeenCalled();
    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
  });

  test('with reduced motion it paints one still frame and never animates', () => {
    const { container } = render(<DreamField field={fakeField()} reducedMotion />);
    expect(container.querySelector('canvas').dataset.mode).toBe('2d-still');
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(window.requestAnimationFrame).not.toHaveBeenCalled();
  });
});
