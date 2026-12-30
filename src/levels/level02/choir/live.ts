/** The Choir as it is now: run by the player's frame, read by the drawing and the HUD. */
import { create } from 'zustand';
import { moveWithCollision, type Collider } from '../../../core/collision';
import { blocksAt, groundAt, type Banded } from '../../../core/terrain';
import { body } from '../../../player/body';
import { PLAYER } from '../../../player/player.config';
import { useVitals } from '../../../player/vitals';
import { useMap } from '../../../ui/mapStore';
import { BEACON, BOUNDS, COLLIDERS, HELIX, SURFACES, TOWER, underRoof, WALLS, WATER } from '../harbour.config';
import { useQuest } from '../quest/store';
import { harbourClock, useHarbour } from '../store';
import { waterAt } from '../water';
import { embraced, isLit, marks, newChoir, oneAbove, onStair, slipped, stepChoir, wayBack, type At, type Marks, type Sense, type Walls } from './brain';
import { CHOIR, ESCAPE, KINDLE, POSTS, TOLD } from './choir.config';
import { liveEscape, stepEscape } from './escape';
import { newFlame, snuffed, stepFlame } from './flame';

/** They walk on the quay and the flats, never up onto a refuge post. */
const ground = (p: At) => groundAt(SURFACES, p.x, p.z, 1.3) ?? 0;

export const liveChoir = { c: newChoir(ground), /** Seconds left under water. */ under: 0, flame: newFlame(), /** Counts new runs, so that nothing is seen leaving the last one. */ run: 0 };
/** Seconds the line about them has been up. */
let told = 0;

interface ChoirView extends Marks {
  under: boolean;
  /** One stands on the stair above the player. */
  above: boolean;
  /** They are coming for the first time: the line that says what they are. */
  told: boolean;
  /** The lantern has gone out. */
  dark: boolean;
}
const NOTHING: ChoirView = { under: false, above: false, told: false, dark: false, left: false, right: false, behind: false };
export const useChoir = create<ChoirView>(() => NOTHING);

/** Only walls taller than a chest stop light: a lantern shines over the parapets. */
const TALL = WALLS.filter((w) => w.height > 1.7);

function between(a: At, b: At): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return TALL.some((w) => {
    let t0 = 0;
    let t1 = 1;
    for (const [from, d, lo, hi] of [[a.x, dx, w.x0, w.x1], [a.z, dz, w.z0, w.z1]] as const) {
      if (Math.abs(d) < 1e-9) {
        if (from < lo || from > hi) return false;
      } else {
        t0 = Math.max(t0, Math.min((lo - from) / d, (hi - from) / d));
        t1 = Math.min(t1, Math.max((lo - from) / d, (hi - from) / d));
      }
    }
    return t0 <= t1;
  });
}

export const harbourWalls: Walls = {
  between,
  walk: (from, step) => moveWithCollision(from, step, CHOIR.radius, COLLIDERS, BOUNDS),
  ground,
  pace: (p) => (waterAt(p.x, p.z, harbourClock.played) - ground(p) > WATER.wade ? WATER.wadePace : 1),
};

/** Their bodies, for the player to walk into. Moved, never replaced: the player's list of solid things holds these. */
export const CHOIR_COLLIDERS = liveChoir.c.members.map((): Banded & { kind: 'circle' } => ({ kind: 'circle', x: 1e4, z: 1e4, radius: CHOIR.radius, band: { min: 0, max: 0 } }));

function settle() {
  liveChoir.c.members.forEach((m, i) => Object.assign(CHOIR_COLLIDERS[i], m.state === 'here' ? { x: m.x, z: m.z, band: { min: m.y - 1.7, max: m.y + 1.7 } } : { x: 1e4, z: 1e4 }));
}

export function resetChoir() {
  liveChoir.c = newChoir(ground);
  liveChoir.under = 0;
  liveChoir.flame = newFlame();
  liveChoir.run++;
  liveEscape.since = null;
  told = 0;
  useChoir.setState(NOTHING);
  settle();
}

/** How far round and up the lighthouse stair the player is, or null off it. The lamp room at its head is not the stair. */
function playerTurn(): number | null {
  if (Math.hypot(body.x - TOWER.x, body.z - TOWER.z) > TOWER.radius - TOWER.wall || body.ground > TOWER.lampRoom - 0.05) return null;
  return Math.max(0, ((body.ground - HELIX.bottom) / HELIX.rise) * Math.PI * 2);
}

