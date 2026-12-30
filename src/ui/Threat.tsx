import { useLayoutEffect, useRef, useState } from 'react';
import { SHOWS_RESOLVE } from '../levels/level01/watcher/encounter';
import { WATCHER } from '../levels/level01/watcher/watcher.config';
import { hasPower, hitsLeft } from '../levels/level01/watcher/power';
import { useScore } from '../levels/level01/score';
import { WEAPON_ORDER } from '../core/combat/arsenal';
import { useLoadout } from '../levels/level01/loadout';
import { useThreat } from '../levels/level01/threat';
import { placeWarning, type Slot } from './placeWarning';

const SAYS = {
  listening: 'It is listening',
  seen: 'It has seen you',
  striking: 'Dodge!',
  staggered: 'Staggered',
  recovering: 'Recovering',
  driven: 'Driven off',
  returning: 'It is coming back',
  frozen: 'Frozen',
  dead: 'The Watcher is dead',
} as const;

/** Where the Watcher is and what it is about to do, while it matters. Kept clear of its face. */
export function ThreatWarning() {
  const { level, bearing, resolve, face } = useThreat();
  const mortal = useScore((s) => hasPower(s.score.given));
  const box = useRef<HTMLDivElement>(null);
  const slot = useRef<Slot>('above');
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const next = placeWarning(
      face,
      { width: window.innerWidth, height: window.innerHeight },
      { width: el.offsetWidth, height: el.offsetHeight },
      slot.current,
      [...document.querySelectorAll('.touch-button')].map((b) => b.getBoundingClientRect()),
      [...document.querySelectorAll('.objective, .vitals, .clock, .prompt, .subtitle, .notice')].map((b) => b.getBoundingClientRect()),
    );
    slot.current = next.slot;
    setAt((was) => (was && was.left === next.x && was.top === next.y ? was : { left: next.x, top: next.y }));
  }, [level, face]);

  if (level === 'calm') return null;
  return (
    <div ref={box} className={`threat ${level}`} style={at ?? { visibility: 'hidden' }}>
      <p role="status">{SAYS[level]}</p>
      <i style={{ transform: `rotate(${bearing}rad)` }} aria-hidden="true" />
      {SHOWS_RESOLVE.has(level) && <Resolve value={resolve} />}
      {mortal && resolve > 0 && SHOWS_RESOLVE.has(level) && <HitsLeft value={resolve} />}
    </div>
  );
}

/** How many more pipe blows kill it, once it can be killed. */
function HitsLeft({ value }: { value: number }) {
  const { light, heavy, rockets } = hitsLeft(value * WATCHER.resolve.max);
  const bazooka = useLoadout((s) => WEAPON_ORDER[s.l.to ?? s.l.active] === 'bazooka');
  if (bazooka)
    return (
      <small className="hits-left" data-testid="hits-left">
        Dies in 1 headshot{rockets > 1 && ` or ${rockets} rockets`}
      </small>
    );
  return (
    <small className="hits-left" data-testid="hits-left">
      Dies in {light} {light === 1 ? 'hit' : 'hits'} or {heavy} heavy
    </small>
  );
}

/** Its Resolve in four segments that empty from the right; a segment that has been broken stays empty. */
function Resolve({ value }: { value: number }) {
  const { max, segment } = WATCHER.resolve;
  const points = Math.max(0, value) * max;
  const count = Math.round(max / segment);
  return (
    <div className="resolve" role="meter" aria-label="Watcher resolve" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.ceil(points)}>
      {Array.from({ length: count }, (_, i) => (
        <b key={i}>
          <u style={{ width: `${Math.max(0, Math.min(1, (points - i * segment) / segment)) * 100}%` }} />
        </b>
      ))}
    </div>
  );
}
