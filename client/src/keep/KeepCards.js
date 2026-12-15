// The quiet cards under the story that help a reader come back: keep the story on this device,
// put StoryWeaver on the home screen (phones only), and an optional public feedback link.
// They only appear after the reader has seen a consequence of their own choice, never on arrival.
import React from 'react';
import { FEEDBACK_URL } from './install';

export function BookmarkCard({ state, onKeep, onDecline, onErase }) {
  if (state === 'offer') {
    return (
      <section className="keep-card" data-journey="bookmark" aria-labelledby="keep-title">
        <h3 id="keep-title" className="keep-card__title">Keep this story on this device?</h3>
        <p className="keep-card__body">
          It is saved only in this browser, so you can pick up where you left off. Nothing is uploaded.
          Skip this on a shared phone.
        </p>
        <div className="keep-card__actions">
          <button type="button" className="door-button door-button--small" onClick={onKeep}>Keep it here</button>
          <button type="button" className="text-button" onClick={onDecline}>Not now</button>
        </div>
      </section>
    );
  }
  if (state === 'saved') {
    return (
      <p className="keep-status" data-journey="bookmark" role="status">
        <span className="keep-status__dot" aria-hidden="true" /> Saved on this device after every turn.
        <button type="button" className="text-button" onClick={onErase}>Erase it</button>
      </p>
    );
  }
  if (state === 'failed') {
    return (
      <p className="keep-status keep-status--warn" data-journey="bookmark" role="alert">
        This browser would not let StoryWeaver save (private browsing or full storage). Use Copy or Download to keep it.
        <button type="button" className="text-button" onClick={onDecline}>OK</button>
      </p>
    );
  }
  if (state === 'erased') {
    return <p className="keep-status" data-journey="bookmark" role="status">Erased from this device.</p>;
  }
  return null;
}

export function InstallCard({ hint }) {
  if (!hint?.show) return null;
  return (
    <section className="keep-card keep-card--install" data-journey="install" aria-labelledby="install-title">
      <h3 id="install-title" className="keep-card__title">Keep StoryWeaver on your home screen</h3>
      {hint.canPrompt ? (
        <p className="keep-card__body">It opens full screen, like an app. No store, no account.</p>
      ) : (
        <p className="keep-card__body">
          In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. It opens full screen, like an app.
        </p>
      )}
      <div className="keep-card__actions">
        {hint.canPrompt && <button type="button" className="door-button door-button--small" onClick={hint.install}>Add to home screen</button>}
        <button type="button" className="text-button" onClick={hint.dismiss}>No thanks</button>
      </div>
    </section>
  );
}

// A plain link with no parameters: the story, the cast and the reader's moves are never attached
export function FeedbackLink() {
  return (
    <p className="feedback-line" data-journey="feedback">
      Made by one developer with AI.{' '}
      <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">Tell me what worked or didn&rsquo;t</a>
      <span className="feedback-line__note"> (optional, public on GitHub; your story is never sent)</span>
    </p>
  );
}
