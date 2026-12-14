import { useState } from 'react';
import { useApp } from '../core/appStore';
import type { QualitySetting } from '../core/quality';
import { useQuality } from '../core/qualityStore';
import { completedWorlds, WORLDS } from '../core/worlds';
import { SoundSettings } from './SoundSettings';

/** Asks for a second press before doing something that loses progress. */
function ConfirmButton({ label, confirm, onConfirm }: { label: string; confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button onClick={() => (armed ? onConfirm() : setArmed(true))} onBlur={() => setArmed(false)}>
      {armed ? confirm : label}
    </button>
  );
}

interface TitleProps {
  backdrop: string;
  isTouch: boolean;
  onNewGame: () => void;
  /** Absent when there is nothing to resume. */
  onContinue?: () => void;
}

export function TitleScreen({ backdrop, isTouch, onNewGame, onContinue }: TitleProps) {
  const [help, setHelp] = useState(false);
  const [sound, setSound] = useState(false);
  if (sound) {
    return (
      <section className="screen solid">
        <SoundSettings />
        <button onClick={() => setSound(false)}>Back</button>
      </section>
    );
  }
  if (help) {
    return (
      <section className="screen solid">
        <h2>How to play</h2>
        <Controls isTouch={isTouch} />
        <p>Find what the village needs. The line at the top left says what to do next.</p>
        <button onClick={() => setHelp(false)}>Back</button>
      </section>
    );
  }
  return (
    <section className="screen title" style={{ backgroundImage: `url(${backdrop})` }}>
      <h1>MEHDI: THE SEVEN WORLDS</h1>
      <p>A journey through the unknown.</p>
      <div className="menu">
        {onContinue && <button onClick={onContinue}>Continue</button>}
        {onContinue ? (
          <ConfirmButton label="New Game" confirm="Erase progress?" onConfirm={onNewGame} />
        ) : (
          <button onClick={onNewGame}>New Game</button>
        )}
        <button onClick={() => useApp.getState().setPhase('worlds')}>Worlds</button>
        <button onClick={() => setHelp(true)}>How to play</button>
        <button onClick={() => setSound(true)}>Sound</button>
      </div>
    </section>
  );
}

export function WorldsScreen({ onPlay }: { onPlay: () => void }) {
  const done = completedWorlds();
  return (
    <section className="screen solid">
      <h2>The Seven Worlds</h2>
      <ol className="worlds">
        {WORLDS.map((w) => (
          <li key={w.number}>
            <button disabled={!w.name} onClick={onPlay}>
              <b>World {w.number}</b>
              <span>{w.name ?? 'Locked'}</span>
              {done.includes(w.number) && <small>Completed</small>}
            </button>
          </li>
        ))}
      </ol>
      <button onClick={() => useApp.getState().setPhase('title')}>Back</button>
    </section>
  );
}

export function LoadingScreen() {
  const progress = useApp((s) => s.progress);
  return (
    <section className="screen solid" aria-live="polite">
      <p>Loading the village…</p>
      <progress value={progress} max={1} />
    </section>
  );
}

export function ReadyScreen({ isTouch, onStart }: { isTouch: boolean; onStart: () => void }) {
  return (
    <section className="screen">
      <h2>Forgotten Village</h2>
      <Controls isTouch={isTouch} />
      <button onClick={onStart}>{isTouch ? 'Tap to begin' : 'Click to enter'}</button>
    </section>
  );
}

interface PauseProps {
  isTouch: boolean;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
}

export function PauseMenu({ isTouch, onResume, onRestart, onMenu }: PauseProps) {
  return (
    <section className="screen">
      <h2>Paused</h2>
      {/* First, so a phone never has to scroll to carry on. */}
      <div className="menu">
        <button onClick={onResume}>Resume</button>
        <ConfirmButton label="Restart level" confirm="Lose progress?" onConfirm={onRestart} />
        <button onClick={onMenu}>Main menu</button>
      </div>
      <Controls isTouch={isTouch} />
      <SoundSettings />
      <Graphics />
    </section>
  );
}

export function DeathScreen({ onRetry, onMenu }: { onRetry: () => void; onMenu: () => void }) {
  return (
    <section className="screen solid fade-in" role="alert">
      <h2>You fell</h2>
      <p>You get up where you last made progress, with everything you found.</p>
      <div className="menu">
        <button onClick={onRetry}>Try again</button>
        <button onClick={onMenu}>Main menu</button>
      </div>
    </section>
  );
}

export function ErrorScreen() {
  const error = useApp((s) => s.error);
  return (
    <section className="screen solid" role="alert">
      <h2>The village could not be loaded</h2>
      <p>{error}</p>
      <button onClick={() => location.reload()}>Try again</button>
    </section>
  );
}

function Controls({ isTouch }: { isTouch: boolean }) {
  return isTouch ? (
    <p>
      Left thumb to move · drag on the right to look
      <br />
      Use takes and operates things · Light for the flashlight · Run to sprint · Jump to hop
      <br />
      Crouch to stay low · Dodge to get clear · Heal uses a bandage when you are hurt
    </p>
  ) : (
    <p>
      WASD / ZQSD or arrows to move · mouse to look · Shift to run · Space to jump
      <br />C to crouch · V to dodge · H to use a bandage
      <br />E interact · F flashlight · J journal · Esc pause
    </p>
  );
}

const SETTINGS: QualitySetting[] = ['auto', 'high', 'medium', 'low'];

function Graphics() {
  const { setting, quality, choose } = useQuality();
  return (
    <fieldset className="graphics">
      <legend>Graphics{setting === 'auto' && ` (using ${quality})`}</legend>
      {SETTINGS.map((s) => (
        <button key={s} aria-pressed={setting === s} onClick={() => choose(s)}>
          {s[0].toUpperCase() + s.slice(1)}
        </button>
      ))}
    </fieldset>
  );
}
