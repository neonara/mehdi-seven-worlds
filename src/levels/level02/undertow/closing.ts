/**
 * The closing scene, as rules: with its last lamp gone, the Choir close in on the Undertow and draw it under; the great lamp lights
 * itself again, and they walk into its beam one by one and are gone. Pure: where everyone is, `t` seconds in. No words. Its sounds are in sound.ts.
 */
import { PYLONS, TOWER } from '../harbour.config';
import type { Outfit } from '../choir/choir.config';
import { inYard, type At, type Walk } from './brain';
import { BEAM, CLOSING as C, YARD } from './undertow.config';

/** Where the seven stand through the fight: up out of the surf, on the yard's low wall, where it does not hide them. */
export const WATCHERS: readonly (At & { outfit: Outfit })[] = [
  { x: -15, z: -112, outfit: 'coat' },
  { x: -1, z: -112, outfit: 'dress' },
  { x: 13, z: -112, outfit: 'cap' },
  { x: 26, z: -99, outfit: 'dress' },
  { x: 9, z: -76, outfit: 'coat' },
  { x: -11, z: -76, outfit: 'cap' },
  { x: -26, z: -95, outfit: 'dress' },
];

export interface Plan {
  /** The Undertow, and where the player is moved back to, to see it. */
  at: At;
  spot: At;
  /** Where the beam comes to rest, and whether nothing but fades is wanted. */
  beam: number;
  still: boolean;
  /** For each of them: first out of the dark, round the Undertow, and in the light. */
  far: At[];
  ring: At[];
  goal: At[];
}

const dist = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const mix = (a: At, b: At, k: number): At => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
const from = (p: At, angle: number, r: number): At => ({ x: p.x + Math.cos(angle) * r, z: p.z + Math.sin(angle) * r });

/** The nearest place to `p` that is in the yard and outside the tower and the posts. */
function clear(p: At): At {
  let q = { x: clamp(p.x, YARD.x0 + 0.5, YARD.x1 - 0.5), z: clamp(p.z, YARD.z0 + 0.5, YARD.z1 - 0.5) };
  for (const o of [{ ...TOWER, r: TOWER.radius + 0.4 }, ...PYLONS.map((o) => ({ ...o, r: 0.75 }))]) {
    if (dist(q, o) < o.r) q = from(o, Math.atan2(q.z - o.z, q.x - o.x), o.r);
  }
  return q;
}

/** `me` is the player, `walk` how they can move: they are taken back only where they could have gone themselves. */
export function planClosing(at: At, me: At, walk: Walk, still: boolean): Plan {
  const facing = Math.atan2(me.z - at.z, me.x - at.x);
  let spot = me;
  if (!still) {
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
      const to = from(at, facing + turn, C.back);
      let p = me;
      for (let i = 1; i <= 24; i++) {
        const next = mix(me, to, i / 24);
        p = walk(p, { x: next.x - p.x, z: next.z - p.z });
      }
      if (inYard(to) && dist(p, to) < 0.05) {
        spot = to;
        break;
      }
    }
  }
  // They leave the side the player is on open, so that it can be seen.
  const open = Math.atan2(spot.z - at.z, spot.x - at.x);
  const slot = (i: number) => open + C.gap / 2 + ((Math.PI * 2 - C.gap) * i) / (WATCHERS.length - 1);
  const ring = WATCHERS.map((_, i) => clear(from(at, slot(i), C.ring)));
  const far = WATCHERS.map((_, i) => clear(from(at, slot(i), C.far)));

  // The beam comes to rest beside them, on whichever side is clear of the post and of the player.
  const [angle, r] = [Math.atan2(at.z - TOWER.z, at.x - TOWER.x), clamp(dist(at, TOWER), 6.5, 13)];
  const beside = (side: number) => angle + side * (BEAM.half + C.aside / r);
  const room = (side: number) => {
    const p = from(TOWER, beside(side), r);
    return Math.min(4, ...PYLONS.map((o) => dist(o, p))) + Math.min(6, dist(spot, p));
  };
  const beam = still ? angle : beside(room(1) >= room(-1) ? 1 : -1);
  const goal = still ? ring : WATCHERS.map((_, i) => clear(from(TOWER, beam + ((i % 3) - 1) * 0.1, r + ((i * 5) % 7) * 0.5 - 1.5)));
  return { at, spot, beam, still, far, ring, goal };
}

export interface Figure extends At {
  /** 1 there, 0 gone. */
  shown: number;
  /** In the dark, walking: it is only ever seen to have moved. */
  strides: boolean;
  walking: boolean;
  /** What it faces. */
  to: At;
}

/** Figure `i`, `t` seconds in, or null while it still stands on the wall. */
export function figureAt(p: Plan, i: number, t: number): Figure | null {
  if (t < C.come) return null;
  const leave = C.leave + i * C.each;
  if (t < leave) {
    const k = p.still ? 1 : clamp((t - C.come) / (C.round - C.come), 0, 1);
    return { ...mix(p.far[i], p.ring[i], k), shown: p.still ? smooth((t - C.come) / 2) : 1, strides: k < 1, walking: k < 1, to: p.at };
  }
  const k = clamp((t - leave) / C.walk, 0, 1);
  return { ...mix(p.ring[i], p.goal[i], k), shown: 1 - smooth((t - leave - C.walk + C.fade) / C.fade), strides: false, walking: k < 1 && !p.still, to: p.still ? p.at : p.goal[i] };
}

/** How far under it has been drawn, 0 to 1. */
export const drawnUnder = (t: number) => smooth((t - C.under) / (C.lamp - C.under));

/** Where the great lamp's beam points: it swings round to them as it lights, rests, and goes on round. */
export function beamAt(p: Plan, t: number): number {
  const swing = p.still ? 0 : C.swing * (1 - smooth((t - C.lamp) / (C.leave - C.lamp)));
  const on = Math.max(0, t - lastGone);
  return p.beam - swing + (p.still ? 0 : (Math.PI / BEAM.turn) * on * Math.min(on, 1.5));
}
/** When the last of them is gone. */
export const lastGone = C.leave + (WATCHERS.length - 1) * C.each + C.walk;
/** What the player is turned to look at. */
export const lookAt = (p: Plan, t: number): At => mix(p.at, p.goal[3], 0.6 * smooth((t - C.lamp) / 2.5));
