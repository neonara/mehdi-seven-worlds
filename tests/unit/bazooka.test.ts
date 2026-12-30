import { beforeEach, describe, expect, it } from 'vitest';
import { collect, newArsenal, slotsFor, validArsenal } from '../../src/core/combat/arsenal';
import { blastShare } from '../../src/core/combat/blast';
import { BAZOOKA, FIREARMS } from '../../src/core/combat/config';
import { newScore } from '../../src/core/combat/score';
import { carryFrom, arsenalFrom } from '../../src/core/campaign';
import { useApp } from '../../src/core/appStore';
import { useArsenal } from '../../src/levels/level01/arsenal';
import { useScore } from '../../src/levels/level01/score';
import { buyBazooka, canBuy } from '../../src/levels/level01/shop';
import { launch, rockets, stepRockets } from '../../src/levels/level01/rockets';
import { bullets, register } from '../../src/levels/level01/targets';
import { useGame } from '../../src/levels/level01/story/store';
import { newStory } from '../../src/levels/level01/story/story';
import { parseSave } from '../../src/levels/level01/story/save';
import { SILENCE } from '../../src/core/dialogue';
import { createWatcher, updateWatcher, type World } from '../../src/levels/level01/watcher/brain';

const points = (total: number) => useScore.getState().load({ ...newScore(), total, given: ['item:pipe'] });

describe('buying the bazooka', () => {
  beforeEach(() => {
    useArsenal.getState().load();
    useApp.setState({ phase: 'playing' });
    useGame.setState({ dialogue: SILENCE, story: newStory() });
  });

  it('needs 600 points, spends them, and happens once', () => {
    points(599);
    expect(buyBazooka()).toBe(false);
    expect(useScore.getState().score.total).toBe(599);
    points(650);
    expect(buyBazooka()).toBe(true);
    expect(useScore.getState().score).toMatchObject({ total: 50, given: ['item:pipe'] });
    expect(useArsenal.getState().a.bazooka).toEqual({ owned: true, mag: 1, reserve: 3 });
    points(5000);
    expect(buyBazooka()).toBe(false);
    expect(useScore.getState().score.total).toBe(5000);
    expect(canBuy(600, false)).toBe(true);
  });

  it('is not sold while paused', () => {
    points(700);
    useApp.setState({ phase: 'paused' });
    expect(buyBazooka()).toBe(false);
  });

  it('adds a fourth slot only once owned, is saved, and is not carried to the next world', () => {
    expect(slotsFor(newArsenal(), true)).toHaveLength(3);
    const a = collect(newArsenal(), 'bazooka');
    expect(slotsFor(a, true).map((s) => s.id)).toEqual(['pipe', 'handgun', 'rifle', 'bazooka']);
    expect(validArsenal({ ...a, equipped: 'bazooka' })).toBe(true);
    expect(validArsenal({ ...newArsenal(), equipped: 'bazooka' })).toBe(false);
    expect(arsenalFrom(carryFrom(true, a)).bazooka.owned).toBe(false);
  });

  it('reads a save from before it existed', () => {
    const { bazooka: _, ...old } = collect(newArsenal(), 'rifle');
    const save = parseSave(JSON.stringify({ version: 1, story: newStory(), checkpoint: { x: 0, z: 0, yaw: 0 }, arsenal: old }));
    expect(save?.arsenal?.rifle.owned).toBe(true);
    expect(save?.arsenal?.bazooka.owned).toBe(false);
  });
});

describe('the blast', () => {
  it('is full close in, weaker at the rim, nothing beyond, and enough for a Shellback from the front', () => {
    const { radius, core, edge, damage } = BAZOOKA.blast;
    expect([blastShare(0), blastShare(core), blastShare(radius), blastShare(radius + 0.01)]).toEqual([1, 1, expect.closeTo(edge), 0]);
    expect(damage * 0.5).toBeGreaterThanOrEqual(150);
    expect(damage * edge).toBeGreaterThan(30);
    expect(FIREARMS.bazooka.magazine).toBe(1);
  });

  it('flies, then hits what is near where it lands and not what is far', () => {
    const got: Record<string, number> = { near: 0, far: 0 };
    const at = (x: number) => ({ shape: 'cylinder' as const, x, z: 4, radius: 0.3, y0: 0, y1: 0.5 });
    const off = [
      register('near', { kind: 'bug', target: () => at(-14), hit: (s) => void (got.near += s.damage) }),
      register('far', { kind: 'bug', target: () => at(-9), hit: (s) => void (got.far += s.damage) }),
    ];
    launch({ x: -22, y: 1, z: 4 }, { x: 1, y: 0, z: 0 }, 7);
    stepRockets(0.05);
    expect(got.near).toBe(0);
    for (let i = 0; i < 10; i++) stepRockets(0.05);
    off.forEach((f) => f());
    expect(rockets).toHaveLength(0);
    expect(got.near).toBeGreaterThan(100);
    expect(got.far).toBe(0);
    expect(bullets.blasts).toBe(0);
  });

  it('takes 40 of the Watcher’s Resolve, stops a strike, and three finish it: driven off, or killed once it can be', () => {
    const world = { navigator: { path: () => null, clear: () => true, setColliders() {} }, colliders: [], bounds: { minX: -40, maxX: 40, minZ: -40, maxZ: 40 }, lines: { walls: [], cover: [] }, hiding: [] } as unknown as World;
    const player = { x: 0, z: -12, yaw: Math.PI, crouching: false, sprinting: false, flashlightOn: false, flare: false, hiddenIn: null };
    for (const mortal of [false, true]) {
      const w = Object.assign(createWatcher(2), { present: true, stage: 'hunting' as const, state: 'attack' as const, brace: 2, lastKnown: { x: 0, z: -12 } });
      const blast = () => updateWatcher(w, { player, stage: 'hunting', mortal, stimuli: [{ kind: 'blast' }] }, world, 1 / 60);
      blast();
      expect(w).toMatchObject({ resolve: 60, state: 'stunned' });
      blast();
      expect(w.resolve).toBe(20);
      expect(blast()).toContain(mortal ? 'killed' : 'driven');
    }
  });
});
