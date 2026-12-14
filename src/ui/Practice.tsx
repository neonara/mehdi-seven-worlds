/**
 * `?practice` only: a warned blow every few seconds, to try health, dodging and
 * falling before anything in the village can attack. Not part of the game.
 */
import { useEffect, useState } from 'react';
import { useApp } from '../core/appStore';
import { COMBAT } from '../core/combat/config';
import type { Blow } from '../core/combat/vitals';
import { strikePlayer } from '../levels/level01/danger';
import { inIntro, useGame } from '../levels/level01/story/store';

const EVERY = 5;
const WARNING = 1;
const DAMAGE = 25;
const SAID: Record<Blow, string> = { hit: 'Hit', killed: 'Hit', dodged: 'Dodged', ignored: '' };

export default function Practice() {
  const playing = useApp((s) => s.phase === 'playing');
  /** Share of the warning still to run, or null between warnings. */
  const [warning, setWarning] = useState<number | null>(null);
  const [said, setSaid] = useState('');

  useEffect(() => {
    let last = performance.now();
    let waited = 0;
    let count = 0;
    let frame = requestAnimationFrame(function tick(now: number) {
      const dt = Math.min((now - last) / 1000, 0.25);
      last = now;
      if (useApp.getState().phase === 'playing' && !inIntro(useGame.getState().dialogue)) {
        waited += dt;
        if (waited >= EVERY) {
          waited = 0;
          setSaid(SAID[strikePlayer(DAMAGE, `practice-${Date.now()}-${count++}`)]);
        }
        setWarning(waited > EVERY - WARNING ? (EVERY - waited) / WARNING : null);
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!playing) return null;
  const now = warning !== null && warning * WARNING < COMBAT.dodgeEvade;
  return (
    <div className={now ? 'practice now' : 'practice'}>
      <span>{warning === null ? `Practice strikes ${said && `· ${said}`}` : now ? 'Dodge now!' : 'Incoming…'}</span>
      {warning !== null && <i style={{ width: `${warning * 100}%` }} />}
    </div>
  );
}
