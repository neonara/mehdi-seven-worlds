/** Health, stamina, score and bandages, and the flash when a blow lands. */
import { COMBAT } from '../core/combat/config';
import { useScore } from '../levels/level01/score';
import { useGame } from '../levels/level01/story/store';
import { bandages } from '../levels/level01/story/story';
import { PIPE_ENABLED } from '../player/arms/preview';
import { useVitals } from '../player/vitals';

function Bar({ name, label, value, max, state }: { name: string; label: string; value: number; max: number; state: string }) {
  return (
    <div className={`bar ${name} ${state}`} role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <span>{label}</span>
      <i>
        <b style={{ width: `${(value / max) * 100}%` }} />
      </i>
    </div>
  );
}

export function Vitals({ isTouch }: { isTouch: boolean }) {
  const health = useVitals((s) => Math.ceil(s.v.health));
  const stamina = useVitals((s) => Math.floor(s.v.stamina));
  const exhausted = useVitals((s) => s.v.exhausted);
  const total = useScore((s) => s.score.total);
  const last = useScore((s) => s.last);
  const kits = useGame((s) => bandages(s.story));
  const armed = useGame((s) => s.story.weapon);
  return (
    <div className="vitals">
      <Bar name="health" label="Health" value={health} max={COMBAT.maxHealth} state={health <= 30 ? 'low' : ''} />
      <Bar name="stamina" label="Stamina" value={stamina} max={COMBAT.maxStamina} state={exhausted ? 'spent' : ''} />
      <p className="tally">
        <span className="score">
          Score {total}
          {last > 0 && <b key={total}>+{last}</b>}
        </span>
        {PIPE_ENABLED && <span className="weapon">{armed ? 'Steel pipe' : 'Unarmed'}</span>}
        <span className="kits">
          Bandages {kits}
          {!isTouch && kits > 0 && health < COMBAT.maxHealth && <> · press H</>}
        </span>
      </p>
    </div>
  );
}

/** Always mounted, so pausing does not replay the last flash. */
export function HitFlash() {
  const hits = useVitals((s) => s.hits);
  return hits > 0 ? <div key={hits} className="hit-flash" /> : null;
}
