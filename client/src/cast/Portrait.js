// One portrait. The SVG is generated locally (see avatar.js) and memoised, so re-renders are free.
import React, { useMemo } from 'react';
import { avatarDataUri, DEFAULT_STYLE } from './avatar';

export const VESPER_TRAIT = 'mysterious';
// Vesper's guise is drawn like any other character: a moth, an owl, a fox or a lantern spirit
export const vesperCharacter = (guise = 'moth') => ({
  name: 'Vesper',
  type: guise === 'lantern' ? 'lantern spirit' : guise,
  trait: VESPER_TRAIT
});

function Portrait({ character, spin = 0, style = DEFAULT_STYLE, mood, size = 56, alt = '', className = '' }) {
  const { name, type, trait } = character;
  const warmth = mood?.warmth;
  const wildness = mood?.wildness;
  const src = useMemo(
    () => avatarDataUri({ name, type, trait }, { style, spin, mood: { warmth, wildness } }),
    [name, type, trait, style, spin, warmth, wildness]
  );
  return (
    <img
      className={`portrait ${className}`.trim()}
      src={src}
      width={size}
      height={size}
      alt={alt}
      draggable={false}
      decoding="async"
    />
  );
}

export default Portrait;
