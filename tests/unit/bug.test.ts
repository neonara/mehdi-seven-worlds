import { describe, expect, it } from 'vitest';
import { damageBug, newBug, partHit, stepBug, yawTo, type Bug, type BugEvent } from '../../src/core/combat/bug';
import { BUGS } from '../../src/core/combat/config';

const free = (from: { x: number; z: number }, d: { x: number; z: number }) => ({ x: from.x + d.x, z: from.z + d.z });
const DT = 1 / 60;

function run(bug: Bug, player: { x: number; z: number }, seconds: number, sees = true) {
  const events: BugEvent[] = [];
  const blows: { damage: number; attack: string }[] = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    const s = stepBug(bug, { player, sees }, DT, free);
    bug = s.bug;
    events.push(...s.events);
    if (s.blow) blows.push(s.blow);
  }
  return { bug, events, blows };
}

describe('a crawler', () => {
  it('stays put until it sees you within sight, then chases', () => {
    const far = run(newBug('crawler', 'c1', 0, 0), { x: 0, z: -30 }, 2);
    expect(far.bug.state).toBe('idle');
    const hidden = run(newBug('crawler', 'c1', 0, 0), { x: 0, z: -5 }, 2, false);
    expect(hidden.bug.state).toBe('idle');
    const near = run(newBug('crawler', 'c1', 0, 0), { x: 0, z: -8 }, 0.5);
    expect(near.events).toContain('noticed');
    expect(near.bug.z).toBeLessThan(0);
  });

  it('warns before it strikes, and the blow comes after the windup and only once per attack', () => {
    const r = run(newBug('crawler', 'c1', 0, 0), { x: 0, z: -2 }, 3);
    const order = r.events.filter((e) => e === 'windup' || e === 'strike');
    expect(order.slice(0, 2)).toEqual(['windup', 'strike']);
    // Every strike is one blow with its own name, so a dodge of it counts once.
    expect(new Set(r.blows.map((b) => b.attack)).size).toBe(r.blows.length);
    expect(r.blows[0].damage).toBe(BUGS.crawler.damage);
  });

  it('a step aside beats the windup: no blow lands on a player who is out of reach at the strike', () => {
    let bug = newBug('crawler', 'c1', 0, 0);
    let landed = 0;
    for (let t = 0; t < 2; t += DT) {
      // The player waits just in reach, then steps well away once the windup starts.
      const away = bug.state === 'windup' || bug.state === 'strike';
      const s = stepBug(bug, { player: { x: away ? 6 : 0, z: away ? 0 : -1.4 }, sees: true }, DT, free);
      bug = s.bug;
      if (s.blow) landed += 1;
    }
    expect(landed).toBe(0);
  });

  it('is stopped by a hit, wakes when shot, and dies once: nothing is taken from a corpse', () => {
    const bug = newBug('crawler', 'c1', 0, 0);
    const hit = damageBug(bug, 10, { x: 0, z: -5 });
    expect(hit.bug.state).toBe('hurt');
    expect(hit.taken).toBe(10);
    const kill = damageBug(hit.bug, 1000, { x: 0, z: -5 });
    expect(kill.events).toEqual(['hurt', 'died']);
    expect(kill.bug.state).toBe('dead');
    expect(kill.taken).toBe(20);
    const again = damageBug(kill.bug, 50, { x: 0, z: -5 });
    expect(again.taken).toBe(0);
    expect(again.events).toEqual([]);
  });
});

describe('the large bug', () => {
  const at = (yaw: number) => ({ ...newBug('shellback', 's1', 0, 0), yaw });

  it('takes half damage from the front, full from the side and back, and double while its belly shows', () => {
    const front = { x: 0, z: -5 }; // yaw 0 faces -Z
    expect(partHit(at(0), front)).toBe('front');
    expect(damageBug(at(0), 20, front).taken).toBe(10);
    expect(partHit(at(0), { x: 5, z: 0 })).toBe('side');
    expect(damageBug(at(0), 20, { x: 0, z: 5 }).taken).toBe(20);
    const open = { ...at(0), state: 'windup' as const };
    expect(partHit(open, front)).toBe('belly');
    expect(damageBug(open, 20, front).taken).toBe(40);
    expect(damageBug({ ...at(0), state: 'recover' }, 20, { x: 0, z: 5 }).taken).toBe(40);
  });

  it('is not stopped by a hit, and its windup is the long warning', () => {
    const hit = damageBug(at(0), 5, { x: 0, z: -5 });
    expect(hit.bug.state).toBe('chase');
    const r = run(newBug('shellback', 's1', 0, 0, 0), { x: 0, z: -1.5 }, 2);
    const windup = r.events.indexOf('windup');
    const strike = r.events.indexOf('strike');
    expect(windup).toBeGreaterThanOrEqual(0);
    expect(strike).toBeGreaterThan(windup);
  });

  it('faces the player: yawTo agrees with three.js (0 faces -Z)', () => {
    expect(yawTo({ x: 0, z: 0 }, { x: 0, z: -1 })).toBeCloseTo(0);
    expect(yawTo({ x: 0, z: 0 }, { x: -1, z: 0 })).toBeCloseTo(Math.PI / 2);
  });
});
