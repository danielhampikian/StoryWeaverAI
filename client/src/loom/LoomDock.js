// The Loom dock: ten threads of light you strum, plus a tiny loop station.
// The pad is see-through, so you play directly on top of the moving fluid.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDream, useDreamState, usePlaySurface } from '../dream/DreamContext';
import { SCALES, SCALE_IDS, THREADS, describeLoopMood } from './loom';

// Home-row keys play the threads when the pad has focus: a s d f g h j k l ;
const KEYS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';'];

const LOOP_LABEL = {
  idle: 'Record a loop',
  armed: 'Listening: play to begin',
  recording: 'Recording',
  playing: 'Layer more'
};

function LoopProgress() {
  const controller = useDream();
  const barRef = useRef(null);
  useEffect(() => {
    let frame;
    const draw = () => {
      if (barRef.current) barRef.current.style.transform = `scaleX(${controller.loopProgress()})`;
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [controller]);
  return <span className="loom__progress" aria-hidden="true"><span ref={barRef} /></span>;
}

function LoomDock({ collapsed, onToggleCollapsed }) {
  const controller = useDream();
  const state = useDreamState();
  const surface = usePlaySurface({ mode: 'pad' });
  const [lit, setLit] = useState(null);
  const [more, setMore] = useState(false);
  const dockRef = useRef(null);

  // The dock floats over the page, so tell the page how much room to leave at the bottom
  // (--loom-space). Pages pad themselves with it, and nothing ends up hidden under the Loom.
  useLayoutEffect(() => {
    const node = dockRef.current;
    const root = document.documentElement;
    if (!node) return undefined;
    const publish = () => root.style.setProperty('--loom-space', `${Math.ceil(node.getBoundingClientRect().height + 12)}px`);
    publish();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null;
    observer?.observe(node);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--loom-space');
    };
  }, [collapsed]);

  useEffect(() => {
    if (state.lastThread === null) return undefined;
    setLit({ thread: state.lastThread, id: state.plucks });
    const timer = setTimeout(() => setLit(null), 420);
    return () => clearTimeout(timer);
  }, [state.plucks, state.lastThread]);

  const onKeyDown = (event) => {
    const index = KEYS.indexOf(event.key.toLowerCase());
    if (index === -1 || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    controller.wake();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (index + 0.5) / THREADS;
    controller.play({
      x,
      y: 0.4,
      fieldX: (rect.left + x * rect.width) / (window.innerWidth || 1),
      fieldY: (rect.top + rect.height * 0.4) / (window.innerHeight || 1)
    });
  };

  const mood = state.notes ? describeLoopMood(controller.recorder.events, state.scale, controller.recorder.beats) : null;

  if (collapsed) {
    return (
      <button type="button" className="loom-tab" onClick={onToggleCollapsed} aria-expanded="false" ref={dockRef}>
        <span className="loom-tab__glyph" aria-hidden="true" />The Loom{state.loop === 'playing' ? ' (looping)' : ''}
      </button>
    );
  }

  return (
    <section className={`loom${more ? ' is-more' : ''}`} aria-label="The Loom, a dream instrument" ref={dockRef}>
      <div
        className="loom__pad"
        role="group"
        tabIndex={0}
        aria-label="Loom threads. Drag across them, or press the keys A to semicolon, to play notes."
        onKeyDown={onKeyDown}
        {...surface}
      >
        {Array.from({ length: THREADS }, (_, i) => (
          <span
            key={i}
            className={`loom__thread${lit && lit.thread === i ? ' is-lit' : ''}`}
            style={{ '--t': i / (THREADS - 1) }}
            aria-hidden="true"
          >
            <span className="loom__key">{KEYS[i]}</span>
          </span>
        ))}
        {state.played === 0 && <span className="loom__hint" aria-hidden="true">draw across the threads</span>}
      </div>

      <div className="loom__controls">
        <button type="button" className="loom__toggle" onClick={onToggleCollapsed} aria-expanded="true">Hide</button>
        {state.audio === 'asleep' && (
          <button type="button" className="loom__wake" onClick={() => controller.wake()}>Wake the sound</button>
        )}
        {state.audio === 'unsupported' && <span className="loom__note">Silent here (no Web Audio), but it still stirs the water.</span>}

        <button
          type="button"
          className={`loom__rec loom__rec--${state.loop}`}
          onClick={() => { controller.wake(); controller.toggleRecord(); }}
          aria-pressed={state.loop === 'armed' || state.loop === 'recording'}
        >
          <span className="loom__rec-dot" aria-hidden="true" />
          {LOOP_LABEL[state.loop]}
        </button>
        {state.notes > 0 && <LoopProgress />}
        <button type="button" className="loom__small" onClick={() => controller.clearLoop()} disabled={!state.notes}>Clear loop</button>
        <button type="button" className="loom__more" onClick={() => setMore(value => !value)} aria-expanded={more}>
          {more ? 'Less' : 'More'}
        </button>

        <label className="loom__field loom__extra">
          <span>Scale</span>
          <select value={state.scale} onChange={e => controller.setScale(e.target.value)}>
            {SCALE_IDS.map(id => <option key={id} value={id}>{SCALES[id].label}</option>)}
          </select>
        </label>

        <button type="button" className="loom__small loom__extra" onClick={() => controller.setMuted(!state.muted)} aria-pressed={state.muted}>
          {state.muted ? 'Unmute' : 'Mute'}
        </button>
        <label className="loom__field loom__field--volume loom__extra">
          <span>Volume</span>
          <input type="range" min="0" max="1" step="0.05" value={state.volume} onChange={e => controller.setVolume(Number(e.target.value))} />
        </label>

        {state.notes > 0 && (
          <label className="loom__score loom__extra">
            <input type="checkbox" checked={state.scoreStory} onChange={e => controller.setScoreStory(e.target.checked)} />
            <span>Let the loop score the story{mood ? <em> ({mood})</em> : null}</span>
          </label>
        )}
      </div>
    </section>
  );
}

export default LoomDock;
