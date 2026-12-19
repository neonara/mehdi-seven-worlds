import { describe, expect, it } from 'vitest';
import { SPARKS } from '../../src/core/combat/config';
import { burst, glow, newSparks, stepSparks } from '../../src/levels/level01/impactSparks';
import { combatEvents, type CombatEvent } from '../../src/levels/level01/combatEvents';

const at = { x: 0, y: 1.25, z: 0 };
const toward = { x: 0, z: 1 };
const seeded = () => {
  let n = 7;
  return () => ((n = (n * 16807) % 2147483647) / 2147483647);
};

describe('what a spark is made of', () => {
  it('is warm metal unless told otherwise, and remembers what a burst was', () => {
    const s = newSparks();
    burst(s, 'light', at, toward, false, seeded());
    expect([...s.tint.slice(0, SPARKS.count.light)].every((t) => t === 0)).toBe(true);
    const next = s.next;
    burst(s, 'break', at, toward, false, seeded(), 2);
    expect([...s.tint.slice(next, next + SPARKS.count.break)].every((t) => t === 2)).toBe(true);
    expect(s.tint[0]).toBe(0);
  });
});

describe('the sparks a blow throws', () => {
  it('throws more for a heavier blow, and a third as many for people who ask for less motion', () => {
    const live = (kind: keyof typeof SPARKS.count, still = false) => {
      const s = newSparks();
      burst(s, kind, at, toward, still, seeded());
      return s.live;
    };
    expect(live('light')).toBe(SPARKS.count.light);
    expect(live('heavy')).toBeGreaterThan(live('light'));
    expect(live('finish')).toBeGreaterThan(live('break'));
    expect(live('heavy', true)).toBeLessThan(live('heavy') / 2);
    expect(live('flinch', true)).toBeGreaterThanOrEqual(1);
  });

  it('flies out towards the player, falls, and is gone in under half a second', () => {
    const s = newSparks();
    burst(s, 'heavy', at, toward, false, seeded());
    stepSparks(s, 1 / 60);
    const forward = Array.from({ length: SPARKS.count.heavy }, (_, i) => s.pos[i * 3 + 2]).filter((z) => z > 0).length;
    expect(forward).toBeGreaterThan(SPARKS.count.heavy / 2);
    let t = 1 / 60;
    while (stepSparks(s, 1 / 60) > 0 && t < 1) t += 1 / 60;
    expect(t).toBeLessThanOrEqual(SPARKS.life.max + 0.05);
    expect(s.live).toBe(0);
  });

  it('never goes under the floor, and fades from bright to nothing', () => {
    const s = newSparks();
    burst(s, 'finish', at, toward, false, seeded());
    expect(glow(s, 0)).toBe(1);
    let lowest = Infinity;
    for (let i = 0; i < 30; i++) {
      stepSparks(s, 1 / 60);
      for (let n = 0; n < SPARKS.count.finish; n++) lowest = Math.min(lowest, s.pos[n * 3 + 1]);
    }
    expect(lowest).toBeGreaterThanOrEqual(0);
    expect(glow(s, 0)).toBeLessThan(1);
  });

  it('reuses the oldest slot when the pool is full, instead of growing', () => {
    const s = newSparks(10);
    for (let i = 0; i < 5; i++) burst(s, 'heavy', at, toward, false, seeded());
    expect(s.left.length).toBe(10);
    expect(s.live).toBeLessThanOrEqual(10);
  });
});

describe('the combat events', () => {
  it('tell every listener, and stop telling one that has left', () => {
    const heard: CombatEvent[] = [];
    const off = combatEvents.on((e) => heard.push(e));
    combatEvents.emit({ kind: 'windup' });
    off();
    combatEvents.emit({ kind: 'driven' });
    expect(heard).toEqual([{ kind: 'windup' }]);
  });
});
