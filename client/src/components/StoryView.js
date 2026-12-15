// src/components/StoryView.js
// The far side of the door: a reading sheet that holds the story, your moves, and the next doors.
import React, { useEffect, useRef, useState } from 'react';
import DreamField from '../dream/DreamField';
import { useDream, usePlaySurface } from '../dream/DreamContext';
import Companion from '../companion/Companion';
import Roster from '../cast/Roster';
import { BookmarkCard, InstallCard, FeedbackLink } from '../keep/KeepCards';

// Minimal inline formatting for model output: **bold** and *italic* / _italic_
const renderInline = (text) => text
  .split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_)/g)
  .map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (/^(\*[^*]+\*|_[^_]+_)$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });

const paragraphs = (text) => text
  .split(/\n\s*\n/)
  .map(block => block.replace(/^#+\s*/, '').trim())
  .filter(Boolean);

// "nvidia/nemotron-3-ultra-550b-a55b:free" -> "nemotron-3-ultra-550b-a55b"
const shortModel = (id = '') => id.split('/').pop().replace(/:free$/, '');

// A quiet, human credit line under each passage: who wrote it and how warm the dial was.
// The exact model id stays in the tooltip and in Prompt settings for prompt tinkerers.
const describeTurn = (entry) => {
  if (entry.provider === 'authored') {
    return 'Hand-written \u00b7 appears instantly';
  }
  if (entry.provider === 'local') {
    return 'Written live by the built-in storyteller (free, on this device)';
  }
  if (entry.provider === 'mock') {
    return 'Written live by the free built-in storyteller';
  }
  const parts = [`Written by ${shortModel(entry.model) || 'the storyteller'}${/:free$/.test(entry.model || '') ? ' (free)' : ''}`];
  if (entry.provider) parts.push(`via ${entry.provider}`);
  if (typeof entry.temperature === 'number') parts.push(`temperature ${entry.temperature}`);
  return parts.join(' \u00b7 ');
};

const TurnMeta = ({ entry }) => {
  const skipped = entry.skippedModels || [];
  return (
    <div className="passage__meta">
      <span title={[entry.provider, entry.model].filter(Boolean).join(' \u00b7 ')}>{describeTurn(entry)}</span>
      {skipped.length > 0 && (
        <details className="passage__route">
          <summary>{skipped.length === 1 ? '1 busy model skipped' : `${skipped.length} busy models skipped`}</summary>
          <ul>
            {skipped.map(s => <li key={s.model}>{s.model} <span>({s.status || 'failed'})</span></li>)}
          </ul>
        </details>
      )}
    </div>
  );
};

function StoryView({
  story, isLoading, error, pendingAction, onContinue, onRetry, onDismissError,
  onNewStory, onToggleSettings, settingsOpen, storyText, reducedMotion,
  threads = [], onRemoveThread, companionProps = {}, castOnStage, rosterProps, onRewind, offline = false, keep
}) {
  const people = castOnStage || story.characters;
  const resting = Boolean(companionProps.vesper?.resting);
  const controller = useDream();
  const surface = usePlaySurface({ mode: 'field' });
  const [action, setAction] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const lastPassageRef = useRef(null);
  const pendingRef = useRef(null);
  const titleRef = useRef(null);
  const passageCount = story.entries.filter(e => e.kind === 'passage').length;
  const lastEntry = story.entries[story.entries.length - 1];
  // Choices stay offered after a failed request too, so the reader can take another path
  // instead of only retrying the one that failed.
  const choices = !isLoading && lastEntry?.kind === 'passage' ? lastEntry.choices : [];

  // Keyboard and screen-reader readers land on the story when they arrive...
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (passageCount > 1) {
      const passage = lastPassageRef.current;
      passage?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      // ...and on each new passage, unless they have already moved on to something else
      // (the inline Vesper they were typing in just unmounted, which drops focus to <body>).
      if (!document.activeElement || document.activeElement === document.body) {
        passage?.focus({ preventScroll: true });
      }
    }
  }, [passageCount, reducedMotion]);

  useEffect(() => {
    if (pendingAction && isLoading) {
      pendingRef.current?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
    }
  }, [pendingAction, isLoading, reducedMotion]);

  const submitAction = (event) => {
    event.preventDefault();
    if (!action.trim() || isLoading) return;
    onContinue(action);
    setAction('');
  };

  const copyStory = async () => {
    try {
      await navigator.clipboard.writeText(storyText);
      setCopyStatus('Copied');
    } catch {
      setCopyStatus('Copy failed');
    }
    setTimeout(() => setCopyStatus(''), 2000);
  };

  const downloadStory = () => {
    const url = URL.createObjectURL(new Blob([storyText], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'storyweaver-story.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  let passageIndex = 0;

  return (
    <div className="beyond" {...surface}>
      {controller && <DreamField field={controller.field} className="beyond__field" reducedMotion={reducedMotion} dim={0.35} />}
      <header className="beyond__bar">
        <span className="wordmark wordmark--light"><span className="arch-glyph" aria-hidden="true" />StoryWeaver</span>
        <nav className="beyond__actions" aria-label="Story actions">
          <button type="button" className="bar-button" onClick={onToggleSettings} aria-expanded={settingsOpen} aria-controls="prompt-settings">
            Prompt settings
          </button>
          <button type="button" className="bar-button" onClick={copyStory}>{copyStatus || 'Copy'}</button>
          <button type="button" className="bar-button" onClick={downloadStory}>Download .txt</button>
          <button type="button" className="bar-button bar-button--strong" onClick={onNewStory}>New story</button>
        </nav>
      </header>

      <main className="sheet" aria-labelledby="story-title">
        <header className="sheet__head">
          <h1 id="story-title" className="sheet__title" ref={titleRef} tabIndex={-1}>{story.setup.premise || 'A story of your own'}</h1>
          {rosterProps ? <Roster {...rosterProps} /> : (
            <ul className="cast" aria-label="Cast">
              {people.map(c => (
                <li key={c.name}><strong>{c.name}</strong> {c.trait} {c.type}</li>
              ))}
            </ul>
          )}
        </header>

        <ol className="transcript">
          {story.entries.map((entry, i) => {
            if (entry.kind === 'action') {
              return (
                <li key={i} className={`move${entry.authored ? ' move--authored' : ''}`}>
                  <span className="move__label">{entry.authored ? 'You chose \u00b7 hand-written path' : 'You chose'}</span>
                  <span className="move__text">{entry.text}</span>
                  {onRewind && !isLoading && (
                    <button
                      type="button"
                      className="move__rewind"
                      data-journey="rewind"
                      onClick={() => onRewind(i)}
                      aria-label={`Rewind to before \u201c${entry.text}\u201d and try another path`}
                    >
                      Rewind &middot; try another path
                    </button>
                  )}
                </li>
              );
            }
            passageIndex += 1;
            const isLast = i === story.entries.length - 1;
            return (
              <li key={i} className="passage" ref={isLast ? lastPassageRef : undefined} tabIndex={isLast ? -1 : undefined} aria-label={`Passage ${passageIndex}`}>
                {paragraphs(entry.text).map((para, p) => <p key={p}>{renderInline(para)}</p>)}
                {entry.threads?.length > 0 && (
                  <p className="passage__woven">
                    <span>Woven in:</span> {entry.threads.map(t => t.answer).join(' \u00b7 ')}
                    {entry.music?.mood && <> &middot; <em>scored {entry.music.mood}</em></>}
                  </p>
                )}
                {!entry.threads?.length && entry.music?.mood && (
                  <p className="passage__woven"><span>Scored by your loop:</span> <em>{entry.music.mood}</em></p>
                )}
                <TurnMeta entry={entry} />
              </li>
            );
          })}
          {pendingAction && (
            <li className="move move--pending" ref={pendingRef}>
              <span className="move__label">You chose</span>
              <span className="move__text">{pendingAction}</span>
            </li>
          )}
          {isLoading && (
            <li className="writing">
              <span className="writing__line" aria-hidden="true" />
              {resting ? (
                <div className="writing__quiet">
                  <p role="status">The storyteller is writing what happens next...</p>
                  {companionProps.onVesper && (
                    <button type="button" className="text-button" onClick={() => companionProps.onVesper({ resting: false })}>
                      Wake Vesper
                    </button>
                  )}
                </div>
              ) : (
                <Companion
                  variant="inline"
                  characters={people}
                  premise={story.setup.premise}
                  recent={story.entries.filter(e => e.kind === 'passage').slice(-1)[0]?.text || ''}
                  {...companionProps}
                />
              )}
            </li>
          )}
        </ol>

        {error && (
          <div className="sheet__error" role="alert">
            <p>{error}</p>
            <div className="sheet__error-actions">
              {pendingAction && <button type="button" className="door-button door-button--small" onClick={onRetry} disabled={isLoading}>Try again</button>}
              <button type="button" className="text-button" onClick={onDismissError}>Dismiss</button>
            </div>
          </div>
        )}

        <section className="next" aria-labelledby="next-title">
          <h2 id="next-title" className="next__title">What happens next is yours.</h2>
          {offline && (
            <p className="next__hint" role="status">The story server is out of reach, so the built-in storyteller is writing (free, on this device).</p>
          )}
          {!isLoading && story.opening?.step === 0 && lastEntry?.authored && (
            <p className="next__hint">Pick a door: your first choice is answered instantly. After that, the storyteller writes live.</p>
          )}
          {threads.length > 0 && (
            <div className="threads">
              <p className="threads__label">Vesper will weave these into the next scene:</p>
              <ul className="threads__list" aria-label="Threads for the next scene">
                {threads.map(thread => (
                  <li key={thread.id} className="thread-chip">
                    <span>{thread.answer}</span>
                    {onRemoveThread && (
                      <button type="button" onClick={() => onRemoveThread(thread.id)} aria-label={`Remove thread: ${thread.answer}`}>&times;</button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {choices.length > 0 && (
            <ul className="doors" aria-label="Suggested choices">
              {choices.map((choice, i) => (
                <li key={i}>
                  <button type="button" className="door-button" onClick={() => onContinue(choice)} disabled={isLoading}>
                    {choice}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form className="own-move" onSubmit={submitAction}>
            <label htmlFor="own-move-input" className="own-move__label">
              {choices.length > 0 ? 'Or write your own move' : 'Write your move'}
            </label>
            <div className="own-move__row">
              <textarea
                id="own-move-input"
                rows={2}
                maxLength={500}
                value={action}
                onChange={e => setAction(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) submitAction(e);
                }}
                placeholder="Mara refuses to open the door and lights the lamp instead..."
                disabled={isLoading}
              />
              <button type="submit" className="step-button" disabled={isLoading || !action.trim()}>Step forward</button>
            </div>
          </form>
          {keep && !isLoading && (
            <div className="keep">
              <BookmarkCard state={keep.state} onKeep={keep.onKeep} onDecline={keep.onDecline} onErase={keep.onErase} />
              <InstallCard hint={keep.installHint} />
              {keep.showFeedback && <FeedbackLink />}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default StoryView;
