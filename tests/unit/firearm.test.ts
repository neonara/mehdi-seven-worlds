import { describe, expect, it } from 'vitest';
import { newArsenal, collect, addAmmo } from '../../src/core/combat/arsenal';
import { FIREARMS } from '../../src/core/combat/config';
import { addRounds, canReload, newGun, stepGun, type Ask, type Gun } from '../../src/core/combat/firearm';
import type { Kit } from '../../src/core/combat/arsenal';

const H = FIREARMS.handgun;
const R = FIREARMS.rifle;
const none: Ask = { pull: false, reload: false };
const pull: Ask = { pull: true, reload: false };
const kit = (mag: number, reserve: number): Kit => ({ owned: true, mag, reserve });

/** Runs `seconds` of the same ask and collects every event with its count. */
function run(gun: Gun, k: Kit, spec: typeof H | typeof R, ask: Ask, seconds: number, usable = true) {
  const counts: Record<string, number> = {};
  const dt = 1 / 60;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const s = stepGun(gun, k, spec, ask, dt, usable);
    gun = s.gun;
    k = s.kit;
    for (const e of s.events) counts[e] = (counts[e] ?? 0) + 1;
  }
  return { gun, kit: k, counts };
}

describe('firing', () => {
  it('a handgun fires once per pull and needs the trigger let go', () => {
    const r = run(newGun(), kit(12, 12), H, pull, 2);
    expect(r.counts.shot).toBe(1);
    expect(r.kit.mag).toBe(11);
    // Let go, pull again: another shot once the interval has passed.
    const again = run(run(r.gun, r.kit, H, none, 0.4).gun, r.kit, H, pull, 0.05);
    expect(again.counts.shot).toBe(1);
  });

  it('a rifle fires at its rate while held, and not faster', () => {
    const r = run(newGun(), kit(30, 30), R, pull, 1);
    // 1 s at 0.11 s apart: the first at once, then every 0.11 s.
    expect(r.counts.shot).toBeGreaterThanOrEqual(9);
    expect(r.counts.shot).toBeLessThanOrEqual(10);
    expect(r.kit.mag).toBe(30 - r.counts.shot);
  });

  it('a click cannot beat the interval', () => {
    let g = newGun();
    let k = kit(12, 12);
    let shots = 0;
    // Mash the trigger every other step for a second.
    for (let i = 0; i < 60; i++) {
      const s = stepGun(g, k, H, { pull: i % 2 === 0, reload: false }, 1 / 60, true);
      g = s.gun;
      k = s.kit;
      shots += s.events.filter((e) => e === 'shot').length;
    }
    expect(shots).toBeLessThanOrEqual(Math.ceil(1 / H.interval));
  });

  it('never goes below an empty magazine and clicks dry only when there is nothing to load', () => {
    const r = run(newGun(), kit(0, 0), H, pull, 1);
    expect(r.counts.shot).toBeUndefined();
    expect(r.counts.dry).toBe(1);
    expect(r.counts.reloadStart).toBeUndefined();
    expect(r.kit.mag).toBe(0);
  });

  it('spread grows over a burst and settles', () => {
    const burst = run(newGun(), kit(30, 30), R, pull, 0.5);
    expect(burst.gun.bloom).toBeGreaterThan(0);
    const calm = run(burst.gun, burst.kit, R, none, 2);
    expect(calm.gun.bloom).toBe(0);
  });
});

describe('reloading', () => {
  it('moves only what is needed and takes the configured time', () => {
    const start = run(newGun(), kit(5, 20), H, { pull: false, reload: true }, 1 / 60);
    expect(start.counts.reloadStart).toBe(1);
    const half = run(start.gun, start.kit, H, none, H.reload / 2);
    expect(half.kit.mag).toBe(5);
    const done = run(half.gun, half.kit, H, none, H.reload / 2 + 0.05);
    expect(done.counts.reloadEnd).toBe(1);
    expect(done.kit).toEqual({ owned: true, mag: 12, reserve: 13 });
  });

  it('does nothing with a full magazine or no reserve', () => {
    expect(canReload(kit(12, 12), H)).toBe(false);
    expect(canReload(kit(3, 0), H)).toBe(false);
    expect(run(newGun(), kit(12, 12), H, { pull: false, reload: true }, 0.1).counts.reloadStart).toBeUndefined();
  });

  it('a partial reserve fills as far as it goes', () => {
    const start = run(newGun(), kit(0, 5), H, { pull: false, reload: true }, 1 / 60);
    const done = run(start.gun, start.kit, H, none, H.reload + 0.1);
    expect(done.kit).toEqual({ owned: true, mag: 5, reserve: 0 });
  });

  it('pulling on an empty magazine starts a reload, and no shot is fired during it', () => {
    const r = run(newGun(), kit(0, 12), H, pull, H.reload - 0.1);
    expect(r.counts.reloadStart).toBe(1);
    expect(r.counts.shot).toBeUndefined();
    expect(r.kit.mag).toBe(0);
  });

  it('changing weapon drops a reload and loses nothing', () => {
    const start = run(newGun(), kit(2, 10), H, { pull: false, reload: true }, 0.5);
    expect(start.gun.reload).toBeGreaterThan(0);
    const away = run(start.gun, start.kit, H, none, 0.1, false);
    expect(away.counts.reloadCancel).toBe(1);
    expect(away.gun.reload).toBe(0);
    expect(away.kit).toEqual({ owned: true, mag: 2, reserve: 10 });
  });

  it('cannot fire while the weapon is being drawn or put away', () => {
    const r = run(newGun(), kit(12, 12), H, pull, 1, false);
    expect(r.counts.shot).toBeUndefined();
    expect(r.kit.mag).toBe(12);
  });
});

describe('ammunition on the ground', () => {
  it('is taken up to what can be carried, counting the loaded magazine', () => {
    expect(addRounds(kit(12, 12), H, 12)).toEqual({ kit: kit(12, 24), taken: 12 });
    expect(addRounds(kit(12, 20), H, 12)).toEqual({ kit: kit(12, 24), taken: 4 });
    expect(addRounds(kit(12, 24), H, 12).taken).toBe(0);
  });

  it('is not taken for a gun that has not been found', () => {
    const a = newArsenal();
    expect(addAmmo(a, 'rifle', 30)).toEqual({ arsenal: a, taken: 0 });
    const b = collect(a, 'rifle');
    expect(addAmmo(b, 'rifle', 30).taken).toBe(30);
  });
});
