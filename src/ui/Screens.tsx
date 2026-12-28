import { useState } from 'react';
import { useApp } from '../core/appStore';
import type { QualitySetting } from '../core/quality';
import { useQuality } from '../core/qualityStore';
import { completedWorlds, worldLabel, worldOf, WORLDS, type World } from '../core/worlds';
import { campaignScore, fragments, worldBest } from '../core/campaign';
import { clockText } from '../core/missionClock';
import { bugsKilled } from '../core/combat/score';
import { bestScore, useScore } from '../levels/level01/score';
import { useGame } from '../levels/level01/story/store';
import { readSave as readHarbourSave } from '../levels/level02/quest/save';
import { readSave as readWardSave } from '../levels/level03/quest/save';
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
  /** Plays the opening cinematic again. */
  onWatchOpening?: () => void;
}

export function TitleScreen({ backdrop, isTouch, onNewGame, onContinue, onWatchOpening }: TitleProps) {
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
        {onWatchOpening && <button onClick={onWatchOpening}>Watch the opening</button>}
        <button onClick={() => setHelp(true)}>How to play</button>
        <button onClick={() => setSound(true)}>Sound</button>
      </div>
    </section>
  );
}

/** World select. `onPlay` is called with the number of a playable world; a world still being built says so instead. */
export function WorldsScreen({ onPlay }: { onPlay: (world: number, mode?: 'new' | 'continue') => void }) {
  const done = completedWorlds();
  const [building, setBuilding] = useState<World | null>(null);
  const [choosing, setChoosing] = useState(false);
  if (building) {
    return (
      <section className="screen solid">
        <h2>World {building.number}</h2>
        <h1>{building.name}</h1>
        <p>This world is still being built.</p>
        {/* Step A: World 2 can be played from the gate to the lamp, with no enemies yet. Finishing it unlocks World 3. */}
        {building.number === 2 && readHarbourSave() && <button onClick={() => onPlay(2, 'continue')}>Continue Step A build</button>}
        {building.number === 2 && <button onClick={() => onPlay(2, 'new')}>Play Step A build</button>}
        <button onClick={() => setBuilding(null)}>Back</button>
      </section>
    );
  }
  // World 3 with a run in progress: carry on with it, or begin again.
  if (choosing) {
    return (
      <section className="screen solid">
        <h2>World 3</h2>
        <h1>{worldOf(3)?.name}</h1>
        <div className="menu">
          <button onClick={() => onPlay(3, 'continue')}>Continue</button>
          <ConfirmButton label="Start again" confirm="Erase this run?" onConfirm={() => onPlay(3, 'new')} />
          <button onClick={() => setChoosing(false)}>Back</button>
        </div>
      </section>
    );
  }
  const held = fragments(done);
  const total = campaignScore();
  return (
    <section className="screen solid">
      <h2>The Seven Worlds</h2>
      <ol className="worlds">
        {WORLDS.map((w) => {
          const label = worldLabel(w, done);
          const best = label.open ? worldBest(w.number) : 0;
          return (
            <li key={w.number}>
              <button
                disabled={!label.open}
                onClick={() => (w.status !== 'playable' ? setBuilding(w) : w.number === 3 && readWardSave() ? setChoosing(true) : onPlay(w.number))}
              >
                <b>World {w.number}</b>
                <span>{label.name}</span>
                {done.includes(w.number) && <small>Completed</small>}
                {label.note && <small>{label.note}</small>}
                {best > 0 && <small>Best {best}</small>}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="campaign">
        Key fragments {held} / 7{total > 0 && <> · Campaign score {total}</>}
      </p>
      <button onClick={() => useApp.getState().setPhase('title')}>Back</button>
    </section>
  );
}

export function LoadingScreen({ world = 1 }: { world?: number }) {
  const progress = useApp((s) => s.progress);
  return (
    <section className="screen solid" aria-live="polite">
      <p>{world === 1 ? 'Loading the village…' : world === 2 ? 'Loading the harbour…' : 'Loading the hospital…'}</p>
      <progress value={progress} max={1} />
    </section>
  );
}

export function ReadyScreen({ isTouch, onStart, world = 1 }: { isTouch: boolean; onStart: () => void; world?: number }) {
  return (
    <section className="screen">
      <h2>{worldOf(world)?.name ?? 'Forgotten Village'}</h2>
      <Controls isTouch={isTouch} basic={world === 2} ward={world === 3} />
      <button onClick={onStart}>{isTouch ? 'Tap to begin' : 'Click to enter'}</button>
    </section>
  );
}

interface PauseProps {
  isTouch: boolean;
  /** The world being played: only World 1 has the full set of controls yet. */
  world?: number;
  onResume: () => void;
  /** Closes the menu and opens the map. Offered on a keyboard; a touch screen has its own Map button. */
  onMap: () => void;
  onRestart: () => void;
  onMenu: () => void;
}

export function PauseMenu({ isTouch, world = 1, onResume, onMap, onRestart, onMenu }: PauseProps) {
  return (
    <section className="screen">
      <h2>Paused</h2>
      {/* First, so a phone never has to scroll to carry on. */}
      <div className="menu">
        <button onClick={onResume}>Resume</button>
        {!isTouch && <button onClick={onMap}>Map</button>}
        <ConfirmButton label="Restart level" confirm="Lose progress?" onConfirm={onRestart} />
        <button onClick={onMenu}>Main menu</button>
      </div>
      <Controls isTouch={isTouch} basic={world === 2} ward={world === 3} />
      <SoundSettings />
      <Graphics />
    </section>
  );
}

/** The end of a run, out of time or out of health. Retry starts World 1 again from the beginning. */
export function GameOver({ onRetry, onMenu }: { onRetry: () => void; onMenu: () => void }) {
  const cause = useGame((s) => s.over?.cause);
  const story = useGame((s) => s.story);
  const score = useScore((s) => s.score);
  const objectives = score.given.filter((g) => g.startsWith('objective:')).length;
  const driven = score.given.filter((g) => g.startsWith('driven:')).length;
  const bugs = bugsKilled(score);
  const killed = bugs.crawler + bugs.shellback;
  return (
    <section className="screen solid over" role="alert">
      <h2>FORGOTTEN VILLAGE</h2>
      <h1>{cause === 'time' ? "TIME'S UP" : 'YOU FELL'}</h1>
      <dl className="summary">
        <dt>Score</dt>
        <dd>{score.total}</dd>
        <dt>Survived</dt>
        <dd>{clockText(story.playSeconds)}</dd>
        <dt>Watcher driven off</dt>
        <dd>{driven}</dd>
        {killed > 0 && (
          <>
            <dt>Bugs killed</dt>
            <dd>{killed}</dd>
          </>
        )}
        <dt>Objectives completed</dt>
        <dd>{objectives}</dd>
        <dt>Best score</dt>
        <dd>{bestScore()}</dd>
      </dl>
      <div className="menu">
        <button onClick={onRetry}>Retry</button>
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

/** `basic`: only moving and looking, for a world whose actions are not built yet (World 2, Stage 2). */
function Controls({ isTouch, basic = false, ward = false }: { isTouch: boolean; basic?: boolean; ward?: boolean }) {
  if (ward) {
    return isTouch ? (
      <p>
        Left thumb to move · drag on the right to look · Crouch to be quiet · Run is loud
        <br />
        Use when it shows · Strike and Heavy, or Fire and Reload · Switch weapon · Dodge · Light · Heal · Map
      </p>
    ) : (
      <p>
        WASD / ZQSD or arrows to move · mouse to look · C to crouch and be quiet · Shift to run, which is loud
        <br />Click to strike, right click for a heavy blow · 1–3 weapon · R reload · V to dodge · Space to jump
        <br />E use · F flashlight · H bandage · M map · Esc pause
      </p>
    );
  }
  if (basic) {
    return isTouch ? (
      <p>
        Left thumb to move · drag on the right to look
        <br />
        Use when it shows · Run to sprint · Jump to hop · Crouch to stay low · Dodge to get clear · Heal uses a bandage when you are hurt · Map
      </p>
    ) : (
      <p>
        WASD / ZQSD or arrows to move · mouse to look · Shift to run · Space to jump
        <br />C to crouch · V to dodge · H to use a bandage · E use · M map · Esc pause
      </p>
    );
  }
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
