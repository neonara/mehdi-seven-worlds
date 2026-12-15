import { describe, expect, it } from 'vitest';
import { MELEE } from '../../src/core/combat/config';
import { createNavigator } from '../../src/core/navigator';
import { collidersFor, wallsFor } from '../../src/levels/level01/level01.colliders';
import { BOUNDS } from '../../src/levels/level01/level01.config';
import { newStory, type StoryState } from '../../src/levels/level01/story/story';
import type { World } from '../../src/levels/level01/watcher/brain';
import { createEncounter, stepEncounter, threat, type Body, type Happening } from '../../src/levels/level01/watcher/encounter';
import { COVER, WAYPOINTS } from '../../src/levels/level01/watcher/posts';
import { WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const doors = { churchOpen: false };
const colliders = collidersFor(doors);
const world = (): World => ({
  navigator: createNavigator({ bounds: BOUNDS, radius: WATCHER.radius, waypoints: WAYPOINTS, colliders }),
  colliders,
  bounds: BOUNDS,
  lines: { walls: wallsFor(doors), cover: COVER },
  hiding: [],
});

const hunting: StoryState = { ...newStory(), items: ['flashlight', 'fuse', 'gear'], flashlightOn: true };
const sighting: StoryState = { ...newStory(), items: ['flashlight', 'fuse'], flashlightOn: true };
/** Standing on open ground east of the fountain, facing east. */
const stand = (): Body => ({ x: 6, y: 0, z: 2, yaw: -Math.PI / 2, crouch: 0, dash: { left: 0 } });
const DT = 1 / 60;

/** An encounter with the Watcher already `ahead` metres in front, looking at the player. */
function facing(ahead: number) {
  const e = createEncounter(1);
  e.grace = 0;
  Object.assign(e.watcher, { x: 6 + ahead, z: 2, yaw: Math.PI / 2, present: true, stage: 'hunting', state: 'idle' });
  return e;
}

function run(
  e: ReturnType<typeof createEncounter>,
  body: Body,
  story: StoryState,
  seconds: number,
  each?: (out: Happening[], t: number) => boolean | void,
) {
  const all: Happening[] = [];
  const w = world();
  for (let t = 0; t < seconds; t += DT) {
    const out = stepEncounter(e, body, story, w, DT);
    all.push(...out);
    if (each?.(out, t)) break;
  }
  return all;
}

describe('the encounter', () => {
  it('stays away until the hunt, and for a moment after a new start', () => {
    const calm = createEncounter(1);
    run(calm, stand(), newStory(), 20);
    expect(calm.watcher.present).toBe(false);

    const e = createEncounter(1);
    run(e, stand(), hunting, WATCHER.grace - 0.5);
    expect(e.watcher.present).toBe(false);
    run(e, stand(), hunting, 1);
    expect(e.watcher.present).toBe(true);
    expect(Math.hypot(e.watcher.x - 6, e.watcher.z - 2)).toBeGreaterThanOrEqual(WATCHER.spawnDistance - 0.5);
  });

  it('spots, warns once, and strikes with the configured damage', () => {
    const e = facing(4);
    const out = run(e, stand(), hunting, 3, (o) => o.some((h) => h.kind === 'strike'));
    expect(out.filter((h) => h.kind === 'spotted')).toHaveLength(1);
    expect(out.find((h) => h.kind === 'say')).toMatchObject({ lines: ['watcher.chase'], urgent: true });
    expect(out.find((h) => h.kind === 'strike')).toMatchObject({ damage: WATCHER.attack.damage });
  });

  it('gives every swing its own name', () => {
    const out = run(facing(2), stand(), hunting, 8);
    const ids = out.flatMap((h) => (h.kind === 'strike' ? [h.id] : []));
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('counts a dodge that carried you out of reach', () => {
    const e = facing(2);
    const body = stand();
    const out = run(e, body, hunting, 4, (o) => {
      // As the swing is about to land, dash back 2 m.
      if (e.watcher.state === 'attack' && !e.watcher.struck && e.watcher.time > 0.45) {
        body.dash.left = 0.2;
        body.x = e.watcher.x - 2.4;
      }
      return o.some((h) => h.kind === 'dodged' || h.kind === 'strike');
    });
    expect(out.some((h) => h.kind === 'dodged')).toBe(true);
    expect(out.some((h) => h.kind === 'strike')).toBe(false);
  });

  it('does not count walking out of reach as a dodge', () => {
    const e = facing(2);
    const body = stand();
    const out = run(e, body, hunting, 1.2, () => {
      if (e.watcher.state === 'attack' && !e.watcher.struck) body.x = e.watcher.x - 2.4;
    });
    expect(out.some((h) => h.kind === 'dodged')).toBe(false);
  });

  it('says so once the chase is over', () => {
    const e = facing(6);
    const body = stand();
    run(e, body, hunting, 1.5, (o) => o.some((h) => h.kind === 'spotted'));
    // Gone: far off, behind the church.
    Object.assign(body, { x: 24, z: -30 });
    const out = run(e, body, hunting, 90, (o) => o.some((h) => h.kind === 'escaped'));
    expect(out.filter((h) => h.kind === 'escaped')).toHaveLength(1);
    expect(out.some((h) => h.kind === 'say' && h.lines.includes('watcher.escaped'))).toBe(true);
  });

  it('speaks of the first sighting only when the player could have seen it', () => {
    const behind = createEncounter(1);
    behind.grace = 0;
    Object.assign(behind.watcher, { x: -4, z: 2, present: true, stage: 'glimpse', state: 'patrol', pause: 20 });
    expect(run(behind, stand(), sighting, 0.2).filter((h) => h.kind === 'say')).toHaveLength(0);

    const ahead = createEncounter(1);
    ahead.grace = 0;
    Object.assign(ahead.watcher, { x: 16, z: 2, present: true, stage: 'glimpse', state: 'patrol', pause: 20 });
    const out = run(ahead, stand(), sighting, 1);
    expect(out).toEqual([{ kind: 'say', lines: ['watcher.seen1', 'watcher.seen2'] }]);
  });

  it('stands out of sight until you turn to it, then walks off for good', () => {
    const e = createEncounter(1);
    e.grace = 0;
    const body = { ...stand(), x: -24, z: 2 };
    run(e, body, sighting, 1);
    const w = e.watcher;
    expect(w.present).toBe(true);
    expect(Math.hypot(w.x - body.x, w.z - body.z)).toBeGreaterThanOrEqual(WATCHER.glimpse.nearest);
    // Turn to face it.
    body.yaw = Math.atan2(body.x - w.x, body.z - w.z);
    const out = run(e, body, sighting, 3);
    expect(out).toEqual([{ kind: 'say', lines: ['watcher.seen1', 'watcher.seen2'] }]);
    body.yaw += Math.PI;
    run(e, body, sighting, 90);
    expect(w.present).toBe(false);
    expect(e.sighted).toBe(true);
  });

  it('keeps trying until the first sighting has been seen', () => {
    const e = createEncounter(1);
    const body = stand();
    let visits = 0;
    let was = false;
    run(e, body, sighting, 200, () => {
      if (e.watcher.present && !was) visits++;
      was = e.watcher.present;
      return visits >= 2;
    });
    expect(visits).toBeGreaterThanOrEqual(2);
  });

  it('warns of where it is', () => {
    const e = facing(3);
    const player = { x: 6, z: 2, yaw: -Math.PI / 2 };
    e.watcher.state = 'chase';
    expect(threat(e, player)).toMatchObject({ level: 'seen' });
    expect(threat(e, player).bearing).toBeCloseTo(0);
    Object.assign(e.watcher, { x: 6, z: 5 });
    expect(threat(e, player).bearing).toBeCloseTo(Math.PI / 2); // south of you, facing east: your right
    Object.assign(e.watcher, { state: 'attack', struck: false });
    expect(threat(e, player).level).toBe('striking');
    e.watcher.state = 'patrol';
    expect(threat(e, player).level).toBe('calm');
  });
});

describe('a blow from the pipe', () => {
  const blow = (stun: number) => [{ kind: 'melee' as const, stun }];
  const strikeIn = (e: ReturnType<typeof createEncounter>) => {
    const w = world();
    // Until it has drawn back to strike.
    for (let t = 0; t < 4 && e.watcher.state !== 'attack'; t += DT) stepEncounter(e, stand(), hunting, w, DT);
    return w;
  };

  const heavy = [{ kind: 'melee' as const, stun: 1.8, heavy: true }];

  it('stops its swing, scores once, and leaves it time before it can be stopped again', () => {
    const e = facing(1.6);
    const w = strikeIn(e);
    expect(e.watcher.state).toBe('attack');
    const out = stepEncounter(e, stand(), hunting, w, DT, heavy);
    expect(e.watcher.state).toBe('stunned');
    expect(out.filter((h) => h.kind === 'stunned')).toHaveLength(1);

    const during = run(e, stand(), hunting, 1.7);
    expect(during.filter((h) => h.kind === 'strike')).toHaveLength(0);
    expect(e.watcher.state).toBe('stunned');
    run(e, stand(), hunting, 0.2);
    expect(e.watcher.state).not.toBe('stunned');
    // Straight away again does nothing.
    expect(stepEncounter(e, stand(), hunting, w, DT, blow(1)).filter((h) => h.kind === 'stunned')).toHaveLength(0);
  });

  it('a light blow stops its swing for a moment, scores nothing, and it comes straight back', () => {
    const e = facing(1.6);
    const w = strikeIn(e);
    const out = stepEncounter(e, stand(), hunting, w, DT, blow(1));
    expect(e.watcher.state).toBe('stunned');
    expect(out.filter((h) => h.kind === 'stunned')).toHaveLength(0);
    const during = run(e, stand(), hunting, WATCHER.melee.stagger - 0.05);
    expect(during.filter((h) => h.kind === 'strike')).toHaveLength(0);
    expect(e.watcher.state).toBe('stunned');
    run(e, stand(), hunting, 0.1);
    // Not driven off: back on the attack, right in front of the player.
    expect(['chase', 'attack']).toContain(e.watcher.state);
  });

  it('a second light blow within the follow-up window drives it off and scores once', () => {
    const e = facing(1.6);
    const w = strikeIn(e);
    stepEncounter(e, stand(), hunting, w, DT, blow(1));
    run(e, stand(), hunting, 1);
    const out = stepEncounter(e, stand(), hunting, w, DT, blow(1));
    expect(out.filter((h) => h.kind === 'stunned')).toHaveLength(1);
    run(e, stand(), hunting, 1.1);
    expect(e.watcher.state).toBe('withdraw');
  });

  it('two light blows too far apart only stagger it twice', () => {
    const e = facing(1.6);
    const w = strikeIn(e);
    stepEncounter(e, stand(), hunting, w, DT, blow(1));
    run(e, stand(), hunting, WATCHER.melee.followUp + 0.2);
    expect(e.watcher.state).not.toBe('withdraw');
    const out = stepEncounter(e, stand(), hunting, w, DT, blow(1));
    expect(out.filter((h) => h.kind === 'stunned')).toHaveLength(0);
    expect(e.watcher.state).toBe('stunned');
    run(e, stand(), hunting, WATCHER.melee.stagger + 0.1);
    expect(e.watcher.state).not.toBe('withdraw');
  });

  it('does not creep in closer than it strikes from as it recovers', () => {
    const e = facing(1.6);
    const w = strikeIn(e);
    stepEncounter(e, stand(), hunting, w, DT, blow(1));
    let nearest = Infinity;
    for (let t = 0; t < 6; t += DT) {
      stepEncounter(e, stand(), hunting, w, DT);
      nearest = Math.min(nearest, Math.hypot(e.watcher.x - 6, e.watcher.z - 2));
    }
    expect(nearest).toBeGreaterThan(WATCHER.attack.range - 0.1);
  });

  it('a heavy blow on raised claws stops the strike even while it cannot be staggered', () => {
    const e = facing(1.6);
    const w = strikeIn(e);
    expect(e.watcher.state).toBe('attack');
    // As if it had only just recovered from a stagger.
    e.watcher.immune = 1.5;
    stepEncounter(e, stand(), hunting, w, DT, blow(1));
    expect(e.watcher.state).toBe('attack');
    const out = stepEncounter(e, stand(), hunting, w, DT, [{ kind: 'melee', stun: 1.8, heavy: true }]);
    expect(e.watcher.state).toBe('stunned');
    expect(out.filter((h) => h.kind === 'stunned')).toHaveLength(1);
  });

  it('pulls back after a stun instead of pressing on, and is no escape worth points', () => {
    const e = facing(1.6);
    const w = strikeIn(e);
    stepEncounter(e, stand(), hunting, w, DT, [{ kind: 'melee', stun: 1.8, heavy: true }]);
    const player = stand();
    const start = { x: e.watcher.x, z: e.watcher.z };
    const all: Happening[] = [];
    const states = new Set<string>();
    let nearest = Infinity;
    // Stun, walk, stand, return.
    for (let t = 0; t < 40 && !(states.has('withdraw') && e.watcher.state === 'patrol'); t += DT) {
      all.push(...stepEncounter(e, player, hunting, w, DT));
      states.add(e.watcher.state);
      if (e.watcher.state === 'withdraw') nearest = Math.min(nearest, Math.hypot(e.watcher.x - player.x, e.watcher.z - player.z));
    }
    expect([...states].slice(0, 3)).toEqual(['stunned', 'withdraw', 'return']);
    // Nothing struck, no search, and the player was not counted as having escaped.
    expect(states.has('search')).toBe(false);
    expect(all.filter((h) => h.kind === 'strike')).toHaveLength(0);
    expect(all.filter((h) => h.kind === 'escaped')).toHaveLength(0);
    expect(nearest).toBeGreaterThan(Math.hypot(start.x - player.x, start.z - player.z) - 0.2);
  });

  it('a heavy blow begun a third of a second into the warning still lands first', () => {
    const e = facing(1.6);
    const w = strikeIn(e);
    const react = 1 / 3;
    const early = run(e, stand(), hunting, react + MELEE.heavy.contact);
    expect(early.filter((h) => h.kind === 'strike')).toHaveLength(0);
    stepEncounter(e, stand(), hunting, w, DT, [{ kind: 'melee', stun: MELEE.heavy.stun, heavy: true }]);
    expect(run(e, stand(), hunting, 1).filter((h) => h.kind === 'strike')).toHaveLength(0);
  });

  it('does nothing from out of reach', () => {
    const e = facing(3);
    stepEncounter(e, stand(), hunting, world(), DT, blow(1));
    expect(e.watcher.state).not.toBe('stunned');
  });
});
