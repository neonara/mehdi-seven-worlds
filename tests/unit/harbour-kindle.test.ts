/** Lighting the quay beacon under pressure, and the lantern that can fail: played through with the game's own rules. */
import { beforeEach, describe, expect, it } from 'vitest';
import { moveWithCollision } from '../../src/core/collision';
import { useApp } from '../../src/core/appStore';
import { input } from '../../src/core/input';
import { CHOIR, DRIVEN, FLAME, KINDLE, TOLD } from '../../src/levels/level02/choir/choir.config';
import { burning, newFlame, snuffed, stepFlame } from '../../src/levels/level02/choir/flame';
import { liveChoir, resetChoir, senseNow, tickChoir, useChoir } from '../../src/levels/level02/choir/live';
import { BEACON, BOUNDS, COLLIDERS } from '../../src/levels/level02/harbour.config';
import { newQuest, type Quest } from '../../src/levels/level02/quest/quest';
import { useQuest } from '../../src/levels/level02/quest/store';
import { body } from '../../src/player/body';
import { PLAYER } from '../../src/player/player.config';
import { useVitals } from '../../src/player/vitals';

const DT = 1 / 60;
const health = () => useVitals.getState().v.health;
const one = (id: string) => liveChoir.c.members.find((m) => m.id === id)!;

function begin(q: Partial<Quest>, x: number, z: number) {
  useApp.setState({ phase: 'playing' });
  Object.assign(body, { x, z, yaw: 0, ground: 1.2, y: 0, vx: 0, vz: 0, crouch: 0, dash: { left: 0, x: 0, z: 0 } });
  useQuest.setState({ q: { ...newQuest(), bottles: ['b1'], lantern: true, office: true, ...q }, kindled: 0, hold: 0, target: null, card: null, over: null });
  useVitals.getState().reset(100);
  input.use = false;
  resetChoir();
  for (let i = 0; i < 30; i++) tickChoir(DT, COLLIDERS);
}
/** One frame of the game, as HarbourPlayer runs it. */
function frame() {
  const held = tickChoir(DT, COLLIDERS);
  useVitals.getState().tick(DT, false);
  useQuest.getState().tick(DT, body.x, body.z, body.ground, body.yaw, held);
  return held;
}
/** Walks toward a place, when not held under. */
function walk(x: number, z: number, speed: number) {
  const [dx, dz] = [x - body.x, z - body.z];
  const l = Math.hypot(dx, dz);
  const step = Math.min(l, speed * DT);
  if (l > 0.05) Object.assign(body, moveWithCollision(body, { x: (dx / l) * step, z: (dz / l) * step }, PLAYER.radius, COLLIDERS, BOUNDS));
}

describe('the flame', () => {
  it('lasts, sinks where it can be seen, goes out, and catches again by itself', () => {
    let f = newFlame();
    let t = 0;
    let warned = 0;
    for (; f.out === 0; t += DT) {
      f = stepFlame(f, true, DT);
      if (f.out === 0 && burning(f) < 0.8) warned += DT;
    }
    expect(t).toBeCloseTo(FLAME.lasts, 1);
    expect(warned).toBeGreaterThan(2);
    expect(burning(f)).toBe(0);
    for (t = 0; f.out > 0; t += DT) f = stepFlame(f, false, DT);
    expect(t).toBeCloseTo(FLAME.dark, 1);
    expect(f.left).toBeGreaterThan(0.5);
    for (t = 0; t < FLAME.recovers; t += DT) f = stepFlame(f, false, DT);
    expect(burning(f)).toBe(1);
  });
  it('is long enough to drive two under, one after the other', () => {
    expect(FLAME.lasts * FLAME.again).toBeGreaterThan(DRIVEN.after * 2);
    expect(snuffed().out).toBe(FLAME.dark);
  });
  it('out, it holds nobody', () => {
    begin({}, 6, 4);
    expect(senseNow().lantern).toBe(true);
    liveChoir.flame = snuffed();
    expect(senseNow().lantern).toBe(false);
  });
});

describe('the line that says what they are', () => {
  it('comes when they first do, and goes by itself though the player has left the quay', () => {
    begin({}, 6, 4);
    expect(useChoir.getState().told).toBe(false);
    Object.assign(body, { x: 6, z: -14 });
    for (let i = 0; i < 10; i++) frame();
    expect(useChoir.getState().told).toBe(true);
    Object.assign(body, { x: 6, z: 4 });
    for (let t = 0; t < TOLD; t += DT) frame();
    expect(useChoir.getState().told).toBe(false);
    // Once only.
    Object.assign(body, { x: 6, z: -14 });
    for (let i = 0; i < 10; i++) frame();
    expect(useChoir.getState().told).toBe(false);
  });
  it('is gone as soon as the beacon burns', () => {
    begin({}, 6, -14);
    for (let i = 0; i < 10; i++) frame();
    expect(useChoir.getState().told).toBe(true);
    useQuest.setState((s) => ({ q: { ...s.q, beacon: true } }));
    frame();
    expect(useChoir.getState().told).toBe(false);
  });
});

