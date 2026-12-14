// React glue for the dream: one DreamController shared through context, plus a hook that turns
// any element into something you can play (the Loom pad, the open background, the Between screen).
import { createContext, useContext, useRef, useSyncExternalStore } from 'react';
import { threadAt } from '../loom/loom';

export const DreamContext = createContext(null);

export const useDream = () => useContext(DreamContext);

export const useDreamState = () => {
  const controller = useDream();
  return useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
};

// mode 'field': the element is open background; only presses on the element itself (not on
//               its text or buttons) play notes, and positions are screen fractions.
// mode 'pad':   the element is an instrument surface; positions are fractions of the element,
//               and the ripples land in the fluid right under your finger.
export const usePlaySurface = ({ mode = 'field', enabled = true } = {}) => {
  const controller = useDream();
  const pressed = useRef(null);

  const locate = (event) => {
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const fieldX = event.clientX / vw;
    const fieldY = event.clientY / vh;
    if (mode === 'pad') {
      const rect = event.currentTarget.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) / (rect.width || 1),
        y: (event.clientY - rect.top) / (rect.height || 1),
        fieldX,
        fieldY
      };
    }
    return { x: fieldX, y: fieldY, fieldX, fieldY };
  };

  if (!enabled || !controller) return {};

  return {
    onPointerDown(event) {
      if (mode === 'field' && event.target !== event.currentTarget) return;
      if (event.button !== undefined && event.button !== 0) return;
      controller.wake();
      const point = locate(event);
      pressed.current = { pointerId: event.pointerId, thread: threadAt(point.x) };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      controller.play(point);
    },
    onPointerMove(event) {
      const point = locate(event);
      if (pressed.current && pressed.current.pointerId === event.pointerId) {
        // Strumming: a new note each time the finger crosses into another thread
        const thread = threadAt(point.x);
        if (thread !== pressed.current.thread) {
          pressed.current.thread = thread;
          controller.play({ ...point, velocity: 0.65 });
        }
      } else if (event.pointerType === 'mouse' && (mode === 'pad' || event.target === event.currentTarget)) {
        controller.stir(point.fieldX, point.fieldY);
      }
    },
    onPointerUp() {
      pressed.current = null;
    },
    onPointerCancel() {
      pressed.current = null;
    }
  };
};
