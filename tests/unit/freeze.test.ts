import { describe, expect, it } from 'vitest';
import { createNavigator } from '../../src/core/navigator';
import { BUG_SPAWNS } from '../../src/levels/level01/bugSpawns';
import { newStory, watcherStage } from '../../src/levels/level01/story/story';
import { createWatcher, updateWatcher, type Stimulus, type World } from '../../src/levels/level01/watcher/brain';
import { hasPower, hitsLeft, bugsDown, WATCHER_FOE } from '../../src/levels/level01/watcher/power';
import type { PlayerSense } from '../../src/levels/level01/watcher/senses';
import { WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
const field = (walls: World['lines']['walls'] = []): World => ({
  navigator: createNavigator({ bounds, radius: WATCHER.radius, waypoints: [], colliders: walls }),
  colliders: walls, bounds, lines: { walls, cover: [] }, hiding: [],
});
const me = (z = -1.2): PlayerSense => ({ x: 0, z, yaw: Math.PI, crouching: false, sprinting: false, flashlightOn: true, flare: false, hiddenIn: null });
const DT = 1 / 60;
const FREEZE: Stimulus = { kind: 'freeze' };
const foe = () => Object.assign(createWatcher(3), { present: true, stage: 'hunting' as const, state: 'chase' as const, lastKnown: { x: 0, z: -1.2 } });
const step = (w: ReturnType<typeof foe>, stimuli: Stimulus[] = [], mortal = true, player = me(), world = field()) =>
  updateWatcher(w, { player, stage: 'hunting', stimuli, mortal }, world, DT);
const all = BUG_SPAWNS.map((s) => `${s.kind}:${s.id}`);

describe('the freeze power', () => {
  it('is earned by the last bug and no sooner', () => {
    expect(hasPower([])).toBe(false);
    for (const one of all) expect(hasPower(all.filter((g) => g !== one))).toBe(false);
    expect(hasPower(all)).toBe(true);
    expect(bugsDown(all.slice(1))).toEqual({ down: 9, total: 10 });
  });

  it('holds it for five seconds, mid-strike included, and then it comes on again', () => {
    const w = foe();
    for (let i = 0; i < 20; i++) step(w);
    expect(w.state).toBe('attack');
    expect(step(w, [FREEZE])).toContain('frozen');
    const at = { x: w.x, z: w.z, yaw: w.yaw };
    const events = [];
    let t = 0;
    while (w.frozen > 0) {
      events.push(...step(w));
      t += DT;
      expect({ x: w.x, z: w.z, yaw: w.yaw }).toEqual(at);
    }
    expect(t).toBeCloseTo(5, 1);
    expect(events).toEqual([]);
    expect(w.state).toBe('chase');
  });

  it('does not reach through a wall, too far, or as it pulls back', () => {
    const wall = { kind: 'box' as const, x: 0, z: -3, width: 10, depth: 0.4, rotation: 0 };
    expect(step(foe(), [FREEZE], true, me(-6), field([wall]))).not.toContain('frozen');
    expect(step(foe(), [FREEZE], true, me(-WATCHER.freeze.range - 1))).not.toContain('frozen');
    expect(step(Object.assign(foe(), { state: 'withdraw' as const, pause: 5 }), [FREEZE])).not.toContain('frozen');
  });

  it.each([[false, 'light'], [true, 'heavy']] as const)('while it holds, heavy=%s blows kill in exactly the number shown', (heavy, kind) => {
    const w = foe();
    step(w, [FREEZE]);
    const shown = hitsLeft(w.resolve)[kind];
    expect(shown).toBe(heavy ? 7 : 10);
    for (let n = shown; n > 0; n--) {
      expect(w.dying).toBe(0);
      expect(hitsLeft(w.resolve)[kind]).toBe(n);
      const events = step(w, [{ kind: 'melee', heavy }]);
      expect(events.includes('killed')).toBe(n === 1);
      if (n > 1) expect(w.frozen).toBeGreaterThan(0);
    }
    for (let i = 0; i < 200; i++) step(w);
    expect(w).toMatchObject({ dead: true, present: false });
    for (let i = 0; i < 2000; i++) step(w);
    expect(w.present).toBe(false);
  });

  it('is only driven off while a bug still lives', () => {
    const w = Object.assign(foe(), { resolve: 5 });
    expect(step(w, [{ kind: 'melee' }], false)).toEqual(expect.arrayContaining(['driven']));
    expect(w.dying).toBe(0);
  });

  it('stays dead in a continued game', () => {
    const s = { ...newStory(), items: ['flashlight', 'fuse', 'gear'] as never };
    expect(watcherStage(s)).toBe('hunting');
    expect(watcherStage({ ...s, foesDown: [WATCHER_FOE] })).toBe('absent');
    expect(watcherStage({ ...s, bellRung: true, foesDown: [WATCHER_FOE] })).toBe('absent');
  });
});
