// src/App.js
// The whole journey: setup at the door -> the Between screen (Vesper + the Loom while the first
// scene is written) -> the story sheet, with the dream field and the Loom alive throughout.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import Threshold from './components/Threshold';
import StoryView from './components/StoryView';
import PromptSettings from './components/PromptSettings';
import Between from './components/Between';
import LoomDock from './loom/LoomDock';
import { DreamController } from './loom/dreamController';
import { DreamContext } from './dream/DreamContext';
import { scaleForSetup } from './loom/loom';
import {
  castFromSetup, castForRequest, applyTurn, summon, dismiss, keep, recall, respin, onStage
} from './cast/cast';
import { DEFAULT_STYLE, AVATAR_STYLES, moodFromSetup } from './cast/avatar';
import './components/StoryStyles.css';
import './components/DreamStyles.css';
import './cast/CastStyles.css';

const DEFAULT_SETUP = { premise: '', numCharacters: 2, creativityLevel: 6, emotionalVariance: 5 };
const OFFLINE_MESSAGE = 'Could not reach the story server. Start it with "npm start" in node-server, then try again.';

const errorMessage = (error) => error.response?.data?.error ||
  (error.response ? `The story server returned an error (${error.response.status}).` : OFFLINE_MESSAGE);

const passageFrom = (data, music) => ({
  kind: 'passage',
  text: data.turn.text,
  choices: data.turn.choices || [],
  provider: data.provider,
  model: data.model,
  temperature: data.temperature,
  skippedModels: data.skippedModels || [],
  threads: data.threads || [],
  music: music || null
});

// Plain-text export. The cast line lists whoever is still in the story (the roster's cast when
// there is one, otherwise the opening characters).
export const storyToText = (story, cast) => {
  const people = cast ? cast.filter(m => m.status !== 'departed' && m.status !== 'arriving') : story.characters;
  const lines = [story.setup.premise ? `StoryWeaver: ${story.setup.premise}` : 'StoryWeaver'];
  lines.push(`Cast: ${people.map(c => `${c.name} (${c.trait} ${c.type})`).join(', ')}`);
  story.entries.forEach(entry => {
    lines.push(entry.kind === 'action' ? `> ${entry.text}` : entry.text);
  });
  return `${lines.join('\n\n')}\n`;
};

const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// Small preferences survive a reload
const stored = (key, fallback) => {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
};
const store = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode: preferences just do not persist
  }
};

