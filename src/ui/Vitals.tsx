/** Health, stamina, score and bandages, and the flash when a blow lands. */
import { useRef } from 'react';
import { COMBAT } from '../core/combat/config';
import { useScore } from '../levels/level01/score';
import { useGame } from '../levels/level01/story/store';
import { bandages } from '../levels/level01/story/story';
import { PIPE_ENABLED, SLOTS_ENABLED } from '../player/arms/preview';
import { useLoadout, useSlots } from '../levels/level01/loadout';
import { useVitals } from '../player/vitals';
import { BAZOOKA } from '../core/combat/config';
import { useArsenal } from '../levels/level01/arsenal';
import { canBuy } from '../levels/level01/shop';
import { useFreeze } from '../levels/level01/freeze';
import { bugsDown, WATCHER_FOE } from '../levels/level01/watcher/power';

/** A swing or dodge refused for stamina: `n` counts them, `cost` is what it needed. */
interface Cue {
  n: number;
  cost: number;
}

export function Bar({ name, label, value, max, state, cue }: { name: string; label: string; value: number; max: number; state: string; cue?: Cue }) {
  return (
    <div className={`bar ${name} ${state}`} role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <span>{label}</span>
      {/* The key makes a new refusal start the flash again instead of stacking on the last. */}
      <i key={cue?.n ?? 0} className={cue ? 'refused' : undefined}>
        <b style={{ width: `${(value / max) * 100}%` }} />
        {cue && <u style={{ left: `${(cue.cost / max) * 100}%` }} />}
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
  const hasBazooka = useArsenal((s) => s.a.bazooka.owned);
  const anyFirearm = useSlots().some((w, i) => i > 0 && w.enabled);
  // Refusals before this bar was mounted (the pause screen, a new run) are not shown again.
  const seen = useRef(useVitals.getState().refused);
  const refused = useVitals((s) => s.refused);
  const cost = useVitals((s) => s.refusedCost);
  const cue = refused !== seen.current ? { n: refused, cost } : undefined;
  return (
    <div className="vitals">
      <Bar name="health" label="Health" value={health} max={COMBAT.maxHealth} state={health <= COMBAT.lowHealth ? 'low' : ''} />
      <Bar name="stamina" label="Stamina" value={stamina} max={COMBAT.maxStamina} state={exhausted ? 'spent' : ''} cue={cue} />
      <p className="tally">
        <span className="score">
          Score {total}
          {last > 0 && <b key={total}>+{last}</b>}
        </span>
        {SLOTS_ENABLED ? armed || anyFirearm ? <Slots isTouch={isTouch} /> : <span className="weapon">Unarmed</span> : PIPE_ENABLED && <span className="weapon">{armed ? 'Steel pipe' : 'Unarmed'}</span>}
        <span className="kits">
          Bandages {kits}
          {!isTouch && kits > 0 && health < COMBAT.maxHealth && <> · press H</>}
        </span>
        <Power isTouch={isTouch} />
        {SLOTS_ENABLED && canBuy(total, hasBazooka) && (
          <span className="shop" data-testid="shop">
            Bazooka: {BAZOOKA.price} points · {isTouch ? 'tap Buy' : 'press B'}
          </span>
        )}
      </p>
    </div>
  );
}

/** The bugs still to kill for the freeze power, then whether it is ready. Nothing before the first kill, or once the Watcher is dead. */
function Power({ isTouch }: { isTouch: boolean }) {
  const given = useScore((s) => s.score.given);
  const wait = useFreeze((s) => s.wait);
  const done = useGame((s) => s.story.foesDown.includes(WATCHER_FOE));
  const { down, total } = bugsDown(given);
  if (!down || done) return null;
  return (
    <span className="power" data-testid="power">
      {down < total ? `Bugs ${down}/${total}` : wait > 0 ? `Freeze in ${wait}s` : isTouch ? 'Freeze ready' : 'Freeze ready · press G'}
    </span>
  );
}

/** The weapon slots: the one in hand is lit; an unfound slot is a dash (on a touch screen it is left out, to keep the bar narrow). Its key is its number. */
function Slots({ isTouch }: { isTouch: boolean }) {
  const active = useLoadout((s) => s.l.active);
  const changing = useLoadout((s) => s.l.to);
  const refused = useLoadout((s) => s.refused);
  const refusedSlot = useLoadout((s) => s.refusedSlot);
  const shown = changing ?? active;
  const weapons = useSlots();
  return (
    <span className="weapon slots" data-testid="slots">
      {weapons.map((w, i) => (!isTouch || w.enabled) && (
        <span
          key={w.enabled || i !== refusedSlot ? w.id : `${w.id}-${refused}`}
          className={`slot${i === shown ? ' on' : ''}${w.enabled ? '' : ' empty'}`}
          data-slot={i + 1}
          // A new refusal starts the flash again.
          data-refused={!w.enabled && i === refusedSlot ? refused : undefined}
        >
          {!isTouch && <kbd>{i + 1}</kbd>} {w.enabled ? w.name : '–'}
        </span>
      ))}
    </span>
  );
}

/** A slow red pulse at the edges of the screen while health is low. Still, not pulsing, for reduced motion. */
export function LowHealth() {
  const low = useVitals((s) => s.v.health > 0 && s.v.health <= COMBAT.lowHealth);
  return low ? <div className="low-health" data-testid="low-health" aria-hidden="true" /> : null;
}

/** Always mounted, so pausing does not replay the last flash. */
export function HitFlash() {
  const hits = useVitals((s) => s.hits);
  return hits > 0 ? <div key={hits} className="hit-flash" /> : null;
}
