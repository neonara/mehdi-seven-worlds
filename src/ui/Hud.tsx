import { useApp } from '../core/appStore';
import script from '../data/level01.dialogue.json';
import { inIntro, useGame } from '../levels/level01/story/store';
import { componentsFound, componentStatus, objective, prompt, type LineId } from '../levels/level01/story/story';
import { Vitals } from './Vitals';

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

export function Hud({ isTouch }: { isTouch: boolean }) {
  const playing = useApp((s) => s.phase === 'playing');
  const intro = useGame((s) => inIntro(s.dialogue));
  const current = useGame((s) => s.dialogue.current) as LineId | null;
  const story = useGame((s) => s.story);
  const target = useGame((s) => s.target);
  const notice = useGame((s) => s.notice?.text);
  if (!playing) return null;
  if (intro) return <Cinematic isTouch={isTouch} />;

  const goal = objective(story);
  const line = current ? script[current] : null;
  return (
    <>
      <div className="hud-left">
        {!story.escaped && <Vitals isTouch={isTouch} />}
        {goal && (
          <div className="objective">
            <span>{goal}</span>
            <Parts />
          </div>
        )}
      </div>
      {!story.escaped && <div className="crosshair" />}
      {target && (
        <p className="prompt">
          {!isTouch && <kbd>E</kbd>} {prompt(story, target)}
        </p>
      )}
      {notice && <p className="notice">{notice}</p>}
      {line && (
        <p className="subtitle" aria-live="polite">
          {line.speaker && <b>{line.speaker}: </b>}
          {line.text}
        </p>
      )}
      {!isTouch && (
        <p className="hint">
          E interact · F flashlight · Shift run · Space jump · C crouch · V dodge · H bandage · J journal · Esc pause
        </p>
      )}
    </>
  );
}
