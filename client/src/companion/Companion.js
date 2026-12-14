// Vesper, the companion who keeps you company while the storyteller writes.
//
// Talking to Vesper does two things:
//   - answers to Vesper's questions become "threads" (onThread) that the next story request
//     carries to the storyteller, so the reader's own details show up in the scene
//   - questions *to* Vesper (ending in "?") just get a reply and are not woven in
// Replies are instant and local (vesper.js). If "Vesper dreams aloud" is on, the AI is also
// asked to answer in Vesper's voice via /api/narrator; that costs one request from the free quota.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  GREETINGS, WAITING_GREETINGS, READY_LINES, MUSINGS, pickQuestion, replyTo, isQuestionForVesper, pick
} from './vesper';

const MAX_LINES = 4;
const MUSING_EVERY_MS = 12000;

function Companion({
  variant = 'inline', waiting = true, ready = false, characters = [], premise = '', recent = '',
  queued = 0, onThread, onEngage, aloud = false, onToggleAloud, model
}) {
  const [lines, setLines] = useState(() => [{ id: 0, from: 'vesper', text: pick(variant === 'between' ? GREETINGS : WAITING_GREETINGS) }]);
  const [question, setQuestion] = useState(() => pickQuestion({ characters }));
  const [asked, setAsked] = useState(() => [question.kind]);
  const [answer, setAnswer] = useState('');
  const nextId = useRef(1);
  const musings = useRef(0);
  const inputRef = useRef(null);

  const say = useCallback((from, text, extra = {}) => {
    const id = nextId.current++;
    setLines(current => [...current, { id, from, text, ...extra }].slice(-MAX_LINES));
    return id;
  }, []);

  const newQuestion = () => {
    const next = pickQuestion({ asked, characters });
    setQuestion(next);
    setAsked(current => [...current, next.kind]);
  };

  // Idle musings keep the space alive while you wait, but stop once you start typing
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(() => {
      if (musings.current >= 2 || inputRef.current?.value) return;
      musings.current += 1;
      say('vesper', pick(MUSINGS));
    }, MUSING_EVERY_MS);
    return () => clearInterval(timer);
  }, [waiting, say]);

  useEffect(() => {
    if (ready) say('vesper', pick(READY_LINES));
  }, [ready, say]);

  const dreamAloud = async (message, askedQuestion) => {
    const pendingId = say('vesper', '\u2026', { pending: true });
    try {
      const { data } = await axios.post('/api/narrator', {
        message,
        question: askedQuestion,
        premise,
        recent: recent.slice(-600),
        characters,
        settings: model ? { model } : undefined
      });
      setLines(current => current.map(line => (line.id === pendingId ? { ...line, text: data.reply, pending: false, ai: true } : line)));
    } catch {
      // The free tier is busy or offline: Vesper's instant reply already answered, so just drop the dots
      setLines(current => current.filter(line => line.id !== pendingId));
    }
  };

  const submit = (event) => {
    event.preventDefault();
    const text = answer.trim();
    if (!text) return;
    onEngage?.();
    say('you', text);
    setAnswer('');
    if (isQuestionForVesper(text)) {
      say('vesper', replyTo(text));
      if (aloud) dreamAloud(text, null);
      return;
    }
    onThread?.({ kind: question.kind, question: question.text, answer: text.slice(0, 200) });
    say('vesper', replyTo(text));
    if (aloud) dreamAloud(text, question.text);
    newQuestion();
  };

  const status = ready
    ? 'Your scene is ready.'
    : waiting
      ? (variant === 'between' ? 'The storyteller is writing your first scene.' : 'The storyteller is writing what happens next...')
      : null;

  return (
    <section className={`companion companion--${variant}`} aria-label="Vesper, your companion">
      <header className="companion__head">
        <span className={`companion__sigil${waiting ? ' is-dreaming' : ''}`} aria-hidden="true" />
        <div>
          <p className="companion__name">Vesper</p>
          {status && <p className="companion__status" role="status">{status}</p>}
        </div>
      </header>

      <ol className="companion__lines" aria-live="polite">
        {lines.map(line => (
          <li key={line.id} className={`companion__line companion__line--${line.from}${line.pending ? ' is-pending' : ''}`}>
            {line.from === 'you' && <span className="visually-hidden">You: </span>}
            {line.text}
          </li>
        ))}
      </ol>

      <form className="companion__ask" onSubmit={submit}>
        <label htmlFor={`vesper-${variant}`} className="companion__question">{question.text}</label>
        <div className="companion__row">
          <input
            id={`vesper-${variant}`}
            ref={inputRef}
            type="text"
            maxLength={200}
            autoComplete="off"
            value={answer}
            onChange={e => { setAnswer(e.target.value); onEngage?.(); }}
            placeholder={question.placeholder}
            aria-describedby={`vesper-${variant}-tip`}
          />
          <button type="submit" className="companion__send" disabled={!answer.trim()}>Weave it in</button>
        </div>
        <p id={`vesper-${variant}-tip`} className="companion__tip">Or ask Vesper anything: end it with a question mark.</p>
        <div className="companion__foot">
          <button type="button" className="companion__skip" onClick={newQuestion}>Ask me something else</button>
          {queued > 0 && <span className="companion__queued">{queued} {queued === 1 ? 'thread' : 'threads'} waiting for the next scene</span>}
          {onToggleAloud && (
            <label className="companion__aloud">
              <input type="checkbox" checked={aloud} onChange={e => onToggleAloud(e.target.checked)} />
              <span>Vesper dreams aloud (AI replies, uses free quota)</span>
            </label>
          )}
        </div>
      </form>
    </section>
  );
}

export default Companion;
