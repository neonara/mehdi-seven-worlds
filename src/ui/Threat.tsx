import { useLayoutEffect, useRef, useState } from 'react';
import { useThreat } from '../levels/level01/threat';
import { placeWarning, type Slot } from './placeWarning';

const SAYS = { listening: 'It is listening', seen: 'It has seen you', striking: 'Dodge!' } as const;

/** Where the Watcher is and what it is about to do, while it matters. Kept clear of its face. */
export function ThreatWarning() {
  const { level, bearing, face } = useThreat();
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
    );
    slot.current = next.slot;
    setAt((was) => (was && was.left === next.x && was.top === next.y ? was : { left: next.x, top: next.y }));
  }, [level, face]);

  if (level === 'calm') return null;
  return (
    <div ref={box} className={`threat ${level}`} style={at ?? { visibility: 'hidden' }}>
      <p role="status">{SAYS[level]}</p>
      <i style={{ transform: `rotate(${bearing}rad)` }} aria-hidden="true" />
    </div>
  );
}
