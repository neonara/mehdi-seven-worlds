/** The Undertow's sounds: one for each thing that happens, before the blow it warns of, and none for what is only remembered. */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HARBOUR_SOUNDS } from '../../src/levels/level02/audio/approved';
import { PYLONS } from '../../src/levels/level02/harbour.config';
import { lampSet, lampTaken, newFight, stepFight, type Fight, type Sense } from '../../src/levels/level02/undertow/brain';
import { planClosing } from '../../src/levels/level02/undertow/closing';
import { yardWalk } from '../../src/levels/level02/undertow/live';
import { createUndertowSound, UNDERTOW_IDS, undertowLoops, UNDERTOW_SOUNDS } from '../../src/levels/level02/undertow/sound';
import { CLOSING as C, UNDERTOW as U } from '../../src/levels/level02/undertow/undertow.config';

const DT = 1 / 60;
const me: Sense = { x: 0, z: -88, air: 0, lamp: true, roof: false, busy: false };
const up = (o: Partial<Fight> = {}): Fight => ({ ...newFight(), state: 'up', next: 99, x: 0, z: -80, ...o });
/** Every sound asked for from `f` on, with when, and every one cut short. */
function hear(f: Fight, seconds: number, s = me, rnd = () => 0.9, then = f) {
  const sound = createUndertowSound();
  sound.update(then, null, DT);
  const played: { id: string; t: number; f: Fight }[] = [];
  const stopped: string[] = [];
  const plan = planClosing(f, me, yardWalk, false);
  for (let t = 0; t < seconds; t += DT) {
    const heard = sound.update(f, plan, DT);
    played.push(...heard.play.map(({ id }) => ({ id, t, f })));
    stopped.push(...heard.stop);
    f = stepFight(f, s, DT, yardWalk, rnd).f;
  }
  return { played, stopped, ids: played.map((p) => p.id), f };
}

it('all thirteen are approved, and their files are there', () => {
  expect(Object.keys(UNDERTOW_SOUNDS).sort()).toEqual(UNDERTOW_IDS.map((id) => `undertow.${id}`).sort());
  for (const [id, def] of Object.entries(UNDERTOW_SOUNDS)) {
    expect(HARBOUR_SOUNDS).toContain(id);
    expect(existsSync(`public${def.files[0].url}`)).toBe(true);
  }
});

describe('the fight', () => {
  it('is heard coming up, then hauling itself along, a heave at a time', () => {
    expect(hear(newFight(), 1).ids).toEqual(['undertow.rise']);
    const drags = hear(up({ x: -5, z: -79 }), 4, { ...me, x: 15, z: -79 }).played;
    expect(new Set(drags.map((p) => p.id))).toEqual(new Set(['undertow.drag']));
    expect(drags).toHaveLength(5);
    for (let i = 1; i < drags.length; i++) expect(Math.abs(drags[i].t - drags[i - 1].t - 0.85)).toBeLessThan(0.03);
  });
  it.each(['sweep', 'grasp', 'wave'] as const)('the %s is heard once, its whole warning before it lands', (kind) => {
    const attack = { kind, left: U[kind].tell, x: me.x, z: me.z };
    const { ids, stopped, played } = hear(up({ attack }), U[kind].tell + 0.5, me, () => 0.9, up());
    expect(ids.filter((id) => id === `undertow.${kind}`)).toHaveLength(1);
    expect(played[0].t).toBe(0);
    expect(stopped).toEqual([]);
  });
  it('caught by the light, the warning is cut short', () => {
    const sound = createUndertowSound();
    sound.update(up({ attack: { kind: 'sweep', left: 0.5, x: 0, z: 0 } }), null, DT);
    const heard = sound.update(up({ state: 'held', left: 4 }), null, DT);
    expect(heard.stop).toEqual(['undertow.sweep']);
    expect(heard.play.map((p) => p.id)).toEqual(['undertow.held']);
  });
  it('a lamp taken, a lamp set, and the great lamp going out only as the third part begins', () => {
    const took = (taken: number) => {
      const sound = createUndertowSound();
      const held = up({ state: 'held', left: 3, taken });
      sound.update(held, null, DT);
      return sound.update(lampTaken(held), null, DT).play.map((p) => p.id);
    };
    expect([0, 1, 2, 3, 4].map((n) => took(n).join())).toEqual(['undertow.take', 'undertow.take', 'undertow.take', 'undertow.take,undertow.drown', 'undertow.take']);
    const sound = createUndertowSound();
    sound.update(up({ taken: 4 }), null, DT);
    expect(sound.update(lampSet(up({ taken: 4 }), 1), null, DT).play.map((p) => p.id)).toEqual(['undertow.set']);
    expect(PYLONS).toHaveLength(3);
  });
  it('a retry or a continued run plays nothing of what was already done', () => {
    const sound = createUndertowSound();
    expect(sound.update(newFight(4), null, DT).play).toEqual([]);
    expect(sound.update(newFight(2), null, DT).play).toEqual([]);
    sound.reset();
    expect(sound.update(up({ taken: 5, posts: [true, false, false] }), null, DT).play).toEqual([]);
  });
  it('the lens is heard only while the great lamp turns', () => {
    const lens = (f: Fight, lamp = true) => 'undertow-lens' in undertowLoops(f, lamp);
    expect([0, 1, 2, 3, 4, 5].map((taken) => lens(up({ taken })))).toEqual([false, false, true, true, false, false]);
    expect(lens(newFight(2))).toBe(false);
    expect(lens(newFight(6))).toBe(false);
  });
});

describe('the closing scene', () => {
  const drawn = (t = 0): Fight => ({ ...lampTaken(up({ state: 'held', left: 3, taken: 5 })), left: C.total - t });
  it('it goes under, the lamp lights, and seven of them go, each when it does', () => {
    const { played, ids } = hear(drawn(), C.total + 1);
    expect(ids).toEqual(['undertow.under', 'undertow.relight', ...Array(7).fill('undertow.gone')]);
    expect(played[0].t).toBeCloseTo(C.under, 1);
    expect(played[1].t).toBeCloseTo(C.lamp, 1);
    expect(played[2].t).toBeCloseTo(C.leave + C.walk - C.fade, 1);
  });
  it('skipped, nothing that was still to come is heard', () => {
    const sound = createUndertowSound();
    sound.update(drawn(7), null, DT);
    const heard = sound.update({ ...drawn(), state: 'over', left: 0 }, null, DT);
    expect(heard.play).toEqual([]);
    expect(heard.stop).toContain('undertow.under');
    expect(undertowLoops({ ...drawn(), state: 'over' }, true)).toEqual({});
  });
  it('the Choir hum in three voices, and fall silent one after another as they go', () => {
    const hums = (t: number) => Object.values(undertowLoops(drawn(t), true)).filter((l) => l.id.startsWith('choir')).length;
    expect([0.5, 5, 12, 17.2, 18.4, 19.6].map(hums)).toEqual([0, 3, 3, 2, 1, 0]);
  });
});