export const senseNow = (): Sense => {
  const { q, card, kindled } = useQuest.getState();
  return {
    x: body.x,
    z: body.z,
    yaw: body.yaw,
    y: body.ground + body.y,
    turn: playerTurn(),
    lantern: q.lantern && liveChoir.flame.out === 0,
    beacon: q.beacon ? BEACON : kindled >= KINDLE.helps ? { ...BEACON, reach: KINDLE.first + ((CHOIR.beacon - KINDLE.first) * (kindled - KINDLE.helps)) / (1 - KINDLE.helps) } : null,
    // The beacon makes the quay safe; the lighthouse frees them all. With the paraffin in hand, the way is over the causeway.
    active: {
      beach: !q.paraffin && !q.lamp,
      quay: q.lantern && q.office && !q.beacon && !q.lamp,
      cannery: q.lantern && !q.lamp && liveEscape.since !== null,
      causeway: q.lantern && q.paraffin && !q.lamp,
      stair: q.lantern && q.paraffin && !q.lamp,
    },
    busy: card !== null || useMap.getState().open || useHarbour.getState().wet === 'deep' || liveChoir.under > 0,
    roof: underRoof(body.x, body.z),
    escape: liveEscape.since,
  };
};

/** One frame. True while the player is held under. */
export function tickChoir(dt: number, solid: readonly Collider[]): boolean {
  liveChoir.under = Math.max(0, liveChoir.under - dt);
  liveEscape.since = stepEscape(liveEscape.since, body, dt);
  const s = senseNow();
  const { choir, reached } = stepChoir(liveChoir.c, s, dt, harbourWalls);
  liveChoir.c = choir;
  if (!s.busy) {
    // Only what the lantern itself holds wears it down: not the beacon's, not the harmless one on the beach, not on the narrow stair.
    const strained = s.lantern && choir.members.some((m) => m.group !== 'stair' && m.state === 'here' && m.awake && m.lit && isLit(m, { ...s, beacon: null }, harbourWalls));
    liveChoir.flame = stepFlame(liveChoir.flame, strained, dt);
    // Begun when they first come, it runs out by itself, wherever the player goes.
    if (told > 0 || choir.members.some((m) => m.group === 'quay' && m.awake)) told += dt;
  }
  if (reached) {
    const blow = useVitals.getState().strike(CHOIR.embrace.damage);
    if (blow === 'dodged' || blow === 'ignored') liveChoir.c = slipped(choir);
    else {
      liveChoir.c = embraced(choir, reached, { quay: KINDLE.every, cannery: ESCAPE.every }[POSTS.find((p) => p.id === reached)!.group as string]);
      useQuest.setState({ kindled: 0 });
      liveChoir.under = CHOIR.embrace.under;
      liveChoir.flame = snuffed();
      settle();
      if (s.turn !== null) {
        // On the stair, back is down the steps.
        const r = Math.hypot(body.x - HELIX.x, body.z - HELIX.z);
        const to = onStair(Math.max(0.05, s.turn - CHOIR.embrace.back / Math.max(r, 1)), Math.max(r, 1));
        Object.assign(body, { x: to.x, z: to.z, ground: to.y, y: 0, vx: 0, vy: 0, vz: 0 });
      } else {
        const way = wayBack(body);
        const blocked = solid.filter((c) => blocksAt(c as Banded, body.ground + body.y));
        const p = moveWithCollision(body, { x: way.x * CHOIR.embrace.back, z: way.z * CHOIR.embrace.back }, PLAYER.radius, blocked, BOUNDS);
        Object.assign(body, { x: p.x, z: p.z, vx: 0, vz: 0 });
      }
      body.dash.left = 0;
      if (blow === 'killed') useQuest.getState().drown();
    }
  }
  settle();
  const now = useChoir.getState();
  const next = { under: liveChoir.under > 0, above: oneAbove(liveChoir.c, s), told: s.active.quay && told > 0 && told < TOLD, dark: liveChoir.flame.out > 0, ...marks(liveChoir.c, s) };
  if ((Object.keys(next) as (keyof ChoirView)[]).some((k) => next[k] !== now[k])) useChoir.setState(next);
  return liveChoir.under > 0;
}
