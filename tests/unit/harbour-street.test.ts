/** The street fight's rules (choir/street.ts). */
import { describe, expect, it } from 'vitest';
import type { Walls } from '../../src/levels/level02/choir/brain';
import { PEOPLE, STREET } from '../../src/levels/level02/choir/street.config';
import { newQuest } from '../../src/levels/level02/quest/quest';
import { isSave } from '../../src/levels/level02/quest/save';
import { useQuest } from '../../src/levels/level02/quest/store';
import { pipeHeld, pointsOf } from '../../src/levels/level02/choir/streetLive';
import { held, newStreet, open, slipped, stands, stepStreet, struck, type Street, type StreetSense } from '../../src/levels/level02/choir/street';

const DT = 1 / 60;
const walls: Walls = { between: () => false, walk: (p, s) => ({ x: p.x + s.x, z: p.z + s.z }), ground: () => 1.2, pace: () => 1 };
const me: StreetSense = { x: 0, z: 12, yaw: 0, y: 1.2, lantern: true, active: true, busy: false };
/** One of them alone, `at` metres ahead of the player. */
const alone = (at: number, more: object = {}): Street => {
  const st = newStreet();
  return { ...st, people: st.people.map((f, i) => (i ? { ...f, left: 1e6 } : { ...f, x: 0, z: 12 - at, y: 1.2, yaw: 0, doing: 'coming' as const, left: 0, ...more })) };
};
function run(st: Street, seconds: number, s: StreetSense = me) {
  const events: string[] = [];
  let reached: string | null = null;
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    const out = stepStreet(st, s, DT, walls);
    st = out.street;
    events.push(...out.events.map((e) => e.kind));
    reached ??= out.reached;
  }
  return { st, events, reached, one: st.people[0] };
}

describe('coming', () => {
  it('nobody is there until the player has been on the street, and then they come up in sight, never close', () => {
    expect(run(newStreet(), 1).st.people.some(stands)).toBe(false);
    const { st } = run(newStreet(), STREET.first + 0.1);
    const up = st.people.find(stands)!;
    expect(up.doing).toBe('rising');
    expect(Math.hypot(up.x - me.x, up.z - me.z)).toBeGreaterThan(7);
    expect(up.z).toBeLessThan(me.z);
  });
  it('off the street, or away from their part of the story, nobody comes', () => {
    expect(run(newStreet(), 10, { ...me, z: -5 }).st.people.some(stands)).toBe(false);
    expect(run(newStreet(), 10, { ...me, active: false }).st.people.some(stands)).toBe(false);
  });
  it('only one reaches at a time', () => {
    let st = newStreet();
    for (let t = 0; t < 40; t += DT) {
      st = stepStreet(st, me, DT, walls).street;
      expect(st.people.filter((f) => f.doing === 'reaching').length).toBeLessThanOrEqual(1);
    }
  });
  it('the lantern slows one but does not stop it', () => {
    const lit = run(alone(6), 0.5).one;
    const dark = run(alone(6), 0.5, { ...me, lantern: false }).one;
    expect(lit.walked).toBeGreaterThan(0.5);
    expect(lit.walked).toBeCloseTo(dark.walked * STREET.lit, 1);
  });
  it('everything waits while a message or the map is open', () => {
    const st = alone(4);
    expect(run(st, 2, { ...me, busy: true }).one).toMatchObject({ x: st.people[0].x, z: st.people[0].z });
  });
});

describe('reaching', () => {
  it('is seen for its whole length before it can hold', () => {
    const { st, events } = run(alone(1.5), DT);
    expect(events).toEqual(['reaches']);
    expect(run(st, STREET.reach.seconds - 0.05).reached).toBeNull();
    expect(run(st, STREET.reach.seconds + 0.05).reached).toBe(PEOPLE[0].id);
  });
  it('misses one who has stepped away', () => {
    const { st } = run(alone(1.5), DT);
    expect(run(st, 1, { ...me, z: 14.5 }).reached).toBeNull();
  });
  it('after a hold none reaches again for a time, and a dodge leaves it standing open', () => {
    const { st, reached } = run(alone(1.5), STREET.reach.seconds + 0.05);
    expect(held(st, reached!).calm).toBe(STREET.calm);
    expect(slipped(st, reached!).people[0]).toMatchObject({ doing: 'spent', left: STREET.slipped });
  });
});