function App() {
  const controller = useMemo(() => new DreamController(), []);
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState('');
  const [setup, setSetup] = useState(DEFAULT_SETUP);
  const [settings, setSettings] = useState({ systemPrompt: '', model: '', temperature: '' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [phase, setPhase] = useState('setup'); // setup -> crossing -> story
  const [portalRect, setPortalRect] = useState(null);
  const [story, setStory] = useState(null);
  const [firstScene, setFirstScene] = useState(null); // arrived while the reader was still busy Between
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [lastRequest, setLastRequest] = useState(null);
  const [threads, setThreads] = useState([]); // answers to Vesper waiting for the next request
  const [aloud, setAloud] = useState(() => stored('sw.vesperAloud', false));
  const [loomCollapsed, setLoomCollapsed] = useState(() => stored('sw.loomCollapsed', false));
  // The living cast (see cast/cast.js) and how everyone is drawn
  const [cast, setCast] = useState([]);
  const [summoning, setSummoning] = useState(false);
  const [summonError, setSummonError] = useState('');
  const [avatarStyle, setAvatarStyle] = useState(() => {
    const saved = stored('sw.avatarStyle', DEFAULT_STYLE);
    return AVATAR_STYLES.some(s => s.id === saved) ? saved : DEFAULT_STYLE;
  });
  const [vesper, setVesper] = useState(() => ({ guise: 'moth', spin: 0, resting: false, ...stored('sw.vesper', {}) }));
  const engagedRef = useRef(false);
  const reducedMotion = prefersReducedMotion();

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  // The field's weather follows the story: lively at the door, intense while the AI dreams, calm to read
  useEffect(() => {
    controller.setMood(isLoading ? 'dream' : phase === 'setup' ? 'door' : 'calm');
  }, [controller, isLoading, phase]);

  useEffect(() => {
    axios.get('/api/config')
      .then(({ data }) => {
        setConfig(data);
        setSettings(current => (current.systemPrompt ? current : { ...current, systemPrompt: data.defaultSystemPrompt }));
      })
      .catch(err => setConfigError(errorMessage(err)));
  }, []);

  const requestSettings = () => ({
    systemPrompt: settings.systemPrompt,
    model: settings.model.trim() || undefined,
    temperature: settings.temperature === '' ? undefined : Number(settings.temperature)
  });

  const rememberRequest = (data, sentSettings) => setLastRequest({
    systemPrompt: sentSettings.systemPrompt || config?.defaultSystemPrompt || '',
    userMessage: data.exchange[0].content,
    sentMessages: data.sentMessages
  });

  // Threads and the loop's mood ride along with whichever request goes out next.
  // Threads added while a request is in flight stay queued for the one after.
  const weaving = () => {
    const sent = threads;
    const music = controller.storyMusic();
    const extras = {};
    if (sent.length) extras.threads = sent.map(({ kind, question, answer }) => ({ kind, question, answer }));
    if (music) extras.music = music;
    return { sent, music, extras };
  };
  const forgetSent = (sent) => setThreads(current => current.filter(thread => !sent.includes(thread)));

  const addThread = (thread) => setThreads(current => [...current, { ...thread, id: `${Date.now()}-${current.length}` }].slice(-6));
  const removeThread = (id) => setThreads(current => current.filter(thread => thread.id !== id));

  const startStory = async (rect) => {
    setPortalRect(rect);
    setPhase('crossing');
    setFirstScene(null);
    engagedRef.current = false;
    const playedBefore = controller.getState().played;
    setError('');
    setIsLoading(true);
    controller.setScale(scaleForSetup(setup));
    const sentSettings = requestSettings();
    const { sent, music, extras } = weaving();
    try {
      const { data } = await axios.post('/api/story/start', { setup, settings: sentSettings, ...extras });
      forgetSent(sent);
      const nextStory = { setup: { ...setup }, characters: data.characters, history: data.exchange, entries: [passageFrom(data, music)] };
      // The opening cast, plus anyone the storyteller introduced in the first scene
      setCast(applyTurn(castFromSetup(data.characters), { newCharacters: data.newCharacters }));
      setSummonError('');
      rememberRequest(data, sentSettings);
      setStory(nextStory);
      // Don't yank the reader away mid-conversation or mid-melody: offer a door instead
      if (engagedRef.current || controller.getState().played > playedBefore) {
        setFirstScene(true);
      } else {
        setPhase('story');
      }
    } catch (err) {
      setError(errorMessage(err));
      setPhase('setup');
    } finally {
      setIsLoading(false);
    }
  };

  const continueStory = async (action) => {
    const text = (action || '').trim();
    if (!text || isLoading) return;
    setPendingAction(text);
    setError('');
    setIsLoading(true);
    const sentSettings = requestSettings();
    const { sent, music, extras } = weaving();
    // Pending cast changes ride along; applyTurn settles exactly the ones this request carried,
    // so changes made while the scene is being written wait for the next one.
    const { characters, changes, sentIds } = castForRequest(cast);
    if (changes.arriving.length || changes.departing.length) extras.cast = changes;
    try {
      const { data } = await axios.post('/api/story/continue', {
        setup: story.setup,
        characters,
        history: story.history,
        action: text,
        settings: sentSettings,
        ...extras
      });
      forgetSent(sent);
      setCast(current => applyTurn(current, { sentIds, newCharacters: data.newCharacters }));
      setStory(current => ({
        ...current,
        history: [...current.history, ...data.exchange],
        entries: [...current.entries, { kind: 'action', text }, passageFrom(data, music)]
      }));
      rememberRequest(data, sentSettings);
      setPendingAction(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  // Summoning is free: the server picks names and natures locally (characters.js), no AI call
  const summonCompanions = async ({ count, variety }) => {
    setSummoning(true);
    setSummonError('');
    try {
      const { data } = await axios.post('/api/cast/summon', {
        count,
        variety,
        existing: cast.map(({ name, type, trait }) => ({ name, type, trait }))
      });
      setCast(current => summon(current, data.characters || []));
    } catch (err) {
      setSummonError(errorMessage(err));
    } finally {
      setSummoning(false);
    }
  };

  const changeStyle = (style) => {
    setAvatarStyle(style);
    store('sw.avatarStyle', style);
  };

  const changeVesper = (change) => setVesper(current => {
    const next = { ...current, ...change };
    store('sw.vesper', next);
    return next;
  });

  const newStory = () => {
    setStory(null);
    setCast([]);
    setFirstScene(null);
    setPendingAction(null);
    setError('');
    setPhase('setup');
  };

  const toggleAloud = (value) => {
    setAloud(value);
    store('sw.vesperAloud', value);
  };

  const toggleLoom = () => {
    setLoomCollapsed(value => {
      store('sw.loomCollapsed', !value);
      return !value;
    });
  };

  const companionProps = {
    queued: threads.length,
    onThread: addThread,
    onEngage: () => { engagedRef.current = true; },
    aloud,
    onToggleAloud: toggleAloud,
    model: settings.model.trim() || undefined,
    vesper,
    onVesper: changeVesper,
    avatarStyle
  };

  const rosterProps = {
    cast,
    vesper,
    guises: config?.narrator?.guises,
    varieties: config?.varieties,
    avatarStyle,
    onStyle: changeStyle,
    mood: moodFromSetup(story?.setup || setup),
    onRespin: id => setCast(current => respin(current, id)),
    onDismiss: id => setCast(current => dismiss(current, id)),
    onKeep: id => setCast(current => keep(current, id)),
    onRecall: id => setCast(current => recall(current, id)),
    onSummon: summonCompanions,
    summoning,
    summonError,
    onVesper: changeVesper
  };

  const settingsPanel = (
    <PromptSettings
      open={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      settings={settings}
      onChange={setSettings}
      config={config}
      creativityLevel={(story?.setup || setup).creativityLevel}
      lastRequest={lastRequest}
    />
  );

  let screen;
  if (phase === 'story' && story) {
    screen = (
      <StoryView
        story={story}
        isLoading={isLoading}
        error={error}
        pendingAction={pendingAction}
        onContinue={continueStory}
        onRetry={() => continueStory(pendingAction)}
        onDismissError={() => { setError(''); setPendingAction(null); }}
        onNewStory={newStory}
        onToggleSettings={() => setSettingsOpen(open => !open)}
        settingsOpen={settingsOpen}
        storyText={storyToText(story, cast)}
        reducedMotion={reducedMotion}
        threads={threads}
        onRemoveThread={removeThread}
        companionProps={companionProps}
        castOnStage={onStage(cast)}
        rosterProps={rosterProps}
      />
    );
  } else {
    screen = (
      <>
        <Threshold
          setup={setup}
          onChange={setSetup}
          onStart={startStory}
          isLoading={isLoading}
          error={error}
          config={config}
          configError={configError}
          onToggleSettings={() => setSettingsOpen(open => !open)}
          settingsOpen={settingsOpen}
          reducedMotion={reducedMotion}
          covered={phase === 'crossing'}
        />
        {phase === 'crossing' && (
          <Between
            portalRect={portalRect}
            reducedMotion={reducedMotion}
            ready={Boolean(firstScene)}
            onEnter={() => { setFirstScene(null); setPhase('story'); }}
            premise={setup.premise}
            companionProps={companionProps}
          />
        )}
      </>
    );
  }

  return (
    <DreamContext.Provider value={controller}>
      {screen}
      {phase !== 'setup' && <LoomDock collapsed={loomCollapsed} onToggleCollapsed={toggleLoom} />}
      {settingsPanel}
    </DreamContext.Provider>
  );
}

export default App;
