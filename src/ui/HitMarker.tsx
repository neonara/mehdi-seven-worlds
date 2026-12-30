/** A small flash round the crosshair when a bullet lands on something that takes it, and a red one for a kill. */
import { useEffect, useState } from 'react';
import { combatEvents } from '../levels/level01/combatEvents';

export function HitMarker() {
  const [mark, setMark] = useState({ n: 0, kill: false, head: false });
  useEffect(
    () =>
      combatEvents.on((event) => {
        if (event.kind === 'staff') event.what !== 'glance' && setMark((m) => ({ n: m.n + 1, kill: event.what === 'died', head: false }));
        else if (event.kind === 'bug' && event.what === 'died') setMark((m) => ({ n: m.n + 1, kill: true, head: false }));
        else if (event.kind === 'blow' && event.blow.head) setMark((m) => ({ n: m.n + 1, kill: true, head: true }));
        else if (event.kind === 'bullet' && event.on !== 'wall' && event.on !== 'ground') setMark((m) => ({ n: m.n + 1, kill: false, head: false }));
      }),
    [],
  );
  if (mark.n === 0) return null;
  // A new key restarts the animation on every hit.
  return (
    <>
      <div key={mark.n} className={`hitmarker${mark.kill ? ' kill' : ''}`} data-n={mark.n} aria-hidden="true" />
      {mark.head && (
        <p key={`head-${mark.n}`} className="headshot" role="status">
          Headshot
        </p>
      )}
    </>
  );
}