describe('the pipe and the lantern', () => {
  const id = PEOPLE[0].id;
  const downed = () => run(struck(struck(alone(1.5), id, 'heavy', me), id, 'light', me), STREET.reel + 0.02);
  it('a blow stops a reach and knocks one back', () => {
    const { st } = run(alone(1.5), 0.1);
    const after = run(struck(st, id, 'light', me), STREET.reel);
    expect(after.reached).toBeNull();
    expect(12 - after.one.z).toBeGreaterThan(1.5 + STREET.knock.light * 0.8);
  });
  it('three light blows, or a hard one and a light one, bring one to its knees; two light ones do not', () => {
    const light = (n: number) => Array.from({ length: n }).reduce<Street>((st) => run(struck(st, id, 'light', me), STREET.reel + 0.02).st, alone(1.5));
    expect(light(2).people[0].doing).not.toBe('down');
    expect(light(3).people[0].doing).toBe('down');
    expect(downed().one.doing).toBe('down');
  });
  it('two seconds of light free one on its knees, once', () => {
    const { st } = downed();
    expect(run(st, STREET.free.seconds - 0.1).one.doing).toBe('down');
    const { one, events } = run(st, STREET.free.seconds + 1);
    expect(one.doing).toBe('freed');
    expect(events.filter((e) => e === 'freed')).toHaveLength(1);
  });
  it('looking away, too far off, or with the lantern out, it gets up and has to be beaten again', () => {
    const { st } = downed();
    for (const s of [{ ...me, yaw: Math.PI }, { ...me, z: 22 }, { ...me, lantern: false }]) {
      const { events } = run(st, STREET.down + 0.1, s);
      expect(events).toEqual(['gotUp']);
    }
    expect(run(st, STREET.down + STREET.up + 0.1, { ...me, yaw: Math.PI }).one).toMatchObject({ blows: 0, light: 0 });
  });
  it('one who is free is gone for good, and stays so when the fight is begun again or left', () => {
    const { st } = run(downed().st, STREET.free.seconds + STREET.rise + 2);
    expect(st.people[0].doing).toBe('gone');
    expect(run(st, 0.1, { ...me, active: false }).one.doing).toBe('gone');
    const again = run(newStreet([id]), 20).st;
    expect(again.people.map((f) => stands(f))).toEqual([false, true, true]);
  });
  it('the pipe does not meet one on its knees', () => expect(open(downed().one)).toBe(false));
});

describe('in the story', () => {
  const q = { ...newQuest(), bottles: ['b1' as const], lantern: true, office: true };
  it('the pipe is in the hand from the beacon to the paraffin, and at no other time', () => {
    expect(pipeHeld(q)).toBe(false);
    expect(pipeHeld({ ...q, beacon: true })).toBe(true);
    expect(pipeHeld({ ...q, beacon: true, paraffin: true })).toBe(false);
    expect(pipeHeld({ ...q, beacon: true, paraffin: true, lamp: true })).toBe(false);
  });
  it('each freed is worth its points once, and is saved at once', () => {
    useQuest.setState({ q: { ...q, beacon: true }, checkpoint: null });
    for (const id of [PEOPLE[0].id, PEOPLE[0].id, PEOPLE[1].id]) useQuest.getState().free(id);
    expect(pointsOf(useQuest.getState().q)).toBe(2 * STREET.points);
    expect(useQuest.getState().checkpoint).toMatchObject({ id: 'C2', q: { beacon: true, freed: [PEOPLE[0].id, PEOPLE[1].id] } });
  });
  it('a save from before the fight is good; one with a stranger in it, or the same one twice, is not', () => {
    const save = (freed?: unknown) => {
      const { freed: _, ...old } = q;
      return { version: 1, deaths: 0, checkpoint: { id: 'C2', played: 0, health: 100, q: freed === undefined ? old : { ...old, freed }, pool: { shut: false, level: 0, drain: 0 } } };
    };
    expect(isSave(save())).toBe(true);
    expect(isSave(save([PEOPLE[2].id]))).toBe(true);
    for (const bad of [['someone'], [PEOPLE[0].id, PEOPLE[0].id], 'street-coat']) expect(isSave(save(bad))).toBe(false);
  });
});
