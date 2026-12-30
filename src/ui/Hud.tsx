import { useApp } from '../core/appStore';
import { PIPE_ENABLED } from '../player/arms/preview';
import script from '../data/level01.dialogue.json';
import { inEnding, inIntro, useGame } from '../levels/level01/story/store';
import { useBell } from '../levels/level01/bell';
import { componentsFound, componentStatus, objective, prompt, type LineId } from '../levels/level01/story/story';
import { labelOf, FINDS, useFindOffer } from '../levels/level01/finds';
import { useArsenal } from '../levels/level01/arsenal';
import { usePipeItem } from '../levels/level01/melee';
import { Ammo } from './Ammo';
import { Countdown } from './Countdown';
import { HitMarker } from './HitMarker';
import { MapOverlay } from './MapView';
import { ThreatWarning } from './Threat';
import { Vitals } from './Vitals';
import { ScopeView } from './ScopeView';
import { useScope } from '../player/scope';

const PART_LABEL = { missing: '○', carried: '◐', installed: '●' } as const;

export function Parts() {
  const story = useGame((s) => s.story);
  if (story.generatorOn || (!story.radioHeard && componentsFound(story) === 0)) return null;
  return (
    <ul className="parts">
      {componentStatus(story).map((p) => (
        <li key={p.id} className={p.status}>
          {PART_LABEL[p.status]} {p.name} <small>{p.status}</small>
        </li>
      ))}
    </ul>
  );
}

/** Title cards and narration over the village, before the player has control. */
function Cinematic({ isTouch }: { isTouch: boolean }) {
  const current = useGame((s) => s.dialogue.current) as LineId | null;
  const line = current ? script[current] : null;
  const card = !line || line.speaker === 'title';
  return (
    <div className={card ? 'cinematic card' : 'cinematic'}>
      {line && <p key={current}>{line.text}</p>}
      {isTouch ? (
        <button className="skip" onPointerDown={() => useGame.getState().skipIntro()}>
          Skip
        </button>
      ) : (
        <small>Press Space to skip</small>
      )}
    </div>
  );
}

/** The closing message: one title card at a time over the dark church. */
function EndingCards() {
  const current = useGame((s) => s.dialogue.current) as LineId | null;
  const line = current ? script[current] : null;
  return (
    <div className="cinematic card ending" aria-live="polite">
      {line && <p key={current}>{line.text}</p>}
    </div>
  );
}

/** How far the bell has been pulled; shown while it is being rung, and while a blow has knocked the player off the rope. */
function BellBar() {
  const { progress, pulling, staggered: hit } = useBell();
  const target = useGame((s) => s.target);
  const rung = useGame((s) => s.story.bellRung);
  // A blow anywhere else in the village only counts here if the player is at the rope or has started ringing.
  const staggered = hit && (progress > 0 || target === 'bell');
  if (rung || (!pulling && !staggered && progress <= 0 && target !== 'bell')) return null;
  const note = staggered ? 'Knocked off the rope' : pulling ? 'Ringing…' : progress > 0 ? 'Hold to keep ringing' : 'Hold to ring';
  return (
    <div className={staggered ? 'bell-bar hurt' : 'bell-bar'} role="progressbar" aria-label="Bell" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
      <span>{note}</span>
      <i><b style={{ width: `${Math.round(progress * 100)}%` }} /></i>
    </div>
  );
}

export function Hud({ isTouch }: { isTouch: boolean }) {
  const playing = useApp((s) => s.phase === 'playing');
  const intro = useGame((s) => inIntro(s.dialogue));
  const ending = useGame((s) => inEnding(s.dialogue));
  const current = useGame((s) => s.dialogue.current) as LineId | null;
  const story = useGame((s) => s.story);
  const target = useGame((s) => s.target);
  const notice = useGame((s) => s.notice?.text);
  const pipeHere = usePipeItem((s) => s.offered);
  const find = useFindOffer((s) => s.offered);
  const hasBazooka = useArsenal((s) => s.a.bazooka.owned);
  const scopeUp = useScope((s) => s.on);
  if (!playing) return null;
  if (intro) return <Cinematic isTouch={isTouch} />;
  if (ending) return <EndingCards />;

  const goal = objective(story);
  const line = current ? script[current] : null;
  return (
    <>
      <ScopeView />
      <MapOverlay />
      <div className="hud-left">
        {!story.complete && <Vitals isTouch={isTouch} />}
        {goal && (
          <div className="objective">
            <span>{goal}</span>
            <Parts />
          </div>
        )}
      </div>
      {!story.complete && <Countdown />}
      {!story.complete && !scopeUp && <div className="crosshair" />}
      {!story.complete && <HitMarker />}
      <ThreatWarning />
      {!story.complete && <Ammo isTouch={isTouch} />}
      {(target || pipeHere || find) && (
        <p className="prompt">
          {!isTouch && <kbd>E</kbd>} {target ? prompt(story, target) : find ? labelOf(FINDS.find((f) => f.id === find)!) : 'Take the steel pipe'}{target === 'bell' && ' (hold)'}
        </p>
      )}
      <BellBar />
      {notice && <p className="notice">{notice}</p>}
      {line && (
        <p className="subtitle" aria-live="polite">
          {line.speaker && <b>{line.speaker}: </b>}
          {line.text}
        </p>
      )}
      {!isTouch && (
        <p className="hint">
          E interact · F flashlight · Shift run · Space jump · C crouch · V dodge · H bandage · M map · J journal · Esc pause
          {PIPE_ENABLED && story.weapon && ' · Click swing · Right click swing hard'}
          {PIPE_ENABLED && ` · 1-${hasBazooka ? 4 : 3} weapons · R reload${hasBazooka ? ' · Hold right click scope (bazooka)' : ''}`}
        </p>
      )}
    </>
  );
}