describe('the quay beacon', () => {
  type Bot = (t: number, near: number, mem: Record<string, number>) => 'fire' | 'back';
  /** Runs down the pier, then does as `bot` says, walking back to the fire when dragged from it. Turns round in `turn` seconds. */
  function light(bot: Bot, turn = 0.35) {
    begin({}, 6, 4);
    for (let t = 0; body.z > -30 && t < 20; t += DT) {
      const m = one('pier');
      if (!frame()) walk(Math.abs(body.z - m.z) < 2.5 && Math.abs(m.x - 6) < 1 ? 7.4 : 6, body.z - 1, 7);
    }
    const mem: Record<string, number> = {};
    let t = 0;
    for (; t < 90 && !useQuest.getState().q.beacon && health() > 0; t += DT) {
      const near = Math.min(99, ...liveChoir.c.members.filter((m) => m.group === 'quay' && m.state === 'here').map((m) => Math.hypot(m.x - body.x, m.z - body.z)));
      const goal = bot(t, near, mem) === 'fire' ? 0 : Math.PI;
      const most = (Math.PI / turn) * DT;
      body.yaw += Math.max(-most, Math.min(most, goal - body.yaw));
      input.use = goal === 0 && Math.abs(body.yaw) < 0.6;
      if (!frame()) walk(6, -30.2, PLAYER.walkSpeed);
    }
    return { t, lit: useQuest.getState().q.beacon, lost: 100 - health() };
  }
  /** Turns to face what comes within the warning at the edge of the screen, until it is gone. */
  const heeds = (after: number): Bot => (t, near, mem) => {
    if (near < CHOIR.mark) mem.seen ??= t;
    else delete mem.seen;
    return mem.seen !== undefined && t - mem.seen > after ? 'back' : 'fire';
  };

  it('who heeds the warnings loses nothing', () => {
    for (const [after, turn] of [[0.3, 0.35], [0.6, 0.35], [0.3, 0.7]]) expect(light(heeds(after), turn)).toMatchObject({ lit: true, lost: 0 });
  });
  it('who only holds the key pays for it, and is not killed', () => {
    const { lit, lost, t } = light(() => 'fire');
    expect(lit).toBe(true);
    expect(lost).toBeGreaterThanOrEqual(2 * CHOIR.embrace.damage);
    expect(lost).toBeLessThan(100);
    expect(t).toBeLessThan(30);
  });
  it('is held, keeps what has caught when let go, and dies down slowly', () => {
    begin({}, BEACON.x, BEACON.z + 1.8);
    for (const m of liveChoir.c.members) Object.assign(m, { state: 'gone', left: 999 });
    input.use = true;
    for (let t = 0; t < KINDLE.seconds / 2; t += DT) frame();
    const half = useQuest.getState().kindled;
    expect(half).toBeCloseTo(0.5, 1);
    input.use = false;
    for (let t = 0; t < 2; t += DT) frame();
    expect(useQuest.getState().kindled).toBeCloseTo(half - 2 * KINDLE.dies, 2);
    input.use = true;
    for (let t = 0; t < KINDLE.seconds * 0.6; t += DT) frame();
    expect(useQuest.getState().q.beacon).toBe(true);
    expect(useQuest.getState().kindled).toBe(0);
  });
  it('an embrace puts the fire and the lantern out', () => {
    begin({}, BEACON.x, BEACON.z + 1.8);
    useQuest.setState({ kindled: 0.4 });
    Object.assign(one('wall'), { state: 'here', left: 0, x: 6, z: -28.8 });
    for (let t = 0; t < 1 && health() === 100; t += DT) frame();
    expect(health()).toBe(80);
    expect(useQuest.getState().kindled).toBe(0);
    expect(liveChoir.flame.out).toBeGreaterThan(0);
  });
});

describe('the causeway, with a lantern that can fail', () => {
  /** Crosses from the harbour to the island. */
  function cross(speed: number, look: (t: number) => number) {
    begin({ beacon: true, paraffin: true }, -1, -19);
    body.ground = -0.1;
    let t = 0;
    for (; t < 80 && body.z > -70 && health() > 0; t += DT) {
      body.yaw = look(t);
      if (!frame()) walk(-1, body.z - 1, speed);
    }
    return { t, lost: 100 - health(), over: body.z <= -70 };
  }
  beforeEach(() => useQuest.setState({ over: null }));
  it('can be crossed walking or running, and is never deadly from full health', () => {
    for (const speed of [PLAYER.walkSpeed, PLAYER.sprintSpeed])
      for (const look of [() => 0, (t: number) => (t % 2.2 < 1.1 ? 0 : Math.PI)]) {
        const r = cross(speed, look);
        expect(r, JSON.stringify(r)).toMatchObject({ over: true });
        expect(r.lost, JSON.stringify(r)).toBeLessThanOrEqual(60);
      }
  });
  it('running costs no more than one embrace', () => {
    expect(cross(PLAYER.sprintSpeed, () => 0).lost).toBeLessThanOrEqual(CHOIR.embrace.damage);
  });
});
