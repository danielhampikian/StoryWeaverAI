// Vesper, the companion who keeps you company while the storyteller writes.
//
// Talking to Vesper does two things:
//   - answers to Vesper's questions become "threads" (onThread) that the next story request
//     carries to the storyteller, so the reader's own details show up in the scene
//   - questions *to* Vesper (ending in "?") just get a reply and are not woven in
// Replies are instant and local (vesper.js). If "Vesper dreams aloud" is on, the AI answers in
// Vesper's voice via /api/narrator instead (one request from the free quota), with the local
// reply as the fallback.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  GREETINGS, WAITING_GREETINGS, READY_LINES, MUSINGS, pickQuestion, replyTo, isQuestionForVesper, pick
} from './vesper';
import Portrait, { vesperCharacter } from '../cast/Portrait';

const MAX_LINES = 4;
const MUSING_EVERY_MS = 12000;
const ALOUD_TIMEOUT_MS = 9000;

function Companion({
  variant = 'inline', waiting = true, ready = false, characters = [], premise = '', recent = '',
  queued = 0, onThread, onEngage, aloud = false, onToggleAloud, model,
  vesper = { guise: 'moth', spin: 0 }, onVesper, avatarStyle
}) {
  const [lines, setLines] = useState(() => [{ id: 0, from: 'vesper', text: pick(variant === 'between' ? GREETINGS : WAITING_GREETINGS) }]);
  const [question, setQuestion] = useState(() => pickQuestion({ characters }));
  const [asked, setAsked] = useState(() => [question.kind]);
  const [answer, setAnswer] = useState('');
  const nextId = useRef(1);
  const musings = useRef(0);
  const inputRef = useRef(null);
  const formRef = useRef(null);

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

  // Each reply and new question grows the conversation downward, which pushed Vesper's next
  // question under the Loom dock in play-testing. While the reader is talking (focus is in the
  // form), keep the form in view; html's scroll-padding-bottom reserves room for the dock.
  // Readers who are elsewhere on the page are never yanked around.
  useEffect(() => {
    const form = formRef.current;
    if (!form || !form.contains(document.activeElement)) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    form.scrollIntoView?.({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, [lines, question]);

  // With "dreams aloud" on, Vesper answers once: a thinking indicator that the AI reply replaces.
  // If the free model is busy, offline or slow, the instant local reply (fallback) takes its place,
  // so the reader never sees two answers or dots that never resolve.
  const dreamAloud = async (message, askedQuestion, fallback) => {
    const pendingId = say('vesper', '', { pending: true });
    const settle = (text, extra = {}) => setLines(current => current.map(line => (
      line.id === pendingId ? { ...line, text, pending: false, ...extra } : line
    )));
    try {
      const { data } = await axios.post('/api/narrator', {
        message,
        question: askedQuestion,
        premise,
        recent: recent.slice(-600),
        characters,
        guise: vesper.guise,
        settings: model ? { model } : undefined
      }, { timeout: ALOUD_TIMEOUT_MS });
      settle(data.reply || fallback, { ai: Boolean(data.reply) });
    } catch {
      settle(fallback);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    const text = answer.trim();
    if (!text) return;
    onEngage?.();
    say('you', text);
    setAnswer('');
    const reply = replyTo(text);
    const respond = (askedQuestion) => (aloud ? dreamAloud(text, askedQuestion, reply) : say('vesper', reply));
    if (isQuestionForVesper(text)) {
      respond(null);
      return;
    }
    onThread?.({ kind: question.kind, question: question.text, answer: text.slice(0, 200) });
    respond(question.text);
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
        <span className={`companion__sigil${waiting ? ' is-dreaming' : ''}`} aria-hidden="true">
          <Portrait character={vesperCharacter(vesper.guise)} spin={vesper.spin} style={avatarStyle} size={44} />
        </span>
        <div className="companion__who">
          <p className="companion__name">Vesper</p>
          {status && <p className="companion__status" role="status">{status}</p>}
        </div>
        {onVesper && (
          <div className="companion__tools">
            <button type="button" className="companion__tool" onClick={() => onVesper({ spin: vesper.spin + 1 })}>
              New look<span className="visually-hidden"> for Vesper</span>
            </button>
            <button type="button" className="companion__tool" onClick={() => onVesper({ resting: true })}>
              Rest<span className="visually-hidden"> Vesper</span>
            </button>
          </div>
        )}
      </header>

      <ol className="companion__lines" aria-live="polite">
        {lines.map(line => (
          <li key={line.id} className={`companion__line companion__line--${line.from}${line.pending ? ' is-pending' : ''}`}>
            {line.from === 'you' && <span className="visually-hidden">You: </span>}
            {line.pending ? (
              <>
                <span className="visually-hidden">Vesper is thinking</span>
                <span className="companion__dots" aria-hidden="true"><i /><i /><i /></span>
              </>
            ) : line.text}
          </li>
        ))}
      </ol>

      <form className="companion__ask" onSubmit={submit} ref={formRef}>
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
