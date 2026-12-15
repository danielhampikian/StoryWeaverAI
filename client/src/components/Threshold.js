// src/components/Threshold.js
// The setup screen: a grey wall of borrowed narrative with a doorway the reader steps through.
import React, { useRef } from 'react';
import DreamField from '../dream/DreamField';
import { useDream } from '../dream/DreamContext';
import { describeBookmark } from '../keep/bookmark';

const BORROWED = [
  'be realistic', 'that is just how it is', 'people like you', 'stay in your lane', 'everyone knows',
  'it has always been this way', 'follow the script', 'you should want', 'maybe someday', 'they said',
  'not for you', 'play it safe', 'the way things are', 'wait your turn', 'know your place', 'as you were told'
];

const wallLines = Array.from({ length: 48 }, (_, row) =>
  Array.from({ length: 10 }, (_, i) => BORROWED[(row * 3 + i * 5) % BORROWED.length]).join(' \u00b7 '));

const SLIDERS = [
  { key: 'numCharacters', label: 'Companions', min: 1, max: 6, low: 'alone-ish', high: 'a crowd' },
  { key: 'creativityLevel', label: 'Strangeness', min: 1, max: 10, low: 'grounded', high: 'impossible' },
  { key: 'emotionalVariance', label: 'Emotional weather', min: 1, max: 10, low: 'still', high: 'storm' }
];

function Threshold({
  setup, onChange, onStart, isLoading, error, config, configError, onToggleSettings, settingsOpen, reducedMotion,
  covered = false, opening, onInstant, bookmark, onResume, onEraseBookmark, offline = false, staticEdition = false
}) {
  const doorRef = useRef(null);
  const premiseRef = useRef(null);
  const controller = useDream();

  // The other side is already moving: your cursor stirs the water through the doorway
  const stir = (event) => {
    if (event.pointerType !== 'mouse' || !controller) return;
    controller.stir(event.clientX / (window.innerWidth || 1), event.clientY / (window.innerHeight || 1));
  };

  const update = (key, value) => onChange({ ...setup, [key]: value });

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isLoading) return;
    const rect = doorRef.current?.getBoundingClientRect();
    onStart(rect && rect.width ? rect : null);
  };

  // The free storytellers get a plain-language line; a real model shows its id for prompt tinkerers
  const free = !config || ['mock', 'local'].includes(config.provider);
  let storyteller = null;
  if (staticEdition) {
    storyteller = <>Free web edition: the built-in storyteller plays entirely in your browser. No account, nothing uploaded.</>;
  } else if (offline) {
    storyteller = <>The story server is out of reach, so the built-in storyteller is writing for you, free, on this device.</>;
  } else if (config && free) {
    storyteller = <>Storyteller: <strong>the built-in free storyteller</strong> (no account, no AI key needed)</>;
  } else if (config) {
    storyteller = <>Storyteller: <strong>{config.provider}{config.model ? ` \u00b7 ${config.model}` : ''}</strong></>;
  }

  const writeOwn = (event) => {
    event.preventDefault();
    doorRef.current?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    premiseRef.current?.focus({ preventScroll: true });
  };

  const saved = bookmark?.status === 'ok' ? describeBookmark(bookmark.bookmark) : null;

  // While the Between screen covers the door, keep keyboard and screen readers out of it
  const coveredProps = covered ? { 'aria-hidden': true, inert: '' } : {};

  return (
    <main className="threshold" {...coveredProps}>
      <div className="wall" aria-hidden="true">
        {wallLines.map((line, i) => <p key={i}>{line}</p>)}
      </div>

      <header className="threshold__bar">
        <span className="wordmark"><span className="arch-glyph" aria-hidden="true" />StoryWeaver</span>
        <button type="button" className="link-button" onClick={onToggleSettings} aria-expanded={settingsOpen} aria-controls="prompt-settings">
          Prompt settings
        </button>
      </header>

      <section className="threshold__outside">
        <h1 className="threshold__headline">Stop living inside someone else&rsquo;s story.</h1>
        <p className="threshold__lede">
          Everything out here was written for you. Step through the door, choose who comes with you,
          and decide what happens next, one turn at a time.
        </p>

        {saved && (
          <section className="resume" data-journey="resume" aria-labelledby="resume-title">
            <p className="resume__kicker">Kept on this device</p>
            <h2 id="resume-title" className="resume__title">{saved.title}</h2>
            <p className="resume__meta">
              {saved.passages === 1 ? '1 passage' : `${saved.passages} passages`}{saved.saved ? ` \u00b7 saved ${saved.saved}` : ''}
            </p>
            <div className="resume__actions">
              <button type="button" className="instant-button" onClick={onResume}>Pick up where you left off</button>
              <button type="button" className="text-button text-button--light" onClick={onEraseBookmark}>Erase it</button>
            </div>
          </section>
        )}
        {bookmark?.status === 'corrupt' && (
          <p className="notice">
            A story kept on this device could not be read.{' '}
            <button type="button" className="text-button text-button--light" onClick={onEraseBookmark}>Erase it</button>
          </p>
        )}

        {opening && onInstant && (
          <section className="instant" aria-labelledby="instant-title">
            <p className="instant__kicker">{saved ? 'Or a new dilemma' : 'Tonight\u2019s dilemma'}</p>
            <h2 id="instant-title" className="instant__title">{opening.title}</h2>
            <p className="instant__hook">{opening.hook}</p>
            <button type="button" className="instant-button" data-journey="instant" onClick={onInstant} disabled={isLoading}>
              Begin a dream now
            </button>
            <a className="instant__own" href="#door-title" onClick={writeOwn}>or write your own beginning</a>
          </section>
        )}

        {storyteller && <p className="threshold__teller">{storyteller}</p>}
        {config?.configError && <p className="notice" role="alert">{config.configError}</p>}
        {configError && <p className="notice" role="alert">{configError}</p>}
      </section>

      <form className="door" ref={doorRef} onSubmit={handleSubmit} onPointerMove={stir} aria-labelledby="door-title">
        {controller && <DreamField field={controller.field} className="door__field" reducedMotion={reducedMotion} />}
        <div className="door__inner">
          <h2 id="door-title" className="door__title">Write your own.</h2>

          <label className="field field--premise">
            <span className="field__label">Where does it begin?</span>
            <textarea
              ref={premiseRef}
              rows={3}
              maxLength={500}
              value={setup.premise}
              onChange={e => update('premise', e.target.value)}
              placeholder="A lighthouse keeper hears singing from under the sea..."
            />
            <span className="field__hint">A premise, a genre, a feeling. Leave it blank to be surprised.</span>
          </label>

          {SLIDERS.map(slider => (
            <label className="field field--range" key={slider.key}>
              <span className="field__label">
                {slider.label}
                <output className="field__value">{setup[slider.key]}</output>
              </span>
              <input
                type="range"
                min={slider.min}
                max={slider.max}
                value={setup[slider.key]}
                onChange={e => update(slider.key, Number(e.target.value))}
              />
              <span className="field__ends" aria-hidden="true"><span>{slider.low}</span><span>{slider.high}</span></span>
            </label>
          ))}

          {error && <p className="door__error" role="alert">{error}</p>}

          <button type="submit" className="cross-button" disabled={isLoading}>
            {isLoading ? 'Opening...' : 'Cross the threshold'}
          </button>
        </div>
      </form>
    </main>
  );
}

export default Threshold;
