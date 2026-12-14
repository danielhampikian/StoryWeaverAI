// The roster: everyone in the story, drawn as little portraits, and the controls to change them.
//
// Vesper (the narrator companion) comes first, then the story's cast. Selecting a portrait opens
// its card, where the reader can respin its look, write it out (or keep it), call back someone
// who left, or change Vesper's guise. "Summon" asks the server for new companions of a chosen
// variety (free, no AI call), and the style switch redraws every portrait in another art style.
// Cast changes are pending until the next scene, which writes the entrances and exits.
import React, { useEffect, useId, useRef, useState } from 'react';
import Portrait, { vesperCharacter } from './Portrait';
import { AVATAR_STYLES } from './avatar';
import { describe } from './cast';

const VESPER_ID = 'vesper';
const DEFAULT_GUISES = ['moth', 'owl', 'fox', 'lantern'];
const GUISE_LABELS = { moth: 'Moth', owl: 'Owl', fox: 'Fox', lantern: 'Lantern spirit' };
const VARIETY_LABELS = { any: 'Surprise me', different: 'Unlike the current cast' };
const titleCase = (text = '') => text.charAt(0).toUpperCase() + text.slice(1);

const STATUS_NOTES = {
  arriving: 'Arrives in the next scene',
  leaving: 'Leaves in the next scene',
  departed: 'Written out'
};

function MemberCard({ member, onRespin, onDismiss, onKeep, onRecall, onClose }) {
  const note = STATUS_NOTES[member.status];
  return (
    <>
      <div className="card__who">
        <p className="card__name">{member.name}</p>
        <p className="card__desc">{titleCase(describe(member))}{member.origin === 'story' ? ', met in the story' : ''}</p>
        {note && <p className={`card__note card__note--${member.status}`}>{note}</p>}
      </div>
      <div className="card__actions">
        {member.status !== 'departed' && (
          <button type="button" className="chip-button" onClick={() => onRespin(member.id)}>New look</button>
        )}
        {member.status === 'active' && (
          <button type="button" className="chip-button chip-button--warn" onClick={() => { onDismiss(member.id); onClose(); }}>Write out</button>
        )}
        {member.status === 'arriving' && (
          <button type="button" className="chip-button chip-button--warn" onClick={() => { onDismiss(member.id); onClose(); }}>Cancel arrival</button>
        )}
        {member.status === 'leaving' && (
          <button type="button" className="chip-button" onClick={() => onKeep(member.id)}>Keep in story</button>
        )}
        {member.status === 'departed' && (
          <button type="button" className="chip-button" onClick={() => onRecall(member.id)}>Call back</button>
        )}
      </div>
    </>
  );
}

function VesperCard({ vesper, guises, onVesper }) {
  return (
    <>
      <div className="card__who">
        <p className="card__name">Vesper</p>
        <p className="card__desc">Your narrator and companion in the dream</p>
        {vesper.resting && <p className="card__note card__note--leaving">Resting: no chat while scenes are written</p>}
      </div>
      <fieldset className="guises">
        <legend>Guise</legend>
        {guises.map(guise => (
          <label key={guise} className={`guise${vesper.guise === guise ? ' is-on' : ''}`}>
            <input type="radio" name="vesper-guise" value={guise} checked={vesper.guise === guise} onChange={() => onVesper({ guise, spin: 0 })} />
            <span>{GUISE_LABELS[guise] || titleCase(guise)}</span>
          </label>
        ))}
      </fieldset>
      <div className="card__actions">
        <button type="button" className="chip-button" onClick={() => onVesper({ spin: vesper.spin + 1 })}>New look</button>
        <button type="button" className="chip-button" onClick={() => onVesper({ resting: !vesper.resting })}>
          {vesper.resting ? 'Wake Vesper' : 'Let Vesper rest'}
        </button>
      </div>
    </>
  );
}

function SummonCard({ varieties, onSummon, summoning, summonError }) {
  const [count, setCount] = useState(1);
  const [variety, setVariety] = useState('any');
  const id = useId();
  const submit = (event) => {
    event.preventDefault();
    onSummon({ count, variety });
  };
  return (
    <form className="summon" onSubmit={submit}>
      <p className="card__name">Summon companions</p>
      <div className="summon__fields">
        <label htmlFor={`${id}-count`}>How many</label>
        <select id={`${id}-count`} value={count} onChange={e => setCount(Number(e.target.value))}>
          {[1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
        <label htmlFor={`${id}-variety`}>Variety</label>
        <select id={`${id}-variety`} value={variety} onChange={e => setVariety(e.target.value)}>
          {varieties.map(v => <option key={v} value={v}>{VARIETY_LABELS[v] || titleCase(v)}</option>)}
        </select>
      </div>
      <button type="submit" className="chip-button chip-button--strong" disabled={summoning}>
        {summoning ? 'Summoning...' : 'Summon'}
      </button>
      {summonError && <p className="card__error" role="alert">{summonError}</p>}
    </form>
  );
}

function Roster({
  cast, vesper, guises: guiseOptions, varieties = ['any', 'different'],
  avatarStyle, onStyle, mood, onRespin, onDismiss, onKeep, onRecall, onSummon, summoning = false,
  summonError = '', onVesper
}) {
  // /api/config sends guises as { moth: 'a pale moth...', ... }; an array of names works too
  const guises = Array.isArray(guiseOptions) ? guiseOptions
    : guiseOptions && typeof guiseOptions === 'object' ? Object.keys(guiseOptions)
      : DEFAULT_GUISES;
  const [open, setOpen] = useState(null); // a member id, VESPER_ID, 'summon', or null
  const cardRef = useRef(null);
  const panelId = useId();

  // The selected member can disappear (an arrival cancelled); close its card if so
  useEffect(() => {
    if (open && open !== VESPER_ID && open !== 'summon' && !cast.some(m => m.id === open)) setOpen(null);
  }, [cast, open]);

  const toggle = (id) => setOpen(current => (current === id ? null : id));
  const selected = cast.find(m => m.id === open);
  const pending = cast.some(m => m.status === 'arriving' || m.status === 'leaving');

  // Escape closes the open card and hands focus back to the portrait that opened it,
  // so keyboard readers never lose their place in the strip.
  const sectionRef = useRef(null);
  const onKeyDown = (event) => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    sectionRef.current?.querySelector('.tile__button[aria-expanded="true"]')?.focus();
    setOpen(null);
  };

  const tile = ({ id, character, spin, status = 'active', label, extraClass = '' }) => (
    <li key={id} className={`tile tile--${status} ${extraClass}`.trim()}>
      <button
        type="button"
        className={`tile__button${open === id ? ' is-open' : ''}`}
        aria-expanded={open === id}
        aria-controls={panelId}
        aria-label={`${character.name}, ${label}`}
        onClick={() => toggle(id)}
      >
        <Portrait character={character} spin={spin} style={avatarStyle} mood={mood} size={52} alt="" />
        <span className="tile__name" aria-hidden="true">{character.name}</span>
      </button>
    </li>
  );

  return (
    <section className="roster" aria-label="Cast and companions" ref={sectionRef} onKeyDown={onKeyDown}>
      <ul className="roster__strip">
        {tile({
          id: VESPER_ID,
          character: vesperCharacter(vesper.guise),
          spin: vesper.spin,
          status: vesper.resting ? 'resting' : 'active',
          label: vesper.resting ? 'your narrator, resting' : 'your narrator',
          extraClass: 'tile--vesper'
        })}
        {cast.map(member => tile({
          id: member.id,
          character: member,
          spin: member.spin,
          status: member.status,
          label: [describe(member), STATUS_NOTES[member.status]].filter(Boolean).join(', ').toLowerCase()
        }))}
        <li className="tile tile--add">
          <button
            type="button"
            className={`tile__button tile__button--add${open === 'summon' ? ' is-open' : ''}`}
            aria-expanded={open === 'summon'}
            aria-controls={panelId}
            onClick={() => toggle('summon')}
          >
            <span className="tile__plus" aria-hidden="true">+</span>
            <span className="tile__name">Summon</span>
          </button>
        </li>
      </ul>

      <div id={panelId} className="roster__card" ref={cardRef} hidden={!open}>
        {open === VESPER_ID && <VesperCard vesper={vesper} guises={guises} onVesper={onVesper} />}
        {open === 'summon' && (
          <SummonCard varieties={varieties} onSummon={onSummon} summoning={summoning} summonError={summonError} />
        )}
        {selected && (
          <MemberCard
            member={selected}
            onRespin={onRespin}
            onDismiss={onDismiss}
            onKeep={onKeep}
            onRecall={onRecall}
            onClose={() => setOpen(null)}
          />
        )}
        {open && (
          <button type="button" className="card__close" onClick={() => setOpen(null)} aria-label="Close card">&times;</button>
        )}
      </div>

      <div className="roster__foot">
        <fieldset className="styles">
          <legend>Portrait style</legend>
          {AVATAR_STYLES.map(s => (
            <label key={s.id} className={`style-pill${avatarStyle === s.id ? ' is-on' : ''}`} title={s.hint}>
              <input type="radio" name="avatar-style" value={s.id} checked={avatarStyle === s.id} onChange={() => onStyle(s.id)} />
              <span>{s.label}</span>
            </label>
          ))}
        </fieldset>
        {pending && <p className="roster__pending" role="status">Cast changes take effect in the next scene.</p>}
      </div>
    </section>
  );
}

export default Roster;
